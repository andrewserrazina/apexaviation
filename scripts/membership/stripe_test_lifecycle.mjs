#!/usr/bin/env node
// APEX-MEM-001: runs the membership lifecycle against real Stripe TEST mode,
// with a test clock, synthetic customers, test cards and a throwaway local
// database. Touches no production system. Refuses a live key.
//
// Setup (from portal/): npm i --no-save stripe@14
// Run:  STRIPE_MEMBERSHIP_SECRET_KEY=sk_test_... \
//       node --experimental-strip-types ../scripts/membership/stripe_test_lifecycle.mjs
import { createRequire } from 'node:module'
import { membershipDb, supabaseLike } from '../../portal/test/helpers/membershipDb.mjs'
import { billingConfig, createCheckout, handleStripeEvent, PURPOSE } from '../../portal/supabase/functions/_shared/membershipBilling.ts'
import { supabaseStore } from '../../portal/supabase/functions/_shared/membershipStore.ts'
import { loadResolvedAccess } from '../../portal/supabase/functions/_shared/entitlementsLoader.ts'

const key = process.env.STRIPE_MEMBERSHIP_SECRET_KEY ?? ''
if (!/^(sk|rk)_test_/.test(key)) throw new Error('A Stripe TEST key is required in STRIPE_MEMBERSHIP_SECRET_KEY')
const Stripe = createRequire(new URL('../../portal/package.json', import.meta.url))('stripe')
const stripe = new Stripe(key, { apiVersion: '2023-10-16' })
if ((await stripe.balance.retrieve()).livemode !== false) throw new Error('Stripe reports live mode. Stopping.')

// Reuse the test price if it exists; otherwise create clearly labeled test objects.
const LOOKUP = 'apex_all_access_test_monthly'
const price = (await stripe.prices.list({ lookup_keys: [LOOKUP], active: true })).data[0]
  ?? await stripe.prices.create({
    currency: 'usd', unit_amount: 1999, recurring: { interval: 'month' }, lookup_key: LOOKUP,
    product_data: { name: '[TEST] Apex Advantage All-Access Membership', metadata: { purpose: PURPOSE, test_only: 'true' } },
  })

const db = await membershipDb()
const client = supabaseLike(db)
const profile = (await db.query('insert into public.profiles (checkride_prep_unlocked) values (true) returning id')).rows[0].id
const config = billingConfig({
  MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_CONTROLLED_TEST_MODE: 'true', STRIPE_MEMBERSHIP_SECRET_KEY: key, STRIPE_MEMBERSHIP_PRICE_ID: price.id,
  MEMBERSHIP_APP_ORIGIN: 'https://example.test', MEMBERSHIP_TEST_PROFILE_IDS: profile,
})
const deps = { stripe, store: supabaseStore(client), config }
const secret = 'whsec_local_harness_only'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const started = Math.floor(Date.now() / 1000) - 5
const seen = new Set()
const history = []
let clock = await stripe.testHelpers.testClocks.create({ frozen_time: started, name: 'apex-mem-001' })
let failures = 0

async function deliver(event) {
  // Same verification the deployed webhook uses.
  const payload = JSON.stringify(event)
  const header = stripe.webhooks.generateTestHeaderString({ payload, secret })
  return handleStripeEvent(deps, await stripe.webhooks.constructEventAsync(payload, header, secret))
}
async function drain() {
  await sleep(6000)
  const events = []
  for await (const e of stripe.events.list({ created: { gte: started }, limit: 100 })) if (!seen.has(e.id)) events.push(e)
  for (const e of events.reverse()) {
    seen.add(e.id)
    history.push(e)
    await deliver(e)
  }
}
async function check(step, expected) {
  await drain()
  const access = await loadResolvedAccess(client, profile, { membershipEnabled: true, now: new Date(clock.frozen_time * 1000) })
  const ok = access.membership === expected && access.has('private_checkride_pack')
  if (!ok) failures += 1
  console.log(`${ok ? 'PASS' : 'FAIL'} ${step}: membership=${access.membership} (expected ${expected}), standalone=${access.has('private_checkride_pack')}`)
}
async function advance(days) {
  await stripe.testHelpers.testClocks.advance(clock.id, { frozen_time: clock.frozen_time + days * 86_400 })
  do { await sleep(3000); clock = await stripe.testHelpers.testClocks.retrieve(clock.id) } while (clock.status !== 'ready')
}
async function card(customer, method) {
  const pm = await stripe.paymentMethods.attach(method, { customer })
  await stripe.customers.update(customer, { invoice_settings: { default_payment_method: pm.id } })
}
async function subscribe(method) {
  const customer = await stripe.customers.create({ test_clock: clock.id, name: 'Synthetic Test Member' })
  await card(customer.id, method)
  const sub = await stripe.subscriptions.create({ customer: customer.id, items: [{ price: price.id }], metadata: { purpose: PURPOSE, profile_id: profile } })
  return { customer: customer.id, sub: sub.id }
}
const chargeOf = async (sub) => (await stripe.invoices.retrieve((await stripe.subscriptions.retrieve(sub)).latest_invoice)).charge

try {
  console.log('checkout session:', (await createCheckout(deps, { id: profile, email: 'synthetic@example.test' })).url ? 'created' : 'missing')
  const first = await subscribe('pm_card_visa')
  await check('activation', 'active')
  await advance(32)
  await check('renewal', 'active')
  await card(first.customer, 'pm_card_chargeCustomerFail')
  await advance(31)
  await check('failed payment (grace)', 'grace')
  await card(first.customer, 'pm_card_visa')
  await stripe.invoices.pay((await stripe.subscriptions.retrieve(first.sub)).latest_invoice)
  await check('recovery', 'active')
  await stripe.subscriptions.update(first.sub, { cancel_at_period_end: true })
  await check('cancellation scheduled', 'canceling')
  await advance(40)
  await check('expiration', 'expired')

  const second = await subscribe('pm_card_visa')
  await check('reactivation', 'active')
  await stripe.refunds.create({ charge: await chargeOf(second.sub) })
  await check('refund', 'revoked')

  await stripe.subscriptions.cancel(second.sub)
  const third = await subscribe('pm_card_createDispute')
  await sleep(10_000)
  await check('dispute opened', 'revoked')
  const dispute = (await stripe.disputes.list({ charge: await chargeOf(third.sub) })).data[0]
  await stripe.disputes.update(dispute.id, { evidence: { uncategorized_text: 'winning_evidence' }, submit: true })
  await sleep(10_000)
  await check('dispute won', 'canceling')

  const before = JSON.stringify((await db.query('select * from public.member_subscriptions order by stripe_subscription_id')).rows)
  for (const e of [...history].reverse()) await deliver(e)
  const after = JSON.stringify((await db.query('select * from public.member_subscriptions order by stripe_subscription_id')).rows)
  if (before !== after) failures += 1
  console.log(`${before === after ? 'PASS' : 'FAIL'} all ${history.length} events redelivered out of order: no change`)
} finally {
  await stripe.testHelpers.testClocks.del(clock.id)
}
console.log(failures ? `${failures} step(s) failed` : 'All steps passed')
process.exit(failures ? 1 : 0)
