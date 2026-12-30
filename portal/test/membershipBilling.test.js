// APEX-MEM-001 test-mode billing. Real v51 table + v197 SQL on pglite, the real
// supabase store over it, and a stand-in for Stripe. No network, no keys.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { membershipDb, supabaseLike } from './helpers/membershipDb.mjs'
import {
  billingConfig, createCheckout, createPortalSession, cancelAtPeriodEnd, handleStripeEvent, reconcile, assertPrice, PURPOSE,
} from '../supabase/functions/_shared/membershipBilling'
import { supabaseStore } from '../supabase/functions/_shared/membershipStore'
import { loadResolvedAccess } from '../supabase/functions/_shared/entitlementsLoader'

let db, client
let buyer, student
const rows = async (sql, params) => (await db.query(sql, params)).rows

const DAY = 86_400
const NOW = Math.floor(Date.now() / 1000)
const config = billingConfig({
  MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'false', STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_test_fake',
  STRIPE_MEMBERSHIP_PRICE_ID: 'price_test', MEMBERSHIP_APP_ORIGIN: 'https://app.test',
})

function fakeStripe() {
  const state = { subs: {}, invoices: {}, charges: {}, sessions: [], updates: [], customer: { id: 'cus_1', metadata: {} }, customers: {}, customerCreates: [], customerIdempotency: {}, price: {
    id: 'price_test', livemode: false, active: true, unit_amount: 1999, currency: 'usd', recurring: { interval: 'month', interval_count: 1 },
  } }
  const get = (map) => async (id) => { if (!map[id]) throw new Error(`no such object ${id}`); return structuredClone(map[id]) }
  return {
    state,
    prices: { retrieve: async () => state.price },
    customers: {
      retrieve: async (id) => structuredClone(state.customers[id] ?? (id === state.customer.id ? state.customer : null)),
      create: async (params, opts) => {
        state.customerCreates.push({ params, opts })
        const key = opts?.idempotencyKey
        if (key && state.customerIdempotency[key]) return structuredClone(state.customerIdempotency[key])
        const customer = { id: `cus_new_${state.customerCreates.length}`, ...params }
        state.customers[customer.id] = customer
        if (key) state.customerIdempotency[key] = customer
        return structuredClone(customer)
      },
    },
    checkout: { sessions: { create: async (params, opts) => { state.sessions.push({ params, opts }); return { id: `cs_${state.sessions.length}`, url: 'https://checkout.stripe.com/c/test' } } } },
    billingPortal: { sessions: { create: async (p) => ({ url: `https://billing.stripe.com/p/${p.customer}` }) } },
    subscriptions: {
      retrieve: get(state.subs),
      update: async (id, patch) => { state.updates.push([id, patch]); Object.assign(state.subs[id], patch); return state.subs[id] },
    },
    invoices: {
      retrieve: get(state.invoices),
      list: async ({ subscription }) => ({ data: Object.values(state.invoices).filter((invoice) => invoice.subscription === subscription) }),
    },
    charges: {
      retrieve: get(state.charges),
      list: async ({ invoice }) => ({ data: Object.values(state.charges).filter((charge) => charge.invoice === invoice) }),
    },
  }
}

let stripe, deps, n
const event = (type, object, at = NOW, extra = {}) => ({ id: `evt_${++n}`, type, livemode: false, created: at, data: { object }, ...extra })
const send = (e) => handleStripeEvent(deps, e)

function subscribe(profile, id = 'sub_1', over = {}) {
  stripe.state.customer.metadata = { purpose: PURPOSE, profile_id: profile }
  stripe.state.subs[id] = {
    id, customer: 'cus_1', status: 'active', livemode: false, cancel_at_period_end: false,
    current_period_end: NOW + 30 * DAY, metadata: { purpose: PURPOSE, profile_id: profile }, items: { data: [{ price: { id: 'price_test' }, quantity: 1 }] }, ...over,
  }
  stripe.state.invoices[`in_${id}`] = {
    id: `in_${id}`, subscription: id, status: 'paid', billing_reason: 'subscription_create',
    lines: { data: [{ quantity: 1, price: { id: 'price_test' }, amount: 1999, currency: 'usd' }], has_more: false },
  }
  stripe.state.charges[`ch_${id}`] = { id: `ch_${id}`, invoice: `in_${id}`, refunded: false }
  return id
}
const activate = async (profile, id = 'sub_1') => { subscribe(profile, id); return send(event('invoice.paid', { id: `in_${id}` })) }
const access = async (profile) => loadResolvedAccess(client(), profile, { membershipEnabled: true })
const row = async (id = 'sub_1') => (await rows(`select * from public.member_subscriptions where stripe_subscription_id = $1`, [id]))[0]

beforeAll(async () => {
  db = await membershipDb()
  client = () => supabaseLike(db)
})
afterAll(async () => { await db?.close() })

beforeEach(async () => {
  await db.exec(`truncate public.membership_events, public.member_subscriptions, public.portal_access_purchases, public.profiles cascade`)
  buyer = (await rows(`insert into public.profiles (role) values ('admin') returning id`))[0].id
  student = (await rows(`insert into public.profiles (checkride_prep_unlocked) values (true) returning id`))[0].id
  await db.query(`insert into public.portal_access_purchases (profile_id) values ($1)`, [student])
  stripe = fakeStripe()
  deps = { stripe, store: supabaseStore(client()), config }
  n = 0
})

