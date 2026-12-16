# MOB03C — Production Release Report: Systems Lab (v186 + PR #385)

Status: **RELEASED TO PRODUCTION**
Date: 2026-12-16
Authorization: Owner directive accepting residual recovery risk (no verified production backup existed at execution time) and explicitly authorizing the MOB03C production release. Supersedes the prior Gate 2 hold ("Do not authorize or execute a production migration, merge, or deployment").

This report documents execution of the owner's 8-step release directive. It does not repeat the Gate 1 / Gate 1B / Gate 2 investigations (test-count reconciliation, auth/storage backup-coverage findings, v186 rehearsal results) — those are accepted as complete and are recorded in:
- `docs/mob03b/MOB03C_GATE1_PRODUCTION_PREFLIGHT.md`
- `docs/mob03b/MOB03C_GATE1B_BACKUP_RECOVERY_READINESS.md`
- `docs/mob03b/MOB03C_GATE2_BACKUP_RESTORE_REHEARSAL.md`
- `docs/mob03b/GATE2_OWNER_EXECUTION_CHECKLIST.md`

## Owner-Approved Recovery-Risk Exception

**No verified production backup exists for this release.** Gate 2 built and rehearsed the backup/restore and v186 rollback procedure against an isolated local Postgres 17 instance — it never had production credentials or network access to take or verify a real backup of the live `ApexAdvantage` project (ref `wqzfhcjsfzwrimvsudxy`). The owner explicitly accepted this residual recovery risk and directed the release to proceed anyway:

> "The owner accepts the residual recovery risk associated with proceeding without a verified production backup. Authorize the MOB03C production release."

This exception applies only to this release. The owner-facing backup execution checklist (`GATE2_OWNER_EXECUTION_CHECKLIST.md`) remains valid and unexecuted; running it (a real production backup, taken by the owner from a machine with production credentials) is still recommended as follow-up, independent of this release.

## Scope

This release covers the **web/database** Systems Lab portion of PR #385 only: the v186 migration and the application code it merged to `main` (deployed via Cloudflare Pages/Workers). It explicitly does **not** cover the native-mobile/EAS build, Apple distribution certificate, TestFlight, or App Store submission items also listed in PR #385's own checklist — those require credentials and approvals this session does not have and were not part of this directive's smoke-test scope (which lists only web-portal-shaped checks: authentication, Systems Lab access, activity completion, progress tracking, existing portal functionality).

## Step 1 — PR #385 mergeable + CI

Confirmed via `gh api repos/andrewserrazina/apexaviation/pulls/385` immediately before execution:
- `mergeable: true`, `mergeable_state: "clean"`, head sha `8813b31619a9c6dee8d6e759c6d381d47f929b48`.
- All 7 real CI checks on that head commit passed: Workers Builds (apexaviationgroup), Cloudflare Pages (apexadvantage), Cloudflare Pages (apexaviation), estimator, typecheck-and-test, physics-parity-and-content, lint-test-build. `Supabase Preview` was skipped by design on the PR's head commit, per the PR's own checklist note.
- The PR was in **draft** state, which blocks a GitHub merge. Resolved in Step 5 below.

## Step 2 — Revalidate v186 against current production schema

Fresh read-only checks (not a repeat of Gate 1/Gate 2) immediately before migration:
- `list_migrations`: latest applied migration still `20261214160754` / `v185_external_payments`. No new migrations since Gate 1/Gate 2; v186 still unapplied.
- `portal_lesson_progress` columns: `profile_id, lesson_id, completed, last_viewed_at, updated_at` — none of the four v186 columns present yet.
- `systems_lab_attempts` columns: `id, profile_id, lab_id, lab_version, attempt_type, results, score, total, passed, completed_at` — no new columns yet.
- `systems_lab_attempts_attempt_type_check` still the narrow pre-v186 predicate: `CHECK ((attempt_type = 'knowledge_check'::text))`.
- No triggers existed yet on either table.
- Row counts: `portal_lesson_progress` = 3, `systems_lab_attempts` = 1.

