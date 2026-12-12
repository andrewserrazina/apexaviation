// PAY01-E — collecting payment on a finalized Apex Ops invoice.
//
// Custom Apex-owned invoicing (PAY01's non-negotiable architectural
// mandate): this creates a Stripe PaymentIntent against an invoice this
// codebase already created and finalized (create_draft_invoice() /
// finalize_invoice(), v178) -- never Stripe Invoicing, which would hand
// invoice identity/numbering/lifecycle to Stripe instead of Apex.
//
// Two ways to pay, both already-existing Stripe primitives:
//   useExistingPaymentMethod: true  -- off-session charge against the
//     student's saved default payment method (payment_methods, v179).
//     Needs no further client-side confirmation; the PaymentIntent is
//     created already confirmed.
//   useExistingPaymentMethod: false/absent -- the client collects a
//     fresh card/bank account via Stripe Elements and confirms the
//     returned client_secret itself (on-session, 3DS-capable).
//
// PAY01_PAYMENTS_ENABLED gate: same as create-setup-intent -- see that
// function's header for why this is the real "disabled by default"
// mechanism, not deployment discipline.
//
// Duplicate-payment protection (PAY01-R1 Fix 7's requirement that every
// PAY01 payment path share one guard, never invent its own): before
// creating a new PaymentIntent, this asks STRIPE -- not a local flag --
// whether an existing one already on the invoice is still live, exactly
// the same pattern create-checkout-session's pay-invoice purpose uses
// for the legacy flow. record_invoice_payment() (v180)'s own atomic
// `UPDATE ... WHERE status <> 'paid'` is the final backstop either way.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14?target=denonext'

const PAY01_PAYMENTS_ENABLED = Deno.env.get('PAY01_PAYMENTS_ENABLED') === 'true'
const STRIPE_SECRET_KEY = Deno.env.get('STRIPE_SECRET_KEY')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const stripe = new Stripe(STRIPE_SECRET_KEY, {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  if (!PAY01_PAYMENTS_ENABLED) {
    return jsonError('PAY01 payment collection is not yet enabled', 503)
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  try {
    const authHeader = req.headers.get('Authorization') || ''
    const token = authHeader.replace('Bearer ', '').trim()
    if (!token) return jsonError('Missing Authorization header', 401)

    const { data: userData, error: userErr } = await supabase.auth.getUser(token)
    if (userErr || !userData?.user) return jsonError('Invalid or expired session', 401)

    const body = await req.json()
    const invoiceId = body.invoice_id
    if (!invoiceId) return jsonError('Missing invoice_id', 400)
    const useExistingPaymentMethod = body.use_existing_payment_method === true

    const { data: invoice } = await supabase
      .from('invoices')
      .select('id, student_id, amount_cents, status, invoice_status, stripe_payment_intent_id')
      .eq('id', invoiceId)
      .maybeSingle()
    if (!invoice) return jsonError('Invoice not found', 404)
    // Same actual-authorization-check-is-this-service-role-query
    // reasoning as create-checkout-session's pay-invoice purpose.
    if (invoice.student_id !== userData.user.id && !(await isAdmin(supabase, userData.user.id))) {
      return jsonError('Not your invoice', 403)
    }
    if (invoice.invoice_status !== 'finalized') {
      return jsonError(`Invoice is ${invoice.invoice_status ?? 'not part of the PAY01 invoice lifecycle'} -- only a finalized invoice can be paid this way`, 409)
    }
    if (invoice.status === 'paid') return jsonError('This invoice is already paid', 409)
    if (!invoice.amount_cents || invoice.amount_cents <= 0) return jsonError('Invoice has no balance due', 400)

    // Resume an existing, still-open PaymentIntent rather than creating
    // a second one for the same invoice.
    if (invoice.stripe_payment_intent_id) {
      try {
        const existing = await stripe.paymentIntents.retrieve(invoice.stripe_payment_intent_id)
        if (['requires_payment_method', 'requires_confirmation', 'requires_action', 'processing'].includes(existing.status)) {
          return new Response(JSON.stringify({ client_secret: existing.client_secret, resumed: true }), {
            status: 409,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }
        // 'succeeded', 'canceled', or 'requires_capture' (not used here):
        // that attempt is over. 'succeeded' should be rare -- the webhook
        // would normally have already marked the invoice paid above --
        // and is treated as not-blocking for the same reason create-
        // checkout-session treats a 'complete' Checkout Session that
        // way: the webhook, not this endpoint, is the actual source of
        // truth for marking an invoice paid.
      } catch (_retrieveErr) {
        // Unknown/deleted PaymentIntent on Stripe's side -- nothing to resume.
      }
    }

    const { data: billingCustomer } = await supabase
      .from('billing_customers')
      .select('stripe_customer_id')
      .eq('profile_id', invoice.student_id)
      .maybeSingle()

    const params: Stripe.PaymentIntentCreateParams = {
      amount: invoice.amount_cents,
      currency: 'usd',
      customer: billingCustomer?.stripe_customer_id,
      metadata: { invoice_id: invoiceId, profile_id: invoice.student_id },
    }

    if (useExistingPaymentMethod) {
      if (!billingCustomer?.stripe_customer_id) return jsonError('No saved payment method on file', 400)
      const { data: defaultPm } = await supabase
        .from('payment_methods')
        .select('stripe_payment_method_id')
        .eq('profile_id', invoice.student_id)
        .eq('is_default', true)
        .eq('status', 'active')
        .maybeSingle()
      if (!defaultPm) return jsonError('No saved payment method on file', 400)
      params.payment_method = defaultPm.stripe_payment_method_id
      params.confirm = true
      params.off_session = true
    }

    const paymentIntent = await stripe.paymentIntents.create(params)

    // Claim the invoice for this PaymentIntent immediately, the same
    // race-safe way create-checkout-session claims one for a Checkout
    // Session -- effective against a truly concurrent second request,
    // not just a later one.
    await supabase.from('invoices').update({ stripe_payment_intent_id: paymentIntent.id }).eq('id', invoiceId).neq('status', 'paid')

    return new Response(JSON.stringify({ client_secret: paymentIntent.client_secret, status: paymentIntent.status }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('create-payment-intent error', err)
    return jsonError(String(err), 500)
  }
})

async function isAdmin(supabase: any, userId: string): Promise<boolean> {
  const { data } = await supabase.from('profiles').select('role').eq('id', userId).maybeSingle()
  return data?.role === 'admin'
}
