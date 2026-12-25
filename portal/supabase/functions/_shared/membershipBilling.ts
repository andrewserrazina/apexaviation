// APEX-MEM-007: environment-aware Stripe billing for All-Access, feeding the lifecycle
// reducer in entitlements.ts. No Deno or network imports: the Stripe client and
// the store are passed in, so tests drive it with fakes and real SQL.
//
// Rules:
// - Test keys/events remain compatible. Live keys/events require the explicit
//   live authorization flag and the approved account/product/price tuple.
// - From a webhook only object ids are trusted. Subscriptions, invoices and
//   charges are re-read from Stripe with the pinned API version.
// - Nothing here writes standalone purchase tables or flags.

import {
  membershipState, reduceMembershipEvent,
  type MembershipEventType, type MembershipRecord,
} from './entitlements.ts'

export const PURPOSE = 'apex_all_access'
export const PRICE = { amount: 1999, currency: 'usd', interval: 'month' } as const
export const CHECKOUT_RESERVATION_TTL_MS = 30 * 60_000

// The small part of the stripe@14 SDK used here.
// deno-lint-ignore no-explicit-any
export type StripeLike = any
// deno-lint-ignore no-explicit-any
type Obj = any

export interface SubscriptionRow {
  profile_id: string
  stripe_subscription_id: string
  stripe_customer_id: string | null
  status: MembershipRecord['status']
  current_period_end: string | null
  cancel_at_period_end: boolean
  grace_until: string | null
  revoked_at: string | null
  revoked_reason: MembershipRecord['revokedReason']
  last_event_at: string | null
}

export interface RecordArgs {
  eventId: string
  eventType: MembershipEventType
  subscriptionId: string
  occurredAt: string
  next: MembershipRecord
}

export interface BillingStore {
  isAdmin(profileId: string): Promise<boolean>
  listSubscriptions(profileId: string): Promise<SubscriptionRow[]>
  getSubscription(subscriptionId: string): Promise<SubscriptionRow | null>
  /** Inserts an 'incomplete' row if none exists. Never overwrites. */
  ensureSubscription(row: { profileId: string; subscriptionId: string; customerId: string; priceId: string | null }): Promise<void>
  /** record_membership_event(): idempotent and ordered. */
  record(args: RecordArgs): Promise<'applied' | 'duplicate' | 'stale' | 'ignored'>
  listOpenSubscriptions(): Promise<SubscriptionRow[]>
  reserveCheckout(args: { profileId: string; reservationKey: string; now: Date; expiresAt: Date }): Promise<{ status: string; reservationKey: string; stripeSessionId: string | null; checkoutUrl: string | null; acquired: boolean; replacedSessionId: string | null }>
  saveCheckout(args: { profileId: string; reservationKey: string; sessionId: string; url: string }): Promise<void>
  finishCheckout(profileId: string, sessionId: string): Promise<void>
  failCheckout(profileId: string, reservationKey: string, code: string): Promise<void>
}

export class BillingError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const APPROVED_LIVE = {
  accountId: 'acct_1TpcLE1GdMwnyGbN',
  productId: 'prod_Vs7z8gUIpAkfhN',
  priceId: 'price_1UqNjF1GdMwnyGbNFyUzF1ZY',
} as const

export interface BillingConfig {
  mode: 'test' | 'live'
  controlledTestMode: boolean
  priceId: string
  accountId?: string
  productId?: string
  appOrigin: string
  testerIds: string[]
}

