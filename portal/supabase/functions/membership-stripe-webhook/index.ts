// APEX-MEM-001/MEM-007: dedicated membership webhook, separate from the
// live stripe-webhook (its own key and signing secret, as PAY01 does).
// NOT DEPLOYED.
//
// Events to subscribe, with endpoint API version 2023-10-16:
//   checkout.session.completed, invoice.paid, invoice.payment_failed,
//   customer.subscription.updated, customer.subscription.deleted,
//   charge.refunded, charge.dispute.created, charge.dispute.closed
//
// A request with header x-reconcile-secret runs reconciliation instead.
//
// Env: as the membership function, plus STRIPE_MEMBERSHIP_WEBHOOK_SECRET and
// MEMBERSHIP_RECONCILE_SECRET.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14?target=denonext'
import { billingConfig, BillingError, handleStripeEvent, reconcile } from '../_shared/membershipBilling.ts'
import { supabaseStore } from '../_shared/membershipStore.ts'

const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

serve(async (req) => {
  const env = Deno.env.toObject()
  const config = billingConfig(env)
  const signingSecret = env.STRIPE_MEMBERSHIP_WEBHOOK_SECRET
  if (!config || !signingSecret) return reply({ error: 'Not found' }, 404)

  const stripe = new Stripe(env.STRIPE_MEMBERSHIP_SECRET_KEY, { apiVersion: '2023-10-16', httpClient: Stripe.createFetchHttpClient() })
  const store = supabaseStore(createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY))

  try {
    const reconcileSecret = req.headers.get('x-reconcile-secret')
    if (reconcileSecret !== null) {
      if (!env.MEMBERSHIP_RECONCILE_SECRET || reconcileSecret !== env.MEMBERSHIP_RECONCILE_SECRET) return reply({ error: 'Unauthorized' }, 401)
      return reply({ results: await reconcile({ stripe, store, config }) })
    }

    const body = await req.text()
    let event
    try {
      event = await stripe.webhooks.constructEventAsync(
        body, req.headers.get('Stripe-Signature') ?? '', signingSecret, undefined, Stripe.createSubtleCryptoProvider())
    } catch {
      return reply({ error: 'Bad signature' }, 400)
    }
    return reply({ received: true, outcome: await handleStripeEvent({ stripe, store, config }, event) })
  } catch (err) {
    if (err instanceof BillingError) return reply({ error: err.message, code: err.code }, err.status)
    // Non-2xx so Stripe retries; record_membership_event makes retries safe.
    console.error('membership-stripe-webhook error', err)
    return reply({ error: 'Internal error' }, 500)
  }
})
