// PAY01-D -- create-setup-intent/index.ts and pay01-stripe-webhook/
// index.ts's setup_intent.succeeded handler (moved there from the
// combined stripe-webhook in PAY01-R2 #3 -- see that function's header
// comment for the isolation rationale). Deno/Stripe/Supabase edge
// functions aren't executed under vitest in this repo (see
// checkoutObservability.test.js's own header comment); this asserts
// against the real source text/structure, the same established
// pattern, rather than trying to execute it.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const setupIntentSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/create-setup-intent/index.ts'), 'utf8')
const webhookSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/pay01-stripe-webhook/index.ts'), 'utf8')
const legacyWebhookSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/stripe-webhook/index.ts'), 'utf8')

describe('create-setup-intent: financial activation feature flag', () => {
  it('reads PAY01_PAYMENTS_ENABLED and requires the exact string "true" -- absent/anything else means disabled', () => {
    expect(setupIntentSource).toMatch(/PAY01_PAYMENTS_ENABLED\s*=\s*Deno\.env\.get\('PAY01_PAYMENTS_ENABLED'\)\s*===\s*'true'/)
  })

  it('checks the flag before doing anything else in the request handler -- not buried after auth or Stripe calls', () => {
    const serveIdx = setupIntentSource.indexOf('serve(async (req)')
    const flagCheckIdx = setupIntentSource.indexOf('if (!PAY01_PAYMENTS_ENABLED)', serveIdx)
    const authIdx = setupIntentSource.indexOf('getUser(token)', serveIdx)
    const stripeCallIdx = setupIntentSource.indexOf('stripe.customers.create', serveIdx)
    expect(flagCheckIdx).toBeGreaterThan(serveIdx)
    expect(flagCheckIdx).toBeLessThan(authIdx)
    expect(flagCheckIdx).toBeLessThan(stripeCallIdx)
  })

  it('refuses with 503 when disabled, not a silent no-op or a misleading 200', () => {
    const flagCheckIdx = setupIntentSource.indexOf('if (!PAY01_PAYMENTS_ENABLED)')
    const block = setupIntentSource.slice(flagCheckIdx, flagCheckIdx + 150)
    expect(block).toContain('503')
  })

  it('never calls any Stripe charge/PaymentIntent/invoice API -- a SetupIntent only saves a payment method, this function must never move money', () => {
    expect(setupIntentSource).not.toMatch(/stripe\.(paymentIntents|charges|invoices)\./)
  })
})

describe('create-setup-intent: Apex Ops customer identity, never shared with Apex Advantage', () => {
  it('reads/writes billing_customers, not member_subscriptions', () => {
    expect(setupIntentSource).toContain(".from('billing_customers')")
    expect(setupIntentSource).not.toContain(".from('member_subscriptions')")
  })

  it('reuses an existing Stripe customer for the profile rather than always creating a new one', () => {
    const createIdx = setupIntentSource.indexOf('stripe.customers.create')
    expect(createIdx).toBeGreaterThan(-1)
    const beforeCreate = setupIntentSource.slice(0, createIdx)
    expect(beforeCreate).toContain('if (!stripeCustomerId)')
  })

  it('handles the concurrent-first-enrollment race by re-fetching the winning row, not erroring or creating a duplicate Stripe customer silently', () => {
    expect(setupIntentSource).toContain('Another concurrent request for the same profile won this')
  })

  it('requires authentication before creating or reusing a customer', () => {
    const authIdx = setupIntentSource.indexOf('Missing Authorization header')
    const customerLookupIdx = setupIntentSource.indexOf(".from('billing_customers')")
    expect(authIdx).toBeGreaterThan(-1)
    expect(authIdx).toBeLessThan(customerLookupIdx)
  })
})

describe('pay01-stripe-webhook: setup_intent.succeeded, isolated from the combined endpoint (PAY01-R2 #3)', () => {
  it('is routed through the dedicated pay01-stripe-webhook endpoint, with its own signing secret', () => {
    expect(webhookSource).toMatch(/PAY01_STRIPE_WEBHOOK_SECRET\s*=\s*Deno\.env\.get\('PAY01_STRIPE_WEBHOOK_SECRET'\)!/)
    expect(webhookSource).not.toContain("Deno.env.get('STRIPE_WEBHOOK_SECRET')")
  })

  it('has its own idempotency ledger (pay01_webhook_events), not the Apex Advantage stripe_webhook_events table', () => {
    expect(webhookSource).toContain(".from('pay01_webhook_events')")
    expect(webhookSource).not.toContain("'stripe_webhook_events'")
  })

  it('the combined endpoint no longer handles any PAY01 event type or imports its handlers', () => {
    expect(legacyWebhookSource).not.toContain('handleSetupIntentSucceeded')
    expect(legacyWebhookSource).not.toContain('handlePaymentIntentSucceeded')
    expect(legacyWebhookSource).not.toContain('handlePaymentIntentFailed')
    expect(legacyWebhookSource).not.toMatch(/'setup_intent\.succeeded'|'payment_intent\.succeeded'|'payment_intent\.payment_failed'/)
  })

  it('handleSetupIntentSucceeded takes profile_id from the SetupIntent\'s own server-set metadata, not from anything the client could tamper with', () => {
    const start = webhookSource.indexOf('async function handleSetupIntentSucceeded')
    expect(start).toBeGreaterThan(-1)
    const fn = webhookSource.slice(start, start + 2000)
    expect(fn).toContain('setupIntent.metadata?.profile_id')
  })

  it('throws (does not silently ignore) when profile_id or payment_method is missing -- a malformed event must not be dropped quietly', () => {
    const start = webhookSource.indexOf('async function handleSetupIntentSucceeded')
    const fn = webhookSource.slice(start, start + 2000)
    expect(fn).toMatch(/if \(!profileId \|\| !paymentMethodId\)/)
    expect(fn).toContain('throw new Error')
  })

  it('upserts on stripe_payment_method_id so a retried webhook delivery is idempotent, not a duplicate insert', () => {
    const start = webhookSource.indexOf('async function handleSetupIntentSucceeded')
    const fn = webhookSource.slice(start, start + 2000)
    expect(fn).toContain(".from('payment_methods').upsert(")
    expect(fn).toContain("onConflict: 'stripe_payment_method_id'")
  })

  it('makes the first saved payment method the default automatically, but not a second one', () => {
    const start = webhookSource.indexOf('async function handleSetupIntentSucceeded')
    const fn = webhookSource.slice(start, start + 2000)
    expect(fn).toMatch(/if \(count === 1\)/)
  })
})
