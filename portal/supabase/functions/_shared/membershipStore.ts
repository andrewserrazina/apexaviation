// supabase-js (service role) implementation of BillingStore.
import type { BillingStore, SubscriptionRow } from './membershipBilling.ts'

const COLUMNS = 'profile_id, stripe_subscription_id, stripe_customer_id, status, current_period_end, cancel_at_period_end, grace_until, revoked_at, revoked_reason, last_event_at'

// deno-lint-ignore no-explicit-any
export function supabaseStore(supabase: any): BillingStore {
  const must = <T>({ data, error }: { data: T; error: unknown }) => {
    if (error) throw error
    return data
  }
  return {
    async isAdmin(profileId) {
      return must<{ role?: string } | null>(await supabase.from('profiles').select('role').eq('id', profileId).maybeSingle())?.role === 'admin'
    },
    async listSubscriptions(profileId) {
      return must<SubscriptionRow[]>(await supabase.from('member_subscriptions').select(COLUMNS).eq('profile_id', profileId).order('created_at', { ascending: false })) ?? []
    },
    async getSubscription(subscriptionId) {
      return must<SubscriptionRow | null>(await supabase.from('member_subscriptions').select(COLUMNS).eq('stripe_subscription_id', subscriptionId).maybeSingle())
    },
    async ensureSubscription({ profileId, subscriptionId, customerId, priceId }) {
      must(await supabase.from('member_subscriptions').upsert(
        { profile_id: profileId, tier: 'monthly', status: 'incomplete', stripe_subscription_id: subscriptionId, stripe_customer_id: customerId, stripe_price_id: priceId },
        { onConflict: 'stripe_subscription_id', ignoreDuplicates: true },
      ))
    },
    async record({ eventId, eventType, subscriptionId, occurredAt, next }) {
      return must(await supabase.rpc('record_membership_event', {
        p_provider: 'stripe', p_event_id: eventId, p_event_type: eventType, p_subscription_id: subscriptionId,
        p_occurred_at: occurredAt, p_status: next.status, p_current_period_end: next.currentPeriodEnd,
        p_cancel_at_period_end: next.cancelAtPeriodEnd, p_grace_until: next.graceUntil,
        p_revoked_at: next.revokedAt, p_revoked_reason: next.revokedReason,
      }))
    },
    async listOpenSubscriptions() {
      return must<SubscriptionRow[]>(await supabase.from('member_subscriptions').select(COLUMNS).neq('status', 'canceled')) ?? []
    },
  }
}
