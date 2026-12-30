// APEX-MEM-001: loads the server-side facts for one verified user and runs
// them through the pure resolver in entitlements.ts. No URL imports, so tests
// can drive it with a fake client.
//
// With the release gate off (default) this reads exactly the two tables the
// previous premium check read and nothing else, so it has no dependency on
// the membership migration being applied.

import { resolveAccess, type CatalogResource, type MembershipRecord, type ResolvedAccess } from './entitlements.ts'

// Minimal structural type: the real supabase-js client satisfies it.
// deno-lint-ignore no-explicit-any
export type EntitlementsClient = { from: (table: string) => any }

/** Release gate for everything membership. Unset or anything but 'true' = off. */
export function membershipEnabledFromEnv(value: string | undefined | null): boolean {
  return value === 'true'
}

interface LoadOptions {
  membershipEnabled: boolean
  now?: Date
}

export async function loadResolvedAccess(
  supabase: EntitlementsClient,
  userId: string,
  { membershipEnabled, now = new Date() }: LoadOptions,
): Promise<ResolvedAccess> {
  const [{ data: profile }, { data: purchaseRows }] = await Promise.all([
    supabase.from('profiles').select('role, checkride_prep_unlocked').eq('id', userId).maybeSingle(),
    supabase.from('portal_access_purchases').select('id').eq('profile_id', userId).limit(1),
  ])

  let memberships: MembershipRecord[] = []
  let catalog: CatalogResource[] = []
  let systemsLabGrantRows: Array<{ profile_id: string; revoked_at: string | null }> = []
  const [{ data: catalogRows, error: catErr }, { data: grantRows }] = await Promise.all([
    supabase.from('capability_catalog')
      .select('resource_key, released_at, member_eligible, standalone_capability'),
    // Explicit historical ownership is independent of the membership release gate.
    // An absent v200 table fails closed to no explicit grant.
    supabase.from('systems_lab_grants').select('profile_id, revoked_at').eq('profile_id', userId).limit(10),
  ])
  systemsLabGrantRows = (grantRows ?? []) as Array<{ profile_id: string; revoked_at: string | null }>
  if (membershipEnabled) {
    const [{ data: subRows, error: subErr }] = await Promise.all([
      supabase.from('member_subscriptions')
        .select('stripe_subscription_id, status, current_period_end, cancel_at_period_end, grace_until, revoked_at, revoked_reason, last_event_at')
        .eq('profile_id', userId),
    ])
    // Fail closed: if membership facts cannot be read, membership grants nothing.
    if (!subErr) {
      memberships = (subRows ?? []).map((r: Record<string, unknown>) => ({
        subscriptionId: String(r.stripe_subscription_id ?? ''),
        status: r.status as MembershipRecord['status'],
        currentPeriodEnd: (r.current_period_end as string) ?? null,
        cancelAtPeriodEnd: !!r.cancel_at_period_end,
        graceUntil: (r.grace_until as string) ?? null,
        revokedAt: (r.revoked_at as string) ?? null,
        revokedReason: (r.revoked_reason as MembershipRecord['revokedReason']) ?? null,
        lastEventAt: (r.last_event_at as string) ?? null,
      }))
    }
  }
  if (!catErr) {
    catalog = (catalogRows ?? []).map((r: Record<string, unknown>) => ({
      key: String(r.resource_key),
      releasedAt: (r.released_at as string) ?? null,
      memberEligible: !!r.member_eligible,
      standaloneCapability: (r.standalone_capability as string) ?? null,
    }))
  }

  return resolveAccess({
    now,
    isAdmin: profile?.role === 'admin',
    checkridePrepFlag: !!profile?.checkride_prep_unlocked,
    purchaseCount: purchaseRows?.length ?? 0,
    systemsLabGrant: systemsLabGrantRows.some((row) => row.revoked_at == null),
    memberships,
    membershipEnabled,
    catalog,
  })
}
