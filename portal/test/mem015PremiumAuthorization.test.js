import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PremiumAccessError, requireStudyPackAccess, resolveStudyPackAccess, studyPackVersionCatalogKey } from '../supabase/functions/_shared/premiumAccess'
import { resolveAccess } from '../supabase/functions/_shared/entitlements'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = (relative) => readFileSync(path.join(root, relative), 'utf8')
const premiumAccess = source('supabase/functions/_shared/premiumAccess.ts')
globalThis.Deno = { env: { get: () => 'true' } }
const NOW = new Date('2026-12-25T12:00:00Z')
const member = {
  subscriptionId: 'sub_mem015', status: 'active', currentPeriodEnd: '2027-01-25T12:00:00Z',
  cancelAtPeriodEnd: false, graceUntil: null, revokedAt: null, revokedReason: null, lastEventAt: null,
}
const base = { now: NOW, isAdmin: false, checkridePrepFlag: false, purchaseCount: 0, membershipEnabled: true }
const studyPackId = 'airspace-mastery'
const studyPackVersion = 'v1'
const eligibleStudyPack = {
  key: `study_pack:${studyPackId}:version:${studyPackVersion}`,
  releasedAt: '2026-12-01T00:00:00Z',
  memberEligible: true,
  standaloneCapability: null,
}

// APEX-MEM-015: regression contract for every premium surface that can
// return or mutate digital learning data. Historical Study Pack ownership
// remains the existing RPC/table authority; membership is resolved centrally.
describe('APEX-MEM-015 entitlement enforcement', () => {
  it('keeps free, expired and revoked accounts out of membership-only features', () => {
    for (const memberships of [[], [{ ...member, currentPeriodEnd: '2026-12-01T00:00:00Z' }], [{ ...member, revokedAt: '2026-12-24T00:00:00Z', revokedReason: 'refunded' }]]) {
      const access = resolveAccess({ ...base, memberships })
      expect(resolveStudyPackAccess(access, false)).toBe(false)
      expect(access.has('ask_andrew')).toBe(false)
    }
  })

  it('allows active, paid-through cancellation and grace membership access', () => {
    for (const record of [member, { ...member, cancelAtPeriodEnd: true }, { ...member, status: 'past_due', graceUntil: '2026-12-30T12:00:00Z' }]) {
      const access = resolveAccess({ ...base, memberships: [record], catalog: [eligibleStudyPack] })
      expect(resolveStudyPackAccess(access, false, studyPackId, studyPackVersion)).toBe(true)
      expect(access.has('ask_andrew')).toBe(true)
    }
  })

  it('uses only the exact version-scoped Study Pack catalog key', () => {
    expect(studyPackVersionCatalogKey(studyPackId, studyPackVersion)).toBe('study_pack:airspace-mastery:version:v1')
    expect(studyPackVersionCatalogKey(studyPackId, 'v2')).not.toBe(studyPackVersionCatalogKey(studyPackId, studyPackVersion))
  })

  it('requires an explicitly released and membership-eligible Study Pack catalog row', () => {
    const cases = [
      { catalog: [eligibleStudyPack], expected: true },
      { catalog: [{ ...eligibleStudyPack, memberEligible: false }], expected: false },
      { catalog: [{ ...eligibleStudyPack, releasedAt: null }], expected: false },
      { catalog: [], expected: false },
    ]
    for (const { catalog, expected } of cases) {
      const access = resolveAccess({ ...base, memberships: [member], catalog })
      expect(resolveStudyPackAccess(access, false, studyPackId, studyPackVersion)).toBe(expected)
    }
  })

  it('fails closed when the membership catalog is unavailable', () => {
    const access = resolveAccess({ ...base, memberships: [member], catalog: undefined })
    expect(resolveStudyPackAccess(access, false, studyPackId, studyPackVersion)).toBe(false)
  })

  it('fails closed when an admin preview row is not released for membership', () => {
    const access = resolveAccess({
      ...base,
      isAdmin: true,
      memberships: [member],
      catalog: [{ ...eligibleStudyPack, releasedAt: null }],
    })
    expect(resolveStudyPackAccess(access, false, studyPackId, studyPackVersion)).toBe(false)
  })

  it('preserves a historical Study Pack entitlement after membership ends', () => {
    const access = resolveAccess({ ...base, memberships: [{ ...member, revokedAt: '2026-12-24T00:00:00Z', revokedReason: 'refunded' }] })
    expect(resolveStudyPackAccess(access, true, studyPackId, studyPackVersion)).toBe(true)
    expect(resolveStudyPackAccess(resolveAccess({ ...base, memberships: [] }), true, studyPackId)).toBe(true)
    expect(resolveStudyPackAccess(resolveAccess({ ...base, memberships: [], catalog: [{ ...eligibleStudyPack, memberEligible: false }] }), true, studyPackId)).toBe(true)
  })

  it('does not let a different pack or revoked historical row substitute for this pack', () => {
    const access = resolveAccess({ ...base, memberships: [member], catalog: [eligibleStudyPack] })
    expect(resolveStudyPackAccess(access, false, 'other-pack', studyPackVersion)).toBe(false)
    const revokedHistoricalRow = false // has_study_pack_entitlement() returns false after revocation.
    expect(resolveStudyPackAccess(resolveAccess({ ...base, memberships: [] }), revokedHistoricalRow, studyPackId)).toBe(false)
  })

  it('never treats admin role or a different account as a membership grant', () => {
    const admin = resolveAccess({ ...base, isAdmin: true, memberships: [] })
    expect(resolveStudyPackAccess(admin, false)).toBe(false)
    expect(admin.has('ask_andrew')).toBe(true) // admin preview is explicit, not a member grant
    expect(resolveStudyPackAccess(resolveAccess({ ...base, memberships: [] }), false)).toBe(false)
  })

  it('routes Ask Andrew through the central resolver, not a second capability RPC', () => {
    expect(premiumAccess).toContain('loadResolvedAccess')
    expect(premiumAccess).not.toContain("supabase.rpc('get_member_capabilities'")
    expect(source('supabase/functions/ai-cfi-chat/index.ts')).toContain("requireCapability(")
  })

  it('routes both Study Pack content entry points through shared authorization', () => {
    expect(source('supabase/functions/get-study-pack-content/index.ts')).toContain("requireStudyPackAccess(")
    expect(source('supabase/functions/get-study-pack-content/index.ts')).toContain('instanceof PremiumAccessError')
    expect(source('supabase/functions/mobile-library/index.ts')).toContain("requireStudyPackAccess(")
    expect(source('supabase/functions/mobile-library/index.ts')).toContain('instanceof PremiumAccessError')
    for (const endpoint of ['supabase/functions/get-study-pack-content/index.ts', 'supabase/functions/mobile-library/index.ts']) {
      const endpointSource = source(endpoint)
      expect(endpointSource).toContain(".eq('status', 'published')")
      expect(endpointSource).not.toContain('body.profile_id')
      expect(endpointSource).not.toContain('body.owned')
    }
    expect(premiumAccess).toContain('auth.getUser(token)')
    expect(premiumAccess).toContain('Missing Authorization header')
    expect(premiumAccess).toContain('Invalid or expired session')
    expect(premiumAccess).toContain('p_profile_id: userData.user.id')
    expect(premiumAccess).toContain('study_pack:${packId}')
  })
  it('keeps unreleased ACS draft/admin-preview behavior explicit and non-public', () => {
    const resolver = source('supabase/functions/_shared/entitlements.ts')
    expect(resolver).toContain('if (!released) return facts.isAdmin')
    expect(resolver).toContain("'admin'")
    expect(resolver).toContain('unknown resources are closed')
  })
})