/** null = off. Live mode requires an explicit authorization and pinned catalog. */
export function billingConfig(env: Record<string, string | undefined>): BillingConfig | null {
  if (env.MEMBERSHIP_BILLING_EMERGENCY_DISABLED === 'true') return null
  if (env.MEMBERSHIP_ALL_ACCESS_ENABLED !== 'true') return null
  const controlledValue = env.MEMBERSHIP_CONTROLLED_TEST_MODE
  if (controlledValue !== 'true' && controlledValue !== 'false') return null
  const key = env.STRIPE_MEMBERSHIP_SECRET_KEY ?? ''
  const liveAuthorized = env.MEMBERSHIP_LIVE_MODE_ENABLED === 'true'
  const isLiveKey = /^(sk|rk)_live_/.test(key)
  const isTestKey = /^(sk|rk)_test_/.test(key)
  if (liveAuthorized) {
    if (!isLiveKey || env.STRIPE_MEMBERSHIP_ACCOUNT_ID !== APPROVED_LIVE.accountId
      || env.STRIPE_MEMBERSHIP_PRODUCT_ID !== APPROVED_LIVE.productId
      || env.STRIPE_MEMBERSHIP_PRICE_ID !== APPROVED_LIVE.priceId) return null
  } else if (!isTestKey) return null
  const priceId = env.STRIPE_MEMBERSHIP_PRICE_ID ?? ''
  const appOrigin = env.MEMBERSHIP_APP_ORIGIN ?? ''
  if (!priceId || !appOrigin) return null
  const testerIds = (env.MEMBERSHIP_TEST_PROFILE_IDS ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  const validProfileId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)
  if (controlledValue === 'true' && (testerIds.length === 0 || testerIds.some((id) => !validProfileId(id)))) return null
  return {
    mode: liveAuthorized ? 'live' : 'test', controlledTestMode: controlledValue === 'true', priceId,
    ...(liveAuthorized ? { accountId: APPROVED_LIVE.accountId, productId: APPROVED_LIVE.productId } : {}),
    appOrigin: appOrigin.replace(/\/$/, ''), testerIds,
  }
}

// A test card costs nothing but would grant real access, so while billing is
// in test mode only admins and listed testers may subscribe.
async function mayTest(store: BillingStore, config: BillingConfig, profileId: string) {
  if (typeof profileId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(profileId)) return false
  if (config.controlledTestMode) return config.testerIds.includes(profileId)
  if (config.mode === 'live') return true
  return config.testerIds.includes(profileId) || (await store.isAdmin(profileId))
}

const iso = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000).toISOString() : null)
const idOf = (value: Obj): string | null => (typeof value === 'string' ? value : value?.id ?? null)
const periodEndOf = (sub: Obj) => iso(sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end)

function accountMismatch() {
  return new BillingError(400, 'account_mismatch', 'Stripe account does not match the configured membership account')
}

async function assertAccountIdentity(stripe: StripeLike, config: BillingConfig, event?: Obj) {
  if (config.mode !== 'live') return
  if (event?.account && event.account !== config.accountId) throw accountMismatch()
  try {
    const account = await stripe.accounts?.retrieve?.()
    if (!account?.id || account.id !== config.accountId) throw accountMismatch()
  } catch (err) {
    if (err instanceof BillingError) throw err
    throw new BillingError(500, 'account_unverified', 'Stripe account identity could not be verified')
  }
}

function hasUnexpectedBillingComponents(sub: Obj) {
  const item = sub.items?.data?.[0]
  return (sub.discounts?.length ?? 0) > 0
    || (sub.default_tax_rates?.length ?? 0) > 0
    || sub.automatic_tax?.enabled === true
    || sub.trial_start != null || sub.trial_end != null || sub.trial_period_days != null
    || (sub.add_invoice_items?.length ?? 0) > 0
    || sub.pending_invoice_item_interval != null
    || sub.billing_thresholds != null
    || (item?.tax_rates?.length ?? 0) > 0
    || (item?.discounts?.length ?? 0) > 0
}

function hasUnexpectedInvoiceComponents(invoice: Obj, config: BillingConfig) {
  if ((invoice.total_discount_amounts?.length ?? 0) > 0 || (invoice.total_taxes?.length ?? 0) > 0
      || (invoice.discounts?.length ?? 0) > 0 || (invoice.tax ?? null) != null) return true
  const lines = invoice.lines
  if (!lines || !Array.isArray(lines.data) || lines.has_more !== false || lines.data.length !== 1) return true
  const line = lines.data[0]
  if (!line || typeof line !== 'object') return true
  return line.quantity !== 1 || typeof line.price !== 'object' || line.price === null
    || line.price.id !== config.priceId
    || line.amount !== PRICE.amount || line.currency !== PRICE.currency
}

