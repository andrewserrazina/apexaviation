import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const sql = readFileSync(path.resolve('supabase-portal-schema-v202-membership-analytics-remediation.sql'), 'utf8')

const fn = (name) => sql.slice(sql.indexOf(`function public.${name}`), sql.indexOf('\n$$;', sql.indexOf(`function public.${name}`)))

describe('v202 membership analytics remediation contract', () => {
  it('requires explicit admin authorization and keeps the feature default-off', () => {
    expect(sql).toContain("coalesce(auth.role(), '') <> 'authenticated' or not public.is_admin(auth.uid())")
    expect(sql).toContain("'enabled', false")
    expect(sql).toContain("'privacy_mode', 'count_only'")
    expect(sql).toContain('revoke all on function public.get_membership_analytics_v202')
    expect(sql).toContain('grant execute on function public.get_membership_analytics_v202(timestamptz, timestamptz) to authenticated')
  })

  it('limits event writes to service_role with deduplicated server-owned keys', () => {
    const writer = fn('record_membership_analytics_event')
    expect(writer).toContain("coalesce(auth.role(), '') <> 'service_role'")
    expect(writer).toContain("p_event_key !~ '^[a-z0-9:_-]+$'")
    expect(writer).toContain('on conflict (event_key) do nothing')
    expect(sql).toContain('revoke all on public.membership_analytics_events from public, anon, authenticated')
    expect(sql).toContain('grant execute on function public.record_membership_analytics_event(text, text, timestamptz) to service_role')
  })

  it('uses verified billing events and does not accept client analytics as money truth', () => {
    const report = fn('get_membership_analytics_v202')
    expect(report).toContain('from public.verified_purchases vp')
    expect(report).toContain("vp.product in ('membership', 'membership_monthly', 'membership_annual')")
    expect(report).not.toMatch(/analytics_events[\s\S]{0,300}(amount|price|revenue)/i)
    expect(report).not.toMatch(/portal_events[\s\S]{0,300}(amount|price|revenue)/i)
  })

  it('returns aggregate-only fields without identifiers or account selectors', () => {
    const report = fn('get_membership_analytics_v202')
    for (const forbidden of ['email', 'full_name', 'stripe_subscription_id', 'p_profile_id', 'jsonb_agg', 'array_agg']) {
      expect(report).not.toContain(forbidden)
    }
    expect(report).toContain("count(distinct ms.profile_id)::bigint")
    expect(report).toContain("count(distinct ma.profile_id)::bigint")
    expect(report).not.toContain('where ms.profile_id =')
  })

  it('defines the requested lifecycle dimensions from trusted/server-owned sources', () => {
    for (const marker of [
      "'acquisition_count'", "'checkout_started_count'", "'activation_count'",
      "'recurring_revenue_cents'", "'recurring_purchase_count'", "'active_member_count'",
      "'engaged_member_count'", "'cancellation_count'", "'churn_count'", "'deduplicated_event_count'",
      "event_type in (\n    'acquisition'", "'renewal'", "'engagement'", "'cancellation'", "'churn'",
    ]) expect(sql).toContain(marker)
  })
})