const query = (result) => {
  const chain = {
    select: () => chain,
    eq: () => chain,
    limit: () => chain,
    maybeSingle: () => chain,
    then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
  }
  return chain
}

const fakeStudyPackClient = ({ historical = false, historicalError = null, catalog = [], membershipRows = [member], versionStatus = 'published', failMembership = false } = {}) => ({
  auth: { getUser: async () => ({ data: { user: { id: 'user-a', email: 'a@example.test' } }, error: null }) },
  rpc: async () => ({ data: historical, error: historicalError }),
  from: (table) => {
    if (failMembership && ['member_subscriptions', 'capability_catalog'].includes(table)) throw new Error('membership store unavailable')
    if (table === 'study_packs') return query({ data: { id: studyPackId, published_version: studyPackVersion }, error: null })
    if (table === 'study_pack_versions') return query({ data: { version: studyPackVersion, status: versionStatus }, error: null })
    if (table === 'profiles') return query({ data: { role: 'student', checkride_prep_unlocked: false }, error: null })
    if (table === 'portal_access_purchases') return query({ data: [], error: null })
    if (table === 'systems_lab_grants') return query({ data: [], error: null })
    if (table === 'member_subscriptions') return query({ data: membershipRows, error: null })
    if (table === 'capability_catalog') return query({ data: catalog.map((r) => ({ resource_key: r.key, released_at: r.releasedAt, member_eligible: r.memberEligible, standalone_capability: null })), error: null })
    throw new Error(`unexpected table ${table}`)
  },
})

