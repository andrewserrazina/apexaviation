import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  resolveAccess,
  membershipState,
  PREP_CAPABILITIES,
  MEMBER_ONLY_CAPABILITIES,
} from '../supabase/functions/_shared/entitlements'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8')
const NOW = new Date('2026-12-24T12:00:00Z')
const active = {
  subscriptionId: 'sub_contract',
  status: 'active',
  currentPeriodEnd: '2027-01-24T12:00:00Z',
  cancelAtPeriodEnd: false,
  graceUntil: null,
  revokedAt: null,
  revokedReason: null,
  lastEventAt: '2026-12-23T12:00:00Z',
}

const base = { now: NOW, isAdmin: false, checkridePrepFlag: false, purchaseCount: 0, membershipEnabled: true }

describe('finalized ACS access contract', () => {
  it('unions membership with standalone access without changing source ownership', () => {
    const access = resolveAccess({ ...base, purchaseCount: 1, memberships: [active] })
    for (const capability of PREP_CAPABILITIES) expect(access.has(capability)).toBe(true)
    for (const capability of MEMBER_ONLY_CAPABILITIES) expect(access.has(capability)).toBe(true)
    expect([...access.sources.get('private_checkride_pack')].sort()).toEqual(['membership', 'standalone_purchase'])
  })

  it('retains standalone access after membership revocation', () => {
    const access = resolveAccess({
      ...base,
      checkridePrepFlag: true,
      memberships: [{ ...active, revokedAt: '2026-12-23T12:00:00Z', revokedReason: 'refunded' }],
    })
    for (const capability of PREP_CAPABILITIES) expect(access.has(capability)).toBe(true)
    expect(access.has('ask_andrew')).toBe(false)
  })

  it('keeps cancellation strict while allowing only bounded renewal tolerance', () => {
    const periodEnd = new Date('2026-12-24T00:00:00Z')
    expect(membershipState({ ...active, currentPeriodEnd: periodEnd.toISOString() }, NOW)).toBe('active')
    expect(membershipState({ ...active, currentPeriodEnd: periodEnd.toISOString(), cancelAtPeriodEnd: true }, NOW)).toBe('expired')
  })

  it('exposes the server-authoritative and fail-closed interfaces', () => {
    const endpoint = read('portal/supabase/functions/get-portal-access/index.ts')
    const client = read('site/portal-stable.js')
    const contract = read('docs/checkride-prep/ACS_ACCESS_CONTRACT.md')
    expect(endpoint).toContain("auth.getUser(token)")
    expect(endpoint).toContain("membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED'))")
    expect(endpoint).toContain("throw new HttpError(404, 'not_found'")
    expect(client).toContain("functions.invoke('get-portal-access'")
    expect(client).toContain('serverAccessKnown')
    expect(contract).toContain('draft')
    expect(contract).toContain('Standalone purchase access remains valid')
  })
})
