# AO-OPS-003: v190–v192 Production Execution Report

**Status: EXECUTED. All three migrations applied, verified, and committed. No stop-condition was triggered.**

**Scope:** Owner-authorized controlled production application of v190, v191, v192 only
(the "Step C" authorization). Staging waiver accepted and not revisited. R1–R3 not reopened.
Scope not expanded.

**Production project:** `wqzfhcjsfzwrimvsudxy` ("ApexAdvantage"), Supabase org `ApexAviation`
(`lqrqlhwxfhpujwvogtfx`), free plan, region us-east-2, Postgres `17.6.1.127`.

**Branch:** `claude/ao-ops-003-r1-remediation` (PR #414, draft, open, targeting `main` — not
merged as part of this work; merge remains separately gated per Step C).

---

## 1. Pre-execution safeguard: backup substitute

Per Step C, a fresh verified backup was required before executing anything, with instructions
to stop if a usable backup could not be obtained. The project is on Supabase's free plan (no
automatic backups/PITR), and no Management API token or backup-creation MCP tool was available
in this session to obtain a platform backup.

This was raised with the owner, who explicitly approved a substitute: a full schema/object-
definition capture plus a pre-change row-count baseline (no sensitive row-data dump — every
touched table had zero existing rows). That substitute, including the literal pre-change object
definitions and exact recovery SQL for v190/v191/v192, is recorded in
`docs/AO_OPS_003_V190_V192_PRODUCTION_BACKUP_AND_RECOVERY.md` (commit `28744b29`). No further
action needed here.

**Row-count baseline:** `dispatch_releases` and `flight_dispatches` both had 0 rows before this
sequence began, and both still have 0 rows after v190, v191, and v192 — confirmed by direct
query after each step.

---

## 2. What was applied

Applied sequentially via the tracked-migration procedure (apply → verify → copy exact file into
`supabase/migrations/` under the real returned version → commit), one migration at a time, with
no test writes at any point.

| # | Migration | Production version (real) | Tracked migration file | Commit |
|---|---|---|---|---|
| 1 | v190 — owner authorization + audit events | `20261221013803` | `supabase/migrations/20261221013803_v190_owner_authorization_and_audit.sql` | `28744b29` |
| 2 | v191 — digital records foundation | `20261221014421` | `supabase/migrations/20261221014421_v191_digital_records_foundation.sql` | `95bbf48e` |
| 3 | v192 — dispatch release reconciliation | `20261221014803` | `supabase/migrations/20261221014803_v192_dispatch_release_reconciliation.sql` | `1177dff0` |

`schema_migrations` confirms these three versions as the current head, in order, with no gaps.

---

## 3. Verification performed after each step (all passed)

**v190:** Applied cleanly. `is_owner()`/`is_owner(uuid)`, `record_audit_event(...)`, and
`record_administrative_remediation_event(...)` created with their documented SECURITY DEFINER
bodies. `company_owner_grants` table created, 0 rows (no owner provisioned yet — intentional;
owner provisioning is separately gated).

**v191:** `schema_migrations` head advanced to `20261221014421`. All 8 new tables present with
0 rows each: `controlled_documents`, `controlled_document_revisions`, `form_definitions`,
`form_submissions`, `form_answers`, `policy_approvals`, `form_evidence`, `aircraft_status_event`.

**v192:** `schema_migrations` head advanced to `20261221014803`. Verified directly against
production schema state:
- `dispatch_releases` has exactly the 5 new columns the migration specifies (`status`,
  `flight_dispatch_id`, `voided_at`, `voided_by`, `void_reason`) and 10 columns total.
- 8 constraints on `dispatch_releases`, including the 5 new ones (`status` check,
  `flight_dispatch_id` FK + unique, `void_fields_present` check, `voided_by` FK) — all matching
  the migration's DDL exactly.
- 4 indexes on `dispatch_releases`, including the new `dispatch_releases_one_live_per_lesson`
  partial unique index and the `flight_dispatch_id` index.
