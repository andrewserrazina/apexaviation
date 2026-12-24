# APEX-MEM-001 Phase 2 readiness packet

**Status:** `NO-GO` / documentation and local-readiness only  
**Prepared from PR #432 head:** `f6b24b74427a3c77898b5afc920400c8fb690fb8`  
**Branch:** `feature/apex-mem-001-phase2-readiness`  
**Scope owner:** Membership release owner  
**Change boundary:** no production query, migration, deployment, billing/provider operation, scheduler activation, entitlement change, legacy retirement, publication, or ACS worktree modification.

This packet fills the remaining Phase 2 implementation-safe readiness gaps. It is a protocol and evidence template, not authorization to execute any hosted or production step. Existing Phase 4 reports remain historical records; this packet is the current follow-up for the four requested readiness areas.

## 1. Gate matrix and current disposition

| Gate | Required evidence | Current status | Owner / next decision |
|---|---|---|---|
| v196 → v197 recovery preflight | Live migration-history check, verified recovery point, isolated restore rehearsal, forward/rollback readback | **BLOCKED** — repository reservation evidence only; no live history, backup, or restore was accessed | Database/release owner must authorize and sign the preflight record |
| Deterministic hosted verification | Approved isolated target, synthetic namespace, deployed function inventory, run ID, immutable evidence bundle, cleanup readback | **BLOCKED** — no approved target; membership functions are not deployed | Release owner must name target, tester, cleanup authority, and rollback authority |
| Aggregate-only subscriber inventory | Explicit owner approval, read-only connection, query checksum, aggregate output, redacted reconciliation | **BLOCKED** — query plan only; production was not queried | Owner must approve operator, target, retention, and output destination |
| Mobile web scope | Native evidence plus explicit web dependency decision | **BLOCKED** — native green is reported; web export lacks declared `react-dom` and `react-native-web` | Owner must select native-only scope or separately authorize dependency work |
| Stripe provider validation | Real test-mode lifecycle evidence | **WAIVED / RESIDUAL RISK** — owner waived the gate | Preserve the waiver; synthetic tests do not validate Stripe delivery or hosted Checkout |
| Release gate / scheduler / migration | Default-off flag, unapplied v197, disabled scheduler manifest | **PASS (local contract)** | No activation from this branch; owner signoff remains required for any later release |

**Release interpretation:** NO-GO. `PASS (local contract)` does not override blocked hosted, recovery, inventory, or scope gates.

## 2. v197 recovery preflight (not executed)

### Reservation and dependency checks

1. Confirm the target migration history has no applied v197 and that v196 remains reserved by APEX-ACS-002. Repository refs and SQL filenames are not proof of target-database history.
2. Confirm the exact v197 and rollback file checksums from the reviewed commit; reject any working-tree or target copy mismatch.
3. Confirm the feature gate is disabled, the scheduler is disabled, and no billing/provider handler is being activated as part of the preflight.
4. Record the named recovery operator, migration operator, reviewer, target identifier, UTC start time, and approval ticket before any controlled execution.

### Recovery-point and isolated rehearsal record

| Field | Required value | Entry |
|---|---|---|
| Target environment | Separate non-production target only | `________________` |
| Backup/PITR identifier and UTC timestamp | Restorable and independently readable | `________________` |
| Recovery operator | Named owner-approved operator | `________________` |
| Migration operator / reviewer | Two-person change control | `________________` / `________________` |
| v196 checksum / v197 checksum / rollback checksum | Exact immutable values | `________________` |
| Isolated restore rehearsal result | Restore, forward apply, readback, rollback, readback | `PASS / FAIL` + evidence URI |
| Pre/post aggregate baseline | Count-only, no unexpected delta | `________________` |
| Owner decision | Proceed / abort / defer | `________________` |

### Abort thresholds

Abort immediately and do not continue on any of the following: migration-history mismatch; v196 reservation conflict; missing, stale, or unreadable recovery point; failed isolated restore; checksum mismatch; unexpected schema/object/index/function/RLS diff; any nonzero unintended data delta; feature gate or scheduler not default-off; missing deduplication or PII-safety evidence; failed post-rollback entitlement/RLS check; target identity mismatch; or any production/staging target ambiguity. Warnings may not be waived by the operator; the owner must explicitly re-authorize a changed plan.

### Rollback and isolation

