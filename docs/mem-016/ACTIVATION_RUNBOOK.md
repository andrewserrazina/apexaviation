# APEX-MEM-016 Activation and Rollback Runbook

**Purpose:** controlled, owner-gated activation procedure for the MEM-015 entitlement enforcement baseline. This is a runbook, not authorization. The current audit is **NO-GO**; do not execute activation, migration, deployment, flag changes, catalog seeds, Stripe transactions, or webhook replay from this packet.

## Release identity

- Required source baseline: `origin/main` `22fac0e5a6f602a5b44f51dc173c7fb68a1fe7be`.
- PR: #463, merged to `main`.
- Documentation branch: `docs/apex-mem-016-production-readiness-audit`.
- Required source-derived Edge Function redeploy set: `ai-cfi-chat`, `checkride-prep`, `dpe-chat`, `get-checkride-binder-content`, `get-module-companion-content`, `get-portal-access`, `get-premium-content`, `get-study-pack-content`, `membership`, `membership-stripe-webhook`, `mobile-bootstrap`, `mobile-daily-drill`, `mobile-dpe`, `mobile-dpe-library`, `mobile-library`, `mobile-practice`, `mobile-readiness`, `mobile-review-queue`, and `mobile-training-report`.
- Required migration identities to reconcile read-only before any database action: v197 membership foundation and v198 `supabase/migrations/20261225020000_v198_membership_checkout_reservations.sql`.
- Current audit result: **NO-GO** until all mandatory gates below are independently evidenced.

## Non-negotiable boundaries

- No activation while deployed fingerprints cannot be reconciled to the approved source SHA.
- No migration until the remote ledger, exact file checksums, prerequisite objects, constraints, policies, ACLs, and recovery/rollback evidence pass.
- No catalog seed or content publication as part of activation. Study Pack eligibility requires exact version-scoped approval; ACS draft/instrument/commercial content remains restricted.
- No new standalone purchase is created or retired. Historical standalone ownership remains independent.
- Systems Lab remains free authenticated learning and is not readiness/ACS evidence.
- No customer rows, PII, raw secrets, card data, CVCs, webhook signing secrets, or access tokens may appear in logs or this packet.
- Never replay a production webhook manually. Stripe retries non-2xx responses; investigate with the billing owner and provider evidence.
- Never use a v197 rollback script to roll back v198. v198 requires its own owner-approved forward-recovery decision because no independent reverse migration is packaged.

## Required approvals

Record names, UTC timestamps, exact SHA, target project, and approval text before moving between phases.

| Gate | Required approver | Evidence required | Status |
|---|---|---|---|
| Release scope | Product/release owner | Explicit approval for MEM-016 activation only | PENDING |
| Database | Database/release owner | Read-only v197/v198 ledger/schema/RLS/ACL report and recovery point/restore rehearsal | BLOCKED |
| Billing | Billing owner | Live product/price and dedicated webhook event-list readback | BLOCKED |
| Security | Engineering/security reviewer | Function redeploy set, source fingerprints, smoke matrix, no-PII review | PENDING |
| Content | Content/ACS owner | Exact Study Pack version approvals; confirmation ACS draft/instrument/commercial remain closed | PENDING |
| Operations | Named operator + abort authority | Maintenance window, monitoring, rollback/forward-recovery channel | PENDING |

## Phase 0 — preflight, read-only only

