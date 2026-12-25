// APEX-MEM-014: membership-only commercial model for NEW digital learning sales.
//
// Pure module (no Deno or network imports) so Edge Functions, the portal UI
// and vitest share one definition. It decides only whether a NEW standalone
// digital purchase may START. It never reads, grants or reduces access:
// legacy standalone entitlements are resolved independently by entitlements.ts.
//
// Two gates, both default off, both strict equality with 'true':
//   MEMBERSHIP_ALL_ACCESS_ENABLED          (MEM-001: membership exists at all)
//   MEMBERSHIP_ONLY_COMMERCIAL_ENABLED     (MEM-014: stop new digital sales)
// Membership-only is inert unless BOTH are on, so standalone sales are never
// closed while there is no membership to buy instead.

export type CheckoutPurposeClass =
  | 'digital_learning'     // moves to membership-only at launch
  | 'instructor_service'   // scheduled/instructor-led: explicitly NOT affected
  | 'operations_invoice'   // flight-school invoices: not affected
  | 'membership'           // retired legacy path or dedicated membership function
  | 'retired'              // already closed (410)
  | 'unknown'

// Every purpose handled by create-checkout-session, classified. Unknown
// purposes are never blocked by this module (fail open to existing behaviour).
export const CHECKOUT_PURPOSE_CLASS: Readonly<Record<string, CheckoutPurposeClass>> = Object.freeze({
  'unlock-checkride-prep': 'digital_learning',
  'signup-and-unlock-checkride-prep': 'digital_learning',
  'unlock-study-pack': 'digital_learning',
  'book-mock-oral-v2': 'instructor_service',
  'signup-and-book-mock-oral-v2': 'instructor_service',
  'book-private-instruction': 'instructor_service',
  'signup-and-book-private-instruction': 'instructor_service',
  'pay-invoice': 'operations_invoice',
  'join-membership': 'membership',
  'book-mock-oral': 'retired',
  'ground-school-registration': 'retired',
  'unlock-ground-school-pack': 'retired',
  'upgrade-ground-school-pack': 'retired',
  'signup-and-unlock-ground-school-pack': 'retired',
})

export const classifyCheckoutPurpose = (purpose: unknown): CheckoutPurposeClass =>
  typeof purpose === 'string' && Object.hasOwn(CHECKOUT_PURPOSE_CLASS, purpose)
    ? CHECKOUT_PURPOSE_CLASS[purpose]
    : 'unknown'

type Env = Record<string, string | undefined>

export const membershipOnlyCommercialEnabled = (env: Env): boolean =>
  env.MEMBERSHIP_ALL_ACCESS_ENABLED === 'true' && env.MEMBERSHIP_ONLY_COMMERCIAL_ENABLED === 'true'

export interface StandaloneDecision {
  allow: boolean
  /** Machine-readable; safe to return to the client. */
  reason: 'allowed' | 'membership_only'
  /** Where the customer should go instead; only set when blocked. */
  redirectTo?: '/membership'
}

/**
 * May a new checkout of this purpose start? Only digital learning purposes are
 * ever blocked, and only when both gates are on. Services, invoices, retired
 * and unknown purposes pass through untouched.
 */
export function decideStandalonePurchase(purpose: unknown, env: Env): StandaloneDecision {
  const blocked = membershipOnlyCommercialEnabled(env) && classifyCheckoutPurpose(purpose) === 'digital_learning'
  return blocked
    ? { allow: false, reason: 'membership_only', redirectTo: '/membership' }
    : { allow: true, reason: 'allowed' }
}

// ----------------------------------------------------------- presentation

export type ProductCta =
  | 'owned'           // legacy standalone owner: always honoured
  | 'included'        // current member and the resource is member-eligible
  | 'join_membership' // membership-only on, not entitled
  | 'standalone'      // membership-only off: existing purchase CTA unchanged

/**
 * Which call to action a digital-product surface should show. Ownership wins
 * over everything, so no legacy owner is ever asked to join or to buy again.
 * `membershipOnly` must come from the gate helpers, never from user input.
 */
export function resolveProductCta(input: {
  ownsStandalone: boolean
  memberHasAccess: boolean
  membershipOnly: boolean
}): ProductCta {
  if (input.ownsStandalone) return 'owned'
  if (input.membershipOnly && input.memberHasAccess) return 'included'
  if (input.membershipOnly) return 'join_membership'
  return 'standalone'
}