describe('controlled QA checkout isolation', () => {
  const controlled = () => billingConfig({
    MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_LIVE_MODE_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'true',
    STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_live_approved',
    STRIPE_MEMBERSHIP_ACCOUNT_ID: 'acct_1TpcLE1GdMwnyGbN',
    STRIPE_MEMBERSHIP_PRODUCT_ID: 'prod_Vs7z8gUIpAkfhN',
    STRIPE_MEMBERSHIP_PRICE_ID: 'price_1UqNjF1GdMwnyGbNFyUzF1ZY', MEMBERSHIP_APP_ORIGIN: 'https://app.test',
    MEMBERSHIP_TEST_PROFILE_IDS: buyer,
  })

  it('requires an explicit immutable profile allowlist and fails closed for malformed entries', () => {
    expect(controlled()).toMatchObject({ controlledTestMode: true, testerIds: [buyer] })
    expect(billingConfig({ MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'false', MEMBERSHIP_BILLING_EMERGENCY_DISABLED: 'true', STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_test_x', STRIPE_MEMBERSHIP_PRICE_ID: 'p', MEMBERSHIP_APP_ORIGIN: 'https://app.test' })).toBeNull()
    expect(billingConfig({ MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'true', STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_live_x', STRIPE_MEMBERSHIP_ACCOUNT_ID: 'acct_1TpcLE1GdMwnyGbN', STRIPE_MEMBERSHIP_PRODUCT_ID: 'prod_Vs7z8gUIpAkfhN', STRIPE_MEMBERSHIP_PRICE_ID: 'price_1UqNjF1GdMwnyGbNFyUzF1ZY', MEMBERSHIP_APP_ORIGIN: 'https://app.test', MEMBERSHIP_TEST_PROFILE_IDS: 'qa@example.com' })).toBeNull()
    expect(billingConfig({ MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'true', STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_live_x', STRIPE_MEMBERSHIP_ACCOUNT_ID: 'acct_1TpcLE1GdMwnyGbN', STRIPE_MEMBERSHIP_PRODUCT_ID: 'prod_Vs7z8gUIpAkfhN', STRIPE_MEMBERSHIP_PRICE_ID: 'price_1UqNjF1GdMwnyGbNFyUzF1ZY', MEMBERSHIP_APP_ORIGIN: 'https://app.test' })).toBeNull()
  })

  it('allows only the approved profile ID and never falls back to admin or email', async () => {
    stripe.state.price = { id: 'price_1UqNjF1GdMwnyGbNFyUzF1ZY', product: 'prod_Vs7z8gUIpAkfhN', livemode: true, active: true, unit_amount: 1999, currency: 'usd', recurring: { interval: 'month', interval_count: 1 } }
    stripe.accounts = { retrieve: async () => ({ id: 'acct_1TpcLE1GdMwnyGbN' }) }
    await expect(createCheckout({ ...deps, config: controlled() }, { id: buyer, email: 'not-the-allowlist@example.com' })).resolves.toHaveProperty('url')
    await expect(createCheckout({ ...deps, config: controlled() }, { id: student, email: 'qa@example.com' })).rejects.toMatchObject({ status: 403, code: 'not_available' })
  })

  it('rejects anonymous or malformed identities before reservations and Stripe', async () => {
    const guarded = { ...deps, config: controlled() }
    await expect(createCheckout(guarded, { id: null })).rejects.toMatchObject({ status: 403 })
    await expect(createCheckout(guarded, { id: 'qa@example.com' })).rejects.toMatchObject({ status: 403 })
    expect(stripe.state.sessions).toHaveLength(0)
  })

  it('blocks validly signed events and reconciliation for an unlisted profile', async () => {
    const controlledDeps = { ...deps, config: controlled() }
    subscribe(student, 'sub_unlisted')
    stripe.accounts = { retrieve: async () => ({ id: 'acct_1TpcLE1GdMwnyGbN' }) }
    const eventOutcome = await handleStripeEvent(controlledDeps, event('invoice.paid', { id: 'in_sub_unlisted' }, NOW, { livemode: true, account: 'acct_1TpcLE1GdMwnyGbN' }))
    expect(eventOutcome).toBe('not_ours')
    controlledDeps.store.listOpenSubscriptions = async () => [{
      profile_id: student, stripe_subscription_id: 'sub_unlisted', stripe_customer_id: 'cus_1', status: 'incomplete',
      current_period_end: null, cancel_at_period_end: false, grace_until: null, revoked_at: null,
      revoked_reason: null, last_event_at: null,
    }]
    const outcome = await reconcile(controlledDeps)
    expect(outcome).toEqual(expect.arrayContaining([
      expect.objectContaining({ subscriptionId: 'sub_unlisted', type: 'allowlist', outcome: 'blocked' }),
    ]))
    expect(await row('sub_unlisted')).toBeUndefined()
    expect((await access(student)).has('private_checkride_pack')).toBe(true)
    expect((await access(student)).membership).toBe('none')
  })

  it('keeps controlled test mode separate from the public launch switch', () => {
    const launch = billingConfig({
      MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_LIVE_MODE_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'false',
      STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_live_approved', STRIPE_MEMBERSHIP_ACCOUNT_ID: 'acct_1TpcLE1GdMwnyGbN',
      STRIPE_MEMBERSHIP_PRODUCT_ID: 'prod_Vs7z8gUIpAkfhN', STRIPE_MEMBERSHIP_PRICE_ID: 'price_1UqNjF1GdMwnyGbNFyUzF1ZY', MEMBERSHIP_APP_ORIGIN: 'https://app.test',
    })
    expect(launch).toMatchObject({ mode: 'live', controlledTestMode: false, testerIds: [] })
  })
})

describe('test mode only', () => {
  it('is off by default, with a live key, or without a price', () => {
    const on = { MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'false', STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_test_x', STRIPE_MEMBERSHIP_PRICE_ID: 'p', MEMBERSHIP_APP_ORIGIN: 'https://a' }
    expect(billingConfig(on)).not.toBeNull()
    expect(billingConfig({ ...on, MEMBERSHIP_ALL_ACCESS_ENABLED: undefined })).toBeNull()
    expect(billingConfig({ ...on, STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_live_x' })).toBeNull()
    expect(billingConfig({ ...on, STRIPE_MEMBERSHIP_PRICE_ID: '' })).toBeNull()
  })

  it('rejects live events', async () => {
    await expect(send(event('invoice.paid', { id: 'x' }, NOW, { livemode: true }))).rejects.toThrow(/mode/)
  })

  it('does not let an ordinary student buy or gain access with a test card', async () => {
    const other = (await rows(`insert into public.profiles default values returning id`))[0].id
    await expect(createCheckout(deps, { id: other })).rejects.toMatchObject({ status: 403 })
    expect(await activate(other)).toBe('not_ours')
    expect((await access(other)).membership).toBe('none')
  })
})



describe('environment-aware Stripe catalog authorization', () => {
  const live = {
    MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_LIVE_MODE_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'false',
    STRIPE_MEMBERSHIP_SECRET_KEY: ['sk', 'live', 'approved'].join('_'),
    STRIPE_MEMBERSHIP_ACCOUNT_ID: 'acct_1TpcLE1GdMwnyGbN',
    STRIPE_MEMBERSHIP_PRODUCT_ID: 'prod_Vs7z8gUIpAkfhN',
    STRIPE_MEMBERSHIP_PRICE_ID: 'price_1UqNjF1GdMwnyGbNFyUzF1ZY', MEMBERSHIP_APP_ORIGIN: 'https://app.example',
  }

  it('keeps live mode off until explicit authorization and exact approved identifiers', () => {
    expect(billingConfig({ ...live, MEMBERSHIP_LIVE_MODE_ENABLED: undefined })).toBeNull()
    expect(billingConfig(live)).toMatchObject({ mode: 'live', accountId: live.STRIPE_MEMBERSHIP_ACCOUNT_ID, productId: live.STRIPE_MEMBERSHIP_PRODUCT_ID, priceId: live.STRIPE_MEMBERSHIP_PRICE_ID })
    for (const key of ['STRIPE_MEMBERSHIP_ACCOUNT_ID', 'STRIPE_MEMBERSHIP_PRODUCT_ID', 'STRIPE_MEMBERSHIP_PRICE_ID']) {
      expect(billingConfig({ ...live, [key]: `${live[key]}_wrong` })).toBeNull()
    }
  })

  it('rejects live authorization with a test key and test authorization with a live key', () => {
    expect(billingConfig({ ...live, STRIPE_MEMBERSHIP_SECRET_KEY: 'sk_test_x' })).toBeNull()
    expect(billingConfig({ ...live, MEMBERSHIP_LIVE_MODE_ENABLED: 'false' })).toBeNull()
  })

  it('validates the live account, product, price mode, amount, currency, and interval server-side', async () => {
    const liveConfig = billingConfig(live)
    const liveStripe = {
      accounts: { retrieve: async () => ({ id: live.STRIPE_MEMBERSHIP_ACCOUNT_ID }) },
      prices: { retrieve: async () => ({ id: live.STRIPE_MEMBERSHIP_PRICE_ID, product: live.STRIPE_MEMBERSHIP_PRODUCT_ID, livemode: true, active: true, unit_amount: 1999, currency: 'usd', recurring: { interval: 'month', interval_count: 1 } }) },
    }
    await expect(assertPrice(liveStripe, liveConfig.priceId, liveConfig)).resolves.toBeUndefined()
    await expect(assertPrice({ ...liveStripe, accounts: { retrieve: async () => ({ id: 'acct_wrong' }) } }, liveConfig.priceId, liveConfig)).rejects.toMatchObject({ code: 'bad_price' })
    await expect(assertPrice({ ...liveStripe, prices: { retrieve: async () => ({ id: liveConfig.priceId, product: 'prod_wrong', livemode: true, unit_amount: 1999, currency: 'usd', recurring: { interval: 'month' } }) } }, liveConfig.priceId, liveConfig)).rejects.toMatchObject({ code: 'bad_price' })
    await expect(assertPrice({ ...liveStripe, prices: { retrieve: async () => ({ id: liveConfig.priceId, product: liveConfig.productId, livemode: false, unit_amount: 1999, currency: 'usd', recurring: { interval: 'month' } }) } }, liveConfig.priceId, liveConfig)).rejects.toMatchObject({ code: 'bad_price' })
    await expect(assertPrice({ ...liveStripe, accounts: {} }, liveConfig.priceId, liveConfig)).rejects.toMatchObject({ code: 'bad_price' })
  })

  it('rejects a live event from a different Stripe account', async () => {
    const liveConfig = billingConfig(live)
    const liveStripe = {
      accounts: { retrieve: async () => ({ id: live.STRIPE_MEMBERSHIP_ACCOUNT_ID }) },
      subscriptions: { retrieve: async () => { throw new Error('must not retrieve a mismatched event') } },
    }
    await expect(handleStripeEvent({ stripe: liveStripe, store: {}, config: liveConfig }, {
      id: 'evt_wrong_account', type: 'invoice.paid', livemode: true, account: 'acct_wrong', created: NOW,
      data: { object: { id: 'in_wrong' } },
    })).rejects.toMatchObject({ code: 'account_mismatch' })
  })
})

describe('checkout and billing management', () => {
  it('creates a $19.99 monthly session with no trial, and grants nothing', async () => {
    expect(await createCheckout(deps, { id: buyer, email: 'synthetic@example.test' })).toEqual({ url: 'https://checkout.stripe.com/c/test' })
    const { params, opts } = stripe.state.sessions[0]
    expect(params).toMatchObject({ mode: 'subscription', line_items: [{ price: 'price_test', quantity: 1 }], subscription_data: { metadata: { purpose: PURPOSE, profile_id: buyer } } })
    expect(JSON.stringify(params)).not.toMatch(/trial|year/)
    expect(opts.idempotencyKey).toContain(buyer)
    expect((await access(buyer)).membership).toBe('none')
  })

  it('creates and verifies a server-side customer before associating checkout', async () => {
    await createCheckout(deps, { id: buyer, email: 'buyer@example.test' })
    expect(stripe.state.customerCreates).toHaveLength(1)
    expect(stripe.state.customerCreates[0].params).toMatchObject({ email: 'buyer@example.test', metadata: { purpose: PURPOSE, profile_id: buyer } })
    expect(stripe.state.sessions[0].params.customer).toBe('cus_new_1')
    expect(stripe.state.sessions[0].params).not.toHaveProperty('customer_email')
  })

  it('reuses an existing customer only after exact ownership verification', async () => {
    deps.store.listSubscriptions = async () => [{ stripe_customer_id: 'cus_1', status: 'canceled' }]
    stripe.state.customer.metadata = { purpose: PURPOSE, profile_id: buyer }
    await createCheckout(deps, { id: buyer })
    expect(stripe.state.sessions[0].params.customer).toBe('cus_1')
    expect(stripe.state.customerCreates).toHaveLength(0)
  })

  it('does not adopt a customer by email alone', async () => {
    stripe.state.customer.metadata = { email: 'buyer@example.test' }
    await createCheckout(deps, { id: buyer, email: 'buyer@example.test' })
    expect(stripe.state.sessions[0].params.customer).toBe('cus_new_1')
    expect(stripe.state.sessions[0].params).not.toHaveProperty('customer_email')
  })

  it.each([
    ['missing ownership metadata', {}],
    ['wrong profile ownership metadata', { purpose: PURPOSE, profile_id: student }],
    ['wrong purpose ownership metadata', { purpose: 'other', profile_id: buyer }],
  ])('rejects an existing customer with %s', async (_label, metadata) => {
    deps.store.listSubscriptions = async () => [{ stripe_customer_id: 'cus_1', status: 'canceled' }]
    stripe.state.customer.metadata = metadata
    await expect(createCheckout(deps, { id: buyer })).rejects.toMatchObject({ code: 'customer_mismatch' })
    expect(stripe.state.sessions).toHaveLength(0)
  })

  it('rejects ambiguous customer ownership instead of choosing one', async () => {
    deps.store.listSubscriptions = async () => [
      { stripe_customer_id: 'cus_1', status: 'canceled' },
      { stripe_customer_id: 'cus_2', status: 'canceled' },
    ]
    await expect(createCheckout(deps, { id: buyer })).rejects.toMatchObject({ code: 'customer_ambiguous' })
    expect(stripe.state.sessions).toHaveLength(0)
  })

  it('fails checkout closed when customer creation fails', async () => {
    stripe.customers.create = async () => { throw new Error('stripe unavailable') }
    await expect(createCheckout(deps, { id: buyer })).rejects.toMatchObject({ code: 'customer_unverified' })
    expect(stripe.state.sessions).toHaveLength(0)
  })

  it('fails checkout closed when the created customer cannot be verified', async () => {
    stripe.customers.retrieve = async () => ({ id: 'cus_new_1', metadata: {} })
    await expect(createCheckout(deps, { id: buyer })).rejects.toMatchObject({ code: 'customer_mismatch' })
    expect(stripe.state.sessions).toHaveLength(0)
  })

  it('uses an idempotent customer creation key across retries', async () => {
    const first = await createCheckout(deps, { id: buyer, email: 'buyer@example.test' })
    const firstCustomer = stripe.state.sessions[0].params.customer
    const second = await createCheckout(deps, { id: buyer, email: 'buyer@example.test' })
    expect(first).toEqual(second)
    expect(stripe.state.sessions).toHaveLength(1)
    expect(stripe.state.sessions[0].params.customer).toBe(firstCustomer)
    expect(stripe.state.customerCreates.map(({ opts }) => opts.idempotencyKey)).toEqual([`all-access-customer-${buyer}`])
  })

  it('concurrent checkout requests converge on one customer association', async () => {
    const results = await Promise.allSettled([createCheckout(deps, { id: buyer }), createCheckout(deps, { id: buyer })])
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
    expect(results.filter((result) => result.status === 'rejected')[0].reason).toMatchObject({ code: 'checkout_pending' })
    expect(new Set(stripe.state.sessions.map(({ params }) => params.customer))).toEqual(new Set(['cus_new_1']))
  })

  it('coordinates concurrent checkout requests with one durable reservation and one Stripe session', async () => {
    let release
    const gate = new Promise((resolve) => { release = resolve })
    const create = stripe.checkout.sessions.create
    stripe.checkout.sessions.create = async (...args) => { await gate; return create(...args) }
    const first = createCheckout({ ...deps, now: new Date('2026-12-24T12:00:00Z') }, { id: buyer })
    await new Promise((resolve) => setTimeout(resolve, 0))
    await expect(createCheckout({ ...deps, now: new Date('2026-12-24T12:00:01Z') }, { id: buyer }))
      .rejects.toMatchObject({ code: 'checkout_pending', status: 409 })
    release()
    await first
    expect(stripe.state.sessions).toHaveLength(1)
  })

  it('returns the saved session on a retry instead of relying on Stripe idempotency retention', async () => {
    const first = await createCheckout({ ...deps, now: new Date('2026-12-24T12:00:00Z') }, { id: buyer })
    const second = await createCheckout({ ...deps, now: new Date('2026-12-24T12:20:00Z') }, { id: buyer })
    expect(second).toEqual(first)
    expect(stripe.state.sessions).toHaveLength(1)
  })

  it('recovers an expired reservation and rejects a completed reservation', async () => {
    await db.query(`insert into public.membership_checkout_reservations
      (profile_id, reservation_key, status, expires_at, created_at, updated_at)
      values ($1, 'expired-key', 'pending', $2, $2, $2)`, [buyer, new Date('2026-12-24T11:00:00Z')])
    await expect(createCheckout({ ...deps, now: new Date('2026-12-24T12:00:00Z') }, { id: buyer })).resolves.toEqual({ url: 'https://checkout.stripe.com/c/test' })
    expect(stripe.state.sessions).toHaveLength(1)
    await db.query(`update public.membership_checkout_reservations set status = 'completed' where profile_id = $1`, [buyer])
    await expect(createCheckout({ ...deps, now: new Date('2026-12-24T12:01:00Z') }, { id: buyer }))
      .rejects.toMatchObject({ code: 'checkout_completed', status: 409 })
  })

  it('marks a failed checkout recoverable so a later request can create one session', async () => {
    let failed = true
    const create = stripe.checkout.sessions.create
    stripe.checkout.sessions.create = async (...args) => { if (failed) { failed = false; throw new Error('stripe unavailable') }; return create(...args) }
    await expect(createCheckout(deps, { id: buyer })).rejects.toMatchObject({ code: 'checkout_failed' })
    await expect(createCheckout(deps, { id: buyer })).resolves.toEqual({ url: 'https://checkout.stripe.com/c/test' })
    expect(stripe.state.sessions).toHaveLength(1)
  })

  it('does not create a local subscription row for a subscription without a customer', async () => {
    const ensured = []
    deps.store.ensureSubscription = async (row) => ensured.push(row)
    subscribe(buyer)
    stripe.state.subs.sub_1.customer = null
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }))).toBe('not_ours')
    expect(ensured).toHaveLength(0)
  })
  it.each([['unit_amount', 1900], ['livemode', true], ['currency', 'eur']])('refuses a price with the wrong %s', async (key, value) => {
    stripe.state.price[key] = value
    await expect(createCheckout(deps, { id: buyer })).rejects.toMatchObject({ code: 'bad_price' })
  })

  it('refuses a second subscription and opens the portal for the existing customer', async () => {
    await activate(buyer)
    await expect(createCheckout(deps, { id: buyer })).rejects.toMatchObject({ status: 409 })
    expect((await createPortalSession(deps, buyer)).url).toContain('cus_1')
  })

  it.each([
    ['an extra subscription item', { items: { data: [{ price: { id: 'price_test' }, quantity: 1 }, { price: { id: 'price_extra' }, quantity: 1 }] } }],
    ['a non-unit quantity', { items: { data: [{ price: { id: 'price_test' }, quantity: 2 }] } }],
    ['a discount', { discounts: [{ coupon: 'coupon_extra' }] }],
    ['automatic tax', { automatic_tax: { enabled: true } }],
    ['default tax rates', { default_tax_rates: ['txr_extra'] }],
    ['subscription item tax rates', { items: { data: [{ price: { id: 'price_test' }, quantity: 1, tax_rates: ['txr_extra'] }] } }],
    ['an invoice item', { add_invoice_items: [{ price: 'price_extra' }] }],
    ['a trial', { trial_period_days: 7 }],
  ])('rejects subscriptions with %s', async (_label, over) => {
    subscribe(buyer, 'sub_invalid', over)
    expect(await send(event('invoice.paid', { id: 'in_sub_invalid' }))).toBe('not_ours')
    expect((await rows('select count(*)::int n from public.member_subscriptions'))[0].n).toBe(0)
  })

  it('rejects an invoice with extra lines, taxes, or discounts', async () => {
    subscribe(buyer)
    stripe.state.invoices.in_sub_1.lines = { data: [{ quantity: 1, price: { id: 'price_test' }, amount: 1999, currency: 'usd' }, { quantity: 1, price: { id: 'price_extra' }, amount: 100, currency: 'usd' }] }
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }))).toBe('not_ours')
    stripe.state.invoices.in_sub_1.lines = undefined
    stripe.state.invoices.in_sub_1.total_taxes = [{ amount: 1 }]
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }))).toBe('not_ours')
    expect((await rows('select count(*)::int n from public.member_subscriptions'))[0].n).toBe(0)
  })

  it.each([
    ['missing lines', undefined],
    ['paginated lines', { data: [{ quantity: 1, price: { id: 'price_test' }, amount: 1999, currency: 'usd' }], has_more: true }],
    ['malformed line', { data: [{ quantity: 1, price: null, amount: 1999, currency: 'usd' }], has_more: false }],
    ['unexpected charge', { data: [{ quantity: 1, price: { id: 'price_test' }, amount: 2099, currency: 'usd' }], has_more: false }],
    ['quantity mismatch', { data: [{ quantity: 2, price: { id: 'price_test' }, amount: 1999, currency: 'usd' }], has_more: false }],
    ['currency mismatch', { data: [{ quantity: 1, price: { id: 'price_test' }, amount: 1999, currency: 'eur' }], has_more: false }],
    ['amount mismatch', { data: [{ quantity: 1, price: { id: 'price_test' }, amount: 1900, currency: 'usd' }], has_more: false }],
    ['price mismatch', { data: [{ quantity: 1, price: { id: 'price_other' }, amount: 1999, currency: 'usd' }], has_more: false }],
  ])('rejects %s invoice evidence without granting or corrupting membership', async (_label, lines) => {
    subscribe(buyer)
    stripe.state.invoices.in_sub_1.lines = lines
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }))).toBe('not_ours')
    expect((await rows('select count(*)::int n from public.member_subscriptions'))[0].n).toBe(0)

    await activate(buyer, 'sub_existing')
    const before = await row('sub_existing')
    stripe.state.invoices.in_sub_existing.lines = lines
    expect(await send(event('invoice.payment_failed', { id: 'in_sub_existing' }, NOW + 1))).toBe('not_ours')
    expect(await row('sub_existing')).toEqual(before)
  })

  it('processes complete single-line paid and failed invoices', async () => {
    expect(await activate(buyer)).toBe('applied')
    expect((await row()).status).toBe('active')
    stripe.state.subs.sub_1.status = 'past_due'
    expect(await send(event('invoice.payment_failed', { id: 'in_sub_1' }, NOW + 1))).toBe('applied')
    expect((await row()).status).toBe('past_due')
  })

  it('rejects a subscription whose Stripe customer belongs to another profile', async () => {
    stripe.customers.retrieve = async () => ({ id: 'cus_1', metadata: { purpose: PURPOSE, profile_id: student } })
    subscribe(buyer)
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }))).toBe('not_ours')
    expect((await rows('select count(*)::int n from public.member_subscriptions'))[0].n).toBe(0)
  })

  it.each([
    ['missing customer metadata', () => { stripe.state.customer.metadata = {} }],
    ['mismatched customer profile metadata', () => { stripe.state.customer.metadata = { purpose: PURPOSE, profile_id: student } }],
    ['missing subscription metadata', () => { stripe.state.subs.sub_1.metadata = {} }],
    ['mismatched subscription profile metadata', () => { stripe.state.subs.sub_1.metadata = { purpose: PURPOSE, profile_id: student } }],
  ])('fails closed for %s', async (_label, corrupt) => {
    subscribe(buyer)
    corrupt()
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }))).toBe('not_ours')
    expect((await rows('select count(*)::int n from public.member_subscriptions'))[0].n).toBe(0)
  })

  it('accepts matching purpose and profile metadata on both Stripe objects', async () => {
    expect(await activate(buyer)).toBe('applied')
    expect((await row()).profile_id).toBe(buyer)
    expect((await access(buyer)).membership).toBe('active')
  })

  it('fails closed for portal and cancellation when ownership metadata is missing', async () => {
    await activate(buyer)
    stripe.state.customer.metadata = {}
    await expect(createPortalSession(deps, buyer)).rejects.toMatchObject({ code: 'customer_mismatch' })
    await expect(cancelAtPeriodEnd(deps, buyer)).rejects.toMatchObject({ code: 'customer_mismatch' })

    stripe.state.customer.metadata = { purpose: PURPOSE, profile_id: buyer }
    stripe.state.subs.sub_1.metadata = {}
    await expect(cancelAtPeriodEnd(deps, buyer)).rejects.toMatchObject({ code: 'subscription_mismatch' })
  })

  it('cancels at period end, keeping access until then', async () => {
    await activate(buyer)
    await cancelAtPeriodEnd(deps, buyer)
    expect(stripe.state.updates).toEqual([['sub_1', { cancel_at_period_end: true }]])
    expect(await send(event('customer.subscription.updated', { id: 'sub_1' }, NOW + 1))).toBe('applied')
    expect((await access(buyer)).membership).toBe('canceling')
    stripe.state.subs.sub_1.cancel_at_period_end = false
    await send(event('customer.subscription.updated', { id: 'sub_1' }, NOW + 2))
    expect((await access(buyer)).membership).toBe('active')
  })
})