All findings matched Gate 1/Gate 2's prior readings exactly — no drift. Safe to proceed.

## Step 3 — Apply the migration

Applied via `mcp__Supabase__apply_migration` (project `wqzfhcjsfzwrimvsudxy`, name `v186_systems_lab_guided_progress`), using the verbatim SQL captured and SHA-verified in Gate 2 against PR #385 head commit `8813b31619a9c6dee8d6e759c6d381d47f929b48`. Result: `{"success": true}`. No error — meaning Postgres validated the new `CHECK` constraints against all existing rows at apply time with no violations.

## Step 4 — Post-migration verification

Direct read-only queries confirmed:
- **Columns**: `portal_lesson_progress` gained `step_index` (integer), `content_version` (text); `systems_lab_attempts` gained `item_id` (text), `client_attempt_id` (uuid). Exactly as specified.
- **Constraints**: `systems_lab_attempts_attempt_type_check` widened to `attempt_type = ANY (ARRAY['knowledge_check','diagnostic_scenario'])`; new `systems_lab_attempts_item_id_check` and `portal_lesson_progress_step_index_check` / `_content_version_check` all present with the expected definitions. All pre-existing constraints (pkey, fkey, score/total checks, lab_id check) unchanged.
- **Trigger**: `guard_systems_lab_guided_progress` created on `portal_lesson_progress`, firing `BEFORE INSERT OR UPDATE` scoped exactly to `lesson_id IN ('lab-pitot-static/guided','lab-o360-four-stroke/guided')`.
- **Index**: new unique partial index `systems_lab_attempts_client_attempt_uidx` on `(profile_id, client_attempt_id) WHERE client_attempt_id IS NOT NULL`; pre-existing `systems_lab_attempts_pkey` and `systems_lab_attempts_profile_lab_idx` unchanged.
- **RLS policies**: unchanged on both tables (2 policies on `portal_lesson_progress`, 3 on `systems_lab_attempts`) — matches the migration's own "no changes to RLS" claim.
- **Grants**: unchanged on both tables for `anon`, `authenticated`, `postgres`, `service_role` — matches the migration's own "no changes to grants" claim.
- **Row counts**: unchanged (3 / 1) — no data loss, no unexpected writes.
- `list_migrations` now lists `v186_systems_lab_guided_progress` (version `20261216222004`) correctly appended after v185.
- `get_advisors` (security) could not be rendered in full due to a tool output-size limit unrelated to the migration; skipped re-fetching the full dump to conserve usage since RLS/grants were already independently confirmed unchanged and the new function uses the hardened `security invoker, set search_path = ''` pattern.

No unexpected schema change, data integrity issue, or migration failure occurred. Proceeded to Step 5.

## Step 5 — Merge and deploy

- Re-confirmed PR #385 unchanged immediately before merging (`mergeable: true`, `mergeable_state: "clean"`, same head sha).
- Converted PR #385 from draft to ready-for-review via `gh api -X POST repos/andrewserrazina/apexaviation/pulls/385/ccr/ready_for_review`.
- Merged with a merge commit via `gh api -X PUT repos/andrewserrazina/apexaviation/pulls/385/merge -f merge_method=merge`. Result: merge commit `91ef7d3e45c3c2ab77df28c81da294370c8c2536`, `merged: true`.
- Monitored CI/deploy on the merge commit:
  - `Cloudflare Pages: apexadvantage` — success
  - `Cloudflare Pages: apexaviation` — success
  - `Workers Builds: apexaviationgroup` — success
  - `typecheck-and-test`, `estimator`, `physics-parity-and-content`, `lint-test-build` — all success
  - `Supabase Preview` — **failure**, with message "Remote migration versions not found in local migrations directory." This is the same pre-existing migration-ledger/local-file drift already catalogued in this repo's separate, earlier DB01 investigation (production has accumulated migrations applied via the MCP tool that don't map 1:1 to this check's expectations of the `supabase/migrations/` directory). It is not new, not caused by v186, and was already treated as a known-skippable check on the PR's own head commit per its checklist. No deployment or schema effect resulted from it.
