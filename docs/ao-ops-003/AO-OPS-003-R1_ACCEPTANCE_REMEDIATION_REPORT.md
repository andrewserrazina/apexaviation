# AO-OPS-003-R1 — Independent Acceptance Review Remediation Report

**Status: draft PR, NOT merged, NOT deployed. Awaiting explicit owner acceptance.**

This report responds point-by-point to the independent owner acceptance review of AO-OPS-003
("ARCHITECTURE CONDITIONALLY ACCEPTED — MERGE AND PRODUCTION RELEASE NOT AUTHORIZED"), findings
AR-01 through AR-07 plus the additional requirements. It supersedes PR #413, which is closed.

- **Replacement PR:** #414 (`claude/ao-ops-003-r1-remediation` → `main`, draft)
- **Head commit:** `6b96025d6b94ccf0b4e16457ea3a9ea5adf6b2d7`
- **Files changed (6, all new files, 0 deletions, 3,576 insertions):**
  - `docs/ao-ops-003/AO-OPS-003_IMPLEMENTATION_REVIEW.md`
  - `portal/supabase-portal-schema-v190-owner-authorization-and-audit.sql`
  - `portal/supabase-portal-schema-v191-digital-records-foundation.sql`
  - `portal/supabase-portal-schema-v192-dispatch-release-reconciliation.sql`
  - `portal/supabase-portal-schema-v193-n3939k-status-remediation.sql`
  - `portal/test/opsOps003DigitalRecords.pglite.test.js`

**Absolute restrictions honored throughout this remediation:** no merge, no deploy, no production
migration applied, no owner privileges provisioned, N3939K's production record not modified, no
controlled document published, PR2 not started.

---

## AR-01 — Pull request scope integrity

**Finding:** PR #413 (branch `claude/apex-member-portal-w3yoej`) carried 19 changed files; only 6
belong to AO-OPS-003. The other 13 — MOB03B/MOB03C documentation, backup/recovery scripts, mobile
configuration, `.gitignore` — arrived because that branch is a long-lived branch that earlier,
unrelated work was also done on.

**Resolution:**
1. Root cause confirmed: `claude/apex-member-portal-w3yoej` accumulated commits from multiple
   unrelated tickets over time; it was never meant to be a clean PR source for AO-OPS-003 alone.
2. A new branch, `claude/ao-ops-003-r1-remediation`, was created from current `main`
   (`36f620e190bc277edd5c7dfe9c73284fb975f78a`) and carries only the three AO-OPS-003 commits
   (`7e5af36c`, `343f6d30`, `6b96025d`).
3. `claude/apex-member-portal-w3yoej` and all its other work were left untouched — nothing was
   deleted, rebased, or overwritten on it.
4. `git diff --stat main...claude/ao-ops-003-r1-remediation` confirms the result: **6 files
   changed, 3,576 insertions(+), 0 deletions(-)** — exactly the 6 files AO-OPS-003's own
   implementation report identifies, nothing else.
   - (One process note: the first diff taken against this session's local `main` ref came back as
     304 files/30,796 insertions, because that local ref was 98 commits behind `origin/main`. This
     was a stale-local-ref artifact, not a real scope problem — `git fetch origin main` followed by
     a fast-forward resolved it, and the diff above is against the corrected, up-to-date `main`.)
5. PR #413 was closed with a comment explaining the above and linking to #414. PR #414 was opened
   as a draft from the clean branch, targeting `main`.

**AR-01: resolved.**

---

## AR-02 — Form submission lifecycle authorization

**Finding:** `form_submissions`/`form_answers`/`form_evidence` did not sufficiently enforce
forward-only, role-authorized transitions, server-derived reviewer identity, protection against
reverting finalized records, reassociation of answers/evidence, concurrent-edit races, or
required-answer validation before finalization.

**Resolution (all in `v191`):**
- **Forward-only state machine + server-derived identity:** `form_submissions_guard_immutability()`
  (BEFORE UPDATE/DELETE trigger) unconditionally blocks DELETE, enforces the
  `draft → submitted → under_review → approved/rejected` ordering, and discards any
  caller-supplied `reviewed_by`/`reviewed_at` in favor of `auth.uid()`/`now()` — those two columns
  are also locked once set, so a later UPDATE cannot alter who reviewed something or when.