describe('lifecycle', () => {
  it('activates once, whatever the order or number of deliveries', async () => {
    subscribe(buyer)
    const paid = event('invoice.paid', { id: 'in_sub_1' }, NOW)
    expect(await send(event('customer.subscription.updated', { id: 'sub_1' }, NOW + 5))).toBe('ignored')
    expect(await send(paid)).toBe('applied')
    expect(await send(paid)).toBe('duplicate')
    expect(await send(event('checkout.session.completed', { mode: 'subscription', subscription: 'sub_1', payment_status: 'paid', metadata: { purpose: PURPOSE, profile_id: buyer } }, NOW + 1))).toBe('applied')
    expect((await access(buyer)).membership).toBe('active')
    expect((await rows('select count(*)::int n from public.member_subscriptions'))[0].n).toBe(1)
  })

  it('renews, fails into a grace window that retries do not extend, and recovers', async () => {
    await activate(buyer)
    stripe.state.invoices.in_sub_1.billing_reason = 'subscription_cycle'
    stripe.state.subs.sub_1.current_period_end = NOW + 60 * DAY
    await send(event('invoice.paid', { id: 'in_sub_1' }, NOW + 1))
    expect(Date.parse((await row()).current_period_end.toISOString())).toBe((NOW + 60 * DAY) * 1000)

    stripe.state.subs.sub_1.status = 'past_due'
    await send(event('invoice.payment_failed', { id: 'in_sub_1' }, NOW + 2))
    const grace = (await row()).grace_until
    expect((await access(buyer)).membership).toBe('grace')
    expect(await send(event('invoice.payment_failed', { id: 'in_sub_1' }, NOW + 3 * DAY))).toBe('ignored')
    expect((await row()).grace_until).toEqual(grace)

    stripe.state.subs.sub_1.status = 'active'
    await send(event('invoice.paid', { id: 'in_sub_1' }, NOW + 4 * DAY))
    expect((await access(buyer)).membership).toBe('active')
    expect((await row()).grace_until).toBeNull()
  })

  it('keeps an active renewal open during a delayed paid-invoice webhook, but not past the boundary', async () => {
    await activate(buyer)
    stripe.state.invoices.in_sub_1.billing_reason = 'subscription_cycle'
    stripe.state.subs.sub_1.current_period_end = NOW - 23 * 60 * 60
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }, NOW))).toBe('applied')
    expect((await access(buyer)).membership).toBe('active')

    stripe.state.subs.sub_1.current_period_end = NOW - 25 * 60 * 60
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }, NOW + 1))).toBe('applied')
    expect((await access(buyer)).membership).toBe('expired')
  })

  it('expires, stays expired when a late invoice arrives, and reactivates as a new subscription', async () => {
    await activate(buyer)
    stripe.state.subs.sub_1.status = 'canceled'
    await send(event('customer.subscription.deleted', { id: 'sub_1' }, NOW + 10))
    expect((await access(buyer)).membership).toBe('expired')
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }, NOW + 10))).toBe('ignored')
    await createCheckout(deps, { id: buyer })
    expect(stripe.state.sessions.at(-1).params.customer).toBe('cus_1')
    await activate(buyer, 'sub_2')
    expect((await access(buyer)).membership).toBe('active')
  })

  it('refund removes member access, stops billing, and leaves the standalone purchase', async () => {
    deps.config = { ...config, testerIds: [student] }
    await activate(student)
    expect((await access(student)).has('ask_andrew')).toBe(true)
    stripe.state.charges.ch_sub_1.refunded = true
    expect(await send(event('charge.refunded', { id: 'ch_sub_1' }, NOW + 5))).toBe('applied')
    const after = await access(student)
    expect(after.membership).toBe('revoked')
    expect(after.has('ask_andrew')).toBe(false)
    expect(after.has('private_checkride_pack')).toBe(true)
    expect(stripe.state.subs.sub_1.cancel_at_period_end).toBe(true)
  })

  it('applies a refund that arrives after a newer event', async () => {
    await activate(buyer)
    await send(event('invoice.paid', { id: 'in_sub_1' }, NOW + 100))
    stripe.state.charges.ch_sub_1.refunded = true
    expect(await send(event('charge.refunded', { id: 'ch_sub_1' }, NOW + 50))).toBe('applied')
    expect((await access(buyer)).membership).toBe('revoked')
  })

  it('ignores partial refunds and refunds of standalone purchases', async () => {
    await activate(buyer)
    expect(await send(event('charge.refunded', { id: 'ch_sub_1' }))).toBe('ignored')
    stripe.state.charges.ch_prep = { id: 'ch_prep', invoice: null, refunded: true }
    expect(await send(event('charge.refunded', { id: 'ch_prep' }))).toBe('not_ours')
    expect((await access(buyer)).membership).toBe('active')
  })

  it('suspends disputed membership access, then restores otherwise-valid access without restarting billing', async () => {
    await activate(buyer)
    stripe.state.subs.sub_1.cancel_at_period_end = true
    await send(event('customer.subscription.updated', { id: 'sub_1' }, NOW + 1))
    await send(event('charge.dispute.created', { charge: 'ch_sub_1' }, NOW + 2))
    expect((await access(buyer)).membership).toBe('revoked')
    expect((await row()).cancel_at_period_end).toBe(true)
    expect(await send(event('charge.dispute.closed', { charge: 'ch_sub_1', status: 'lost' }, NOW + 3))).toBe('ignored')
    await send(event('charge.dispute.closed', { charge: 'ch_sub_1', status: 'won' }, NOW + 4))
    const restored = await row()
    expect(restored.revoked_at).toBeNull()
    expect(restored.cancel_at_period_end).toBe(true)
    expect(stripe.state.updates).toEqual([])
    expect((await access(buyer)).membership).toBe('canceling')
  })

  it('does not restore a membership after a full refund, even if a later dispute is won', async () => {
    await activate(buyer)
    stripe.state.charges.ch_sub_1.refunded = true
    await send(event('charge.refunded', { id: 'ch_sub_1' }, NOW + 1))
    await send(event('charge.dispute.closed', { charge: 'ch_sub_1', status: 'won' }, NOW + 2))
    expect((await access(buyer)).membership).toBe('revoked')
    expect((await row()).revoked_reason).toBe('refunded')
  })

  it('database keeps a revocation when a concurrent writer carries stale state', async () => {
    await activate(buyer)
    await send(event('charge.dispute.created', { charge: 'ch_sub_1' }, NOW + 1))
    await client().rpc('record_membership_event', {
      p_provider: 'stripe', p_event_id: 'evt_race', p_event_type: 'subscription_renewed', p_subscription_id: 'sub_1',
      p_occurred_at: new Date((NOW + 9) * 1000).toISOString(), p_status: 'active', p_current_period_end: null,
      p_cancel_at_period_end: false, p_grace_until: null, p_revoked_at: null, p_revoked_reason: null,
    })
    expect((await row()).revoked_at).not.toBeNull()
  })

  it('leaves unrelated subscriptions alone', async () => {
    subscribe(buyer, 'sub_old', { metadata: {} })
    expect(await send(event('invoice.paid', { id: 'in_sub_old' }))).toBe('not_ours')
    expect((await rows('select count(*)::int n from public.member_subscriptions'))[0].n).toBe(0)
  })

  it('reconciliation repairs a missed cancellation and is repeatable', async () => {
    await activate(buyer)
    stripe.state.subs.sub_1.status = 'canceled'
    expect(await reconcile(deps)).toMatchObject([{ type: 'subscription_ended', outcome: 'applied' }])
    expect(await reconcile(deps)).toEqual([])
    expect((await access(buyer)).membership).toBe('expired')
  })


  it('reconciliation discovers a missed full refund and leaves standalone access intact', async () => {
    deps.config = { ...config, testerIds: [student] }
    await activate(student)
    stripe.state.charges.ch_sub_1.refunded = true
    expect(await reconcile(deps)).toMatchObject([{ type: 'payment_refunded', outcome: 'applied' }])
    expect((await access(student)).membership).toBe('revoked')
    expect((await access(student)).has('private_checkride_pack')).toBe(true)
    expect(stripe.state.subs.sub_1.cancel_at_period_end).toBe(true)
  })

  it('records an ownership mismatch and still reconciles a valid subscription', async () => {
    await activate(buyer, 'sub_bad')
    deps.config = { ...config, testerIds: [student] }
    await activate(student, 'sub_valid')
    stripe.state.subs.sub_valid.status = 'canceled'
    stripe.state.subs.sub_bad.metadata = { purpose: PURPOSE, profile_id: student }
    const results = await reconcile(deps)
    expect(results).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'validation', outcome: 'ownership_mismatch' }),
      expect.objectContaining({ type: 'subscription_ended', outcome: 'applied' }),
    ]))
    expect((await access(student)).membership).toBe('expired')
  })

  it('records repeated Stripe retrieval failure and does not throw or grant access', async () => {
    await activate(buyer)
    stripe.subscriptions.retrieve = async () => { throw new Error('provider unavailable') }
    await expect(reconcile(deps)).resolves.toEqual([
      expect.objectContaining({ type: 'retrieve', outcome: 'retrieval_failed' }),
    ])
    expect((await access(buyer)).membership).toBe('active')
  })

  it('runs the deterministic synthetic webhook matrix without cross-source entitlement loss', async () => {
    deps.config = { ...config, testerIds: [student] }
    await activate(student)
    const baseline = await access(student)
    expect(baseline.has('private_checkride_pack')).toBe(true)

    // Renewal and failed-payment recovery are distinct events; duplicate failure
    // delivery must not extend the original grace window.
    stripe.state.invoices.in_sub_1.billing_reason = 'subscription_cycle'
    stripe.state.subs.sub_1.current_period_end = NOW + 60 * DAY
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }, NOW + 1))).toBe('applied')
    stripe.state.subs.sub_1.status = 'past_due'
    expect(await send(event('invoice.payment_failed', { id: 'in_sub_1' }, NOW + 2))).toBe('applied')
    const grace = (await row()).grace_until
    expect(await send(event('invoice.payment_failed', { id: 'in_sub_1' }, NOW + 3))).toBe('ignored')
    expect((await row()).grace_until).toEqual(grace)
    stripe.state.subs.sub_1.status = 'active'

    // Cancellation remains paid-through, while a partial refund is ignored.
    stripe.state.subs.sub_1.cancel_at_period_end = true
    expect(await send(event('customer.subscription.updated', { id: 'sub_1' }, NOW + 5))).toBe('applied')
    expect((await access(student)).membership).toMatch(/canceling|grace/)
    expect(await send(event('charge.refunded', { id: 'ch_sub_1' }, NOW + 6))).toBe('ignored')
    expect((await access(student)).has('private_checkride_pack')).toBe(true)

    // Open dispute suspends access; a won dispute restores only the disputed
    // source and preserves the scheduled cancellation. Full refund wins over a
    // later dispute win and remains revoked.
    expect(await send(event('charge.dispute.created', { charge: 'ch_sub_1' }, NOW + 7))).toBe('applied')
    expect((await access(student)).membership).toBe('revoked')
    expect(await send(event('charge.dispute.closed', { charge: 'ch_sub_1', status: 'won' }, NOW + 8))).toBe('applied')
    expect((await access(student)).membership).toMatch(/canceling|grace/)
    stripe.state.charges.ch_sub_1.refunded = true
    const fullRefund = event('charge.refunded', { id: 'ch_sub_1' }, NOW + 9)
    expect(await send(fullRefund)).toBe('applied')
    expect(await send(event('charge.dispute.closed', { charge: 'ch_sub_1', status: 'won' }, NOW + 10))).toBe('applied')
    expect((await access(student)).membership).toBe('revoked')
    expect((await access(student)).has('private_checkride_pack')).toBe(true)

    // Redelivery is idempotent and a stale renewal cannot reopen a refund.
    const duplicate = fullRefund

    expect(await send(duplicate)).toBe('duplicate')
    expect(await send(event('invoice.paid', { id: 'in_sub_1' }, NOW - 1))).toBe('stale')
    expect((await access(student)).membership).toBe('revoked')
  })
})

