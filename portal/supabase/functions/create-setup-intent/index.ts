// PAY01-D — Apex Ops payment-method enrollment.
//
// Creates (or reuses) a Stripe Customer scoped to Apex Ops specifically
// (billing_customers, v179 -- never member_subscriptions.stripe_
// customer_id, which is the entirely separate Apex Advantage/education
// product), then a SetupIntent the client collects a card or US bank
// account onto via Stripe Elements. This function never charges
// anything: a SetupIntent's entire purpose is saving a payment method
// for later off-session use, not moving money (see create-payment-
// intent, PAY01-E, for that).
//
// PAY01_PAYMENTS_ENABLED (Supabase Dashboard → Edge Functions →
// create-setup-intent → Secrets): must be the exact string 'true' for
// this function to do anything. Unset/anything else and it refuses with
// 503, by construction and by default -- no Supabase project has this
// secret set unless an owner explicitly adds it. This is the "financial
// activation feature flags must default to disabled in production"
// requirement, enforced in code, not left to deployment discipline
// alone. Every other new PAY01 financial Edge Function must check the
// same flag before doing anything that touches Stripe or money.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
// `?target=denonext`, not `?target=deno` -- see the matching comment in
// create-checkout-session/index.ts. Same crash, same fix.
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

  // Checked first, before even parsing the request or touching Stripe --
  // disabled means disabled, not "disabled except for the auth check".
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
    const profileId = userData.user.id

    // Reuse the existing Apex Ops Stripe Customer if this profile
    // already has one -- never create a second Customer for the same
    // profile (that would split their saved payment methods and
    // invoice history across two Stripe records for no reason).
    const { data: existing } = await supabase
      .from('billing_customers')
      .select('stripe_customer_id')
      .eq('profile_id', profileId)
      .maybeSingle()

    let stripeCustomerId = existing?.stripe_customer_id
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: userData.user.email,
        metadata: { profile_id: profileId, product: 'apex_ops' },
      })
      stripeCustomerId = customer.id
      const { error: insertErr } = await supabase
        .from('billing_customers')
        .insert({ profile_id: profileId, stripe_customer_id: stripeCustomerId })
      if (insertErr) {
        // Another concurrent request for the same profile won this
        // race (billing_customers.profile_id is unique) -- fetch and
        // use the row it created instead of leaving an orphaned,
        // unreferenced Stripe Customer we'd otherwise have two of.
        const { data: winner } = await supabase
          .from('billing_customers')
          .select('stripe_customer_id')
          .eq('profile_id', profileId)
          .maybeSingle()
        if (!winner) throw insertErr
        stripeCustomerId = winner.stripe_customer_id
      }
    }

    const setupIntent = await stripe.setupIntents.create({
      customer: stripeCustomerId,
      payment_method_types: ['card', 'us_bank_account'],
      usage: 'off_session',
      metadata: { profile_id: profileId },
    })

    return new Response(JSON.stringify({ client_secret: setupIntent.client_secret, customer_id: stripeCustomerId }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('create-setup-intent error', err)
    return jsonError(String(err), 500)
  }
})
