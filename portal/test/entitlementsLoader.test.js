// APEX-MEM-001: the server loader and premiumAccess wiring. Uses a fake
// client; proves the gate-off path reads nothing membership-related.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { loadResolvedAccess, membershipEnabledFromEnv } from '../supabase/functions/_shared/entitlementsLoader'

const NOW = new Date('2026-12-22T12:00:00Z')

function fakeClient(tables, calls = []) {
  return {
    from(table) {
      calls.push(table)
      const result = () => tables[table] ?? { data: [], error: null }
      const chain = {
        select: () => chain, eq: () => chain, limit: () => chain,
        maybeSingle: () => Promise.resolve({ data: tables[table]?.data ?? null, error: null }),
        then: (res, rej) => Promise.resolve(result()).then(res, rej),
      }
      return chain
    },
  }
}

const activeSub = {
  stripe_subscription_id: 'sub_1', status: 'active', current_period_end: '2027-01-10T00:00:00Z',
  cancel_at_period_end: false, grace_until: null, revoked_at: null, revoked_reason: null, last_event_at: null,
}

describe('membershipEnabledFromEnv', () => {
  it('is off unless explicitly "true"', () => {
    for (const v of [undefined, null, '', 'false', '1', 'TRUE']) expect(membershipEnabledFromEnv(v)).toBe(false)
    expect(membershipEnabledFromEnv('true')).toBe(true)
  })
})

describe('loadResolvedAccess', () => {
  it('reads only profiles and purchases while the gate is off', async () => {
    const calls = []
    const client = fakeClient({
      profiles: { data: { role: 'student', checkride_prep_unlocked: false } },
      portal_access_purchases: { data: [] },
      member_subscriptions: { data: [activeSub] },
    }, calls)
    const access = await loadResolvedAccess(client, 'u1', { membershipEnabled: false, now: NOW })
    expect(access.has('private_checkride_pack')).toBe(false)
    expect(calls.sort()).toEqual(['capability_catalog', 'portal_access_purchases', 'profiles', 'systems_lab_grants'])
  })

  it('grants an active member when the gate is on', async () => {
    const client = fakeClient({
      profiles: { data: { role: 'student', checkride_prep_unlocked: false } },
      portal_access_purchases: { data: [] },
      member_subscriptions: { data: [activeSub] },
      capability_catalog: { data: [{ resource_key: 'r1', released_at: '2026-01-01T00:00:00Z', member_eligible: true, standalone_capability: null }] },
    })
    const access = await loadResolvedAccess(client, 'u1', { membershipEnabled: true, now: NOW })
    expect(access.has('ask_andrew')).toBe(true)
    expect(access.canAccessResource('r1')).toBe(true)
  })

  it('keeps a standalone purchase when membership reads fail (fail closed for membership only)', async () => {
    const client = fakeClient({
      profiles: { data: { role: 'student', checkride_prep_unlocked: false } },
      portal_access_purchases: { data: [{ id: 'p1' }] },
      member_subscriptions: { data: null, error: { message: 'boom' } },
      capability_catalog: { data: null, error: { message: 'boom' } },
    })
    const access = await loadResolvedAccess(client, 'u1', { membershipEnabled: true, now: NOW })
    expect(access.has('private_checkride_pack')).toBe(true)
    expect(access.has('ask_andrew')).toBe(false)
  })

  it('loads explicit Systems Lab grants even when the membership release gate is off', async () => {
    const client = fakeClient({
      profiles: { data: { role: 'student', checkride_prep_unlocked: false } },
      portal_access_purchases: { data: [] },
      systems_lab_grants: { data: [{ profile_id: 'u1', revoked_at: null }] },
      capability_catalog: { data: [{ resource_key: 'systems_lab', released_at: '2026-01-01T00:00:00Z', member_eligible: true, standalone_capability: null }] },
    })
    const access = await loadResolvedAccess(client, 'u1', { membershipEnabled: false, now: NOW })
    expect(access.canAccessResource('systems_lab')).toBe(true)
  })

  it('denies a user with no records', async () => {
    const access = await loadResolvedAccess(fakeClient({ profiles: { data: null }, portal_access_purchases: { data: [] } }),
      'u1', { membershipEnabled: true, now: NOW })
    expect(access.has('private_checkride_pack')).toBe(false)
  })
})

describe('premiumAccess wiring', () => {
  const src = readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../supabase/functions/_shared/premiumAccess.ts'), 'utf8')
  it('reads the release gate from the server environment and never from the request', () => {
    expect(src).toContain("Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')")
    expect(src).toContain('loadResolvedAccess')
  })
  it('does not widen the check to admin role', () => {
    expect(src).toContain("source !== 'admin'")
  })
})
