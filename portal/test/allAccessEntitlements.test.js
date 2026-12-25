// APEX-MEM-001: union access, retained standalone rights, catalog-driven
// member access, lifecycle transitions, event idempotency, refund/dispute
// isolation, release gate and platform rules.
import { describe, it, expect } from 'vitest'
import {
  resolveAccess, reduceMembershipEvent, membershipState, membershipPurchaseSurface,
  aggregateMemberships, PREP_CAPABILITIES, MEMBER_ONLY_CAPABILITIES, PAYMENT_GRACE_DAYS,
  RENEWAL_PENDING_TOLERANCE_HOURS,
} from '../supabase/functions/_shared/entitlements'

const NOW = new Date('2026-12-22T12:00:00Z')
const day = (n) => new Date(NOW.getTime() + n * 86_400_000).toISOString()
const SUB = 'sub_test_1'

const base = { now: NOW, isAdmin: false, checkridePrepFlag: false, purchaseCount: 0, membershipEnabled: true }
const member = (over = {}) => ({
  subscriptionId: SUB, status: 'active', currentPeriodEnd: day(20), cancelAtPeriodEnd: false,
  graceUntil: null, revokedAt: null, revokedReason: null, lastEventAt: day(-10), ...over,
})
const ev = (id, type, over = {}) => ({ id, type, subscriptionId: SUB, occurredAt: day(-1), ...over })

describe('union of sources', () => {
  it('gives a free account only free capabilities', () => {
    const a = resolveAccess({ ...base })
    expect(a.has('daily_dispatch')).toBe(true)
    expect(a.has('private_checkride_pack')).toBe(false)
  })

  it('gives each standalone source the prep set but not member-only capabilities', () => {
    for (const facts of [{ checkridePrepFlag: true }, { purchaseCount: 1 }]) {
      const a = resolveAccess({ ...base, ...facts })
      for (const c of PREP_CAPABILITIES) expect(a.has(c)).toBe(true)
      for (const c of MEMBER_ONLY_CAPABILITIES) expect(a.has(c)).toBe(false)
    }
  })

  it('unions membership with standalone and records every source', () => {
    const a = resolveAccess({ ...base, purchaseCount: 1, memberships: [member()] })
    expect(a.has('ask_andrew')).toBe(true)
    expect([...a.sources.get('private_checkride_pack')].sort()).toEqual(['membership', 'standalone_purchase'])
  })

  it('treats an admin grant as its own source', () => {
    const a = resolveAccess({ ...base, adminGrantedCapabilities: ['ask_andrew'] })
    expect([...a.sources.get('ask_andrew')]).toEqual(['admin'])
  })
})

describe('standalone rights survive membership ending', () => {
  const ended = {
    cancel: member({ status: 'canceled', currentPeriodEnd: day(-1) }),
    expiry: member({ currentPeriodEnd: new Date(NOW.getTime() - (RENEWAL_PENDING_TOLERANCE_HOURS + 1) * 3_600_000).toISOString() }),
    refund: member({ revokedAt: day(-1), revokedReason: 'refunded' }),
    dispute: member({ revokedAt: day(-1), revokedReason: 'disputed' }),
  }
  for (const [name, record] of Object.entries(ended)) {
    it(`keeps Checkride Prep after membership ${name}`, () => {
      const a = resolveAccess({ ...base, purchaseCount: 1, checkridePrepFlag: true, memberships: [record] })
      for (const c of PREP_CAPABILITIES) expect(a.has(c)).toBe(true)
      for (const c of MEMBER_ONLY_CAPABILITIES) expect(a.has(c)).toBe(false)
    })
  }

  it('removes everything for a membership-only user once it ends', () => {
    const a = resolveAccess({ ...base, memberships: [ended.refund] })
    expect(a.has('private_checkride_pack')).toBe(false)
  })
})

describe('catalog-driven member access', () => {
  const resource = (over = {}) => ({
    key: 'ppl-extra', releasedAt: day(-1), memberEligible: false, standaloneCapability: 'private_checkride_pack', ...over,
  })

  it('opens a newly eligible released resource for members with no per-user data', () => {
    const memberships = [member()]
    const before = resolveAccess({ ...base, memberships, catalog: [resource()] })
    expect(before.canAccessResource('ppl-extra')).toBe(false)
    const after = resolveAccess({ ...base, memberships, catalog: [resource({ memberEligible: true })] })
    expect(after.canAccessResource('ppl-extra')).toBe(true)
  })

  it('keeps unreleased and unknown resources closed, except admin preview', () => {
    const catalog = [resource({ memberEligible: true, releasedAt: null })]
    const m = resolveAccess({ ...base, memberships: [member()], catalog })
    expect(m.canAccessResource('ppl-extra')).toBe(false)
    expect(m.canAccessResource('missing')).toBe(false)
    expect(resolveAccess({ ...base, isAdmin: true, catalog }).canAccessResource('ppl-extra')).toBe(true)
    const future = [resource({ memberEligible: true, releasedAt: day(2) })]
    expect(resolveAccess({ ...base, memberships: [member()], catalog: future }).canAccessResource('ppl-extra')).toBe(false)
  })

  it('does not let a non-eligible resource open for a member without a purchase', () => {
    const a = resolveAccess({ ...base, memberships: [member()], catalog: [resource()] })
    expect(a.canAccessResource('ppl-extra')).toBe(false)
  })

  it('keeps a purchased resource after membership lapses', () => {
    const a = resolveAccess({
      ...base, purchaseCount: 1, memberships: [member({ status: 'canceled' })],
      catalog: [resource({ memberEligible: true })],
    })
    expect(a.canAccessResource('ppl-extra')).toBe(true)
  })
})

