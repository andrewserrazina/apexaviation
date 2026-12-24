# APEX-MEM-001 Phase 4 release-readiness report

**Branch:** `feature/apex-mem-001-all-access`  
**Base implementation:** `034d80484e5b3122980d60f1e0cf20a73dba37e1`  
**Mode:** isolated development, test-mode-only design, default-off release gate

## Phase 4 outcome

Offline Phase 4 work is complete for the authorized scope. Owner refund/dispute decisions are encoded and covered by isolated tests. No Stripe operation, production query, migration, scheduling activation, deployment, merge, publication, or live billing occurred.

## Owner semantics encoded

| Event | Membership-period access | Billing/cancellation | Standalone entitlements |
|---|---|---|---|
| Full membership invoice refund | Revoke immediately | Set `cancel_at_period_end=true`; do not bill again | Preserve unchanged |
| Partial refund | Do not revoke | No cancellation change from the refund | Preserve unchanged |
| Open dispute | Suspend disputed membership access | Stop future billing with cancellation at period end | Preserve unchanged |
| Won dispute | Restore only if the membership is otherwise valid | Preserve prior cancellation; never restart billing | Preserve unchanged |

A refund revocation is not undone by a later dispute win. A dispute win after cancellation returns the state to `canceling`, not `active`.

## Offline implementation

- Added pure deterministic reconciliation hooks in `portal/supabase/functions/_shared/membershipReconciliation.ts`:
  - UTC hourly bucket/idempotency key
  - default-off schedule manifest
  - explicit batch, retry, and alert budgets
  - count-only monitoring summary
- Added `portal/test/membershipReconciliation.test.js` for deterministic keys, invalid-input rejection, default-off scheduling, safe summaries, and alert thresholds.
- Strengthened `portal/test/membershipBilling.test.js` for partial/full refund behavior, dispute suspension, dispute-win restoration, cancellation preservation, no billing restart, refund-vs-dispute precedence, and standalone retention.
- Added `docs/mem-001/LEGACY_MEMBERSHIP_DEPENDENCY_REPORT.md`; it records repository/test evidence and explicitly makes no retirement claim.
- Added `docs/mem-001/reconciliation-scheduler.manifest.json`; it is default-off, write-disabled, owner-unassigned, and declares bounded idempotency, retries, alerts, and activation steps.
- Added `docs/mem-001/MIGRATION_RESERVATION_AND_RECOVERY.md`; it records the v196/v197 reservation check and isolated rollback evidence without applying a migration.

## Compatibility and boundaries

- Web resolver and membership UI remain covered by existing portal tests.
- Mobile compatibility remains represented by the existing `mobile-bootstrap` resolver integration and mobile entitlement fixtures. `mobile-expo` dependencies are not installed in this worktree, so mobile Jest/typecheck cannot run locally.
- Hosted read-only inspection was available for Supabase project `wqzfhcjsfzwrimvsudxy` via `supabase projects list` and `supabase functions list --project-ref`; the project is `ACTIVE_HEALTHY`, and the deployed inventory contains `mobile-bootstrap` but no `membership` or `membership-stripe-webhook` function. This is inventory evidence only; no hosted SQL, function invocation, deploy, or config mutation was performed. Hosted membership/Deno/RLS verification remains blocked because the dedicated Phase 4 functions are not deployed and no approved test credentials are available.
- APEX-ACS-002 and APEX-ACS-003 files were not edited or conflicted. No ACS migration or publication state changed.
- `portal/supabase-portal-schema-v197-all-access-membership-foundation.sql` remains unapplied; v196 remains reserved by APEX-ACS-002.

## Stripe validation residual risk

The available connector list exposes only **Apex Aviation with `livemode=true`**. No Stripe test-mode account or credential was requested or used, consistent with the owner's waiver of test-mode validation as a release gate. No Stripe objects or records were read or written. Synthetic lifecycle tests are evidence of application-state behavior, not proof of live Stripe delivery, hosted Checkout, or provider webhook semantics. A separately approved limited live pilot may be needed later for provider validation.

## Verification

- PR #432 CI at `a2dc8e60b2bf24455e23e03db3e3e220de20689d`: `lint-test-build` passed; Cloudflare Pages checks passed; Workers Builds passed; Supabase Preview skipped by provider configuration.
- Focused portal tests: `npm test -- --run test/membershipBilling.test.js test/allAccessEntitlements.test.js test/allAccessMembership.pglite.test.js test/entitlementsLoader.test.js test/checkrideBinderGating.test.js test/membershipReconciliation.test.js test/membershipSchedulerManifest.test.js` — **97 passed across 7 files**.
- Full portal suite: **2,255 passed, 7 failed across 5 files**. The failures are outside this diff: the known CRLF-sensitive `centralTexasConversionSprint` assertion plus existing analytics inventory/exclusions, instructor compensation PGlite hook timeouts, and lab evidence isolation timeout. No membership test failed in the full run.
- Portal lint: passed with existing warnings; no new lint error.
- Portal build: passed (`vite build`).
- `git diff --check`: passed.
- Mobile Jest/typecheck/lint/build: blocked by absent `mobile-expo/node_modules` (`jest` and `tsc` unavailable).
- Deno/deployed-function/RLS hosted verification: not run.

## Owner approval checklist

- [x] Owner waived separate Stripe test-mode setup and real provider lifecycle execution as a release gate; retain the residual-risk statement above.
- [x] Synthetic lifecycle fixtures cover renewal, failed payment, cancellation, full/partial refund, open/won dispute, duplicate/stale delivery, reconciliation, and standalone preservation.
- [ ] If a limited pilot is later approved, define a test profile/customer namespace and cleanup policy before any provider operation.
- [ ] If a limited pilot is later approved, review provider test output and webhook signatures before treating Stripe delivery as validated.
- [ ] Re-verify migration history, v196 reservation, backup/PITR, and isolated restore rehearsal before any v197 application decision.
- [ ] Approve a production-safe scheduler owner/target; activate no schedule from this branch.
- [ ] Run hosted Supabase/Deno/RLS checks after deployment approval; do not infer them from PGlite.
- [ ] Obtain a separately authorized read-only subscriber inventory before retiring any legacy dependency.
- [ ] Keep membership default-off until all gates pass; do not merge, deploy, publish, charge, or activate from this phase.