Rollback is a separate owner-approved step, not an automatic retry. On failure: stop writes, disable the isolated gate, preserve logs and checksums, identify the last known-good recovery point, restore the isolated target, run the reviewed v197 rollback only after approval, and verify object absence, v51 behavior, entitlement boundaries, RLS, and unchanged standalone access. Never use this packet to run `supabase db push`, migration commands, hosted SQL, or a production restore.

## 3. Deterministic hosted verification protocol (planned only)

### Preconditions and isolation

- Use a separately approved non-production Supabase project with an immutable project identifier and a disposable synthetic-user namespace (for example, `mem001-phase2-<run-id>`).
- Deploy only from a reviewed commit after separate deployment approval; keep production `MEMBERSHIP_ALL_ACCESS_ENABLED=false` and enable it only in the isolated target.
- Use synthetic users, test-only secrets, a non-production origin, and disabled outbound email/webhooks/schedulers. Do not use live Stripe credentials or customer records.
- Capture `run_id`, commit SHA, environment ID, function revision, test operator, UTC timestamps, and cleanup operator in every result.
- Each test must be repeatable from fixed JSON inputs and assert exact response shape, status, idempotency key, and count-only output. No raw subscriber identifiers belong in evidence.

### Deterministic test vector table

| ID | Vector and expected assertion | Abort condition |
|---|---|---|
| H-01 | Project identity and function inventory match the approved target; no unexpected functions or config | Any target mismatch or unexpected deployed function |
| H-02 | Anonymous, student, admin, and service-role RLS reads/writes use fixed synthetic IDs and expected allow/deny matrix | Cross-account read/write, client write to protected tables, or unexpected PII |
| H-03 | Checkout request with fixed synthetic profile returns a non-granting redirect/session intent; access remains denied until a verified event | Checkout grants entitlement before event or contains live-provider identifier |
| H-04 | Signature verification accepts one fixed valid synthetic payload and rejects altered signature/body | Invalid signature accepted or raw secret exposed |
| H-05 | Activation → renewal → failed payment → recovery vectors produce the documented state sequence and bounded grace | State differs, grace unbounded, or duplicate changes state |
| H-06 | Cancellation, full/partial refund, open/won dispute vectors preserve standalone access and apply refund/dispute precedence | Standalone access removed or dispute win restarts billing/cancellation |
| H-07 | Duplicate and out-of-order deliveries are replayed byte-for-byte; state and event count remain unchanged after the first accepted event | Duplicate side effect, stale overwrite, or missing dedupe key |
| H-08 | Cross-account event and resource reads use fixed foreign IDs and are denied; unreleased catalog rows remain closed | Cross-account access or unreleased resource visible |
| H-09 | Reconciliation returns count-only summary with deterministic UTC bucket/idempotency key, bounded retry/alert budget, and no schedule activation | PII output, nondeterministic key, unbounded retry, or scheduler activation |
| H-10 | Billing portal, cancellation, and account deletion are exercised only against synthetic records; cleanup removes/disables all test artifacts | Residual synthetic rows/secrets/endpoints or any customer-facing side effect |

### Evidence capture and completion rule

For each vector capture request fixture hash, response status/body hash, event ID, database count-only before/after, logs with secrets redacted, and cleanup readback. Store the manifest outside production with restricted access. A run is `PASS` only when every vector passes, cleanup is verified, and the owner signs the evidence bundle. Synthetic hosted evidence remains separate from Stripe provider evidence and does not remove the waived provider residual risk.

### Rollback / abort

Abort on any unexpected RLS allow, cross-account access, missing dedupe key, PII in payload/logs, live-provider or production identifier, outbound side effect, function revision mismatch, non-deterministic result, cleanup failure, or any target ambiguity. Disable the isolated flag and scheduler, stop writes, restore the isolated target from the recorded recovery point, and rerun access/isolation checks. Do not promote results or deploy from a failed run.

## 4. Aggregate-only legacy subscriber inventory query plan (not executed)

**Status:** pending separate owner authorization. No production subscriber records have been queried by this follow-up.

### Authorization and data minimization

The owner must approve the named read-only operator, exact project/connection, UTC time window, retention period, and redacted destination. The connection must lack write, migration, function-invocation, and export privileges. Do not select email, names, payment details, raw Stripe IDs, access tokens, or student content. Query output is aggregate counts and a checksum only.

### Query plan

Run each statement in a read-only transaction or equivalent read-only session, with a statement timeout and no temporary writes. Replace `:as_of_utc` with the approved timestamp; do not run these examples without authorization.

