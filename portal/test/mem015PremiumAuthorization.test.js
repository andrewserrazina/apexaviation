import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resolveStudyPackAccess } from '../supabase/functions/_shared/premiumAccess'
import { resolveAccess } from '../supabase/functions/_shared/entitlements'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = (relative) => readFileSync(path.join(root, relative), 'utf8')
const NOW = new Date('2026-12-25T12:00:00Z')
const member = {
  subscriptionId: 'sub_mem015', status: 'active', currentPeriodEnd: '2027-01-25T12:00:00Z',
  cancelAtPeriodEnd: false, graceUntil: null, revokedAt: null, revokedReason: null, lastEventAt: null,
}
const base = { now: NOW, isAdmin: false, checkridePrepFlag: false, purchaseCount: 0, membershipEnabled: true }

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
      const access = resolveAccess({ ...base, memberships: [record] })
      expect(resolveStudyPackAccess(access, false)).toBe(true)
      expect(access.has('ask_andrew')).toBe(true)
    }
  })

  it('preserves a historical Study Pack entitlement after membership ends', () => {
    const access = resolveAccess({ ...base, memberships: [{ ...member, revokedAt: '2026-12-24T00:00:00Z', revokedReason: 'refunded' }] })
    expect(resolveStudyPackAccess(access, true)).toBe(true)
  })

  it('never treats admin role or a different account as a membership grant', () => {
    const admin = resolveAccess({ ...base, isAdmin: true, memberships: [] })
    expect(resolveStudyPackAccess(admin, false)).toBe(false)
    expect(admin.has('ask_andrew')).toBe(true) // admin preview is explicit, not a member grant
    expect(resolveStudyPackAccess(resolveAccess({ ...base, memberships: [] }), false)).toBe(false)
  })

  it('routes Ask Andrew through the central resolver, not a second capability RPC', () => {
    const premiumAccess = source('supabase/functions/_shared/premiumAccess.ts')
    expect(premiumAccess).toContain('loadResolvedAccess')
    expect(premiumAccess).not.toContain("supabase.rpc('get_member_capabilities'")
    expect(source('supabase/functions/ai-cfi-chat/index.ts')).toContain("requireCapability(")
  })

  it('routes both Study Pack content entry points through shared authorization', () => {
    expect(source('supabase/functions/get-study-pack-content/index.ts')).toContain("requireStudyPackAccess(")
    expect(source('supabase/functions/get-study-pack-content/index.ts')).toContain('instanceof PremiumAccessError')
    expect(source('supabase/functions/mobile-library/index.ts')).toContain("requireStudyPackAccess(")
    expect(source('supabase/functions/mobile-library/index.ts')).toContain('instanceof PremiumAccessError')
  })

  it('keeps unreleased ACS draft/admin-preview behavior explicit and non-public', () => {
    const resolver = source('supabase/functions/_shared/entitlements.ts')
    expect(resolver).toContain('if (!released) return facts.isAdmin')
    expect(resolver).toContain("'admin'")
    expect(resolver).toContain('unknown resources are closed')
  })
})
