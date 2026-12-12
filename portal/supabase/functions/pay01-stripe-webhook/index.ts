// Isolated Stripe webhook for Apex Ops (the flight school) — PAY01-R2 #3.
//
// Handles exactly three event types, all from the flight-school payment
// surface this session built, never anything Apex Advantage (the
// education platform) also uses:
//   'setup_intent.succeeded' — saves a payment_methods row (v179).
//   'payment_intent.succeeded' — marks the linked invoice paid via
//     record_invoice_payment() (v180) and records the fee/net split.
//   'payment_intent.payment_failed' — records the failed attempt via
//     record_invoice_payment_failure() (v180).
//
// Why a dedicated endpoint, not the existing combined stripe-webhook
// (PAY01-R2 #3's architecture review): the original PAY01-A discovery
// chose to route through the combined endpoint, reasoning that Stripe
// already dispatches by event type/object metadata and a second
// endpoint was "simpler operationally." On review, the operational
// simplicity of one endpoint is real but secondary to a sharper
// isolation boundary for a path that moves real money through a
// completely separate product (a physical flight school, not a
// digital course platform): a dedicated signing secret
// (PAY01_STRIPE_WEBHOOK_SECRET, never STRIPE_WEBHOOK_SECRET), a
// dedicated idempotency ledger (pay01_webhook_events, v182, never
// stripe_webhook_events), and a codebase that can never accidentally
// let a flight-school event fall through into Apex Advantage's
// subscription/checkout logic or vice versa, because they are no
// longer the same function body. A signature-verification bug, a
// webhook-secret rotation, or an idempotency-table incident on one
// product's payment path now has zero ability to affect the other's.
// The combined endpoint's three PAY01 handlers were removed from
// stripe-webhook/index.ts in this same change -- that file's own
// SETUP comment no longer lists these event types.
//
// Idempotency + retry: identical pattern to the combined webhook
// (Section 5 of that file) -- a row becomes 'processed' only once its
// handler returns without throwing; everything else stays eligible to
// run again on Stripe's own retry or a manual Dashboard "Resend".
//
// PAY01_PAYMENTS_ENABLED is deliberately NOT checked here, same
// reasoning as the combined webhook's setup_intent.succeeded handler:
// this function only ever RECORDS what Stripe already confirmed
// happened (a signature-verified event) -- the financial-activation
// gate belongs on the functions that INITIATE a charge
// (create-setup-intent, create-payment-intent), not on recording one
// that a gated function already, successfully, started.
//
// SETUP (Supabase Dashboard → Edge Functions → pay01-stripe-webhook →
// Secrets): STRIPE_SECRET_KEY, PAY01_STRIPE_WEBHOOK_SECRET (its own
// secret -- do not reuse STRIPE_WEBHOOK_SECRET from the combined
// endpoint). Then in Stripe Dashboard → Developers → Webhooks, add a
// SECOND endpoint at
//   https://<project-ref>.supabase.co/functions/v1/pay01-stripe-webhook
// listening for `setup_intent.succeeded`, `payment_intent.succeeded`,
// and `payment_intent.payment_failed` only -- then copy ITS signing
// secret into PAY01_STRIPE_WEBHOOK_SECRET above. Do not also leave
// these three event types subscribed on the original stripe-webhook
// endpoint in the Stripe Dashboard, or every event fires twice.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14?target=denonext'

const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY')!
const PAY01_STRIPE_WEBHOOK_SECRET = Deno.env.get('PAY01_STRIPE_WEBHOOK_SECRET')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const stripe = new Stripe(STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})
const cryptoProvider = Stripe.createSubtleCryptoProvider()

// Same reasoning as stripe-webhook/index.ts's own PermanentWebhookError:
// a condition that will never succeed on retry (an unrecognized event
// type reaching this endpoint, which should not happen given the
// Stripe Dashboard subscription list above, but is handled explicitly
// rather than assumed) returns 200 so Stripe stops retrying, while
// still being recorded as 'failed' for admin visibility.
class PermanentWebhookError extends Error {}

const MAX_FULFILLMENT_ATTEMPTS = 10

async function handleSetupIntentSucceeded(supabase: any, setupIntent: Stripe.SetupIntent) {
  const profileId = setupIntent.metadata?.profile_id as string | undefined
  const paymentMethodId = typeof setupIntent.payment_method === 'string' ? setupIntent.payment_method : setupIntent.payment_method?.id
  if (!profileId || !paymentMethodId) {
    throw new Error(`setup_intent.succeeded missing profile_id metadata or payment_method on SetupIntent ${setupIntent.id}`)
  }

  const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodId)
  const type = paymentMethod.type === 'us_bank_account' ? 'us_bank_account' : 'card'
  const brand = paymentMethod.card?.brand ?? (type === 'us_bank_account' ? paymentMethod.us_bank_account?.bank_name ?? null : null)
  const last4 = paymentMethod.card?.last4 ?? paymentMethod.us_bank_account?.last4 ?? null

  const { error } = await supabase.from('payment_methods').upsert({
    profile_id: profileId,
    stripe_payment_method_id: paymentMethodId,
    type,
    brand,
    last4,
    status: 'active',
  }, { onConflict: 'stripe_payment_method_id' })
  if (error) throw error

  const { count } = await supabase
    .from('payment_methods')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .eq('status', 'active')
  if (count === 1) {
    await supabase.from('payment_methods').update({ is_default: true }).eq('profile_id', profileId).eq('stripe_payment_method_id', paymentMethodId)
  }
}