function isCustomerId(value: string | null): value is string {
  return typeof value === 'string' && /^cus_[A-Za-z0-9_]+$/.test(value)
}

async function assertCustomerOwnership(stripe: StripeLike, customerId: string | null, profileId: string) {
  if (!isCustomerId(customerId) || !stripe.customers?.retrieve) throw new BillingError(500, 'customer_unverified', 'Stripe customer ownership could not be verified')
  try {
    const customer = await stripe.customers.retrieve(customerId)
    const metadata = customer?.metadata ?? {}
    if (metadata.profile_id !== profileId || metadata.purpose !== PURPOSE) {
      throw new BillingError(409, 'customer_mismatch', 'Stripe customer does not belong to this membership')
    }
  } catch (err) {
    if (err instanceof BillingError) throw err
    throw new BillingError(500, 'customer_unverified', 'Stripe customer ownership could not be verified')
  }
}

function assertSubscriptionOwnership(sub: Obj, profileId: string) {
  if (sub?.metadata?.profile_id !== profileId || sub?.metadata?.purpose !== PURPOSE) {
    throw new BillingError(409, 'subscription_mismatch', 'Stripe subscription does not belong to this membership')
  }
}

export function toRecord(row: SubscriptionRow): MembershipRecord {
  return {
    subscriptionId: row.stripe_subscription_id,
    status: row.status,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: row.cancel_at_period_end,
    graceUntil: row.grace_until,
    revokedAt: row.revoked_at,
    revokedReason: row.revoked_reason,
    lastEventAt: row.last_event_at,
  }
}

const stillSubscribed = (row: SubscriptionRow) =>
  !row.revoked_at && ['active', 'trialing', 'past_due'].includes(row.status)

// ------------------------------------------------------------------ actions

export async function assertPrice(stripe: StripeLike, priceId: string, config?: BillingConfig) {
  let accountId: string | null = null
  try {
    if (config?.mode === 'live') accountId = (await stripe.accounts.retrieve()).id ?? null
    const price = await stripe.prices.retrieve(priceId)
    const ok = price.id === priceId && price.livemode === (config?.mode === 'live') && price.active !== false
    && price.unit_amount === PRICE.amount && price.currency === PRICE.currency
    && price.recurring?.interval === PRICE.interval && (price.recurring?.interval_count ?? 1) === 1
    && !price.recurring?.trial_period_days
      && (!config?.productId || price.product === config.productId)
      && (!config?.accountId || accountId === config.accountId)
    if (!ok) throw new BillingError(500, 'bad_price', 'The configured price is not the approved Stripe price')
  } catch (err) {
    if (err instanceof BillingError) throw err
    throw new BillingError(500, 'bad_price', 'The configured price is not the approved Stripe price')
  }
}

