// APEX-MEM-014 commercial policy. This is presentation/checkout routing only;
// entitlement resolution remains authoritative and independent.
export const CHECKOUT_PURPOSE_CLASS = Object.freeze({
  'unlock-checkride-prep': 'digital_learning',
  'signup-and-unlock-checkride-prep': 'digital_learning',
  'unlock-study-pack': 'digital_learning',
  'mobile-checkride-prep': 'digital_learning',
  'unlock-ground-school-pack': 'retired',
  'upgrade-ground-school-pack': 'retired',
  'signup-and-unlock-ground-school-pack': 'retired',
  'book-mock-oral': 'retired',
  'ground-school-registration': 'retired',
  'book-mock-oral-v2': 'instructor_service',
  'signup-and-book-mock-oral-v2': 'instructor_service',
  'book-private-instruction': 'instructor_service',
  'signup-and-book-private-instruction': 'instructor_service',
  'pay-invoice': 'operations_invoice',
  'join-membership': 'membership',
})

export const classifyCheckoutPurpose = (purpose) =>
  typeof purpose === 'string' && Object.prototype.hasOwnProperty.call(CHECKOUT_PURPOSE_CLASS, purpose)
    ? CHECKOUT_PURPOSE_CLASS[purpose]
    : 'unknown'

export const membershipOnlyCommercialEnabled = (env = {}) =>
  env.MEMBERSHIP_ALL_ACCESS_ENABLED === 'true' && env.MEMBERSHIP_ONLY_COMMERCIAL_ENABLED === 'true'

export const MEMBERSHIP_ONLY_REDIRECT = Object.freeze({
  status: 409,
  code: 'membership_only',
  message: 'This digital learning purchase is now offered through Apex Advantage All-Access.',
  redirect_to: '/membership',
})

export function decideStandalonePurchase(purpose, env = {}) {
  const commercialClass = classifyCheckoutPurpose(purpose)
  if (membershipOnlyCommercialEnabled(env) && commercialClass === 'digital_learning') {
    return { allow: false, reason: 'membership_only', redirectTo: '/membership' }
  }
  return { allow: true }
}

export function resolveProductCta({ ownsStandalone, memberHasAccess, membershipOnly }) {
  if (ownsStandalone) return 'owned'
  if (membershipOnly && memberHasAccess) return 'included'
  if (membershipOnly) return 'join_membership'
  return 'standalone'
}
