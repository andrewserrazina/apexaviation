# Stage 1 Production Release Preflight — Project Takeoff + Pricing Fix (PR #361)

**Prepared:** 2026-12-05, per the "Project Takeoff — Stage 1 Production Release Preflight" directive.
**Status: implementation and review complete. No production merge or deployment is authorized by
this document.** This is a preflight assessment for the owner's own deployment-approval decision,
not that approval itself.

**GO / NO-GO: CONDITIONAL GO** — see §8 for the two conditions, both operator-side checks this
session's tools cannot perform (Cloudflare production-deployment identifier capture, and Supabase
backup/PITR status confirmation), and §3's disclosed limitation on true end-to-end testing.

---

## 1. Exact tested release candidate

| Item | Value |
|---|---|
| Branch | `claude/project-takeoff-pricing-fix` |
| Commit (frozen, re-verified this session) | `5cb6473d5b33bf79b817175371b17cce77351066` |
| PR | [#361](https://github.com/andrewserrazina/apexaviation/pull/361), draft, open, mergeable, head sha matches above exactly (re-confirmed via GitHub API, 2026-12-05) |
| Base | `main` at `e01a3376d82c2eed000c862376aaa229987de307` (unmoved throughout this entire initiative) |
| Prior tip | `claude/project-takeoff` at `c76bcfcfd8ea1d55bd812d59a4154fae697f30ce` (the pricing-fix commit is the one addition on top) |

**Not silently overwritten:** this session independently re-fetched `origin/main`,
`origin/claude/project-takeoff-pricing-fix`, and `origin/claude/content-quality-organic-growth`
and confirmed all three match the hashes the directive itself stated, before doing any further
work. PR #360 (Stage 2)'s head had moved one commit past what an earlier report cited
(`9f49639` → `c5a3641`); that one commit was verified documentation-only (see
`docs/content-quality-organic-growth/FINAL_REMEDIATION_REPORT.md` §9's reconciliation note) and is
not relevant to this Stage 1 preflight.

## 2. Backend compatibility assessment

Read-only inspection against the live production Supabase project (`wqzfhcjsfzwrimvsudxy`),
2026-12-05.

### 2.1 Migration history and compatibility

Current production migration history tops out at `20261201163744_v168_systems_lab_attempts`.
**None of v169, v170, or v171 have been applied** — confirmed directly, not assumed (their own
header comments already say "NOT APPLIED to the live project in this pass," and this session
verified that against the live migration list rather than trusting the comment alone).

| Migration | What it does | Conflict check | Compatibility |
|---|---|---|---|
| v169 (`waitlist_submission_failures`) | New table + index + RLS policy | `public.waitlist_submission_failures` does not exist in production (confirmed via `information_schema.tables`) — no name collision | Purely additive. Old code paths don't reference this table at all, so nothing can break by its mere existence. |
| v170 (`get_flight_training_funnel_stats`) | New `security definer` function | Function does not exist in production (confirmed) — no overload/name collision. Its dependencies (`public.analytics_events` table, `public.resolve_analytics_identity()`, `public.leads.pipeline_stage`/`location_segment`) all exist live, confirmed directly | Purely additive — a new RPC, nothing reads or depends on it until the new frontend code calls it. |
| v171 (`leads.geographic_qualification`) | New column (`not null default 'unclassified'`, `check` constraint) + index on `public.leads` | Column does not exist in production (confirmed via full column listing of `public.leads`) — no name collision with the existing, semantically-different `location_segment` column | Additive going in: existing app code that does `select('*')` or names specific columns is unaffected: it simply doesn't request the new column, and the `not null default` means every existing row gets a valid value automatically on migration. **Not harmless to reverse after use** — see §6.3. |

**Ordering and transactional behavior:** v171 has no dependency on v169 or v170 (different tables
entirely); v170 depends on `analytics_events` and `resolve_analytics_identity()` (pre-existing) but
not on v169 or v171. There is no strict ordering requirement between the three, though applying
them in their numbered sequence (v169 → v170 → v171) is the established convention in this
project's own migration history and is what this preflight recommends in §5. Each file is a single
`CREATE TABLE IF NOT EXISTS` / `CREATE OR REPLACE FUNCTION` / `ALTER TABLE ... ADD COLUMN IF NOT
EXISTS` statement — idempotent and safe to re-run if a partial-apply ever needs retrying.

### 2.2 RLS policies, view security, administrative access

- `public.leads`' existing RLS (confirmed live): `"Staff can manage leads"` (`is_staff()`) and
  `"Office managers can manage leads"` (`is_office_manager()`) — both require the `authenticated`
  role and a real staff/admin account; **no anonymous or generic-authenticated read/write policy
  exists**. v171 adds a column to this already-correctly-gated table; it does not add a new policy
  or change an existing one.
- v169's new table enables RLS and adds exactly one policy, `"Staff can view and manage waitlist
  submission failures"`, gated by the same `is_staff()` function already governing `leads` — same
  pattern, independently confirmed to exist and work as that function (`is_staff`, `security
  definer`) is already live and in active use.
- v170's new function is `security definer` with `set search_path = public` (confirmed in the
  migration source — this specific hardening is what prevents a search-path-injection attack
  against definer functions) and re-checks `is_admin(auth.uid())` inside its own body, raising an
  exception for anyone else. `GRANT EXECUTE ... TO authenticated` is broader than "admin only" at
  the Postgres grant level, but this is the **exact same pattern already in production for six
  existing funnel-reporting functions** (`get_checkride_prep_funnel_stats`,
  `get_ground_school_funnel_stats`, `get_marketing_executive_funnel`,
  `get_portal_activation_funnel`, `get_readiness_funnel_stats`, `get_revenue_funnel_by_campaign` —
  all independently confirmed via the project's own security advisor output to carry the identical
  `authenticated_security_definer_function_executable` WARN-level lint). This is not a new category
  of risk this migration introduces; it's a seventh instance of an already-accepted house pattern.
- **Administrative access restrictions:** unchanged by this release. No new admin role, no new
  privilege level, no change to `is_staff()`/`is_admin()`/`is_office_manager()` themselves.

### 2.3 Public lead-capture permissions and function authentication

`capture-waitlist-lead` is currently deployed at **version 23** (`verify_jwt: true`). This is not a
contradiction with "public, unauthenticated form": Supabase's gateway-level JWT check accepts the
project's own publishable/anon key as a valid JWT, and the live frontend
(`site/script.js`'s `captureWaitlistLead()`) already calls this endpoint with exactly that key
(`sb_publishable_...`, confirmed in the shipped source — not a secret, meant to be public). The
function then runs its own logic with the service-role key internally, which is what actually
bypasses `leads`' RLS for the insert — the same two-layer pattern `create-free-account` already
uses in production. **No authentication gap found; this is the existing, working, unchanged
pattern**, and the updated version doesn't change this pattern, only the logic inside the handler.

### 2.4 Edge Function environment requirements

- Required (already provisioned, auto-injected by Supabase for every function): `SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY`.
- New, optional: `ADMIN_NOTIFICATION_EMAIL` — defaults to `info@apexaviationtx.com` if unset. **Not
  a secret** (it's a plain destination email address, same category as the existing
  `FROM_EMAIL`/non-secret config vars other functions already use) — no new secret provisioning is
  required for this release to function correctly with the default.
- The updated function calls `supabase.functions.invoke('send-email', ...)`. **Confirmed live and
  active** in production (`send-email`, version 31, `verify_jwt: false`) — this dependency already
  exists and already works (used by `stripe-webhook` and `send-lifecycle-emails` today). Its
  expected payload shape (`{to, subject, html, replyTo?}`) was directly compared against the new
  `capture-waitlist-lead` code's actual call — **exact match, no mismatch found**.

### 2.5 CRM data privacy and existing lead/attribution data compatibility

- The new `geographic_qualification` column stores only a five-value enum (`local`,
  `local_training_interest`, `future_local`, `nonlocal`, `unclassified`) — no new PII field is
  introduced. `waitlist_submission_failures` stores the same PII shape (email, name, submitted
  payload) the `leads` table already stores for every successful submission, gated by the identical
  `is_staff()` RLS policy — no new exposure surface.
- Existing `leads` rows: the `not null default 'unclassified'` on v171 means every pre-existing row
  gets a valid, correctly-neutral value the instant the migration runs — no backfill script needed,
  no row left in an invalid state.
- `CRM.jsx`/`MarketingFunnel.jsx`'s new code reads the new column/RPC through the existing
  authenticated-staff app shell (unchanged auth gate) — reviewed directly, no new data exposed to
  an unauthorized viewer.

### 2.6 Exact migration and deployment commands (identified, **not executed**)

```
# Apply migrations, in order, via the Supabase SQL editor or an authenticated `psql`/CLI session
# against project wqzfhcjsfzwrimvsudxy — NOT run in this session:
\i portal/supabase-portal-schema-v169-waitlist-submission-failure-log.sql
\i portal/supabase-portal-schema-v170-flight-training-funnel-stats.sql
\i portal/supabase-portal-schema-v171-geographic-qualification.sql

# Deploy the updated Edge Function (from the PR #361 branch checkout):
supabase functions deploy capture-waitlist-lead --project-ref wqzfhcjsfzwrimvsudxy
```
This project does not use the Supabase CLI's `supabase/migrations/` folder convention — it applies
hand-numbered SQL files directly (confirmed: `list_migrations`' own `name` field matches these
files' descriptive suffixes exactly, e.g. `v168_systems_lab_attempts`). The `\i` form above assumes
an interactive `psql`/SQL-editor session; the equivalent action via this session's own MCP tooling
would be `apply_migration`, which was **deliberately not called** — no production migration was
applied as part of this preflight.

## 3. End-to-end testing results and limitations

**No isolated database environment was available to this session, without incurring cost, to run a
real end-to-end test.** Both options were checked and ruled out rather than assumed unavailable:

- **Local/Docker Supabase:** the Docker CLI is present but no daemon is reachable
  (`/var/run/docker.sock` does not exist) — confirmed by direct attempt, not inferred. A local
  Supabase stack (Postgres + GoTrue + PostgREST + Edge Runtime) cannot be started in this session's
  environment.
- **Supabase development branching:** `list_branches` shows only the default, non-preview `main`
  branch already exists — no free isolated branch to reuse. `create_branch` itself states it "can
  incur hourly compute and other usage charges," which directly conflicts with the directive's
  explicit "without incurring additional expenditure" instruction, so it was not called.

**What was verified instead, and what remains genuinely untested:**

- The Edge Function's pure, stateless helper functions (`classifyLocationSegment`, `buildNotes`,
  `shouldUpgradeName`, `classifyGeographicQualification`) are unit-tested against the real shipped
  source (`captureWaitlistLead.test.js`) — these pass, and this session re-confirmed they still
  pass as part of this preflight's own test run.
- The frontend's retry/success-state logic (`captureWaitlistLead()`, `submitWaitlistForm()` in
  `site/script.js`) is tested with a fully mocked `fetch` (`submitWaitlistForm.test.js`) — this
  verifies the browser-side retry/UI behavior, not the server.
- **Not covered by any automated test, mocked or otherwise:** the Edge Function's actual database
  interaction — the `leads` insert/update, the name-upgrade and geographic-qualification-upgrade
  logic as it runs against a real table, the `waitlist_submission_failures` write path, and the
  `send-email` invocation. This is a genuine, disclosed gap in this codebase's existing test
  coverage (it predates this release — no Edge Function in this repo has this kind of test
  coverage, based on a review of the `portal/test/` directory), not something this preflight
  papers over as "tested."
- This session's logical/code-review verification of that untested path (§2) is thorough but is
  **review, not execution** — it is reported as such throughout this document, never represented as
  completed end-to-end testing.

### 3.1 Controlled production smoke-test procedure (prepared for separate owner authorization)

Since isolated testing is unavailable, this is the recommended alternative — **not performed, not
authorized by this document, requires the owner's separate go-ahead**, to run only after Stage 1's
migrations and Edge Function are deployed (§5) and before broad traffic is expected to hit it (i.e.
immediately after merge, as part of the deployment runbook's own smoke-test step):

1. Submit one real waitlist entry through `flight-training-taylor.html`'s live form, using a
   clearly test-marked, disposable email address (e.g. `test+stage1-smoke@<a domain the owner
   controls>`), not a real customer's address.
2. Confirm in the CRM (`portal.html` → CRM) that exactly one new lead appears with: the test name,
   the test email, `geographic_qualification = local_training_interest` (since the source is the
   Taylor page specifically), and notes containing the Taylor-specific fields submitted.
3. Submit the exact same form again with the same email. Confirm: no second lead is created, the
   response is still a success state to the visitor, and (if a different name was used the second
   time) the name upgrades correctly without ever downgrading a real name to a placeholder.
4. Confirm the admin notification email arrives at the configured address.
5. In `MarketingFunnel.jsx`, confirm the new "flight training funnel" section renders without
   error and reflects the one test submission.
6. **Afterward, the owner (not this session) deletes the test lead record** — this preflight does
   not authorize or perform that deletion, consistent with "do not delete lead records."
7. If any step fails, do not proceed to broader release — treat it as a rollback trigger (§6.4).

## 4. Security and access-policy findings summary

No security or access-policy defect was found. Every new object is gated by an already-proven,
already-accepted pattern (`is_staff()` for table RLS, `is_admin()`-gated `security definer` for the
reporting function, the existing service-role-bypass pattern for the public capture endpoint). The
one pre-existing, project-wide advisory finding worth naming (not introduced by this release):
`auth_leaked_password_protection` is disabled project-wide (a general auth hardening
recommendation, unrelated to Stage 1's own scope) — noted for completeness, not a Stage 1 blocker.

## 5. Deployment runbook

**Critical sequencing finding:** merging PR #361 to `main` triggers an automatic production
deployment via Cloudflare's native Git integration (confirmed: Cloudflare Pages/Workers bots
auto-build and auto-deploy on every push to a tracked branch, observed directly on this
repository's own PR activity) — there is no separate manual "deploy" step to insert a pause at.
**This means the database/Edge Function changes must be live *before* the merge happens**, not
after, or there is a window where the newly-merged frontend (`CRM.jsx` filtering on
`geographic_qualification`, `MarketingFunnel.jsx` calling `get_flight_training_funnel_stats`) runs
against a database that doesn't have them yet. `CRM.jsx`'s own optional-chaining degrades
gracefully (`r.raw?.geographic_qualification ?? 'unclassified'`), but `MarketingFunnel.jsx` treats
any single failed RPC as a page-level error banner (`firstError` short-circuit) — a real, if
non-fatal, degraded-UX risk if sequenced the other way. The runbook below avoids this gap entirely.

1. **Release candidate verification** — immediately before executing any step below, re-fetch and
   re-confirm `origin/claude/project-takeoff-pricing-fix` and `origin/main` still match the hashes
   in §1 exactly (nothing pushed since this preflight was written).
2. **Production baseline capture** — this session independently confirmed, by fetching the live
   page (not just reading git), that `https://apexaviationtx.com/pricing` currently shows
   "Announced Soon" for the Austin rate card — the exact, unique placeholder text that only exists
   in `main`'s pre-Stage-1 state. This empirically confirms production is running from `main`'s tip
   (`e01a3376d82c2eed000c862376aaa229987de307`), consistent with the git-level finding. **The
   operator executing deployment should additionally capture the Cloudflare Pages production
   deployment ID from the dashboard** (not accessible to this session — no Cloudflare API/dashboard
   tool is available here) before proceeding, for the rollback record in §6.
3. **Backup and recovery readiness** — **not independently confirmed by this session**: no tool
   available here lists Supabase PITR/backup configuration or retention. The operator should
   confirm via the Supabase dashboard (Project Settings → Backups) that a recent backup/PITR point
   exists before proceeding. Treat this as a precondition, not a completed check.
4. **Apply migrations**, in order, via SQL editor or CLI (commands in §2.6): v169 → v170 → v171.
5. **Schema and permission verification** — re-run the same read-only checks this preflight used
   (confirm the three new objects exist, confirm RLS/grants match what's in the migration files,
   confirm no error was raised) before proceeding to the Edge Function.
6. **Deploy the updated `capture-waitlist-lead` Edge Function** (will become version 24).
7. **Function verification** — invoke the function with a syntactically valid but deliberately
   non-matching test request (e.g., missing a required field) and confirm it returns the expected
   400, to confirm the new deployment is live and responding, before the real smoke test.
8. **GitHub merge** — merge PR #361 into `main` using **"Create a merge commit"** (confirmed
   supported: this repository's settings have `allow_merge_commit: true`), not squash or rebase.
   This preserves the original 16 commits as direct ancestors of the new `main`, which matters for
   Stage 2 (§7) — squashing or rebasing here would not break anything functionally, but would
   needlessly cost Stage 2 its already-confirmed clean-merge advantage.
9. **Cloudflare Pages deployment** — happens automatically on the merge (step 8); no separate manual
   trigger exists or is needed. Watch the deployment complete (via the PR's own bot status comments
   or the Cloudflare dashboard).
10. **Live application validation** — once deployed, fetch the live pricing/city pages and confirm
    $185/$70/$255 now appears (replacing the "Announced Soon" baseline from step 2); load the CRM
    and Marketing Funnel pages as a real staff account and confirm both render without error.
11. **Production smoke testing** — execute §3.1's procedure, with separate owner authorization.
12. **Monitoring** — for at least the following 24–48 hours: watch Supabase Edge Function logs for
    `capture-waitlist-lead`'s error rate; watch the new `waitlist_submission_failures` table for any
    unexpected entries (any entry at all in the first day is worth a manual look, since real traffic
    volume here is low); watch for any support/customer report of a waitlist submission not going
    through.
13. **Rollback triggers** — see §6.4.

## 6. Rollback runbook

### 6.1 Exact previous production state (recorded, for rollback reference)

- **Application commit:** `e01a3376d82c2eed000c862376aaa229987de307` (`main`, unmoved) — empirically
  confirmed live via the "Announced Soon" pricing-page check in §5 step 2, not assumed from git
  alone.
- **Cloudflare Pages production deployment identifier:** **not captured by this session** — no
  Cloudflare dashboard/API access available here. The operator must capture this at actual
  deploy time (§5 step 2) for a precise rollback target; in its absence, re-promoting "the deployment
  immediately prior to this merge" in the Cloudflare dashboard is the fallback.
- **Previous Edge Function version:** `capture-waitlist-lead`, version **23**, full source fetched
  and recorded by this session (verbatim, from the live production function) — available in this
  session's tool-call history and reproducible by fetching `origin/main`'s copy of
  `portal/supabase/functions/capture-waitlist-lead/index.ts`, which is byte-identical to what's
  currently deployed in production (independently confirmed: the diff between them is empty on
  everything except the known Stage 1 changes).
- **Database backup availability:** **not independently confirmed** — see §5 step 3.

### 6.2 Rollback commands (prepared, not executed)

**App code / Edge Function / frontend:** revert the merge commit on `main` (or re-promote the prior
Cloudflare Pages production deployment from step 6.1), and redeploy `capture-waitlist-lead` from
`origin/main`'s version (recorded above) to return it to version 23's exact behavior.

**Database — only if genuinely necessary, and only after reading §6.3 below:**
```sql
-- v170 rollback: safe at any time -- a pure reporting function, no data loss.
drop function if exists public.get_flight_training_funnel_stats(timestamptz, timestamptz);

-- v169 rollback: safe, but destroys the failure-log audit trail if any entries exist.
-- Check first: select count(*) from public.waitlist_submission_failures;
drop table if exists public.waitlist_submission_failures;

-- v171 rollback: DO NOT RUN if any lead has been staff-classified since deployment --
-- see 6.3. If genuinely needed with zero real usage since deploy:
alter table public.leads drop column if exists geographic_qualification;
```

### 6.3 Why additive migrations are *not* automatically harmless to reverse

Per the directive's explicit instruction not to assume this: all three migrations are safe to
**apply** without breaking anything already live (§2.1). Reversing them is a different question:

- **v170** (function): trivially safe to drop at any point — it stores nothing, so there is no data
  to lose, only a report that stops being available.
- **v169** (failure-log table): safe to drop, but **not harmless** once it has caught even one real
  failure — dropping it after that point permanently destroys that recovery record. Check its row
  count before dropping.
- **v171** (`leads.geographic_qualification`): the real risk case. If Stage 1 runs long enough for
  staff to actually classify leads in the CRM (setting `local`, `future_local`, or `nonlocal` by
  hand, per the migration's own documented policy), dropping the column afterward **permanently
  destroys that staff-entered classification work** — this is genuine, judgment-based data entry,
  not something that can be recomputed. **Recommendation:** if a rollback is needed after any
  meaningful period of real use, do not drop this column — leave the schema in place (a harmless,
  simply-unused column) and roll back only the application code that reads/writes it. Only run the
  literal `DROP COLUMN` if rolling back within the same deployment window, before any real
  classification has happened (confirm via `select count(*) from public.leads where
  geographic_qualification != 'unclassified'` — zero means safe to drop).

### 6.4 Objective rollback triggers

- `capture-waitlist-lead` 5xx error rate exceeds a small single-digit percentage of invocations in
  the first hour after deployment (watch via Supabase function logs).
- Any entry appears in `waitlist_submission_failures` that does not correspond to a known, expected
  test submission (i.e., a real visitor's submission silently failed).
- The Marketing Funnel page shows a global error banner for any admin user post-merge (the
  sequencing in §5 is designed specifically to prevent this; its occurrence means the sequencing
  was not followed, or something else broke).
- A customer or staff member reports a waitlist submission that didn't reach the CRM.
- §3.1's smoke test fails any step.

## 7. Stage 2 compatibility assessment

Verified directly, not simulated hypothetically: this session created a disposable, **never
pushed, fully local** branch, merged `origin/claude/project-takeoff-pricing-fix` into a copy of
`origin/main` with a real merge commit (simulating step 8 of §5 exactly), then merged
`origin/claude/content-quality-organic-growth` (Stage 2 / PR #360) on top of that simulated result.

**Result: the merge completed with zero conflicts** (`git status` showed no unmerged paths, no
`<<<<<<<` conflict markers in any file). The full Stage 2 test suite then ran against this
simulated merged state: **1,538/1,538 tests passing, 52 files** — identical to Stage 2's own
standalone baseline, confirming nothing about the merge broke anything. A production build
(`npm run build`) completed cleanly. The previously-identified same-outcome pricing hunk in
`site/pricing.html` (§8.5 of `PROJECT_TAKEOFF_INTEGRATION.md`) resolved automatically to the
correct final `$185/hr + $70/hr` / `$255/hr combined` text, exactly as predicted — not a garbled
auto-merge artifact. Both throwaway branches were deleted immediately after this verification;
nothing was pushed anywhere.

**This confirms §5 step 8's recommendation (a standard merge commit, not squash/rebase) is not
just theoretically sound but empirically verified against the actual proposed Stage 2 head.**

## 8. Remaining blockers and GO/NO-GO recommendation

**No code, content, security, or functional blocker was found.** The backend is additive and
backward-compatible, the public capture path's authentication is the existing proven pattern, the
new RLS/grants mirror an already-accepted house style, pricing is consistent and correctly
qualified, and Stage 2 merges cleanly against the proposed Stage 1 result with a full passing test
suite.

**Two operator-side preconditions remain unconfirmed by this session, not because of any finding
against them, but because no tool available here can check them:**
1. Capture the current Cloudflare Pages production deployment ID before merging (§5 step 2), so a
   precise rollback target exists.
2. Confirm a recent Supabase backup/PITR point exists before applying migrations (§5 step 3).

**One disclosed, pre-existing testing gap, not unique to this release:** the Edge Function's actual
database-interaction logic has no automated test coverage, isolated or otherwise, and this session
could not execute one without incurring cost or infrastructure this environment lacks (§3). The
prepared smoke-test procedure (§3.1) is the recommended substitute, pending separate authorization.

**Recommendation: CONDITIONAL GO.** Proceed with Stage 1 deployment once the owner (or whoever
executes the deploy) has (a) confirmed the two preconditions above, and (b) separately authorized
the §3.1 smoke-test procedure to run immediately after deployment, before considering Stage 1 fully
validated in production. **This document does not itself authorize the merge, the migrations, the
Edge Function deployment, or the smoke test — each still requires the owner's own explicit
go-ahead, per the directive's own instruction to stop at this gate.**

PR #361 and PR #360 remain in draft status. No production writes, migrations, merges, deployments,
customer transactions, advertising expenditure, or destructive operations were performed as part of
this preflight.