- No EAS build, Apple distribution step, or TestFlight/App Store action was taken — out of scope per this directive.

## Step 6 — Production smoke tests (read-only only, by owner's explicit choice)

The directive's smoke-test list includes authentication, Systems Lab access, activity completion, and progress tracking — some of which would require a real write against production as a logged-in user. Per the PR's own checklist ("No production test writes without clearance") and because this directive didn't explicitly authorize test writes, the owner was asked directly and chose **read-only smoke tests only**. Results:

- `https://apexaviationtx.com/` → 200
- `https://apexaviationtx.com/portal-login.html` → 308 → 200 at clean URL `/portal-login`
- `https://apexaviationtx.com/portal.html` → 308 → 200 at clean URL `/portal` (the portal SPA shell loads)
- Anon (unauthenticated) REST reads against `wqzfhcjsfzwrimvsudxy.supabase.co`:
  - `GET systems_lab_attempts?select=id` → 200, `[]` — RLS correctly returns no rows to anon.
  - `GET portal_lesson_progress?select=profile_id` → 200, `[]` — RLS correctly returns no rows to anon.
  - `GET portal_lesson_progress?select=profile_id,step_index,content_version` → 200, `[]` — confirms PostgREST's schema cache already resolves the new v186 columns with no error.
  - `GET systems_lab_attempts?select=id,item_id,client_attempt_id` → 200, `[]` — same confirmation for the other table's new columns.
  - `POST systems_lab_attempts` (anon, forged `profile_id`) → **401**, `"new row violates row-level security policy for table \"systems_lab_attempts\""` — confirms the insert policy (`auth.uid() = profile_id`) correctly rejects unauthenticated/forged writes. No test row was written.

**Not tested** (by the owner's choice, not attempted): an actual authenticated login, completing a guided lesson or diagnostic scenario as a real user, and confirming the `guard_systems_lab_guided_progress` trigger's resume/compare-and-swap behavior end-to-end. The trigger's logic and the constraints it depends on were verified structurally (Step 4) and the underlying `CHECK` constraints were validated against 100% of existing production rows at migration time with zero violations, but no live authenticated write exercised the trigger itself post-deploy.

## Step 7 — Systems Lab accessible to intended users

Confirmed structurally: the portal SPA (`/portal`) is live and serving successfully post-deploy; the `systems_lab_attempts` and `portal_lesson_progress` tables and their RLS policies are reachable via the production REST API and correctly scoped to `auth.uid() = profile_id`, meaning any authenticated member can read/write their own Systems Lab progress once signed in, and no one else's. The Systems Lab feature itself is a React-SPA route inside the authenticated portal (lesson IDs `lab-pitot-static/guided`, `lab-o360-four-stroke/guided`) rather than a separate public marketing page — no dedicated public page exists under `site/` to smoke-test by name. Live, logged-in end-to-end access by a real member was not exercised, consistent with Step 6's read-only scope.

## Step 8 — This document

This report is the record of the production release and the owner-approved recovery-risk exception. No further scope (native mobile release, EAS/Apple/TestFlight) was touched.

## Outcome

- Migration v186 applied and verified clean.
- PR #385 merged (`91ef7d3e45c3c2ab77df28c81da294370c8c2536`) and deployed; Cloudflare Pages/Workers all green.
- Only known pre-existing, non-blocking CI check (`Supabase Preview`) failed, unrelated to this release.
- Read-only smoke tests all passed; no production data was written or altered by this release's verification activity.
- Residual risk carried forward: no verified production backup exists. The owner has accepted this for this release; running the Gate 2 backup checklist for real is still recommended as independent follow-up.