export async function createCheckout(
  deps: { stripe: StripeLike; store: BillingStore; config: BillingConfig; now?: Date },
  user: { id: string; email?: string | null },
) {
  const { stripe, store, config, now = new Date() } = deps
  if (!(await mayTest(store, config, user.id))) throw new BillingError(403, 'not_available', 'Membership is not available yet')
  const rows = await store.listSubscriptions(user.id)
  if (rows.some(stillSubscribed)) throw new BillingError(409, 'already_subscribed', 'This account already has a membership')
  const reservationKey = `all-access-checkout-${user.id}`
  const reservation = await store.reserveCheckout({ profileId: user.id, reservationKey, now, expiresAt: new Date(now.getTime() + CHECKOUT_RESERVATION_TTL_MS) })
  if (reservation.status === 'completed') throw new BillingError(409, 'checkout_completed', 'A checkout for this account has already completed')
  if (reservation.status === 'pending' && reservation.checkoutUrl) return { url: reservation.checkoutUrl }
  if (reservation.status === 'pending' && !reservation.acquired) throw new BillingError(409, 'checkout_pending', 'A checkout is already in progress for this account')
  try {
    if (reservation.replacedSessionId && stripe.checkout.sessions.expire) {
      try { await stripe.checkout.sessions.expire(reservation.replacedSessionId) } catch { /* abandoned-session cleanup is best effort */ }
    }
    await assertPrice(stripe, config.priceId, config)

    const customerIds = [...new Set(rows.map((r) => r.stripe_customer_id).filter((id): id is string => !!id))]
    if (customerIds.length > 1) throw new BillingError(409, 'customer_ambiguous', 'Multiple Stripe customers are associated with this membership')
    const metadata = { purpose: PURPOSE, profile_id: user.id }
    let customer = customerIds[0] ?? null
    if (!customer) {
      if (!stripe.customers?.create) throw new BillingError(500, 'customer_unverified', 'Stripe customer ownership could not be verified')
      try {
        const created = await stripe.customers.create({ email: user.email ?? undefined, metadata }, { idempotencyKey: `all-access-customer-${user.id}` })
        customer = idOf(created)
      } catch {
        throw new BillingError(500, 'customer_unverified', 'Stripe customer ownership could not be verified')
      }
    }
    await assertCustomerOwnership(stripe, customer, user.id)
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      line_items: [{ price: config.priceId, quantity: 1 }],
      allow_promotion_codes: false,
      automatic_tax: { enabled: false },
      tax_id_collection: { enabled: false },
      client_reference_id: user.id,
      customer,
      metadata,
      subscription_data: { metadata },
      success_url: `${config.appOrigin}/membership/account?checkout=return`,
      cancel_url: `${config.appOrigin}/membership`,
    }, { idempotencyKey: reservationKey })
    const url = session.url as string
    await store.saveCheckout({ profileId: user.id, reservationKey, sessionId: idOf(session) ?? reservationKey, url })
    return { url }
  } catch (err) {
    await store.failCheckout(user.id, reservationKey, err instanceof BillingError ? err.code : 'stripe_error')
    if (err instanceof BillingError) throw err
    throw new BillingError(500, 'checkout_failed', 'Checkout could not be created')
  }
}

export async function createPortalSession(
  deps: { stripe: StripeLike; store: BillingStore; config: BillingConfig },
  userId: string,
) {
  const customer = (await deps.store.listSubscriptions(userId)).find((r) => r.stripe_customer_id)?.stripe_customer_id
  if (!customer) throw new BillingError(404, 'no_membership', 'No membership found on this account')
  await assertCustomerOwnership(deps.stripe, customer, userId)
  const session = await deps.stripe.billingPortal.sessions.create({
    customer, return_url: `${deps.config.appOrigin}/membership/account`,
  })
  return { url: session.url as string }
}

/** Cancel at period end. The webhook records it; access is unchanged until then. */
export async function cancelAtPeriodEnd(deps: { stripe: StripeLike; store: BillingStore }, userId: string) {
  const row = (await deps.store.listSubscriptions(userId)).find(stillSubscribed)
  if (!row) throw new BillingError(404, 'no_membership', 'No membership found on this account')
  const sub = await deps.stripe.subscriptions.retrieve(row.stripe_subscription_id)
  assertSubscriptionOwnership(sub, userId)
  const customerId = idOf(sub.customer)
  if (row.stripe_customer_id && customerId !== row.stripe_customer_id) throw new BillingError(409, 'customer_mismatch', 'Stripe customer does not belong to this membership')
  await assertCustomerOwnership(deps.stripe, customerId, userId)
  await deps.stripe.subscriptions.update(row.stripe_subscription_id, { cancel_at_period_end: true })
  return { subscriptionId: row.stripe_subscription_id }
}

// ------------------------------------------------------------------- events

