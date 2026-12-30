// APEX-MEM-001: one capability resolver for every protected access path.
//
// Pure module: no Deno or network imports, so Edge Functions and vitest can
// both load it. Access is the UNION of independent sources:
//
//   standalone purchase  (checkride_prep_unlocked flag / portal_access_purchases)
//   legacy / admin grant (admin role, explicit admin-granted capabilities)
//   membership           (Apex Advantage All-Access, member_subscriptions)
//
// No source ever reads or reduces another. A membership that is cancelled,
// expired, refunded or disputed removes only the membership source.
//
// Member access to individual resources comes from catalog configuration
// (CatalogResource rows), never from per-subscriber rows. Callers pass facts
// loaded server-side; nothing here trusts a client-supplied flag.

export type GrantSource = 'standalone_purchase' | 'legacy_grant' | 'admin' | 'membership'

/** Stable catalog key shared by web, portal functions, and native bootstrap. */
export const SYSTEMS_LAB_RESOURCE_KEY = 'systems_lab' as const

// Capability keys, matching get_member_capabilities() (v51) so the SQL and
// TypeScript contracts agree.
export const FREE_CAPABILITIES = ['daily_dispatch', 'basic_practice'] as const
export const PREP_CAPABILITIES = [
  'full_private_question_bank', 'private_checkride_pack', 'premium_missions', 'advanced_analytics',
] as const
export const MEMBER_ONLY_CAPABILITIES = [
  'ask_andrew', 'ai_cfi_unlimited', 'live_ground_school', 'replay_library',
  'instrument_preview', 'commercial_preview', 'community_access',
] as const

// Informational plan definition. Deliberately contains NO provider (Stripe /
// Apple) product or price ids: those are created only after owner approval.
export const ALL_ACCESS_PLAN = {
  key: 'apex_advantage_all_access',
  interval: 'month',
  introPriceCents: 1999,
} as const

/** Days of access kept after a failed renewal before access lapses. */
export const PAYMENT_GRACE_DAYS = 7
/**
 * Stripe can take roughly an hour to finalize a paid renewal invoice. Keep
 * active, non-canceling memberships open for at most this bounded interval
 * while the renewal event catches up. This never applies to cancellations,
 * refunds, disputes, or failed-payment grace.
 */
export const DEFAULT_RENEWAL_PENDING_TOLERANCE_HOURS = 24
export const MAX_RENEWAL_PENDING_TOLERANCE_HOURS = 24
// Backward-compatible name used by existing fixtures and callers.
export const RENEWAL_PENDING_TOLERANCE_HOURS = DEFAULT_RENEWAL_PENDING_TOLERANCE_HOURS
const DAY_MS = 86_400_000
const HOUR_MS = 3_600_000

/** Keep an owner-selected tolerance finite and within the renewal-only bound. */
export function boundedRenewalToleranceHours(value?: number): number {
  if (value === undefined || !Number.isFinite(value)) return DEFAULT_RENEWAL_PENDING_TOLERANCE_HOURS
  return Math.min(MAX_RENEWAL_PENDING_TOLERANCE_HOURS, Math.max(0, value))
}

// ---------------------------------------------------------------- membership

export type MembershipStatus = 'active' | 'trialing' | 'past_due' | 'canceled' | 'incomplete'
export type RevokedReason = 'refunded' | 'disputed'

export interface MembershipRecord {
  /** Provider subscription id; the key every lifecycle event is matched on. */
  subscriptionId: string
  status: MembershipStatus
  currentPeriodEnd: string | null
  cancelAtPeriodEnd: boolean
  graceUntil: string | null
  revokedAt: string | null
  revokedReason: RevokedReason | null
  /** occurredAt of the newest event applied; older events are ignored. */
  lastEventAt: string | null
}

export type MembershipState = 'none' | 'active' | 'canceling' | 'grace' | 'expired' | 'revoked'

