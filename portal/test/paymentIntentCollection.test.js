// PAY01-E -- create-payment-intent/index.ts and pay01-stripe-webhook/
// index.ts's payment_intent.succeeded/payment_intent.payment_failed
// handlers (moved there from the combined stripe-webhook in PAY01-R2
// #3). Deno/Stripe/Supabase edge functions aren't executed under
// vitest in this repo; this asserts against the real source text/
// structure, the same established pattern as checkoutObservability.
// test.js and setupIntentEnrollment.test.js.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const piSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/create-payment-intent/index.ts'), 'utf8').replace(/\r\n/g, '\n')
const webhookSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/pay01-stripe-webhook/index.ts'), 'utf8').replace(/\r\n/g, '\n')
const legacyWebhookSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/stripe-webhook/index.ts'), 'utf8').replace(/\r\n/g, '\n')

describe('create-payment-intent: custom Apex-owned invoicing, never Stripe Invoicing', () => {
  it('never calls the Stripe Invoicing API', () => {
    expect(piSource).not.toMatch(/stripe\.invoices\./)
    expect(piSource).not.toMatch(/stripe\.invoiceItems\./)
  })

  it('creates a PaymentIntent against an invoice this codebase already finalized, not a Stripe-side invoice', () => {
    expect(piSource).toContain('stripe.paymentIntents.create')
    expect(piSource).toContain("invoice_status !== 'finalized'")
  })
})

describe('create-payment-intent: financial activation feature flag', () => {
  it('reads the same PAY01_PAYMENTS_ENABLED flag as create-setup-intent, checked before anything else', () => {
    expect(piSource).toMatch(/PAY01_PAYMENTS_ENABLED\s*=\s*Deno\.env\.get\('PAY01_PAYMENTS_ENABLED'\)\s*===\s*'true'/)
    const serveIdx = piSource.indexOf('serve(async (req)')
    const flagIdx = piSource.indexOf('if (!PAY01_PAYMENTS_ENABLED)', serveIdx)
    const createIdx = piSource.indexOf('stripe.paymentIntents.create', serveIdx)
    expect(flagIdx).toBeGreaterThan(serveIdx)
    expect(flagIdx).toBeLessThan(createIdx)
  })

  it('refuses with 503 when disabled', () => {
    const flagIdx = piSource.indexOf('if (!PAY01_PAYMENTS_ENABLED)')
    expect(piSource.slice(flagIdx, flagIdx + 150)).toContain('503')
  })
})

describe('create-payment-intent: duplicate-payment protection, same pattern as the legacy Checkout flow', () => {
  it('checks an existing stripe_payment_intent_id on the invoice against Stripe itself before creating a new one', () => {
    expect(piSource).toContain('stripe.paymentIntents.retrieve(invoice.stripe_payment_intent_id)')
    expect(piSource).toMatch(/requires_payment_method.*requires_confirmation.*requires_action.*processing/s)
  })

  it('blocks (409) and returns the existing client_secret while a prior PaymentIntent is still open', () => {
    const retrieveIdx = piSource.indexOf('stripe.paymentIntents.retrieve')
    const after = piSource.slice(retrieveIdx, retrieveIdx + 500)
    expect(after).toContain('status: 409')
    expect(after).toContain('existing.client_secret')
  })

  it('claims the invoice for the new PaymentIntent with the same race-safe "WHERE status <> paid" pattern used elsewhere', () => {
    expect(piSource).toContain(".from('invoices').update({ stripe_payment_intent_id: paymentIntent.id }).eq('id', invoiceId).neq('status', 'paid')")
  })

  it('creates the PaymentIntent before claiming the invoice with it (an unclaimed PaymentIntent is harmless; the reverse would not be)', () => {
    const createIdx = piSource.indexOf('stripe.paymentIntents.create(params)')
    const claimIdx = piSource.indexOf('stripe_payment_intent_id: paymentIntent.id')
    expect(createIdx).toBeGreaterThan(-1)
    expect(claimIdx).toBeGreaterThan(createIdx)
  })
})

describe('create-payment-intent: authorization and off-session charging', () => {
  it('only the invoice\'s own student or an admin may pay it', () => {
    expect(piSource).toContain('Not your invoice')
    expect(piSource).toContain('invoice.student_id !== userData.user.id')
  })

  it('an off-session charge against a saved payment method requires one to actually be on file, not an undefined payment_method sent to Stripe', () => {
    const idx = piSource.indexOf('if (useExistingPaymentMethod)')
    const block = piSource.slice(idx, idx + 600)
    expect(block).toContain('No saved payment method on file')
    expect(block).toContain('off_session = true')
  })
})

describe('pay01-stripe-webhook: payment_intent.succeeded / payment_intent.payment_failed, isolated from the combined endpoint (PAY01-R2 #3)', () => {
  it('both are routed through the dedicated pay01-stripe-webhook endpoint, not the Apex Advantage one', () => {
    expect(webhookSource).toContain("event.type === 'payment_intent.succeeded'")
    expect(webhookSource).toContain("event.type === 'payment_intent.payment_failed'")
    expect(webhookSource).toMatch(/PAY01_STRIPE_WEBHOOK_SECRET\s*=\s*Deno\.env\.get\('PAY01_STRIPE_WEBHOOK_SECRET'\)!/)
  })

  it('the combined endpoint no longer references these event types or their handlers at all', () => {
    expect(legacyWebhookSource).not.toContain('handlePaymentIntentSucceeded')
    expect(legacyWebhookSource).not.toContain('handlePaymentIntentFailed')
    expect(legacyWebhookSource).not.toMatch(/'payment_intent\.succeeded'|'payment_intent\.payment_failed'/)
  })

  it('handlePaymentIntentSucceeded calls record_invoice_payment() via rpc(), the function with no internal auth check and an explicit REVOKE from authenticated/anon', () => {
    const start = webhookSource.indexOf('async function handlePaymentIntentSucceeded')
    expect(start).toBeGreaterThan(-1)
    const fn = webhookSource.slice(start, start + 2000)
    expect(fn).toContain("supabase.rpc('record_invoice_payment'")
    expect(fn).toContain('p_invoice_id: invoiceId')
  })

  it('ignores a PaymentIntent with no invoice_id metadata rather than throwing on an unrelated future use of PaymentIntents', () => {
    const start = webhookSource.indexOf('async function handlePaymentIntentSucceeded')
    const fn = webhookSource.slice(start, start + 400)
    expect(fn).toMatch(/if \(!invoiceId\) return/)
  })

  it('handlePaymentIntentFailed calls record_invoice_payment_failure() via rpc(), not a direct table write', () => {
    const start = webhookSource.indexOf('async function handlePaymentIntentFailed')
    expect(start).toBeGreaterThan(-1)
    const fn = webhookSource.slice(start, start + 600)
    expect(fn).toContain("supabase.rpc('record_invoice_payment_failure'")
  })

  it('attempts to retrieve the fee breakdown from the underlying charge\'s balance_transaction for reconciliation, but does not fail the whole handler if that lookup fails', () => {
    const start = webhookSource.indexOf('async function handlePaymentIntentSucceeded')
    const fn = webhookSource.slice(start, webhookSource.indexOf('\n}\n', start))
    expect(fn).toContain('balance_transaction')
    expect(fn).toContain('try {')
    expect(fn).toContain('catch (err)')
  })
})