describe('unauthorized and gated access', () => {
  it('ignores membership entirely while the release gate is off', () => {
    const a = resolveAccess({ ...base, membershipEnabled: false, memberships: [member()] })
    expect(a.has('private_checkride_pack')).toBe(false)
    expect(a.membership).toBe('none')
  })

  it('does not grant access from an incomplete (unpaid) subscription', () => {
    const a = resolveAccess({ ...base, memberships: [member({ status: 'incomplete' })] })
    expect(a.has('ask_andrew')).toBe(false)
  })

  it('does not let a refunded old subscription hide a newer active one', () => {
    const old = member({ subscriptionId: 'sub_old', revokedAt: day(-5), revokedReason: 'refunded' })
    const a = resolveAccess({ ...base, memberships: [old, member()] })
    expect(a.has('ask_andrew')).toBe(true)
  })
})

describe('membership lifecycle', () => {
  const run = (events, start = null) => {
    let record = start
    const seen = new Set()
    for (const e of events) {
      const r = reduceMembershipEvent(record, e, seen)
      if (r.outcome === 'applied') seen.add(e.id)
      record = r.record
    }
    return record
  }
  const activated = ev('e1', 'subscription_activated', { occurredAt: day(-20), periodEnd: day(10) })

  it('activation grants access', () => {
    expect(membershipState(run([activated]), NOW)).toBe('active')
  })

  it('renewal extends the paid period', () => {
    const r = run([activated, ev('e2', 'subscription_renewed', { occurredAt: day(-1), periodEnd: day(40) })])
    expect(r.currentPeriodEnd).toBe(day(40))
  })

  it('cancellation at period end keeps access until paid-through, then expires', () => {
    const r = run([activated, ev('e2', 'cancellation_scheduled', { occurredAt: day(-2) })])
    expect(membershipState(r, NOW)).toBe('canceling')
    expect(membershipState(r, new Date(day(11)))).toBe('expired')
    expect(membershipState(run([activated, ev('e2', 'cancellation_scheduled'), ev('e3', 'cancellation_reverted', { occurredAt: day(0) })]), NOW)).toBe('active')
  })

  it('failed payment gives a bounded grace window, recovery restores', () => {
    const failed = run([activated, ev('e2', 'payment_failed', { occurredAt: day(-1) })])
    expect(membershipState(failed, NOW)).toBe('grace')
    expect(membershipState(failed, new Date(day(11 + PAYMENT_GRACE_DAYS)))).toBe('expired')
    const recovered = run([activated, ev('e2', 'payment_failed', { occurredAt: day(-2) }),
      ev('e3', 'payment_recovered', { occurredAt: day(-1), periodEnd: day(30) })])
    expect(membershipState(recovered, NOW)).toBe('active')
    expect(recovered.graceUntil).toBeNull()
  })

  it('keeps an active non-canceling member open during the bounded renewal delay', () => {
    const periodEnd = new Date(day(-1))
    const delayed = member({ currentPeriodEnd: periodEnd.toISOString() })
    expect(membershipState(delayed, new Date(periodEnd.getTime() + 23 * 3_600_000))).toBe('active')
    expect(membershipState(delayed, new Date(periodEnd.getTime() + (RENEWAL_PENDING_TOLERANCE_HOURS + 1) * 3_600_000))).toBe('expired')
  })

  it('does not apply renewal tolerance to a cancellation', () => {
    const periodEnd = new Date(day(-1))
    expect(membershipState(member({ currentPeriodEnd: periodEnd.toISOString(), cancelAtPeriodEnd: true }), new Date(periodEnd.getTime() + 3_600_000))).toBe('expired')
  })

  it('accepts an isolated bounded tolerance without changing strict protections', () => {
    const periodEnd = new Date(day(-1))
    const delayed = member({ currentPeriodEnd: periodEnd.toISOString() })
    expect(membershipState(delayed, new Date(periodEnd.getTime() + 3 * 3_600_000), 4)).toBe('active')
    expect(membershipState(delayed, new Date(periodEnd.getTime() + 5 * 3_600_000), 4)).toBe('expired')
    expect(membershipState({ ...delayed, cancelAtPeriodEnd: true }, new Date(periodEnd.getTime() + 3_600_000), 4)).toBe('expired')
    expect(membershipState({ ...delayed, status: 'past_due', graceUntil: new Date(periodEnd.getTime() + 7 * 86_400_000).toISOString() }, new Date(periodEnd.getTime() + 3 * 3_600_000), 4)).toBe('grace')
  })

  it('resolveAccess applies the configured tolerance only to active membership', () => {
    const periodEnd = new Date(day(-1))
    const facts = { ...base, now: new Date(periodEnd.getTime() + 3 * 3_600_000), memberships: [member({ currentPeriodEnd: periodEnd.toISOString() })], renewalPendingToleranceHours: 4 }
    expect(resolveAccess(facts).membership).toBe('active')
    expect(resolveAccess({ ...facts, renewalPendingToleranceHours: 2 }).membership).toBe('expired')
  })

  it('subscription end removes access', () => {
    expect(membershipState(run([activated, ev('e2', 'subscription_ended')]), NOW)).toBe('expired')
  })


  it('refund revokes and is not restored by a dispute win', () => {
    const r = run([activated, ev('e2', 'payment_refunded'), ev('e3', 'dispute_won', { occurredAt: day(0) })])
    expect(membershipState(r, NOW)).toBe('revoked')
  })

  it('dispute revokes and a win restores', () => {
    const lost = run([activated, ev('e2', 'dispute_opened')])
    expect(membershipState(lost, NOW)).toBe('revoked')
    const won = run([activated, ev('e2', 'dispute_opened'), ev('e3', 'dispute_won', { occurredAt: day(0) })])
    expect(membershipState(won, NOW)).toBe('active')
  })
})