describe('APEX-MEM-015-R2 Study Pack authorization behavior', () => {
  it('authorizes historical ownership without reading membership or catalog tables', async () => {
    await expect(requireStudyPackAccess(fakeStudyPackClient({ historical: true, failMembership: true }), 'Bearer token', studyPackId)).resolves.toMatchObject({ userId: 'user-a' })
  })

  it('does not treat a historical RPC error as ownership', async () => {
    await expect(requireStudyPackAccess(fakeStudyPackClient({ historicalError: { message: 'rpc unavailable' } }), 'Bearer token', studyPackId)).rejects.toThrow('rpc unavailable')
  })

  it('requires the exact pack and exact approved published version for membership', async () => {
    await expect(requireStudyPackAccess(fakeStudyPackClient({ catalog: [eligibleStudyPack] }), 'Bearer token', studyPackId)).resolves.toMatchObject({ userId: 'user-a' })
    await expect(requireStudyPackAccess(fakeStudyPackClient({ catalog: [{ ...eligibleStudyPack, key: `study_pack:other-pack:version:${studyPackVersion}` }] }), 'Bearer token', studyPackId)).rejects.toThrow()
    await expect(requireStudyPackAccess(fakeStudyPackClient({ catalog: [{ ...eligibleStudyPack, key: `study_pack:${studyPackId}:version:v2` }] }), 'Bearer token', studyPackId)).rejects.toThrow()
  })

  it('allows only a released, member-eligible approval for the published version', async () => {
    await expect(requireStudyPackAccess(fakeStudyPackClient({ catalog: [eligibleStudyPack] }), 'Bearer token', studyPackId)).resolves.toMatchObject({ userId: 'user-a' })
    for (const approval of [
      { ...eligibleStudyPack, memberEligible: false },
      { ...eligibleStudyPack, releasedAt: null },
      { ...eligibleStudyPack, key: '' },
    ]) {
      await expect(requireStudyPackAccess(fakeStudyPackClient({ catalog: [approval] }), 'Bearer token', studyPackId)).rejects.toThrow()
    }
  })

  it('does not inherit v1 approval when v2 is published', async () => {
    const client = fakeStudyPackClient({ catalog: [eligibleStudyPack] })
    client.from = (table) => table === 'study_packs'
      ? query({ data: { id: studyPackId, published_version: 'v2' }, error: null })
      : table === 'study_pack_versions'
        ? query({ data: { version: 'v2', status: 'published' }, error: null })
        : fakeStudyPackClient({ catalog: [eligibleStudyPack] }).from(table)
    await expect(requireStudyPackAccess(client, 'Bearer token', studyPackId)).rejects.toThrow()
  })

  it('rejects missing or unreleased published content before content retrieval', async () => {
    await expect(requireStudyPackAccess(fakeStudyPackClient({ versionStatus: 'draft', catalog: [eligibleStudyPack] }), 'Bearer token', studyPackId)).rejects.toBeInstanceOf(PremiumAccessError)
  })

  it('rejects missing authorization and invalid sessions', async () => {
    await expect(requireStudyPackAccess(fakeStudyPackClient(), null, studyPackId)).rejects.toMatchObject({ status: 401 })
    const client = fakeStudyPackClient()
    client.auth.getUser = async () => ({ data: null, error: new Error('expired') })
    await expect(requireStudyPackAccess(client, 'Bearer bad', studyPackId)).rejects.toMatchObject({ status: 401 })
  })

  it('uses the verified session identity and never accepts client identity or status fields', async () => {
    const client = fakeStudyPackClient({ catalog: [eligibleStudyPack] })
    await expect(requireStudyPackAccess(client, 'Bearer token', studyPackId)).resolves.toMatchObject({ userId: 'user-a' })
    expect(premiumAccess).not.toContain('body.profile_id')
    expect(premiumAccess).not.toContain('body.status')
  })

  it('keeps web and mobile content authorization identical and before content selection', () => {
    const web = source('supabase/functions/get-study-pack-content/index.ts')
    const mobile = source('supabase/functions/mobile-library/index.ts')
    expect(web.match(/await requireStudyPackAccess/g)?.length).toBe(1)
    expect(mobile.match(/await requireStudyPackAccess/g)?.length).toBe(1)
    expect(web.indexOf('requireStudyPackAccess')).toBeLessThan(web.indexOf(".select('content, version')"))
    expect(mobile.indexOf('requireStudyPackAccess')).toBeLessThan(mobile.indexOf(".select('content, version')"))
  })
})
