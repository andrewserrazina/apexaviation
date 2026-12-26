import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveStudyPackAccess } from '../supabase/functions/_shared/premiumAccess'
import { resolveAccess } from '../supabase/functions/_shared/entitlements'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = (relative) => readFileSync(path.join(root, relative), 'utf8')
const premiumAccess = source('supabase/functions/_shared/premiumAccess.ts')
const NOW = new Date('2026-12-25T12:00:00Z')
const member = {
  subscriptionId: 'sub_mem015', status: 'active', currentPeriodEnd: '2027-01-25T12:00:00Z',
  cancelAtPeriodEnd: false, graceUntil: null, revokedAt: null, revokedReason: null, lastEventAt: null,
}
const base = { now: NOW, isAdmin: false, checkridePrepFlag: false, purchaseCount: 0, membershipEnabled: true }
const studyPackId = 'airspace-mastery'
const eligibleStudyPack = {
  key: `study_pack:${studyPackId}`,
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
      expect(resolveStudyPackAccess(access, false, studyPackId)).toBe(true)
      expect(access.has('ask_andrew')).toBe(true)
    }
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
      expect(resolveStudyPackAccess(access, false, studyPackId)).toBe(expected)
    }
  })

  it('fails closed when the membership catalog is unavailable', () => {
    const access = resolveAccess({ ...base, memberships: [member], catalog: undefined })
    expect(resolveStudyPackAccess(access, false, studyPackId)).toBe(false)
  })

  it('fails closed when an admin preview row is not released for membership', () => {
    const access = resolveAccess({
      ...base,
      isAdmin: true,
      memberships: [member],
      catalog: [{ ...eligibleStudyPack, releasedAt: null }],
    })
    expect(resolveStudyPackAccess(access, false, studyPackId)).toBe(false)
  })

  it('preserves a historical Study Pack entitlement after membership ends', () => {
    const access = resolveAccess({ ...base, memberships: [{ ...member, revokedAt: '2026-12-24T00:00:00Z', revokedReason: 'refunded' }] })
    expect(resolveStudyPackAccess(access, true, studyPackId)).toBe(true)
    expect(resolveStudyPackAccess(resolveAccess({ ...base, memberships: [] }), true, studyPackId)).toBe(true)
    expect(resolveStudyPackAccess(resolveAccess({ ...base, memberships: [], catalog: [{ ...eligibleStudyPack, memberEligible: false }] }), true, studyPackId)).toBe(true)
  })

  it('does not let a different pack or revoked historical row substitute for this pack', () => {
    const access = resolveAccess({ ...base, memberships: [member], catalog: [eligibleStudyPack] })
    expect(resolveStudyPackAccess(access, false, 'other-pack')).toBe(false)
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