const ms = (iso: string | null) => (iso ? Date.parse(iso) : NaN)

export function membershipState(record: MembershipRecord | null, now: Date, renewalToleranceHours?: number): MembershipState {
  if (!record) return 'none'
  if (record.revokedAt) return 'revoked'
  const t = now.getTime()
  const periodEnd = ms(record.currentPeriodEnd)
  const toleranceMs = boundedRenewalToleranceHours(renewalToleranceHours) * HOUR_MS
  switch (record.status) {
    case 'active':
    case 'trialing':
      if (!Number.isNaN(periodEnd) && periodEnd <= t) {
        const withinRenewalTolerance = !record.cancelAtPeriodEnd
          && t <= periodEnd + toleranceMs
        return withinRenewalTolerance ? 'active' : 'expired'
      }
      return record.cancelAtPeriodEnd ? 'canceling' : 'active'
    case 'past_due': {
      const graceEnd = ms(record.graceUntil)
      return !Number.isNaN(graceEnd) && graceEnd > t ? 'grace' : 'expired'
    }
    case 'canceled':
      return 'expired'
    default:
      return 'none' // incomplete: payment never confirmed
  }
}

export const membershipGrantsAccess = (state: MembershipState) =>
  state === 'active' || state === 'canceling' || state === 'grace'

// ---------------------------------------------------------- lifecycle events

export type MembershipEventType =
  | 'subscription_activated'   // checkout completed / subscription created
  | 'subscription_renewed'     // invoice paid, new period
  | 'cancellation_scheduled'   // cancel_at_period_end = true
  | 'cancellation_reverted'    // customer resumed before period end
  | 'payment_failed'           // renewal failed -> grace window
  | 'payment_recovered'        // retry succeeded
  | 'subscription_ended'       // period ended after cancellation / retries exhausted
  | 'payment_refunded'         // refund of a MEMBERSHIP charge
  | 'dispute_opened'
  | 'dispute_won'              // dispute resolved in our favour -> restore

export interface MembershipEvent {
  /** Provider event id; unique per provider, the idempotency key. */
  id: string
  type: MembershipEventType
  /** Subscription the event concerns. null/other = not this membership. */
  subscriptionId: string | null
  occurredAt: string
  /** New period end, for activated / renewed / recovered events. */
  periodEnd?: string | null
}

export interface ReduceResult {
  record: MembershipRecord | null
  outcome: 'applied' | 'duplicate' | 'stale' | 'ignored'
}

function blankRecord(subscriptionId: string): MembershipRecord {
  return {
    subscriptionId, status: 'incomplete', currentPeriodEnd: null, cancelAtPeriodEnd: false,
    graceUntil: null, revokedAt: null, revokedReason: null, lastEventAt: null,
  }
}

/**
 * Applies one event to one membership record. Pure and deterministic.
 *
 * - `seenEventIds` makes redelivery a no-op (the database enforces the same
 *   rule with a unique provider event id).
 * - Events older than record.lastEventAt are ignored (providers deliver out
 *   of order).
 * - Events about a different subscription, or none (a standalone purchase
 *   refund, say) are ignored: lifecycle events never cross grants.
 */