async function apply(
  store: BillingStore, subscriptionId: string,
  event: { id: string; type: MembershipEventType; occurredAt: string; periodEnd?: string | null },
) {
  const row = await store.getSubscription(subscriptionId)
  if (!row) return 'ignored' as const
  const current = toRecord(row)
  let { occurredAt } = event
  // A refund or dispute is never "too old": providers deliver out of order,
  // and dropping one would leave refunded access open.
  if (['payment_refunded', 'dispute_opened', 'dispute_won'].includes(event.type)
      && current.lastEventAt && Date.parse(occurredAt) < Date.parse(current.lastEventAt)) {
    occurredAt = current.lastEventAt
  }
  const { record } = reduceMembershipEvent(current, { ...event, occurredAt, subscriptionId })
  return store.record({ eventId: event.id, eventType: event.type, subscriptionId, occurredAt, next: record ?? current })
}

/** Returns the subscription when it is ours, creating its row first so event order does not matter. */
async function loadOurs(stripe: StripeLike, store: BillingStore, subscriptionId: string | null, config: BillingConfig) {
  if (!subscriptionId) return null
  const sub = await stripe.subscriptions.retrieve(subscriptionId)
  const profileId = sub.metadata?.profile_id
  const item = sub.items?.data
  const customerId = idOf(sub.customer)
  if (!profileId || !isCustomerId(customerId) || sub.livemode !== (config.mode === 'live')
      || !Array.isArray(item) || item.length !== 1 || item[0].quantity !== 1
      || idOf(item[0].price) !== config.priceId || hasUnexpectedBillingComponents(sub)) return null
  try {
    assertSubscriptionOwnership(sub, profileId)
    await assertAccountIdentity(stripe, config, sub)
    await assertPrice(stripe, config.priceId, config)
    await assertCustomerOwnership(stripe, customerId, profileId)
  } catch (err) {
    if (err instanceof BillingError && ['account_mismatch', 'customer_mismatch', 'subscription_mismatch'].includes(err.code)) return null
    throw err
  }
  const existing = await store.getSubscription(sub.id)
  if (existing && (existing.profile_id !== profileId
      || (existing.stripe_customer_id && existing.stripe_customer_id !== idOf(sub.customer)))) return null
  await store.ensureSubscription({
    profileId, subscriptionId: sub.id, customerId,
    priceId: idOf(item[0].price),
  })
  return sub
}

