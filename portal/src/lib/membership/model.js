// Pure view-model helpers. Everything here is derived from a backend
// overview; nothing in this file decides access.

export const PLAN = Object.freeze({
  name: 'Apex Advantage All-Access',
  priceCents: 1999,
  interval: 'month',
})

export const formatPrice = (cents = PLAN.priceCents) => `$${(cents / 100).toFixed(2)}`

export const formatDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : null

// States come from the server resolver (entitlements.ts MembershipState).
export const STATE_VIEW = {
  none:     { label: 'Not a member', tone: 'neutral', hasAccess: false },
  active:   { label: 'Active', tone: 'success', hasAccess: true },
  canceling:{ label: 'Ends at period end', tone: 'warning', hasAccess: true },
  grace:    { label: 'Payment past due', tone: 'warning', hasAccess: true },
  expired:  { label: 'Expired', tone: 'danger', hasAccess: false },
  revoked:  { label: 'Access removed', tone: 'danger', hasAccess: false },
}

export const viewForState = (state) => STATE_VIEW[state] ?? STATE_VIEW.none

/** Status copy, next action and which controls apply, per state. */
export function describeMembership(overview) {
  const state = overview?.membership?.state ?? 'none'
  const periodEnd = formatDate(overview?.membership?.currentPeriodEnd)
  const graceEnd = formatDate(overview?.membership?.graceUntil)
  switch (state) {
    case 'active':
      return { state, headline: 'Your membership is active.',
        detail: periodEnd ? `Renews on ${periodEnd} at ${formatPrice()}/month.` : 'Renews monthly.',
        nextAction: { kind: 'browse_library', label: 'Browse the library' },
        canCancel: true, canManageBilling: true, canSubscribe: false }
    case 'canceling':
      return { state, headline: 'Your membership will end.',
        detail: periodEnd ? `You keep member access until ${periodEnd}. It will not renew.` : 'It will not renew.',
        nextAction: { kind: 'manage_billing', label: 'Resume or manage billing' },
        canCancel: false, canManageBilling: true, canSubscribe: false }
    case 'grace':
      return { state, headline: 'We could not process your last payment.',
        detail: graceEnd ? `Member access continues until ${graceEnd}. Update your payment method to keep it.` : 'Update your payment method to keep access.',
        nextAction: { kind: 'manage_billing', label: 'Update payment method' },
        canCancel: true, canManageBilling: true, canSubscribe: false }
    case 'expired':
      return { state, headline: 'Your membership has expired.',
        detail: 'Member-only access has ended. Anything you bought separately is still yours.',
        nextAction: { kind: 'subscribe', label: `Reactivate for ${formatPrice()}/month` },
        canCancel: false, canManageBilling: true, canSubscribe: true }
    case 'revoked':
      return { state, headline: 'Member access was removed.',
        detail: 'A refund or payment dispute ended this membership. Anything you bought separately is still yours. Contact support with questions.',
        nextAction: { kind: 'contact_support', label: 'Contact support' },
        canCancel: false, canManageBilling: false, canSubscribe: false }
    default:
      return { state: 'none', headline: 'Join Apex Advantage All-Access.',
        detail: `${formatPrice()}/month. Cancel any time.`,
        nextAction: { kind: 'subscribe', label: `Join ${PLAN.name} — ${formatPrice()}/month` },
        canCancel: false, canManageBilling: false, canSubscribe: true }
  }
}

/**
 * Library catalog view. Only released resources are ever shown, so future
 * material never leaks. Each resource's `canAccess` is computed by the
 * backend resolver; the client only presents it.
 *   included  : released + member eligible
 *   separate  : released, sold on its own (not part of the membership)
 */
export function buildLibrary(catalog, now = new Date()) {
  const released = (catalog ?? []).filter((r) => r.releasedAt && Date.parse(r.releasedAt) <= now.getTime())
  const included = released.filter((r) => r.memberEligible)
  return {
    included,
    separate: released.filter((r) => !r.memberEligible),
    availableCount: included.filter((r) => r.canAccess).length,
    includedCount: included.length,
  }
}

const SAFE_HOSTS = ['checkout.stripe.com', 'billing.stripe.com']

/**
 * Backend-created session URLs only. Anything that is not https on a known
 * provider host, or a same-origin path (fixtures), is refused.
 */
export function safeRedirectTarget(url, origin = 'http://localhost') {
  if (typeof url !== 'string' || url.startsWith('//')) return null
  try {
    const parsed = new URL(url, origin)
    if (parsed.origin === origin) return parsed.pathname + parsed.search
    if (parsed.protocol === 'https:' && SAFE_HOSTS.includes(parsed.hostname)) return parsed.toString()
  } catch { /* fall through */ }
  return null
}