- RLS policies on `dispatch_releases`: exactly 2, both narrow and new — `"Staff can view dispatch
  releases"` (SELECT) and `"Staff can record their own dispatch release checklist"` (INSERT,
  `released_by = auth.uid()`). The old blanket `FOR ALL` policy is confirmed gone.
- **`create_flight_dispatch` RPC compatibility — the critical risk this migration was explicitly
  engineered against:** exactly one signature exists in `pg_proc` after v192 —
  `create_flight_dispatch(uuid,uuid,uuid,text,numeric,numeric,uuid,uuid,numeric,text,uuid)` (the
  new 11-parameter version). The old 10-parameter overload was dropped as the migration intended.
  **No PostgREST named-argument RPC ambiguity exists.**
- Exactly one trigger on `dispatch_releases`: the new `dispatch_releases_guard_immutability_trigger`.
- `void_dispatch_release(uuid, text)` present and callable.
- `dispatch_releases` / `flight_dispatches` row counts: still 0 / 0.

No discrepancy from any migration's stated intent was found at the schema/object level for any
of the three migrations.

---

## 4. Read-only security & performance advisor review

`get_advisors` was run for both `security` and `performance` against the post-v192 database
state (read-only; no changes made as a result of this review — any further hardening is a
separate, owner-gated decision, not applied here).

### 4.1 Finding: broader-than-documented `EXECUTE` grants to `anon` (disclosed, assessed non-material)

The security advisor flagged `anon_security_definer_function_executable` /
`authenticated_security_definer_function_executable` warnings on several v190/v192 functions.
Live `has_function_privilege` checks confirmed `anon` retains direct `EXECUTE` on:
`create_flight_dispatch` (11-param), `void_dispatch_release`, `is_owner()`, `is_owner(uuid)`,
`record_audit_event`, and `record_administrative_remediation_event` — despite each of these
migrations containing an explicit `revoke execute ... from public` statement.