export async function handleStripeEvent(
  deps: { stripe: StripeLike; store: BillingStore; config: BillingConfig },
  event: Obj,
): Promise<string> {
  const { stripe, store, config } = deps
  await assertAccountIdentity(stripe, config, event)
  if (event.livemode !== (config.mode === 'live')) throw new BillingError(400, 'mode_mismatch', 'Stripe event mode does not match the configured key')
  const object = event.data.object
  const base = { id: event.id as string, occurredAt: iso(event.created) as string }

  const ours = async (subscriptionId: string | null) => {
    const sub = await loadOurs(stripe, store, subscriptionId, config)
    if (!sub || !(await mayTest(store, config, sub.metadata.profile_id))) return null
    return sub
  }

  switch (event.type) {
    case 'checkout.session.completed': {
      if (object.mode !== 'subscription' || object.metadata?.purpose !== PURPOSE
        || object.metadata?.profile_id == null || object.payment_status !== 'paid') return 'not_ours'
      const sub = await ours(idOf(object.subscription))
      if (!sub || sub.status === 'canceled') return 'not_ours'
      if (sub.metadata.profile_id !== object.metadata.profile_id) return 'not_ours'
      await store.finishCheckout(sub.metadata.profile_id, object.id)
      return apply(store, sub.id, { ...base, type: 'subscription_activated', periodEnd: periodEndOf(sub) })
    }
    case 'invoice.paid': {
      const invoice = await stripe.invoices.retrieve(object.id)
      if (hasUnexpectedInvoiceComponents(invoice, config)) return 'not_ours'
      const sub = await ours(idOf(invoice.subscription))
      if (!sub || invoice.status !== 'paid') return 'not_ours'
      if (sub.status === 'canceled') return 'ignored' // a late invoice never reopens an ended subscription
      const row = await store.getSubscription(sub.id)
      const type = invoice.billing_reason === 'subscription_create' ? 'subscription_activated'
        : row?.status === 'past_due' ? 'payment_recovered' : 'subscription_renewed'
      return apply(store, sub.id, { ...base, type, periodEnd: periodEndOf(sub) })
    }
    case 'invoice.payment_failed': {
      const invoice = await stripe.invoices.retrieve(object.id)
      if (hasUnexpectedInvoiceComponents(invoice, config)) return 'not_ours'
      const sub = await ours(idOf(invoice.subscription))
      if (!sub) return 'not_ours'
      // Recovered since, or already in grace (retries must not extend it).
      if (!['past_due', 'unpaid'].includes(sub.status)) return 'ignored'
      if ((await store.getSubscription(sub.id))?.status === 'past_due') return 'ignored'
      return apply(store, sub.id, { ...base, type: 'payment_failed' })
    }
    case 'customer.subscription.updated': {
      const sub = await ours(object.id)
      if (!sub) return 'not_ours'
      const row = await store.getSubscription(sub.id)
      const canceling = !!(sub.cancel_at_period_end || sub.cancel_at)
      if (!row || sub.status === 'canceled' || row.cancel_at_period_end === canceling) return 'ignored'
      return apply(store, sub.id, { ...base, type: canceling ? 'cancellation_scheduled' : 'cancellation_reverted' })
    }
    case 'customer.subscription.deleted': {
      const sub = await ours(object.id)
      return sub ? apply(store, sub.id, { ...base, type: 'subscription_ended' }) : 'not_ours'
    }
    case 'charge.refunded':
    case 'charge.dispute.created':
    case 'charge.dispute.closed': {
      const dispute = event.type !== 'charge.refunded'
      if (event.type === 'charge.dispute.closed' && object.status !== 'won') return 'ignored'
      const charge = await stripe.charges.retrieve(dispute ? idOf(object.charge) : object.id)
      if (!dispute && !charge.refunded) return 'ignored' // partial refunds keep access
      // A charge with no invoice is a standalone purchase: never touched here.
      if (!charge.invoice) return 'not_ours'
      const invoice = await stripe.invoices.retrieve(idOf(charge.invoice))
      const sub = await ours(idOf(invoice.subscription))
      if (!sub) return 'not_ours'
      const type = !dispute ? 'payment_refunded' : event.type === 'charge.dispute.created' ? 'dispute_opened' : 'dispute_won'
      const outcome = await apply(store, sub.id, { ...base, type })
      // Access is gone, so stop further charges. Runs on redelivery too, in
      // case the first attempt recorded the event and then failed here.
      if (type !== 'dispute_won' && sub.status !== 'canceled' && !sub.cancel_at_period_end) {
        await stripe.subscriptions.update(sub.id, { cancel_at_period_end: true })
      }
      return outcome
    }
    default:
      return 'ignored'
  }
}

// ----------------------------------------------------------- reconciliation

/**
 * Repairs missed webhooks from provider state. When the Stripe test client
 * exposes list APIs, it also discovers full refunds and disputes attached to
 * invoices; standalone charges are ignored because they have no subscription.
 */