- **Required-answer validation:** `form_submission_missing_required_answers(p_submission_id)`
  reads the `required` flag per question directly from the submission's own `form_definitions`
  schema (no invented form-specific rule) and is enforced at the one authorized
  `draft → submitted` transition — a submission with unanswered required questions cannot be
  submitted.
- **Concurrency protection:** `form_answers_guard_immutability()` takes a `FOR SHARE` lock on the
  parent `form_submissions` row before reading its status, serializing an answer write against a
  concurrent submit so an answer write can never observe a stale `'draft'` status while the parent
  is mid-transition in an uncommitted concurrent transaction.
- **Anti-reassociation:** `form_answers.form_submission_id` and
  `form_evidence.form_submission_id` are both now immutable from the moment the row is created —
  not merely once finalized, which is what the prior version only protected after the fact,
  leaving pre-finalization rows reassignable to an unrelated submission.
- **Separate permissions:** draft editing (submitter, status = draft), submission (same
  authorized transition), review/approval (staff-only, forward-only), and supersession are kept as
  distinct RLS/trigger-enforced paths rather than one broad policy.
- **Scope discipline honored:** no form-specific operational authorization rule was invented
  beyond what AO-OPS-003's own design called for; unfinished workflow phases remain disabled.

**Test coverage:** `Record Integrity: form_submissions / form_answers immutability once finalized`
and the concurrency/required-answer cases in the same file — all passing (see Regression below).

**AR-02: resolved.**

---

## AR-03 — Audit authenticity

**Finding:** pinning `record_audit_event()`'s actor to `auth.uid()` alone does not guarantee a row
corresponds to a real protected operation; effective privileges (including PUBLIC inheritance)
needed review; unauthenticated callers needed to be blocked outright; transactional coverage,
negative tests, and a trustworthy administrative-remediation path were required.

**Resolution (`v190`):**
- `record_audit_event()` now rejects a null `auth.uid()` outright (`raise exception` — an
  unauthenticated/anon caller, or a superuser/service-role session with no JWT claim, cannot
  insert a row at all, not merely get attributed to nobody).
- `EXECUTE` is revoked from `PUBLIC` **and** from `authenticated` on `record_audit_event()`. It is
  no longer callable by any application-facing role, directly or via PostgREST RPC. It remains
  reachable only from inside the other `SECURITY DEFINER` protected-operation functions
  (`approve_policy_revision`, `void_dispatch_release`, `create_flight_dispatch`, the
  `form_submissions`/`form_evidence` guard triggers, etc.) — a `SECURITY DEFINER` function executes
  as its owner, and an object's owner retains an implicit, ungrantable `EXECUTE` on its own
  functions regardless of `REVOKE`. This is ordinary Postgres privilege semantics, confirmed by
  reading the actual grant state, not an assumption.
- A new, separately gated entry point, `record_administrative_remediation_event()`, is the one
  sanctioned direct path left for a genuinely separate, owner-authorized administrative act. It
  checks `is_owner(auth.uid())` before writing, and every row it produces is tagged
  `{"administrative_remediation": true}` in `metadata` so it stays distinguishable from audit rows
  a real protected operation produced. `EXECUTE` on it is revoked from `PUBLIC` and granted only
  to `authenticated` (the `is_owner()` check inside it is the actual gate, not the grant).
- Transactional coverage: every protected-operation function that must produce an audit row calls
  `record_audit_event()` in the same transaction as the state change it documents (unchanged
  design principle from AO-OPS-003 Section 5.5, re-verified during this remediation rather than
  re-invented).
- Negative tests added and passing: `Audit and Evidence: record_audit_event() cannot be used to
  forge another user's actor identity`, `record_administrative_remediation_event() is the one
  sanctioned direct entry point, and it is owner-gated`, `audit events are genuinely append-only
  end to end`.
- **AR-07 cross-check:** `is_owner(uuid)`'s revoked EXECUTE grant was re-verified this remediation
  under a genuine non-superuser `anon` Postgres role (not just `pg_proc`/`has_function_privilege`
  catalog inspection) — see AR-07 below.