export function reduceMembershipEvent(
  current: MembershipRecord | null,
  event: MembershipEvent,
  seenEventIds: ReadonlySet<string> = new Set(),
): ReduceResult {
  if (seenEventIds.has(event.id)) return { record: current, outcome: 'duplicate' }
  if (!event.subscriptionId) return { record: current, outcome: 'ignored' }
  if (current && current.subscriptionId !== event.subscriptionId) return { record: current, outcome: 'ignored' }
  if (!current && event.type !== 'subscription_activated') return { record: current, outcome: 'ignored' }
  if (current?.lastEventAt && ms(event.occurredAt) < ms(current.lastEventAt)) {
    return { record: current, outcome: 'stale' }
  }

  const next: MembershipRecord = { ...(current ?? blankRecord(event.subscriptionId)), lastEventAt: event.occurredAt }
  const periodEnd = event.periodEnd === undefined ? next.currentPeriodEnd : event.periodEnd

  switch (event.type) {
    case 'subscription_activated':
      next.status = 'active'
      next.currentPeriodEnd = periodEnd
      next.cancelAtPeriodEnd = false
      next.graceUntil = null
      break
    case 'subscription_renewed':
    case 'payment_recovered':
      next.status = 'active'
      next.currentPeriodEnd = periodEnd
      next.graceUntil = null
      break
    case 'cancellation_scheduled':
      next.cancelAtPeriodEnd = true
      break
    case 'cancellation_reverted':
      next.cancelAtPeriodEnd = false
      break
    case 'payment_failed': {
      // Grace never shortens access already paid for: it runs from the later
      // of now and the end of the paid period.
      const base = Math.max(ms(event.occurredAt), ms(next.currentPeriodEnd) || 0)
      next.status = 'past_due'
      next.graceUntil = new Date(base + PAYMENT_GRACE_DAYS * DAY_MS).toISOString()
      break
    }
    case 'subscription_ended':
      next.status = 'canceled'
      next.graceUntil = null
      break
    case 'payment_refunded':
      next.revokedAt = event.occurredAt
      next.revokedReason = 'refunded'
      break
    case 'dispute_opened':
      // A refund already revoked access; do not downgrade the reason.
      if (!next.revokedAt) {
        next.revokedAt = event.occurredAt
        next.revokedReason = 'disputed'
      }
      break
    case 'dispute_won':
      // Restores only a dispute revocation, never a refund.
      if (next.revokedReason === 'disputed') {
        next.revokedAt = null
        next.revokedReason = null
      }
      break
  }
  return { record: next, outcome: 'applied' }
}

// ----------------------------------------------------------------- catalog

export interface CatalogResource {
  key: string
  /** null = unreleased: nobody except admins previewing can open it. */
  releasedAt: string | null
  /** Members get it with no per-subscriber row. */
  memberEligible: boolean
  /** Capability that opens it on its own (standalone purchase), if any. */
  standaloneCapability: string | null
}

// ---------------------------------------------------------------- resolver

export interface AccessFacts {
  now: Date
  isAdmin: boolean
  /** profiles.checkride_prep_unlocked */
  checkridePrepFlag: boolean
  /** portal_access_purchases rows for this profile */
  purchaseCount: number
  /** Explicit capabilities granted by an admin. */
  adminGrantedCapabilities?: readonly string[]
  /** Explicit Systems Lab grant or verified historical Systems Lab purchase. */
  systemsLabGrant?: boolean
  /** member_subscriptions rows for this profile (any state). */
  memberships?: readonly MembershipRecord[]
  /** Renewal-only delay tolerance; cancellation, failure and revocation stay strict. */
  renewalPendingToleranceHours?: number
  /** Release gate. false = membership contributes nothing. Default off. */
  membershipEnabled: boolean
  catalog?: readonly CatalogResource[]
}

export interface ResolvedAccess {
  capabilities: ReadonlySet<string>
  /** Which sources grant each capability; useful for support and tests. */
  sources: ReadonlyMap<string, ReadonlySet<GrantSource>>
  membership: MembershipState
  has(capability: string): boolean
  canAccessResource(resourceKey: string): boolean
  canAccessMemberResource(resourceKey: string): boolean
}