```sql
-- Q1: lifecycle/status counts
SELECT status, cancel_at_period_end, COUNT(*) AS row_count
FROM member_subscriptions
GROUP BY status, cancel_at_period_end
ORDER BY status, cancel_at_period_end;

-- Q2: identifier-presence counts (never return identifiers)
SELECT
  COUNT(*) FILTER (WHERE stripe_customer_id IS NOT NULL) AS with_customer_ref,
  COUNT(*) FILTER (WHERE stripe_subscription_id IS NOT NULL) AS with_subscription_ref,
  COUNT(*) AS total_rows
FROM member_subscriptions;

-- Q3: legacy dependency surface, aggregate only
SELECT
  (SELECT COUNT(*) FROM member_subscriptions) AS memberships,
  (SELECT COUNT(*) FROM portal_access_purchases) AS standalone_purchases,
  (SELECT COUNT(*) FROM profiles WHERE stripe_customer_id IS NOT NULL) AS profiles_with_customer_ref;
```

If a dependency table/column is unavailable, stop and record `BLOCKED`; do not broaden the query or infer zero. Any orphan/dependency analysis must be implemented as a separately reviewed aggregate query using hashed/non-exported joins and must return only bucketed counts. The inventory must reconcile Q1 totals to Q2/Q3 totals, record `as_of_utc`, schema/migration revision, query text checksum, operator, and project ID, and retain no row-level output.

### Inventory abort and retirement gate

Abort on write capability, target ambiguity, raw identifier exposure, timeout requiring an unbounded query, count reconciliation mismatch, unexpected nonzero dependency without an owner-reviewed replacement path, or any request to export rows. Inventory results do not authorize retirement. Retiring legacy membership, billing-portal reads, cleanup, or compatibility code requires owner review, a migration/rollback plan, recovery evidence, standalone-entitlement regression evidence, and a separately approved release gate.

## 5. Mobile web scope decision

### Evidence

Native mobile evidence reported for the existing branch is green: Jest 854/854 across 78 suites, TypeScript passed, and Expo lint passed. Expo web export is blocked because `react-dom` and `react-native-web` are undeclared. No package changes are made by this readiness branch.

### Options and decision field

| Option | Scope | Consequence | Owner decision |
|---|---|---|---|
| A — Native-only Phase 2 | Accept iOS/Android native readiness evidence; explicitly exclude Expo web export from this release | No web membership claim; web verification remains a blocker for a later web scope | `SELECT / REJECT` |
| B — Separate web remediation | Create a separately authorized dependency PR and run web export/hosted web checks | Outside this branch; package changes and new CI evidence required | `SELECT / REJECT` |
| C — Hold all mobile scope | Treat missing web export as a release blocker for the entire membership effort | Keeps NO-GO until web dependencies and checks are approved | `SELECT / REJECT` |

**Recommended disposition:** Option A for this documentation-only Phase 2 packet, with an explicit statement that it does not certify Expo web. The owner must sign the selected option before any scope claim changes.

## 6. Default-off and residual-risk register

- `MEMBERSHIP_ALL_ACCESS_ENABLED`: remains default-off; no activation or entitlement mutation occurred.
- Scheduler: remains disabled/default-off; no schedule was activated and no production target was assigned.
- v197: remains unapplied; v196 remains reserved by APEX-ACS-002.
- Stripe: test-mode provider validation is owner-waived as a release gate, but real Stripe delivery, hosted Checkout, signatures, retries, and provider object state remain unproven residual risk. Do not relabel synthetic tests as provider evidence.
- Hosted verification, recovery rehearsal, and subscriber inventory: blocked pending separate authorization and safe targets.
- ACS: no ACS file or active ACS worktree was modified.

## 7. Owner signoff

| Decision | Owner | UTC timestamp | Signature / ticket | Status |
|---|---|---|---|---|
| Accept v197 recovery preflight and abort thresholds | `________________` | `________________` | `________________` | `PENDING` |
| Name isolated hosted target, tester, cleanup and rollback authorities | `________________` | `________________` | `________________` | `PENDING` |
| Authorize aggregate-only subscriber inventory | `________________` | `________________` | `________________` | `PENDING` |
| Select mobile web scope option A/B/C | `________________` | `________________` | `________________` | `PENDING` |
| Acknowledge Stripe waiver as residual risk | `________________` | `________________` | `________________` | `ACKNOWLEDGED / PENDING` |
| Release decision | `________________` | `________________` | `________________` | `NO-GO` |

**Required next decision point:** owner review of this packet. No execution follows from a completed field unless a separate authorization explicitly names the target and operation.
