import { describe, it, expect } from 'vitest'
import { resolveAccess, SYSTEMS_LAB_RESOURCE_KEY } from '../supabase/functions/_shared/entitlements'

const now = new Date('2026-12-28T12:00:00Z')
const member = { subscriptionId: 'sub-systems', status: 'active', currentPeriodEnd: '2027-01-28T12:00:00Z', cancelAtPeriodEnd: false, graceUntil: null, revokedAt: null, revokedReason: null, lastEventAt: '2026-12-27T12:00:00Z' }
const catalog = [{ key: SYSTEMS_LAB_RESOURCE_KEY, releasedAt: '2026-12-01T00:00:00Z', memberEligible: true, standaloneCapability: null }]
const facts = { now, isAdmin: false, checkridePrepFlag: false, purchaseCount: 0, membershipEnabled: true, catalog }

describe('Systems Lab entitlement contract', () => {
  it('uses a stable server catalog key', () => {
    expect(SYSTEMS_LAB_RESOURCE_KEY).toBe('systems_lab')
  })

  it('denies anonymous and free accounts', () => {
    expect(resolveAccess({ ...facts, memberships: [] }).canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)).toBe(false)
  })

  it.each([
    ['active', member],
    ['canceling', { ...member, cancelAtPeriodEnd: true }],
    ['grace', { ...member, status: 'past_due', graceUntil: '2026-12-30T12:00:00Z' }],
  ])('allows %s All-Access membership', (_name, record) => {
    expect(resolveAccess({ ...facts, memberships: [record] }).canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)).toBe(true)
  })

  it.each([
    ['expired', { ...member, status: 'canceled', currentPeriodEnd: '2026-12-27T12:00:00Z' }],
    ['revoked', { ...member, revokedAt: '2026-12-27T12:00:00Z', revokedReason: 'refunded' }],
  ])('denies %s membership', (_name, record) => {
    expect(resolveAccess({ ...facts, memberships: [record] }).canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)).toBe(false)
  })

  it('preserves an explicit historical Systems Lab grant after membership ends', () => {
    expect(resolveAccess({ ...facts, systemsLabGrant: true, memberships: [{ ...member, status: 'canceled' }] }).canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)).toBe(true)
  })

  it('lets admins preview without commercial membership', () => {
    expect(resolveAccess({ ...facts, isAdmin: true }).canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)).toBe(true)
  })

  it('keeps explicit grants and admin preview independent when membership is disabled', () => {
    expect(resolveAccess({ ...facts, membershipEnabled: false, systemsLabGrant: true, memberships: [member] })
      .canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)).toBe(true)
    expect(resolveAccess({ ...facts, membershipEnabled: false, isAdmin: true, memberships: [member] })
      .canAccessResource(SYSTEMS_LAB_RESOURCE_KEY)).toBe(true)
  })
})