export function resolveAccess(facts: AccessFacts): ResolvedAccess {
  const sources = new Map<string, Set<GrantSource>>()
  const grant = (caps: readonly string[], source: GrantSource) => {
    for (const cap of caps) {
      if (!sources.has(cap)) sources.set(cap, new Set())
      sources.get(cap)!.add(source)
    }
  }

  grant(FREE_CAPABILITIES, 'legacy_grant')
  if (facts.checkridePrepFlag) grant(PREP_CAPABILITIES, 'legacy_grant')
  if (facts.purchaseCount > 0) grant(PREP_CAPABILITIES, 'standalone_purchase')
  if (facts.adminGrantedCapabilities?.length) grant(facts.adminGrantedCapabilities, 'admin')
  if (facts.systemsLabGrant) grant([SYSTEMS_LAB_RESOURCE_KEY], 'legacy_grant')
  if (facts.isAdmin) grant([...PREP_CAPABILITIES, ...MEMBER_ONLY_CAPABILITIES], 'admin')

  // Best state across all subscriptions; a refunded old subscription cannot
  // hide a newer active one, nor the reverse.
  let membership: MembershipState = 'none'
  if (facts.membershipEnabled) {
    const rank: MembershipState[] = ['none', 'expired', 'revoked', 'grace', 'canceling', 'active']
    for (const record of facts.memberships ?? []) {
      const state = membershipState(record, facts.now, facts.renewalPendingToleranceHours)
      if (rank.indexOf(state) > rank.indexOf(membership)) membership = state
    }
    if (membershipGrantsAccess(membership)) grant([...PREP_CAPABILITIES, ...MEMBER_ONLY_CAPABILITIES], 'membership')
  }

  const capabilities = new Set(sources.keys())
  const catalog = new Map((facts.catalog ?? []).map((r) => [r.key, r]))
  const memberActive = membershipGrantsAccess(membership)

  return {
    capabilities,
    sources,
    membership,
    has: (capability) => capabilities.has(capability),
    canAccessResource(resourceKey) {
      const resource = catalog.get(resourceKey)
      if (!resource) return false // unknown resources are closed, not open
      const released = !!resource.releasedAt && ms(resource.releasedAt) <= facts.now.getTime()
      if (!released) return facts.isAdmin // admins preview unreleased content
      if (facts.isAdmin) return true
      const explicitGrant = sources.get(resourceKey)
      if (explicitGrant && [...explicitGrant].some((s) => s !== 'admin')) return true
      if (resource.standaloneCapability && capabilities.has(resource.standaloneCapability)) {
        // Only a non-membership source counts here, so a lapsed membership
        // never matters and a standalone purchase never depends on one.
        const via = sources.get(resource.standaloneCapability)!
        if ([...via].some((s) => s !== 'membership')) return true
      }
      return memberActive && resource.memberEligible
    },
    canAccessMemberResource(resourceKey) {
      const resource = catalog.get(resourceKey)
      if (!resource || !memberActive || !resource.memberEligible) return false
      return !!resource.releasedAt && ms(resource.releasedAt) <= facts.now.getTime()
    },
  }
}

// ------------------------------------------------------- platform / reporting

/**
 * Where a membership purchase or upgrade may be offered. iOS stays closed
 * until App Store compliance is explicitly decided (APEX-MEM-001): the web
 * checkout is never linked from the iOS app and no IAP product exists.
 */
export function membershipPurchaseSurface(platform: 'web' | 'ios' | 'android', releaseGateOn: boolean) {
  if (!releaseGateOn) return { available: false, reason: 'release_gate_off' } as const
  if (platform === 'ios') return { available: false, reason: 'ios_compliance_pending' } as const
  if (platform === 'android') return { available: false, reason: 'not_planned' } as const
  return { available: true, reason: null } as const
}

export interface MembershipAggregate {
  total: number
  byState: Record<MembershipState, number>
}

/** Aggregate-only report: counts by state, with no ids or other PII. */
export function aggregateMemberships(records: readonly MembershipRecord[], now: Date): MembershipAggregate {
  const byState: Record<MembershipState, number> = { none: 0, active: 0, canceling: 0, grace: 0, expired: 0, revoked: 0 }
  for (const record of records) byState[membershipState(record, now)] += 1
  return { total: records.length, byState }
}