describe('event idempotency, ordering and isolation', () => {
  const start = reduceMembershipEvent(null, ev('e1', 'subscription_activated', { occurredAt: day(-20), periodEnd: day(10) })).record

  it('treats a redelivered event as a no-op', () => {
    const e = ev('e2', 'payment_failed')
    const first = reduceMembershipEvent(start, e)
    const again = reduceMembershipEvent(first.record, e, new Set(['e2']))
    expect(again.outcome).toBe('duplicate')
    expect(again.record).toEqual(first.record)
  })

  it('ignores events older than the last applied one', () => {
    const renewed = reduceMembershipEvent(start, ev('e3', 'subscription_renewed', { occurredAt: day(-1), periodEnd: day(40) })).record
    const late = reduceMembershipEvent(renewed, ev('e2', 'payment_failed', { occurredAt: day(-5) }))
    expect(late.outcome).toBe('stale')
    expect(late.record).toEqual(renewed)
  })

  it('ignores lifecycle events for another subscription or for a standalone charge', () => {
    expect(reduceMembershipEvent(start, ev('e2', 'payment_refunded', { subscriptionId: 'sub_other' })).outcome).toBe('ignored')
    expect(reduceMembershipEvent(start, ev('e3', 'payment_refunded', { subscriptionId: null })).outcome).toBe('ignored')
  })

  it('ignores events for a membership that was never activated', () => {
    expect(reduceMembershipEvent(null, ev('e1', 'payment_refunded')).outcome).toBe('ignored')
  })

  it('refunding a membership charge cannot change standalone access', () => {
    const refunded = reduceMembershipEvent(start, ev('e2', 'payment_refunded')).record
    const a = resolveAccess({ ...base, purchaseCount: 1, memberships: [refunded] })
    for (const c of PREP_CAPABILITIES) expect(a.has(c)).toBe(true)
  })
})

describe('platform rules and reporting', () => {
  it('keeps every purchase surface closed while the gate is off', () => {
    for (const p of ['web', 'ios', 'android']) expect(membershipPurchaseSurface(p, false).available).toBe(false)
  })

  it('never offers membership purchase on iOS, even with the gate on', () => {
    expect(membershipPurchaseSurface('ios', true)).toEqual({ available: false, reason: 'ios_compliance_pending' })
    expect(membershipPurchaseSurface('web', true).available).toBe(true)
  })

  it('reports aggregate counts only, with no identifiers', () => {
    const report = aggregateMemberships([member(), member({ subscriptionId: 'sub_2', status: 'canceled' })], NOW)
    expect(report).toEqual({ total: 2, byState: { none: 0, active: 1, canceling: 0, grace: 0, expired: 1, revoked: 0 } })
    expect(JSON.stringify(report)).not.toMatch(/sub_/)
  })
})
