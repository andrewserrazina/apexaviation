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
// The live adapter calls the `membership` Edge Function, which answers 404 while
// the release gate is off (the default) or it is not deployed: both show as
// "not available" here.
import { membershipFixturesEnabled } from './flag'

export class MembershipNotIntegratedError extends Error {
  constructor() {
    super('Membership billing is not available yet.')
    this.name = 'MembershipNotIntegratedError'
  }
}

async function call(action) {
  let result
  try {
    const { supabase } = await import('../supabase')
    result = await supabase.functions.invoke('membership', { body: { action } })
  } catch {
    throw new MembershipNotIntegratedError()
  }
  const { data, error } = result
  if (!error) return data
  const status = error.context?.status
  if (!status || status === 404) throw new MembershipNotIntegratedError()
  let message = 'Membership billing could not be reached. Please try again.'
  try { message = (await error.context.json()).error || message } catch { /* keep the generic message */ }
  throw new Error(message)
}

export const liveAdapter = {
  getOverview: () => call('overview'),
  createCheckoutSession: () => call('checkout'),
  createBillingPortalSession: () => call('portal'),
  requestCancellation: () => call('cancel'),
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