async function handlePaymentIntentSucceeded(supabase: any, paymentIntent: Stripe.PaymentIntent) {
  const invoiceId = paymentIntent.metadata?.invoice_id as string | undefined
  if (!invoiceId) return // not a PAY01 invoice payment -- nothing for this handler to do

  let feeCents: number | null = null
  const chargeId = typeof paymentIntent.latest_charge === 'string' ? paymentIntent.latest_charge : paymentIntent.latest_charge?.id
  if (chargeId) {
    try {
      const charge = await stripe.charges.retrieve(chargeId, { expand: ['balance_transaction'] })
      const bt = charge.balance_transaction as Stripe.BalanceTransaction | null
      if (bt && typeof bt === 'object') feeCents = bt.fee
    } catch (err) {
      console.error('pay01-stripe-webhook: could not retrieve balance_transaction for fee reconciliation', err)
    }
  }

  const { error } = await supabase.rpc('record_invoice_payment', {
    p_invoice_id: invoiceId,
    p_stripe_payment_intent_id: paymentIntent.id,
    p_amount_cents: paymentIntent.amount_received,
    p_stripe_fee_cents: feeCents,
  })
  if (error) throw error
}

async function handlePaymentIntentFailed(supabase: any, paymentIntent: Stripe.PaymentIntent) {
  const invoiceId = paymentIntent.metadata?.invoice_id as string | undefined
  if (!invoiceId) return
  const { error } = await supabase.rpc('record_invoice_payment_failure', {
    p_invoice_id: invoiceId,
    p_stripe_payment_intent_id: paymentIntent.id,
    p_amount_cents: paymentIntent.amount,
    p_failure_reason: paymentIntent.last_payment_error?.message ?? 'unknown',
  })
  if (error) throw error
}

serve(async (req) => {
  const signature = req.headers.get('Stripe-Signature')
  const body = await req.text()

  let event: Stripe.Event
  try {
    event = await stripe.webhooks.constructEventAsync(body, signature!, PAY01_STRIPE_WEBHOOK_SECRET, undefined, cryptoProvider)
  } catch (err) {
    return new Response(`Webhook signature verification failed: ${err}`, { status: 400 })
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  // Idempotency + retry -- own ledger (pay01_webhook_events, v182),
  // identical logic to the combined webhook's, intentionally: this is
  // a proven pattern, not a place to improvise a thinner version just
  // because the event surface is smaller.
  let attemptCount = 1
  const { error: insertErr } = await supabase
    .from('pay01_webhook_events')
    .insert({ event_id: event.id, event_type: event.type, status: 'processing', attempt_count: 1 })
  if (insertErr) {
    const { data: existing, error: lookupErr } = await supabase
      .from('pay01_webhook_events')
      .select('status, attempt_count')
      .eq('event_id', event.id)
      .maybeSingle()
    if (lookupErr || !existing) {
      console.error('pay01-stripe-webhook: could not resolve existing event row after insert conflict', insertErr, lookupErr)
      return new Response(JSON.stringify({ received: true, error: 'event lookup failed' }), { status: 500 })
    }
    if (existing.status === 'processed') {
      return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200 })
    }
    if (existing.status === 'processing') {
      return new Response(JSON.stringify({ received: true, in_progress: true }), { status: 409 })
    }
    if (existing.attempt_count >= MAX_FULFILLMENT_ATTEMPTS) {
      console.error(`pay01-stripe-webhook: event ${event.id} exceeded ${MAX_FULFILLMENT_ATTEMPTS} fulfillment attempts -- giving up, needs manual review`)
      return new Response(JSON.stringify({ received: true, gave_up: true }), { status: 200 })
    }
    attemptCount = existing.attempt_count + 1
    const { data: claimed, error: claimErr } = await supabase
      .from('pay01_webhook_events')
      .update({ status: 'processing', attempt_count: attemptCount })
      .eq('event_id', event.id)
      .eq('status', 'failed')
      .select('event_id')
      .maybeSingle()
    if (claimErr || !claimed) {
      return new Response(JSON.stringify({ received: true, in_progress: true }), { status: 409 })
    }
  }

  try {
    if (event.type === 'setup_intent.succeeded') {
      await handleSetupIntentSucceeded(supabase, event.data.object as Stripe.SetupIntent)
    } else if (event.type === 'payment_intent.succeeded') {
      await handlePaymentIntentSucceeded(supabase, event.data.object as Stripe.PaymentIntent)
    } else if (event.type === 'payment_intent.payment_failed') {
      await handlePaymentIntentFailed(supabase, event.data.object as Stripe.PaymentIntent)
    } else {
      // Not retryable -- no future delivery of this same event will
      // ever carry a different, recognized type on this endpoint.
      throw new PermanentWebhookError(`Unexpected event type on pay01-stripe-webhook: ${event.type}`)
    }

    await supabase.from('pay01_webhook_events').update({ status: 'processed', processed_at: new Date().toISOString(), last_error: null }).eq('event_id', event.id)
    return new Response(JSON.stringify({ received: true }), { status: 200 })
  } catch (err) {
    const isPermanent = err instanceof PermanentWebhookError
    console.error('pay01-stripe-webhook processing error', { event_id: event.id, event_type: event.type, attempt: attemptCount, permanent: isPermanent, err })
    await supabase.from('pay01_webhook_events').update({ status: 'failed', last_error: String(err) }).eq('event_id', event.id)
    return new Response(JSON.stringify({ received: true, error: String(err) }), { status: isPermanent ? 200 : 500 })
  }
})