describe('server-confirmed purchase tracking (v201)', () => {
  const purchases = () => rows(`select profile_id, properties from public.analytics_events where event_name = 'purchase_completed'`)
  beforeAll(async () => {
    await db.exec(`
      create table public.analytics_events (id uuid primary key default gen_random_uuid(), event_name text not null, anon_id text, profile_id uuid, properties jsonb, created_at timestamptz not null default now());
      create unique index on public.analytics_events ((properties->>'session_id')) where event_name = 'purchase_completed' and properties ? 'session_id';
    `)
    await db.exec(readFileSync('../supabase/migrations/20261230052653_v201_membership_purchase_tracking.sql', 'utf8'))
  })
  beforeEach(async () => { await db.exec(`truncate public.analytics_events`) })
  const confirm = async (profile) => {
    await db.query(`select set_config('test.user', $1, false)`, [profile])
    return (await rows(`select public.membership_purchase_confirmation() as out`))[0].out
  }

  it('records one attributed purchase per subscription across duplicate events and renewals', async () => {
    await db.query(`insert into public.analytics_events (event_name, anon_id, profile_id, properties) values ('checkout_started', 'anon-1', $1, '{"product":"membership","campaign":"spring","traffic_source":"meta"}')`, [buyer])
    subscribe(buyer)
    stripe.state.subs.sub_1.status = 'active'
    expect(await confirm(buyer)).toBeNull()
    const paid = event('invoice.paid', { id: 'in_sub_1' })
    await send(paid)
    await send(paid)
    await send(event('checkout.session.completed', { id: 'cs_1', mode: 'subscription', payment_status: 'paid', subscription: 'sub_1', metadata: { purpose: PURPOSE, profile_id: buyer } }, NOW + 1))
    stripe.state.invoices.in_sub_1.billing_reason = 'subscription_cycle'
    await send(event('invoice.paid', { id: 'in_sub_1' }, NOW + 2))
    const found = await purchases()
    expect(found).toHaveLength(1)
    const { id } = await row()
    expect(found[0].properties).toMatchObject({ product: 'membership', price: 19.99, campaign: 'spring', traffic_source: 'meta', session_id: `membership_${id}` })
    expect(await confirm(buyer)).toEqual({ id: `membership_${id}`, tier: 'monthly', price: 19.99 })
    expect(await confirm(student)).toBeNull()
  })

  it('records nothing for an unpaid subscription and never blocks activation', async () => {
    subscribe(buyer, 'sub_1', { status: 'incomplete' })
    stripe.state.invoices.in_sub_1.status = 'open'
    await send(event('invoice.paid', { id: 'in_sub_1' }))
    expect(await purchases()).toHaveLength(0)
    await db.exec(`alter table public.analytics_events rename to analytics_events_gone`)
    try {
      await activate(buyer, 'sub_2')
      expect((await row('sub_2')).status).toBe('active')
    } finally {
      await db.exec(`alter table public.analytics_events_gone rename to analytics_events`)
    }
  })
})
