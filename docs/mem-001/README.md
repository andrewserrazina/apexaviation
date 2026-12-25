# APEX-MEM-001: All-Access membership foundation

Status: review-ready foundation. **Not applied to production, not released.**
Owner decisions: Apex Advantage All-Access, $19.99 USD/month,
monthly recurring only. Annual, extra tiers and free trial are deferred.
Individual purchases are retained. The membership covers released, explicitly
member-eligible digital learning features—including Systems Lab, the ACS
Mastery Guide, checkride preparation, question banks, practice scenarios and
readiness tools when each is released and catalog-eligible. Draft, experimental,
unapproved and unreleased material, plus instructor-delivered services, remain
excluded. Future features are not promised until explicitly released and marked
eligible.

## What this adds

| Piece | File |
|---|---|
| Single pure resolver (union of sources, catalog access, lifecycle reducer, iOS rule, aggregate report) | `portal/supabase/functions/_shared/entitlements.ts` |
| Server loader that feeds the resolver | `portal/supabase/functions/_shared/entitlementsLoader.ts` |
| `hasPremiumAccess` now uses the resolver | `portal/supabase/functions/_shared/premiumAccess.ts` |
| Additive migration + rollback (not applied) | `portal/supabase-portal-schema-v197-all-access-membership-foundation{,.rollback}.sql` |
| Tests | `portal/test/allAccessEntitlements.test.js`, `entitlementsLoader.test.js`, `allAccessMembership.pglite.test.js` |

## Behaviour contract

- Access is the **union** of standalone purchase/flag, admin grants and membership. No source reads or reduces another.
- Member access to a resource is **catalog configuration** (`capability_catalog`: `released_at`, `member_eligible`), never a per-subscriber row. Unknown and unreleased resources are closed (admins may preview).
- Ending a membership by cancel, expiry, refund or dispute removes only the membership source. Checkride Prep stays.
- Release gate: env `MEMBERSHIP_ALL_ACCESS_ENABLED` must equal `true`. Default off. Off means `hasPremiumAccess` reads exactly the two tables it read before and has no dependency on v197.
- Membership read failures fail closed for the membership source only.
- `hasPremiumAccess` still does not unlock on admin role alone (unchanged behaviour).
- iOS: `membershipPurchaseSurface('ios', _)` is always unavailable (`ios_compliance_pending`). No IAP product, no external-purchase link.
- Reporting: `aggregateMemberships` returns counts by state only.

## Lifecycle (reducer `reduceMembershipEvent`, persisted by `record_membership_event`)

activation, renewal, cancellation at period end (paid-through), payment failure
(7-day grace from the later of now and period end), recovery, subscription end,
refund (revokes; not undone by a dispute win), dispute (revokes; a win
restores only dispute revocations). Duplicate provider events are no-ops
(unique `(provider, provider_event_id)`), events older than `last_event_at` are
recorded as stale, events for another or no subscription are ignored.

## Renewal-boundary candidate (Phase 3, default-off)

The resolver keeps an **active, non-canceling** membership active for a bounded
renewal-processing delay after `current_period_end`. The default is 24 hours;
callers may pass `renewalPendingToleranceHours` to `resolveAccess` (clamped to
0–24 hours). This setting is isolated to the membership resolver and never
changes provider state, prices, objects, migrations, flags, scheduler state, or
standalone entitlement sources.

| Observed state | At/after period end | Access result | Reason |
|---|---:|---|---|
| active/trialing, not canceling, no revocation | within configured tolerance | active | Paid renewal may be processing or its webhook may be delayed |
| active/trialing, not canceling, no revocation | beyond tolerance | expired | No renewal confirmation arrived in the bounded window |
| active/trialing, cancel at period end | any time after period end | expired | Cancellation is strict; tolerance cannot reopen it |
| past_due/unpaid | before `grace_until` | grace | Failed payment uses the separate 7-day bounded grace policy |
| past_due/unpaid | at/after `grace_until` | expired | Failed payment never receives renewal tolerance |
| canceled / subscription ended | any time | expired | Provider termination is strict |
| refunded | any time | revoked | Refund protection is strict and cannot be undone by a dispute win |
| dispute open/lost | any time | revoked | Dispute protection is strict |
| dispute won | while otherwise valid | prior active/canceling state | Only a dispute revocation is restored |

Risk tradeoff: the candidate reduces false expiry during delayed renewal
processing, at the cost of up to the configured window of continued membership
access without a confirmed renewal. The 24-hour cap limits that exposure;
failed payment, cancellation, refund, dispute, and expiration protections remain
strict. Duplicate and stale events remain idempotent/ordered, and standalone
purchases remain independent in every state.

## Phase 3 dependencies and boundaries

This is source-only and default-off. PR #433 still needs the integration review
and hosted Stripe test-mode evidence before any activation decision. ACS-002
must separately move its access path onto the shared resolver; this change does not touch ACS, platform, Systems Lab, production, billing configuration, live
Stripe objects, migrations, flags, scheduler activation, or deployment.

## Migration v197 (NOT APPLIED)

- Identifier check: v190-v193 reserved by AO-OPS-003 (PR #414); v194/v195 recorded; v196 claimed by `feature/apex-acs-002-integrated-learning`. v197 was free on every local and remote branch when checked. **Re-verify against live history before applying.**
- Additive: 4 nullable columns + 1 check on `member_subscriptions`; new `membership_events`, `capability_catalog` (ships empty); new functions; one replaced function (`member_has_active_membership`, same signature, now honours revoke and bounded grace).
- Behaviour change on apply: `past_due` no longer grants indefinitely, only within `grace_until`. Production had 0 member rows at the 2026-12-06 audit, so no member is affected; confirm before applying.
- RLS: `membership_events` has no client access; `capability_catalog` readable by authenticated for released rows (admins all), no client writes; `record_membership_event` is `service_role` only; `member_can_access_resource` is SECURITY INVOKER so RLS applies.
- Rollback file restores the v51 function and drops only v197 objects.
- Not copied into `supabase/migrations/` on purpose, so no tooling auto-applies it.

## APEX-ACS-002 boundary

No ACS file touched. `checkride-prep/index.ts` (ACS is editing it) is **not** changed and still uses its own `decideAccess`; it is not yet on the resolver. Migration identifiers do not overlap (v196 vs v197).

## Deferred (needs owner/provider decisions or touches contested files)

1. Wire `stripe-webhook` to call the reducer and `record_membership_event` (needs `invoice.paid`, `charge.refunded`, `charge.dispute.*` handlers and a Stripe test-mode run). Existing handlers still write `member_subscriptions` directly and still treat `past_due` as `past_due` without `grace_until`; wire before enabling the gate.
2. Configure the approved $19.99 USD monthly provider price only after separate billing authorization; no annual, tiered or trial price is part of this candidate. The legacy $19/$190 join-membership path remains retired/rejected and must not be reintroduced.
3. Move `checkride-prep` and `mobile-bootstrap` onto the resolver after ACS-002 merges, preserving standalone and administrative sources.
4. Seed `capability_catalog` rows (owner decides which released resources are member-eligible).
5. Student-facing UI behind a default-off flag. None added, so no screenshots.
6. Backfill/reconciliation job and `entitlement_grants` ledger from the architecture branch (`claude/apex-advantage-membership-architecture`) are not needed by this foundation and were not adopted.
