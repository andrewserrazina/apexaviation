import { describe, it, expect } from 'vitest'
import { membershipUiEnabled, membershipFixturesEnabled } from './flag'
import { buildLibrary, describeMembership, safeRedirectTarget, formatPrice } from './model'
import { buildOverview, reduceSequence, FIXTURE_CATALOG, FIXTURE_NOW } from './fixtures'
import { reduceMembershipEvent } from '../../../supabase/functions/_shared/entitlements'

const day = (n) => new Date(FIXTURE_NOW.getTime() + n * 86_400_000).toISOString()
const SUB = 'sub_fixture_1'
const overviewOf = (steps, standalone = false) => buildOverview({ record: reduceSequence(steps), standalone })
const access = (o, key) => o.catalog.find((r) => r.key === key).canAccess

describe('release gate', () => {
  it('is off unless exactly "true"', () => {
    for (const v of [undefined, '', 'TRUE', '1', 'yes', true]) expect(membershipUiEnabled({ VITE_MEMBERSHIP_ALL_ACCESS_ENABLED: v })).toBe(false)
    expect(membershipUiEnabled({ VITE_MEMBERSHIP_ALL_ACCESS_ENABLED: 'true' })).toBe(true)
  })
  it('never enables fixtures in production or without the flag', () => {
    const on = { VITE_MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', VITE_MEMBERSHIP_ADAPTER: 'fixture' }
    expect(membershipFixturesEnabled({ ...on, PROD: true })).toBe(false)
    expect(membershipFixturesEnabled({ VITE_MEMBERSHIP_ADAPTER: 'fixture' })).toBe(false)
    expect(membershipFixturesEnabled({ ...on, PROD: false })).toBe(true)
  })
})

describe('lifecycle fixtures (real reducer + resolver)', () => {
  const act = ['subscription_activated', -5, { periodEnd: day(25) }]
  it('activation grants member access to released eligible resources', () => {
    const o = overviewOf([act])
    expect(o.membership.state).toBe('active')
    expect(access(o, 'checkride-prep')).toBe(true)
  })
  it('renewal extends the paid-through date', () => {
    const o = overviewOf([act, ['subscription_renewed', -1, { periodEnd: day(55) }]])
    expect(o.membership.currentPeriodEnd).toBe(day(55))
  })
  it('failure enters bounded grace, recovery returns to active', () => {
    const failed = overviewOf([['subscription_activated', -35, { periodEnd: day(-5) }], ['payment_failed', -4]])
    expect(failed.membership.state).toBe('grace')
    expect(access(failed, 'checkride-prep')).toBe(true)
    const recovered = overviewOf([['subscription_activated', -35, { periodEnd: day(-5) }], ['payment_failed', -4], ['payment_recovered', -3, { periodEnd: day(27) }]])
    expect(recovered.membership.state).toBe('active')
  })
  it('grace lapses to expired after the window', () => {
    const o = overviewOf([['subscription_activated', -60, { periodEnd: day(-40) }], ['payment_failed', -39]])
    expect(o.membership.state).toBe('expired')
    expect(access(o, 'checkride-prep')).toBe(false)
  })
  it('cancel at period end keeps paid-through access, then expires', () => {
    const o = overviewOf([['subscription_activated', -20, { periodEnd: day(10) }], ['cancellation_scheduled', -2]])
    expect(o.membership.state).toBe('canceling')
    expect(access(o, 'checkride-prep')).toBe(true)
    const ended = overviewOf([['subscription_activated', -50, { periodEnd: day(-20) }], ['cancellation_scheduled', -30], ['subscription_ended', -20]])
    expect(ended.membership.state).toBe('expired')
  })
  it('reactivation after expiry restores access', () => {
    const o = overviewOf([['subscription_activated', -60, { periodEnd: day(-30) }], ['subscription_ended', -30], ['subscription_activated', -1, { periodEnd: day(29) }]])
    expect(o.membership.state).toBe('active')
  })
  it('refund revokes and a dispute win does not undo it', () => {
    const o = overviewOf([act, ['payment_refunded', -2], ['dispute_won', -1]])
    expect(o.membership.state).toBe('revoked')
    expect(access(o, 'checkride-prep')).toBe(false)
  })
  it('dispute revokes and a win restores', () => {
    expect(overviewOf([act, ['dispute_opened', -2]]).membership.state).toBe('revoked')
    expect(overviewOf([act, ['dispute_opened', -2], ['dispute_won', -1]]).membership.state).toBe('active')
  })
  it('duplicate and out-of-order events do not change state', () => {
    const record = reduceSequence([act])
    const event = { id: 'evt_x', type: 'payment_refunded', subscriptionId: SUB, occurredAt: day(-1) }
    const first = reduceMembershipEvent(record, event).record
    expect(reduceMembershipEvent(first, event, new Set(['evt_x'])).outcome).toBe('duplicate')
    expect(reduceMembershipEvent(record, { ...event, id: 'evt_old', type: 'subscription_ended', occurredAt: day(-30) }).outcome).toBe('stale')
  })
  it('keeps standalone ownership through every non-active state', () => {
    for (const steps of [[], [['subscription_activated', -60, { periodEnd: day(-30) }], ['subscription_ended', -30]], [act, ['payment_refunded', -1]]]) {
      expect(access(overviewOf(steps, true), 'checkride-prep')).toBe(true)
    }
    expect(access(overviewOf([], false), 'checkride-prep')).toBe(false)
  })
})

describe('library view', () => {
  const o = overviewOf([['subscription_activated', -5, { periodEnd: day(25) }]])
  it('never lists unreleased resources', () => {
    const lib = buildLibrary(o.catalog, FIXTURE_NOW)
    const keys = [...lib.included, ...lib.separate].map((r) => r.key)
    expect(keys).not.toContain('future')
    expect(lib.included.concat(lib.separate).map((r) => r.description).join(' ')).not.toContain('Must never be shown.')
  })
  it('includes only released + member-eligible; sold-separately stays out', () => {
    const lib = buildLibrary(o.catalog, FIXTURE_NOW)
    expect(lib.included.map((r) => r.key).sort()).toEqual(['checkride-prep'])
    expect(lib.separate.map((r) => r.key)).toEqual(['standalone-only'])
    expect(access(o, 'standalone-only')).toBe(false)
  })
  it('catalog fixtures keep the future entry unreleased', () => {
    expect(FIXTURE_CATALOG.find((r) => r.key === 'future').releasedAt).toBeNull()
  })
})

describe('copy and redirects', () => {
  it('presents only the monthly price', () => {
    expect(formatPrice()).toBe('$19.99')
    const all = ['none', 'active', 'canceling', 'grace', 'expired', 'revoked']
      .map((state) => JSON.stringify(describeMembership({ membership: { state, currentPeriodEnd: day(5), graceUntil: day(3) } }))).join(' ')
    expect(all).not.toMatch(/annual|year|trial|tier|free month/i)
  })
  it('only follows provider hosts or same-origin paths', () => {
    expect(safeRedirectTarget('https://checkout.stripe.com/c/pay/x', 'https://app.test')).toMatch(/^https:\/\/checkout\.stripe\.com/)
    expect(safeRedirectTarget('/membership/account?checkout=return', 'https://app.test')).toBe('/membership/account?checkout=return')
    for (const bad of ['https://evil.example/x', 'http://checkout.stripe.com/x', 'javascript:alert(1)', '//evil.example/x', undefined]) {
      expect(safeRedirectTarget(bad, 'https://app.test')).toBeNull()
    }
  })
})
