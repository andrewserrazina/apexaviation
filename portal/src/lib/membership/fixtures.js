// Default-off, fixture-backed adapter for local review and tests.
//
// It runs the REAL resolver and lifecycle reducer from the Edge Function
// shared module, so fixture access can never disagree with server rules.
// All ids and titles are placeholders: no real subscriptions, customers,
// provider objects or instructor content.
import { resolveAccess, reduceMembershipEvent } from '../../../supabase/functions/_shared/entitlements'

export const FIXTURE_NOW = new Date('2026-12-22T12:00:00Z')
const day = (n) => new Date(FIXTURE_NOW.getTime() + n * 86_400_000).toISOString()
const SUB = 'sub_fixture_1'

// Placeholder catalog. 'future' is unreleased; 'standalone-only' is released
// but not member eligible. Neither may appear as included.
export const FIXTURE_CATALOG = [
  { key: 'checkride-prep', title: 'Checkride Prep (fixture)', description: 'Placeholder for a released, member-eligible resource.', releasedAt: day(-90), memberEligible: true, standaloneCapability: 'full_private_question_bank' },
  { key: 'library-b', title: 'Library resource B (fixture)', description: 'Placeholder for a released, member-eligible resource.', releasedAt: day(-30), memberEligible: true, standaloneCapability: null },
  { key: 'standalone-only', title: 'Sold-separately resource (fixture)', description: 'Placeholder: released, not part of the membership.', releasedAt: day(-30), memberEligible: false, standaloneCapability: null },
  { key: 'future', title: 'Unreleased resource (fixture)', description: 'Must never be shown.', releasedAt: null, memberEligible: true, standaloneCapability: null },
]

// Event sequences per scenario, reduced through the real reducer.
const sequences = {
  none: [],
  active: [['subscription_activated', -5, { periodEnd: day(25) }]],
  canceling: [['subscription_activated', -20, { periodEnd: day(10) }], ['cancellation_scheduled', -2]],
  grace: [['subscription_activated', -35, { periodEnd: day(-5) }], ['payment_failed', -4]],
  expired: [['subscription_activated', -60, { periodEnd: day(-30) }], ['subscription_ended', -30]],
  revoked: [['subscription_activated', -20, { periodEnd: day(10) }], ['payment_refunded', -1]],
}
export const FIXTURE_SCENARIOS = Object.keys(sequences)

export function reduceSequence(steps, subscriptionId = SUB) {
  let record = null
  steps.forEach(([type, offset, extra], i) => {
    record = reduceMembershipEvent(record, { id: `evt_fixture_${i}`, type, subscriptionId, occurredAt: day(offset), ...extra }).record
  })
  return record
}

export function buildOverview({ record, standalone = false, now = FIXTURE_NOW }) {
  const access = resolveAccess({
    now, isAdmin: false, checkridePrepFlag: standalone, purchaseCount: 0,
    memberships: record ? [record] : [], membershipEnabled: true, catalog: FIXTURE_CATALOG,
  })
  return {
    membership: {
      state: access.membership,
      currentPeriodEnd: record?.currentPeriodEnd ?? null,
      graceUntil: record?.graceUntil ?? null,
      cancelAtPeriodEnd: record?.cancelAtPeriodEnd ?? false,
    },
    standalone: { checkridePrep: standalone },
    catalog: FIXTURE_CATALOG.map(({ key, title, description, releasedAt, memberEligible }) => ({
      key, title, description, releasedAt, memberEligible, canAccess: access.canAccessResource(key),
    })),
    progress: access.membership === 'none' ? null : { completed: 1, total: 2 },
  }
}

/** In-memory adapter. Checkout never grants access: only events do. */
export function createFixtureAdapter({ scenario = readScenario(), standalone = readStandalone() } = {}) {
  let record = reduceSequence(sequences[scenario] ?? [])
  let eventCount = 100
  const apply = (type, extra = {}) => {
    record = reduceMembershipEvent(record, { id: `evt_fixture_${eventCount++}`, type, subscriptionId: SUB, occurredAt: FIXTURE_NOW.toISOString(), ...extra }).record
  }
  return {
    async getOverview() { return buildOverview({ record, standalone }) },
    // Same-origin return path; the redirect itself changes nothing.
    async createCheckoutSession() { return { url: '/membership/account?checkout=return' } },
    async createBillingPortalSession() { return { url: '/membership/account?portal=return' } },
    async requestCancellation() { apply('cancellation_scheduled'); return buildOverview({ record, standalone }) },
    /** Fixture-only stand-in for a verified provider webhook. */
    simulateEvent: apply,
  }
}

function readScenario() {
  const value = new URLSearchParams(globalThis.location?.search ?? '').get('fixture')
  return FIXTURE_SCENARIOS.includes(value) ? value : 'none'
}
const readStandalone = () => new URLSearchParams(globalThis.location?.search ?? '').get('standalone') === '1'