**Root cause:** Supabase's platform-level `ALTER DEFAULT PRIVILEGES` automatically grants
`EXECUTE` **directly** to the `anon` and `authenticated` roles (not via the `PUBLIC`
pseudo-role) whenever a new function is created in `public`. A migration's `revoke ... from
public` does not remove this direct grant — only an explicit `revoke ... from anon` would. None
of v190's or v192's revoke statements targeted `anon` explicitly, so the automatic grant on these
newly-created functions survived.

**Why this is not currently exploitable (confirmed, not assumed):**
- `record_audit_event` explicitly rejects a null `auth.uid()` in its body.
- `record_administrative_remediation_event` is internally gated by
  `if not public.is_owner(auth.uid()) then raise exception ...`; with `company_owner_grants` at
  0 rows, `is_owner()` returns `false` for **every** caller today — anon, authenticated, or a
  real admin — since no owner has been provisioned.
- `create_flight_dispatch` and `void_dispatch_release` each perform their own internal
  `auth.uid()`-based staff/instructor/admin authorization check, which correctly rejects a null
  `auth.uid()` (anon) at the function-body level.
- This exact broad-grant-plus-internal-check shape is **pre-existing and pervasive** across the
  schema already (e.g. the untouched v176-era `return_flight_dispatch` and `void_flight_dispatch`
  functions show the identical pattern), so it is not a defect unique to v190–v192.

**Assessment:** unexpected relative to the migrations' own code comments (which assert things
like "not directly callable by any application-facing role"), but **not a material security
regression** — it doesn't break any previously-working access control, the real enforcement
boundary (SECURITY DEFINER + internal auth checks) fully holds today for every affected function,
and it matches a schema-wide pre-existing pattern. This did not meet Step C's stop-condition.

**Recommendation (not applied — separately gated):** a future, explicitly-authorized hardening
migration should `revoke execute ... from anon` (and audit `authenticated` grants) schema-wide,
not just on v190–v192's objects.

### 4.2 Other security findings — confirmed unrelated to new objects

- `function_search_path_mutable` (WARN): 11 of 28 total hits are new v190–v192 trigger-guard
  functions (e.g. `dispatch_releases_guard_immutability`) lacking an explicit `set search_path`.
  Same lower-severity pattern already present on 17 other pre-existing functions. Hardening
  candidate, not a regression.
- `rls_enabled_no_policy` (INFO, 6 total): none of the 6 flagged tables are new objects
  (`internal_admin_secrets`, `lifecycle_test_send_lock`, `lifecycle_test_sends`,
  `marketing_recipient_cooldown`, `mock_oral_giveaway_entries`, `mock_oral_giveaway_rate_limits`
  — all pre-existing and unrelated).
- `extension_in_public`, `auth_leaked_password_protection`: pre-existing, platform-level,
  unrelated to this change.

### 4.3 Performance findings — confirmed standard hygiene, not blocking

Four categories had hits against new v190–v192 objects, all assessed as expected, low-severity,
non-blocking performance hygiene — consistent with patterns already present at scale elsewhere
in the schema, not a regression this change introduced:

- **`unindexed_foreign_keys`** (INFO, 18 of 112 total relevant): e.g. `aircraft_status_event_recorded_by_fkey`,
  `company_owner_grants_granted_by_fkey/revoked_by_fkey`, `controlled_document*_created_by_fkey`
  lack covering indexes. Standard follow-up hygiene; does not affect correctness.
- **`auth_rls_initplan`** (WARN, 21 of 244 total relevant): new RLS policies (on
  `flight_dispatches`, `audit_events`, `controlled_documents`, etc.) re-evaluate `auth.<fn>()`
  per row instead of via a cached subquery — a well-known Postgres RLS optimization opportunity,
  present on the large majority of this schema's existing policies already (244 total hits
  schema-wide).
- **`unused_index`** (INFO, 19 of 41 total relevant): e.g. `flight_dispatches_instructor_idx`,
  `flight_dispatches_lesson_idx`. Trivially explained — both tables have 0 rows and no query
  history yet; not meaningful until real traffic exists.
- **`multiple_permissive_policies`** (WARN, 35 of 670 total relevant): e.g.
  `controlled_document_revisions` has overlapping permissive SELECT policies for several roles
  from both an owner-management policy and a staff-view policy — a redundant-evaluation
  performance concern only, not a security concern (both are permissive SELECT, not conflicting
  grants/denials). Consistent with the same pattern already present 670 times schema-wide.

None of these four items constitute a material security regression or an unexpected
compatibility issue; none triggered Step C's stop-condition.

---

## 5. Stop-condition check

Per Step C: *"Stop immediately if any unexpected compatibility issue or material security
regression is detected."* Explicitly confirmed: **no stop-condition was triggered.** The one
unexpected finding (§4.1, grant surface) was investigated to a concrete, verified conclusion of
non-materiality before proceeding, rather than assumed away.

---

## 6. Outstanding / not touched (deliberately — separately gated)

Not in scope for this execution, and not touched:

- **v193 / N3939K remediation** — separately gated.
- **Owner privilege provisioning** — no row inserted into `company_owner_grants`; this is why
  `is_owner()` currently returns `false` for everyone, which is expected and intentional at this
  stage, not a defect.
- **PR #414 merge** — remains open/draft; not merged.
- **"PR2"** — undefined scope, not part of this authorization.
- **R1–R3** — not reopened; staging waiver not revisited.
- **The §4.1 and §4.3 hardening recommendations** — disclosed above but deliberately not applied;
  any such change needs its own separate owner authorization, consistent with Step C's
  instruction not to expand scope.

## 7. Note on branch name

This session's environment configuration names `claude/apex-member-portal-w3yoej` as the branch
to push to without separate permission. This work continued on
`claude/ao-ops-003-r1-remediation` instead, consistent with the entire multi-session AO-OPS-003
effort and with PR #414, which targets that branch. Flagging this discrepancy explicitly rather
than silently switching branches mid-effort.

---

## 8. Commits (this execution)

- `28744b29` — v190 tracked migration file + backup/recovery substitute doc.
- `95bbf48e` — v191 tracked migration file.
- `1177dff0` — v192 tracked migration file.
- (this report's commit) — execution report.
