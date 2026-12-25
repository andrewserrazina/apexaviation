// APEX-MEM-001/MEM-007: member-facing actions. NOT DEPLOYED. Answers 404 unless
// the default-off gate and compatible Stripe mode are explicitly configured.
//
// actions: overview | checkout | portal | cancel
//
// Env: MEMBERSHIP_ALL_ACCESS_ENABLED, MEMBERSHIP_LIVE_MODE_ENABLED,
// STRIPE_MEMBERSHIP_SECRET_KEY, STRIPE_MEMBERSHIP_ACCOUNT_ID,
// STRIPE_MEMBERSHIP_PRODUCT_ID, STRIPE_MEMBERSHIP_PRICE_ID, MEMBERSHIP_APP_ORIGIN,
// MEMBERSHIP_TEST_PROFILE_IDS,
// SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14?target=denonext'
import { billingConfig, BillingError, cancelAtPeriodEnd, createCheckout, createPortalSession, currentRecord } from '../_shared/membershipBilling.ts'
import { supabaseStore } from '../_shared/membershipStore.ts'
import { loadResolvedAccess } from '../_shared/entitlementsLoader.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const env = Deno.env.toObject()
  const config = billingConfig(env)
  if (!config) return json({ error: 'Not found', code: 'not_available' }, 404)

  try {
    const supabase = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY)
    const token = (req.headers.get('Authorization') || '').replace('Bearer ', '').trim()
    const { data, error } = token ? await supabase.auth.getUser(token) : { data: null, error: true }
    if (error || !data?.user) return json({ error: 'Invalid or expired session', code: 'unauthenticated' }, 401)
    const user = { id: data.user.id, email: data.user.email }

    const stripe = new Stripe(env.STRIPE_MEMBERSHIP_SECRET_KEY, { apiVersion: '2023-10-16', httpClient: Stripe.createFetchHttpClient() })
    const store = supabaseStore(supabase)
    const { action } = await req.json().catch(() => ({}))

    const overview = async (cancelRequested = false) => {
      const now = new Date()
      const [access, rows, catalog] = await Promise.all([
        loadResolvedAccess(supabase, user.id, { membershipEnabled: true, now }),
        store.listSubscriptions(user.id),
        supabase.from('capability_catalog').select('resource_key, released_at, member_eligible'),
      ])
      if (catalog.error) throw catalog.error
      const record = currentRecord(rows, now)
      return {
        membership: {
          state: cancelRequested && access.membership === 'active' ? 'canceling' : access.membership,
          currentPeriodEnd: record?.currentPeriodEnd ?? null,
          graceUntil: record?.graceUntil ?? null,
          cancelAtPeriodEnd: cancelRequested || (record?.cancelAtPeriodEnd ?? false),
        },
        standalone: { checkridePrep: [...(access.sources.get('private_checkride_pack') ?? [])].some((s) => s === 'legacy_grant' || s === 'standalone_purchase') },
        // capability_catalog has no display text yet, so the key stands in.
        catalog: (catalog.data ?? []).map((r) => ({
          key: r.resource_key, title: r.resource_key.replace(/[-_]/g, ' '), description: '',
          releasedAt: r.released_at, memberEligible: r.member_eligible, canAccess: access.canAccessResource(r.resource_key),
        })),
        progress: null,
      }
    }

    if (action === 'overview') return json(await overview())
    if (action === 'checkout') return json(await createCheckout({ stripe, store, config }, user))
    if (action === 'portal') return json(await createPortalSession({ stripe, store, config }, user.id))
    if (action === 'cancel') {
      await cancelAtPeriodEnd({ stripe, store }, user.id)
      return json(await overview(true))
    }
    return json({ error: 'Unknown action', code: 'unknown_action' }, 400)
  } catch (err) {
    if (err instanceof BillingError) return json({ error: err.message, code: err.code }, err.status)
    console.error('membership error', err)
    return json({ error: 'Internal error' }, 500)
  }
})