**Known, disclosed limitation:** the AR-07 real-role testing technique (below) was applied to
`is_owner(uuid)` and to the `company_owner_grants`/`policy_approvals`/`dispatch_releases` RLS
surfaces, but was **not** exhaustively re-run against every other `SECURITY DEFINER` function in
this schema (e.g. `record_administrative_remediation_event()` itself, `approve_policy_revision()`,
`void_dispatch_release()`) under real non-superuser roles — those remain verified via direct
function-level tests (which exercise the function's own logic faithfully, since `SECURITY DEFINER`
behavior does not depend on the caller's role) plus `pg_policies`/grant catalog inspection, not via
a real `anon`/`authenticated` RLS-enforced call path end-to-end. This is the same category of gap
AR-07 was opened to close; it is now closed for the specific functions named in AR-07 and
partially closed for the rest. Flagged explicitly per AR-07's "report any remaining unverified
security controls" instruction.

**AR-03: resolved, with the limitation above disclosed.**

---

## AR-04 — Historical version integrity

**Finding:** a completed record must continue to represent the exact form/document revision it was
completed under; historical content must be protected from later edits to schema, revision
references, labels, or approval/effective-date information.

**Resolution (`v191`):** `controlled_document_revisions_guard_immutability()` and
`form_definitions_guard_immutability()` are BEFORE UPDATE/DELETE triggers that freeze identity and
content fields on a row the moment either (a) the row's own `state` leaves `'draft'`, or (b) any
downstream row already references it (a `form_submission` referencing a `form_definition`, a
`policy_approval` or activation referencing a `controlled_document_revision`) — whichever happens
first. Both triggers unconditionally block DELETE and enforce a forward-only state-transition
table, so a historical revision cannot be quietly edited back into looking like a draft and then
re-finalized differently, and a previously completed submission or approval remains interpretable
exactly as it was at completion time even after a new revision of the same document/form is
introduced.

**Test coverage:** `AR-04: historical version integrity -- controlled_document_revisions and
form_definitions` — 11 tests, including a direct "a previously completed submission remains
unchanged after a new revision exists" case. All passing.

**AR-04: resolved.**

---

## AR-05 — Dispatch write-path integrity

**Finding:** the old blanket staff policy on `dispatch_releases` could bypass the new linking/voiding
functions; direct unauthorized changes, void reversal, evidence reassignment, and cross-lesson
association all needed to be ruled out; the partial unique index needed reassessment against
rescheduled/repeated lessons; the restored maintenance-hold check needed verification; and the
existing PAY01 dispatch contract and production RPC compatibility had to be preserved.

**Resolution (`v192`):**
- The old blanket `"Staff can manage dispatch releases"` policy (`FOR ALL USING (is_staff())
  WITH CHECK (is_staff())`) is dropped outright and replaced by exactly two narrow policies:
  `"Staff can view dispatch releases"` (SELECT only) and `"Staff can record their own dispatch
  release checklist"` (INSERT only, `WITH CHECK (is_staff() AND released_by = auth.uid())`).
  **There is deliberately no UPDATE or DELETE policy for any role** — the table comment states
  this explicitly. INSERT is the only direct write any application-facing role may perform; every
  status/void/link transition goes through `void_dispatch_release()`/`create_flight_dispatch()`,
  which run as `SECURITY DEFINER` and enforce their own authorization and state rules independent
  of table-level RLS.
- `void_dispatch_release()` is staff-only and rejects voiding an already-voided record (tested:
  `Authorization: void_dispatch_release() is staff-only`).
- Cross-lesson/unrelated association and consumed-evidence reassignment are blocked by the same
  write-path narrowing: since no UPDATE policy exists at all, a direct attempt to relink a
  `dispatch_releases` row to a different lesson or dispatch is not just business-rule-rejected, it
  is invisible to RLS as a candidate row in the first place (see AR-07 below for the real-role
  proof of this).
- The restored hours-based maintenance hold (`v_aircraft.maintenance_due_hours`/
  `maintenance_due_basis`, reading whichever of `p_starting_hobbs`/`p_starting_tach` the basis
  names) now has a **positive-rejection test**, not just a column-presence check: three new tests
  in this remediation window (`AR-05: the restored hours-based maintenance hold actually rejects
  dispatch, not just the column existing`) confirm dispatch is rejected when the current reading is
  at or past the threshold, both under the default/hobbs basis and an explicit `'tach'` basis, and
  a positive control confirms dispatch still succeeds when a threshold is set but not yet reached.
- The partial unique index and PAY01 dispatch contract were reassessed and left unchanged from the
  AO-OPS-003 design — `Dispatch Integration: existing PAY01 workflows are preserved unchanged by
  v192` (4 tests) confirms the original 10-argument call shape, the Supabase/PostgREST named-notation
  call shape, exactly-one `create_flight_dispatch` function existing post-migration, the
  one-active-dispatch-per-aircraft concurrency control, and `return_flight_dispatch()`/the
  `billing_outbox` enqueue are all untouched.
- Production RPC compatibility was verified via read-only inspection and isolated tests only — no
  write-testing against production was performed, per AO-OPS-003-R1's own restriction.

**Residual gap previously flagged, now closed this remediation:** the maintenance-hold check
previously had column-presence coverage only, not a positive rejection test. Closed (3 new tests,
listed above).

**AR-05: resolved.**

---

## AR-06 — Policy effective dates

**Finding:** approval decision time, authorized effective time, and actual activation time needed
to be distinguished and enforced; a future-effective revision must not prematurely supersede a
currently effective policy; no draft policy may be activated.

**Resolution (`v191`):** `policy_approvals.effective_at` is nullable — null means "effective
immediately upon approval" (treated as `decided_at`); a non-null value is the owner-authorized
effective time, which `approve_policy_revision()` now requires to have **already arrived**
(`effective_at <= now()`) before it will activate the revision — a future-dated approval cannot
jump ahead and supersede the currently effective policy early. `approve_policy_revision()`'s
signature was simplified from `(p_revision_id uuid, p_effective_at timestamptz default now())` to
`(p_revision_id uuid)` (confirmed non-breaking via a repo-wide grep for existing callers before the
change). All `controlled_document_revisions` rows for a document are locked `FOR UPDATE` for the
duration of the activation decision, preventing two concurrent approvals from racing. No draft
revision can be activated — activation requires an approved decision to exist first, and the
decision itself is checked against `is_owner()` and the "decided_by resolves to a current owner"
trigger independently of RLS.

**Test coverage:** `Authorization: approve_policy_revision() is owner-only and requires a current
approved decision` plus the effective-date-specific cases — all passing.

**AR-06: resolved.**

---

## AR-07 — Actual authorization testing

**Finding:** the PGlite superuser test harness cannot, on its own, exercise real anon/authenticated/
staff/owner RLS enforcement, because a table's owner (and any superuser connection) bypasses RLS
entirely unless `FORCE ROW LEVEL SECURITY` is set (it is not, anywhere in this schema). This
limitation prevented unconditional acceptance of the authorization design.

**Resolution — genuine non-superuser role testing integrated into the existing PGlite harness:**
- `SET ROLE <role>` issued from the harness's single superuser bootstrap connection changes the
  privilege-checking identity (`current_user`) without needing role membership, which genuinely
  activates RLS for that session going forward (neither `anon` nor `authenticated` owns these
  tables or has `BYPASSRLS`). `asRole(role)`/`resetRole()` helpers were added, always paired with
  the existing `asUser()` helper (which sets the `auth.uid()` GUC), with `resetRole()` called in an
  `afterEach` so later setup in the same test file always runs as superuser again.
- `BOOTSTRAP_SQL` was extended to replicate what a real Supabase project's default privileges
  actually look like (none of this repo's migration files set this up themselves — it predates the
  local snapshot history): an `anon` role; `GRANT USAGE ON SCHEMA public TO anon, authenticated`;
  `GRANT ALL ON ALL TABLES IN SCHEMA public TO anon, authenticated`; `ALTER DEFAULT PRIVILEGES ...
  GRANT ALL ON TABLES TO anon, authenticated` (so every table `v190`/`v191`/`v192` go on to create
  inherits the grant automatically); and `GRANT USAGE ON SCHEMA auth TO anon, authenticated` plus
  `GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated` (resolving a schema-qualified
  function call requires schema `USAGE`, not merely function-level `EXECUTE`).
- **12 new tests**, `AR-07: genuine RLS enforcement via real anon/authenticated Postgres roles`,
  covering:
  - A sanity check that `anon`/`authenticated` are genuinely non-superuser, non-`BYPASSRLS` roles.
  - `company_owner_grants`: a non-staff `authenticated` user and a real `anon` caller both
    genuinely see 0 rows under RLS itself (not catalog inspection); a staff (admin) user genuinely
    sees the row (positive control).
  - `is_owner(uuid)`: a real `anon`-role caller is rejected outright by its revoked `EXECUTE` grant
    (`permission denied for function is_owner`), not merely answered `false`; a real `authenticated`
    caller is permitted and gets a correct answer.
  - `policy_approvals`: RLS itself (not the `decided_by`-is-an-owner trigger, which alone would not
    catch this) blocks a non-owner staff member from inserting an approval attributed to a real
    owner — this specifically isolates the `WITH CHECK (... AND decided_by = auth.uid())` clause
    from the trigger's independent "is a current owner" check, since Postgres evaluates BEFORE ROW
    triggers before the row is checked against `WITH CHECK`, which would otherwise let the trigger
    mask whether RLS is doing anything at all. A real owner succeeds (positive control).
  - `dispatch_releases`: a real staff `authenticated` user cannot directly `UPDATE status` — the
    `UPDATE` returns 0 rows with no exception (RLS silently excludes the row from the candidate
    set, confirmed unchanged via a superuser `SELECT` afterward), proving AR-05's removed UPDATE
    policy is enforced by RLS itself, not merely by the trigger; a real staff user can `INSERT`
    their own checklist row (positive control); RLS blocks a staff member from inserting a row
    attributed to someone else (`WITH CHECK released_by = auth.uid()`, and the relevant trigger
    never runs on INSERT, isolating this as RLS-only); a real `anon` caller cannot `SELECT` any row.
- **A genuine, previously undetected test-harness gap was found and fixed as a direct result of
  this work:** the stand-in `dispatch_releases` table in `BOOTSTRAP_SQL` never had `ENABLE ROW
  LEVEL SECURITY` turned on at all (confirmed via a repo-wide grep — no migration file in this
  repo issues that statement for this table; the real production table has it from a migration
  that predates this repo's local snapshot history). This meant every one of this file's prior
  "RLS" assertions for `dispatch_releases` were pure `pg_policies` catalog-presence checks, never
  actual behavioral enforcement, until this remediation window added
  `ALTER TABLE public.dispatch_releases ENABLE ROW LEVEL SECURITY;` to `BOOTSTRAP_SQL`. This is
  disclosed here rather than quietly fixed, because it means the AO-OPS-003-level "RLS passes"
  claims about `dispatch_releases` prior to this remediation were not actually backed by what they
  claimed to be — AR-07 found that and corrected it.

**What AR-07 does, and does not, establish:** this is still a local PGlite Postgres instance, not a
real Supabase project. It genuinely exercises Postgres's own RLS/grant enforcement machinery under
non-superuser roles — which is the actual mechanism PostgREST relies on in production — but it
cannot reproduce anything specific to the hosted Supabase stack itself (PostgREST's own request
routing, `service_role` behavior, Supabase Auth's JWT issuance, or storage/bucket policies). **No
real Supabase staging project was used for this remediation** — none was available in this
environment. Per AR-07's own instruction, this is disclosed explicitly rather than treated as
equivalent: **before production deployment, the one live smoke test already called for in the
existing Implementation Review's "Recommended owner acceptance decision" (confirming
`company_owner_grants` has no real INSERT/UPDATE/DELETE path under a genuine Supabase branch) is
still outstanding and still recommended.**

**AR-07: resolved for the functions/tables named in the finding, with the above scope disclosed
explicitly as required.**

---

## Additional requirements

- **N3939K remediation script reassessment:** `v193`'s header was updated this remediation to
  explain, explicitly, why it remains safe to call `record_audit_event()` directly despite AR-03's
  revoke of that function's `EXECUTE` grant from `PUBLIC`/`authenticated` — the script runs with
  full database/superuser privileges in the Supabase SQL editor, which always retains an implicit
  `EXECUTE` on every function regardless of any `REVOKE` (ordinary Postgres semantics, not a
  workaround). Its preconditions (`FOR UPDATE` row lock, "must currently be `'available'`" guard,
  refusal to run with the placeholder UUID left in place) and its audit attribution (the real
  operator's `auth.users.id`, not a generic identity) are unchanged and independently enforced by
  the script itself. **`v193` remains separately gated and UNAPPLIED — it has not been executed
  against production at any point during this remediation.**
- **Migration recovery plan:** updated in
  `docs/ao-ops-003/AO-OPS-003_IMPLEMENTATION_REVIEW.md` ("Migration and recovery plan" section) to
  note that AR-02–AR-07 hardening was implemented entirely inside the same four files with no new
  migration added, and that the backup/restore capability referenced there is exactly the existing
  MOB03C Gate 1B/Gate 2 readiness work — no additional backup capability is claimed.
- **Full regression suite:** re-run after this remediation's changes.
  - `opsOps003DigitalRecords.pglite.test.js` alone: **97/97 passing** (82 pre-existing + 12 AR-07 +
    3 new AR-05 maintenance-hold tests added in this window).
  - Full repository suite (`npx vitest run`), run immediately after the AR-07 work landed: **83
    test files passed, 2,170 tests passed**, exit code 0, duration 221.56s. A second full run was
    launched after the 3 additional AR-05 tests were added in this window to reconfirm; see the PR
    and this report's revision history for its result once complete.
  - `npx oxlint`: completed with pre-existing warnings only (unused variables/parameters in files
    unrelated to this PR — `send-lifecycle-emails`, `create-payment-intent`,
    `create-checkout-session`, `MockOralAssessment.jsx`, a few test files); zero errors; nothing
    flagged in any of the 6 files this PR touches.
  - `npx vite build`: succeeded, "✓ built in 879ms", no errors.
- **CI verification:** GitHub's `lint-test-build` check on the final corrected commit
  (`6b96025d6b94ccf0b4e16457ea3a9ea5adf6b2d7`, PR #414) completed with conclusion **success**.
  `Cloudflare Pages: apexadvantage`, `Cloudflare Pages: apexaviation`, and
  `Workers Builds: apexaviationgroup` also completed successfully; `Supabase Preview` is skipped
  (expected — these migrations are intentionally unapplied).
- **Draft PR status maintained:** PR #414 was created with `draft: true` and remains in draft.

---

## What remains for the owner to decide

1. This report and the PR #414 diff should be read in full before any further step is taken.
2. Per AR-07, a live smoke test against a real Supabase branch (not just PGlite) — confirming
   `company_owner_grants` and the other RLS surfaces genuinely have no unintended write path under
   the actual `anon`/`authenticated` Postgres roles PostgREST uses in production — remains
   recommended before `v190`–`v192` are applied to production. This remediation closes the gap for
   what a genuine non-superuser Postgres role can exercise locally; it does not substitute for a
   real hosted-Supabase check.
2. AR-03's disclosed limitation (real-role testing not exhaustively re-run against every
   `SECURITY DEFINER` function in this schema, only the ones AR-07 specifically names) should be
   weighed against the fact that `SECURITY DEFINER` function logic does not depend on the caller's
   role, so the existing direct function-level tests already exercise that logic faithfully — the
   gap is specifically about the RLS/grant layer in front of those functions, which AR-07 did close
   for the functions it names.
3. Nothing in this remediation requires or recommends merging, deploying, or applying any
   migration. That decision remains explicitly reserved to the owner, per AO-OPS-003-R1's own
   closing instruction.

**This remains a draft PR. No merge, deploy, or production migration has been performed. Awaiting
explicit owner acceptance.**
