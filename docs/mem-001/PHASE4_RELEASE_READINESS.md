# APEX-MEM-001 Phase 4 release-readiness report

**Source branch:** `feature/apex-mem-001-all-access`
**Phase 4 verification head:** `002ad8e`
**Current follow-up head:** `f6b24b74427a3c77898b5afc920400c8fb690fb8` (readiness packet only)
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
- Added `docs/mem-001/BASELINE_FAILURE_CLASSIFICATION.md`, `LEGACY_SUBSCRIBER_INVENTORY_PLAN.md`, and `HOSTED_VERIFICATION_PLAN.md`.

## Compatibility and boundaries

- Web resolver and membership UI remain covered by existing portal tests.
- Mobile compatibility remains represented by the existing `mobile-bootstrap` resolver integration and mobile entitlement fixtures. `mobile-expo` dependencies were restored from the lockfile; Jest, typecheck, and lint now pass. Expo web export remains blocked because the project does not declare `react-dom` and `react-native-web`; no package changes were made for this release-readiness pass.
- Hosted read-only inspection was available for Supabase project `wqzfhcjsfzwrimvsudxy` via `supabase projects list` and `supabase functions list --project-ref`; the project is `ACTIVE_HEALTHY`, and the deployed inventory contains `mobile-bootstrap` but no `membership` or `membership-stripe-webhook` function. This is inventory evidence only; no hosted SQL, function invocation, deploy, or config mutation was performed. Hosted membership/Deno/RLS verification remains blocked because the dedicated Phase 4 functions are not deployed and no approved test credentials are available.
- APEX-ACS-002 and APEX-ACS-003 files were not edited or conflicted. No ACS migration or publication state changed.
- `portal/supabase-portal-schema-v197-all-access-membership-foundation.sql` remains unapplied; v196 remains reserved by APEX-ACS-002.

## Stripe validation residual risk

The available connector list exposes only **Apex Aviation with `livemode=true`**. No Stripe test-mode account or credential was requested or used, consistent with the owner's waiver of test-mode validation as a release gate. No Stripe objects or records were read or written. Synthetic lifecycle tests are evidence of application-state behavior, not proof of live Stripe delivery, hosted Checkout, or provider webhook semantics. A separately approved limited live pilot may be needed later for provider validation.

## Verification

- PR #432 CI at latest prior verified head `85b8e70`: `lint-test-build` passed; Cloudflare Pages checks passed; Workers Builds passed; Supabase Preview skipped by provider configuration. The documentation-only follow-up at `002ad8e` requires its own CI pass.
- Focused portal tests: `npm test -- --run test/membershipBilling.test.js test/allAccessEntitlements.test.js test/allAccessMembership.pglite.test.js test/entitlementsLoader.test.js test/checkrideBinderGating.test.js test/membershipReconciliation.test.js test/membershipSchedulerManifest.test.js` — **97 passed across 7 files**.
- Full portal suite current rerun: **2,261 passed, 1 failed**. The remaining failure is the known CRLF-sensitive `centralTexasConversionSprint` assertion. The earlier 7-failure run was classified in `BASELINE_FAILURE_CLASSIFICATION.md`; targeted reruns of the implicated analytics, instructor-compensation, and lab-isolation families passed **79/79**. No membership test failed.
- Portal lint: passed with existing warnings; no new lint error.
- Portal build: passed (`vite build`).
- `git diff --check`: passed.
- Mobile Jest: **854 passed across 78 suites**; typecheck and lint passed. Expo web export failed only because `react-dom@19.2.3` and `react-native-web` are not declared dependencies; this is a web-preview dependency gap, not a native mobile test failure.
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
