// Narrow membership API contract. The UI only ever talks to an adapter.
//
//   getOverview()                -> Overview     (trusted resolver state)
//   createCheckoutSession()      -> { url }      (backend-created session)
//   createBillingPortalSession() -> { url }
//   requestCancellation()        -> Overview     (cancel at period end)
//
// Overview = {
//   membership: { state, currentPeriodEnd, graceUntil, cancelAtPeriodEnd },
//   standalone: { checkridePrep: boolean },
//   catalog: [{ key, title, description, releasedAt, memberEligible, canAccess }],
//   progress: { completed, total } | null,
// }
//
// TODO(APEX-MEM-001 deferred): the live adapter needs a server endpoint that
// (a) runs loadAccessFacts + resolveAccess, (b) creates Stripe Checkout and
// Billing Portal sessions, (c) sets cancel_at_period_end. None exists yet and
// no Stripe test account is authorised, so the live adapter reports
// "not integrated" instead of inventing an endpoint.
import { membershipFixturesEnabled } from './flag'

export class MembershipNotIntegratedError extends Error {
  constructor() {
    super('Membership billing is not available yet.')
    this.name = 'MembershipNotIntegratedError'
  }
}

export const liveAdapter = {
  async getOverview() { throw new MembershipNotIntegratedError() },
  async createCheckoutSession() { throw new MembershipNotIntegratedError() },
  async createBillingPortalSession() { throw new MembershipNotIntegratedError() },
  async requestCancellation() { throw new MembershipNotIntegratedError() },
}

let override = null
/** Test seam. */
export const setMembershipAdapter = (adapter) => { override = adapter }

export async function getMembershipAdapter() {
  if (override) return override
  if (membershipFixturesEnabled()) {
    // Dynamic import keeps fixtures out of the main bundle path.
    return (await import('./fixtures')).createFixtureAdapter()
  }
  return liveAdapter
}