export async function reconcile(
  deps: { stripe: StripeLike; store: BillingStore; config: BillingConfig; now?: Date },
) {
  const { stripe, store, config, now = new Date() } = deps
  const results: { subscriptionId: string; type: string; outcome: string }[] = []
  for (const row of await store.listOpenSubscriptions()) {
    const id = row.stripe_subscription_id
    if (!(await mayTest(store, config, row.profile_id))) {
      results.push({ subscriptionId: id, type: 'allowlist', outcome: 'blocked' })
      continue
    }
    let sub: Obj
    try {
      sub = await stripe.subscriptions.retrieve(id, { expand: ['latest_invoice'] })
    } catch {
      results.push({ subscriptionId: id, type: 'retrieve', outcome: 'retrieval_failed' })
      continue
    }
    const customerId = idOf(sub.customer)
    try {
      if (sub.metadata?.purpose !== PURPOSE || sub.metadata?.profile_id !== row.profile_id
        || sub.livemode !== (config.mode === 'live') || !isCustomerId(customerId)
        || !Array.isArray(sub.items?.data) || sub.items.data.length !== 1
        || sub.items.data[0].quantity !== 1 || idOf(sub.items.data[0].price) !== config.priceId
        || hasUnexpectedBillingComponents(sub)) throw new BillingError(409, 'subscription_mismatch', 'Stripe subscription does not belong to this membership')
      await assertAccountIdentity(stripe, config, sub)
      await assertPrice(stripe, config.priceId, config)
      await assertCustomerOwnership(stripe, customerId, row.profile_id)
      if (row.stripe_customer_id !== customerId) throw new BillingError(409, 'customer_mismatch', 'Stripe customer does not belong to this membership')
    } catch (err) {
      if (err instanceof BillingError && err.code === 'account_mismatch') {
        results.push({ subscriptionId: id, type: 'validation', outcome: 'account_mismatch' })
        continue
      }
      if (err instanceof BillingError && ['customer_mismatch', 'subscription_mismatch'].includes(err.code)) {
        results.push({ subscriptionId: id, type: 'validation', outcome: 'ownership_mismatch' })
        continue
      }
      results.push({ subscriptionId: id, type: 'validation', outcome: 'error' })
      continue
    }
    const end = periodEndOf(sub)

    // Webhook delivery can miss a refund/dispute even when the subscription
    // itself still looks active. Discover only charges reachable through this
    // subscription's invoices, never arbitrary customer charges.
    if (stripe.invoices?.list && stripe.charges?.list) {
      const invoices = await stripe.invoices.list({ subscription: id, limit: 100 })
      for (const invoice of invoices.data ?? []) {
        const charges = await stripe.charges.list({ invoice: invoice.id, limit: 100 })
        for (const charge of charges.data ?? []) {
          let exceptionType: MembershipEventType | null = charge.refunded ? 'payment_refunded' : null
          const dispute = charge.dispute && typeof charge.dispute === 'object' ? charge.dispute : null
          const disputeStatus = dispute?.status
          if (!exceptionType && disputeStatus === 'won') exceptionType = 'dispute_won'
          else if (!exceptionType && dispute) exceptionType = 'dispute_opened'
          if (!exceptionType) continue
          const outcome = await apply(store, id, {
            id: `reconcile_${id}_${charge.id}_${exceptionType}`,
            type: exceptionType,
            occurredAt: now.toISOString(),
          })
          results.push({ subscriptionId: id, type: exceptionType, outcome })
          if (exceptionType !== 'dispute_won' && !sub.cancel_at_period_end && sub.status !== 'canceled') {
            await stripe.subscriptions.update(id, { cancel_at_period_end: true })
          }
        }
      }
    }
    const canceling = !!(sub.cancel_at_period_end || sub.cancel_at)
    let type: MembershipEventType | null = null
    if (sub.status === 'canceled') type = 'subscription_ended'
    else if (sub.status === 'active' && sub.latest_invoice?.status === 'paid'
      && (row.status !== 'active' || Date.parse(row.current_period_end ?? '') !== Date.parse(end ?? ''))) {
      type = row.status === 'incomplete' ? 'subscription_activated' : 'subscription_renewed'
    } else if (['past_due', 'unpaid'].includes(sub.status) && row.status !== 'past_due') type = 'payment_failed'
    else if (row.cancel_at_period_end !== canceling) type = canceling ? 'cancellation_scheduled' : 'cancellation_reverted'
    if (!type) continue
    const outcome = await apply(store, id, {
      id: `reconcile_${id}_${type}_${end}`, type, occurredAt: now.toISOString(),
      periodEnd: ['subscription_activated', 'subscription_renewed'].includes(type) ? end : undefined,
    })
    results.push({ subscriptionId: id, type, outcome })
  }
  return results
}

/** Which subscription the account screen describes: the one giving the most access. */
export function currentRecord(rows: SubscriptionRow[], now: Date): MembershipRecord | null {
  const rank = ['none', 'expired', 'revoked', 'grace', 'canceling', 'active']
  let best: MembershipRecord | null = null
  for (const record of rows.map(toRecord)) {
    if (!best || rank.indexOf(membershipState(record, now)) > rank.indexOf(membershipState(best, now))) best = record
  }
  return best
}