1. Verify the checkout is clean and `git rev-parse HEAD` equals `22fac0e5a6f602a5b44f51dc173c7fb68a1fe7be`.
2. Verify PR #463 is merged to `main` and current CI results belong to the approved source SHA.
3. Inventory the 19-function redeploy set. For each deployed function, record provider version, deployment/build ID, and bundle fingerprint. If any fingerprint is unavailable or cannot be mapped to the source SHA, stop **NO-GO**.
4. Query the Supabase migration ledger read-only. Confirm the expected v197 prerequisite and v198 state; stop on missing, duplicate, conflicting, or checksum-mismatched entries.
5. Query metadata only: `member_subscriptions` added columns/check constraint, v197 `membership_events` and `capability_catalog`, v198 `membership_checkout_reservations`, all indexes/FKs/unique constraints, RLS enabled state, policy expressions, grants/revokes, routine signatures, security mode, and `search_path`.
6. Capture aggregate counts only for relevant memberships/catalog/ledger objects. Do not export rows or identifiers.
7. Read effective gate values by safe name. Require all activation gates to be explicitly approved and default-off until this phase completes.
8. Verify a timestamped restorable backup/PITR point and isolated restore rehearsal, with named recovery operator. No recovery evidence means **NO-GO**.
9. Billing owner performs a read-only live Stripe inspection: approved recurring USD 19.99 price/product, dedicated membership webhook, and exactly these eight events: `checkout.session.completed`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`. Do not create, update, charge, refund, or replay.
10. Re-run focused tests, lint, build, and `git diff --check`; reproduce full-suite failures serially before classifying the suite as release-ready.

**Abort conditions:** any mismatch, unavailable fingerprint, missing ledger/schema evidence, unexpected object/policy/ACL, absent recovery evidence, unverified Stripe configuration, stale CI, or unexplained test failure.

## Phase 1 — approved redeploy, still disabled

Only after Phase 0 is signed off:

1. Use the provider's normal Git-triggered release path for the verified source SHA. Do not deploy a local working tree, guessed artifact, preview ID, or unrelated branch.
2. Redeploy the exact 19-function set. Do not broaden to unrelated functions and do not omit a transitive shared-module consumer.
3. Keep the membership gate and commercial checkout disabled.
4. Read back the provider deployment/build record and every function fingerprint. Reconcile each to the approved source SHA. A successful deployment command without readback is not evidence.
5. Run only owner-approved, synthetic, non-customer hosted checks with outbound effects disabled. Do not invoke production paths with a real customer identity.
6. Re-read function inventory, safe flags, and aggregate baselines. Stop on any changed baseline or unexpected log/PII output.

## Phase 2 — optional database migration gate

This phase is separate from function deployment and requires explicit database authorization.

1. Re-run the exact ledger, checksum, prerequisite, object-absence/presence, schema, RLS/policy, ACL, RPC, and aggregate-count preflights immediately before execution.
2. Apply only the separately approved migration through the normal Supabase migration path. Do not edit, concatenate, rename, or repair v197/v198 files to bypass history.
3. Apply v198 only if the reconciled production ledger and owner decision explicitly require it; do not assume repository filenames describe production.
4. Stop on lock timeout, checksum mismatch, unexpected dependency/object, permission error, or any statement failure. Do not retry blindly.
5. Read back only migration ledger, schemas, constraints, RLS/policies, ACLs, routine signatures, and unchanged aggregate baselines.
6. If v198 fails or causes a discrepancy, do not run the v197 rollback. Preserve evidence, disable any isolated gate, and use the approved recovery/forward-repair decision after the isolated restore/recovery operator evaluates the target.

## Phase 3 — controlled activation and smoke tests

Activation requires a new written GO from release, database, billing, security, and content owners after Phases 0–2. The activation order is:

1. Confirm all function fingerprints, migration readback, recovery evidence, Stripe evidence, CI, and approvals are current for the exact SHA.
2. Confirm the catalog contains only owner-approved released resources. Do not seed a Study Pack row in this runbook. Every version must match `study_packs.published_version`, `study_pack_versions.status = 'published'`, `released_at <= now()`, and `member_eligible = true`.
3. Confirm ACS draft/instrument/commercial resources remain unreleased and not member-eligible.
4. Enable the server-side membership gate only through the approved configuration path. Never treat a client flag or UI lock as authorization.
5. Verify safe configuration readback and unchanged standalone/System Lab baselines.
6. Execute the smallest approved synthetic smoke matrix: free, historical standalone, active, canceling/paid-through, expired, revoked/refunded, versioned Study Pack, and cross-account. Confirm status and payload boundaries, not merely UI state.
7. Stop immediately on any premium payload for an unauthorized state, cross-account result, historical-access regression, Systems Lab restriction, ACS exposure, changed baseline, or unexpected PII.
8. Publish a redacted activation record with exact SHA, deployed fingerprints, test fixture identifiers hashed or omitted, response status/body hashes, aggregate before/after counts, owner approvals, and cleanup readback.

## Rollback and abort plan

### Immediate abort

- Leave or return the membership gate to exact-string `false` through the approved configuration path.
- Stop all new activation smoke tests and outbound billing activity.
- Do not delete Stripe products, prices, customers, subscriptions, webhook endpoints, or database rows.
- Preserve redacted logs, provider deployment IDs, function fingerprints, migration ledger output, and aggregate baselines.
- Notify the named abort authority, database owner, billing owner, and security reviewer.

### Code/deployment rollback

1. Identify the last known-good source SHA and provider deployment record; never infer it from an HTTP 200.
2. Use the normal Git/provider rollback path to that verified SHA, only after owner approval.
3. Redeploy the same 19-function dependency set if the rollback SHA changes shared entitlement modules.
4. Read back every function fingerprint and safe flag value.
5. Re-run the negative smoke cases for free, expired, revoked, cross-account, unreleased/ACS, and historical standalone preservation.

### Database discrepancy or migration failure

1. Stop writes and keep the membership gate disabled.
2. Do not execute the old v197 rollback against a v198-only issue.
3. The database/recovery owner chooses the approved isolated restore, PITR, or forward-repair path; the runbook operator must not improvise SQL.
4. After recovery or repair, read back ledger, schema, RLS/policies, ACLs, RPC signatures, and aggregate baselines. Confirm standalone ownership and Systems Lab behavior remain unchanged.
5. Require a new written GO before any reattempt.

## Final decision record

- Source SHA: `____________________________`
- Provider deployment/build IDs and fingerprints: `____________________________`
- Supabase ledger/schema/RLS/RPC evidence reference: `____________________________`
- Stripe read-only evidence reference: `____________________________`
- Recovery/PITR evidence reference: `____________________________`
- Release owner: `____________________________`
- Database owner: `____________________________`
- Billing owner: `____________________________`
- Abort authority: `____________________________`
- Decision: `GO / NO-GO`
- UTC timestamp: `____________________________`

Until every blank is completed with independently verified evidence and owner approval, the correct state is **NO-GO**.