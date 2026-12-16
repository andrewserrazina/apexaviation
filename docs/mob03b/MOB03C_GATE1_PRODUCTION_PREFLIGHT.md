# MOB03C — Gate 1: Production Database Preflight and Migration Readiness

Owner review report. Read-only investigation. **No migration, merge, deployment, or
recovery action was taken while producing this report.**

Scope: whether `supabase/migrations/20261214191000_v186_systems_lab_guided_progress.sql`
can be safely applied to the production Supabase project (`wqzfhcjsfzwrimvsudxy`,
"ApexAdvantage") without disrupting existing Apex Advantage web or mobile functionality.

Prepared: 2026-12-16.

Classification key: **VERIFIED PASS** (independently confirmed true) · **VERIFIED FAIL**
(independently confirmed a real gap or problem) · **BLOCKED** (could not be checked because
the gate forbids the action that would check it) · **NOT VERIFIED** (not independently
confirmed either way — relies on a prior report, or could not be reached in this environment).

---

## 1. Executive summary

The migration itself is sound: it is additive, changes no RLS policy or grant, affects zero
existing rows on deployment, collides with no existing column/constraint/index/trigger/function
name, and is byte-identical to its already-reviewed predecessor draft (v172) plus one new,
narrowly-scoped trigger. CI on PR #385 is green, the PR is mergeable, and no conflicting
migration has landed on `main` since the PR was opened. Independently re-running the most
relevant non-production test (the PGlite migration test against the actual tracked v186 file)
reproduced the previously reported **42/42** result exactly, and Expo Doctor reproduced
**21/21** exactly.

The material blocker is not the migration's SQL — it is recovery readiness. The production
Supabase organization is on the **free plan tier**, which Supabase's own documentation confirms
carries **no automated daily backups and no Point-in-Time Recovery at all**. No tool available
in this session can check whether the owner holds any manual `pg_dump`/`db dump` export outside
Supabase's own system. That means that, as of today, if `v186` were applied and something
unexpected happened, there is **no verified way to recover production to its pre-migration
state** beyond re-running the (additive, non-destructive) migration's own logic.

**Verdict: CONDITIONAL GO.** The migration is ready to execute from a schema/compatibility
standpoint. Execution should not proceed until the recovery-readiness gap in §8 is closed or
explicitly accepted by the owner. This is not authorization to execute — see §13.

---

## 2. Repository baseline and commit IDs

| Item | Value |
|---|---|
| `main` HEAD | `b7dc7fe81b12db994e2f5484f4fa2d7701c189c2` |
| PR #385 branch | `codex/mob03b-native-systems-lab` |
| PR #385 head (this review) | `8813b31619a9c6dee8d6e759c6d381d47f929b48` — identical to the head reviewed previously; **unchanged** |
| PR #385 base | `8f952ec027047ab52b82ccb2be72846b5bf13c97` |
| PR #385 mergeable | `true` / `mergeable_state: clean` |
| Migration under review | `supabase/migrations/20261214191000_v186_systems_lab_guided_progress.sql` |
| SHA-256 (tracked file) | `7a50d13209313d67c8f2bcb51041bdebde955849f57ecd708ded8574702523aa` — independently recomputed twice, matches directive |
| Legacy mirror | `portal/supabase-portal-schema-v186-systems-lab-guided-progress.sql` — byte-identical `diff`, same SHA-256 |

**Finding 2.1 — VERIFIED PASS.** `main` has advanced 8 commits past the PR's base since the
PR opened, but `git diff <base>..origin/main -- supabase/migrations/` is **empty**: no
conflicting migration has landed. No rebase/merge was performed to check this.

**Finding 2.2 — VERIFIED PASS.** CI on the PR head: `Workers Builds`, both `Cloudflare Pages`
deploys, `estimator`, `typecheck-and-test`, `physics-parity-and-content`, `lint-test-build` all
`completed`/`success`. `Supabase Preview` is `completed`/`skipped` (not failed).

**Finding 2.3 — VERIFIED PASS.** No `v172` file exists anywhere as a `supabase/migrations/`
entry, on the PR branch or `main`. Only the historical, never-applied
`portal/supabase-portal-schema-v172-systems-lab-progress.sql` legacy mirror exists. No
duplicate-execution risk from v172 itself.

No committed `CLAUDE.md` exists at the repository root; only `AGENTS.md` governs.

---

## 3. Production environment verification

| Item | Value |
|---|---|
| Project | `wqzfhcjsfzwrimvsudxy` ("ApexAdvantage"), org `lqrqlhwxfhpujwvogtfx` ("ApexAviation") |
| Region | `us-east-2` |
| Postgres version | `17.6.1.127` |
| Status | `ACTIVE_HEALTHY` |
| Latest applied migration | `v185` (`20261214160754`) |
| `v186` | absent (pre-migration, as expected) |
| `v172` | absent — never applied, confirmed by direct ledger inspection (jumps `v171` → `v173`) |

**Finding 3.1 — VERIFIED PASS.** Project identity is unambiguous: the only other visible
project ("CrewCue") is unrelated. No STOP condition under §2 of the directive was triggered.

**Finding 3.2 — VERIFIED PASS.** `list_migrations` confirms the ledger exactly as MOB03C.md
claims: history through v185, no collision, v172 absent.

---

## 4. Migration history findings

**Finding 4.1 — VERIFIED PASS.** v186's DDL is a byte-for-byte superset of v172's DDL in every
column/constraint/index-creation statement, plus one addition v172 never had: the
`guard_systems_lab_guided_progress()` function and trigger. There is exactly one SQL file
that would ever be executed for this change; no second execution path exists.

**Finding 4.2 — VERIFIED PASS.** No partial application: none of the four new columns
(`step_index`, `content_version` on `portal_lesson_progress`; `item_id`, `client_attempt_id`
on `systems_lab_attempts`) exist in production today. The migration will run as a clean,
first-time apply.

---

## 5. Actual vs. expected schema comparison

Every statement in `docs/mob03b/v186-preflight.sql` was executed individually (in a read-only
transaction, one statement per call, after discovering that a combined multi-statement call
only returns its last result set) against production:

- **Columns**: neither table has any of the four new columns yet. **VERIFIED PASS.**
- **Existing constraint being widened**: `systems_lab_attempts_attempt_type_check` currently
  allows `attempt_type = 'knowledge_check'` only — v186's widening to
  `('knowledge_check','diagnostic_scenario')` is a genuine, non-redundant, non-breaking change.
  **VERIFIED PASS.**
- **Unrelated existing constraint**: `systems_lab_attempts_lab_id_check` (`lab_id in
  ('pitot-static','o360-four-stroke')`) is untouched by v186 and does not collide with the new
  trigger's `lesson_id`-based `WHEN` clause (different table/column). **VERIFIED PASS.**
- **Indexes**: no existing index named `systems_lab_attempts_client_attempt_uidx` or otherwise
  conflicting with the new `create unique index if not exists`. **VERIFIED PASS.**
- **Triggers**: zero existing non-internal triggers on either table. No naming or firing-order
  conflict. **VERIFIED PASS.**
- **Function pre-existence**: `to_regprocedure('public.guard_systems_lab_guided_progress()')`
  returns `null` — this will be a clean `create or replace function`. **VERIFIED PASS.**

---

## 6. Constraint and compatibility analysis

**Finding 6.1 — VERIFIED PASS (zero blast radius).** `portal_lesson_progress` has 3 rows total
in production; their distinct `lesson_id` values are only the plain `'lab-pitot-static'` and
`'lab-o360-four-stroke'` exposure markers, **never** the `/guided`-suffixed keys the new
trigger's `WHEN` clause scopes to. The new trigger will fire on **zero** existing rows on first
deployment. `systems_lab_attempts` has 1 row total, `attempt_type = 'knowledge_check'` — fully
compatible with both the old and the widened constraint.

**Finding 6.2 — VERIFIED PASS (backward compatibility, web app).** The file's own header states
"No changes to RLS, grants on tables, eligibility or readiness," and this was independently
confirmed rather than trusted (§7). New columns are nullable/defaulted with `add column if not
exists`, so the existing web app's read/write paths (which do not reference the new columns)
are unaffected.

**Finding 6.3 — VERIFIED PASS (readiness scoring isolation).** The live
`pg_get_functiondef()` of `public.compute_readiness_snapshot()` was fetched from production
directly; it references only `task_evidence`, `acs_tasks`, `readiness_snapshots`,
`ai_dpe_sessions`, `dpe_categories`, `content_acs_mappings`, `task_evidence_sources` — no
reference to `portal_lesson_progress` or `systems_lab_attempts` anywhere in its body. Systems
Lab self-checks are not ACS evidence and are not read by readiness, independently confirmed
(not merely trusted from documentation).

**Finding 6.4 — VERIFIED PASS (locking/performance risk).** Production database size is ~42.9
MB total (`pg_database_size`); both affected tables have single-digit row counts. Locking risk
from this migration is negligible.

**Finding 6.5 — VERIFIED PASS (no entitlement/payment/subscription interaction).** v186 touches
only `portal_lesson_progress` and `systems_lab_attempts`, and contains no reference to
entitlements, payments, or subscriptions anywhere in its body (confirmed by full read of the
migration file).

---

## 7. RLS and permissions verification

| Table | RLS enabled | Policies (unchanged by v186) |
|---|---|---|
| `portal_lesson_progress` | `relrowsecurity=true`, not forced | "Admins can view all lesson progress" (admin SELECT); "Users manage their own lesson progress" (ALL, `auth.uid() = profile_id`) — row-level and column-agnostic, automatically covers the two new columns |
| `systems_lab_attempts` | `relrowsecurity=true`, not forced | "Admins read lab attempts" (admin SELECT); "Members insert their own lab attempts" (INSERT, `with_check auth.uid()=profile_id`); "Members read their own lab attempts" (SELECT, `auth.uid()=profile_id`) — **no member UPDATE/DELETE policy**, matching the documented append-only design |

**Finding 7.1 — VERIFIED PASS.** v186 contains no `GRANT`/`REVOKE`/`ALTER POLICY`/`CREATE
POLICY` statement anywhere (confirmed by full file read). Existing policies already cover the
new columns/rows without modification, matching the migration's own header claim.

**Finding 7.2 — VERIFIED PASS.** Project-wide RLS baseline re-confirmed today (not reused from
the 8-day-old DB01 audit figures): **139 public tables, 139 with RLS enabled, 0 RLS-disabled.**

**Finding 7.3 — VERIFIED PASS.** A targeted grep of the full saved security-advisor output
for both table names returned zero matches — no pre-existing advisor finding on either table,
and since v186 changes no RLS/grant, no new finding is expected.

---

## 8. Recovery readiness

**Finding 8.1 — VERIFIED FAIL.** `get_organization` returns `"plan":"free","tier":"tier_free"`
for the ApexAviation organization. Supabase's own documentation (queried live via
`search_docs`) states automated daily backups exist only for Pro/Team/Enterprise plans, and
explicitly recommends free-tier projects "regularly export their data using the Supabase CLI
`db dump` command and maintain off-site backups" themselves. **Point-in-Time Recovery is
unavailable** (a paid Pro+ add-on), and **no Supabase-managed automated backup of any kind
exists** for this production project today.

**Finding 8.2 — NOT VERIFIED.** Whether the owner holds any manual, off-platform export (a
`supabase db dump` or equivalent) is unknown. No tool available in this session exposes a
backups-listing or dashboard-equivalent capability, and creating one was out of scope for this
gate (strictly prohibited by the authorization boundaries).

**Finding 8.3 — VERIFIED PASS (migration's own reversibility).** v186's changes are themselves
non-destructive and largely reversible without a restore: the new columns, constraint, index,
function and trigger could all be dropped with a follow-up migration without losing any
pre-existing data, since the migration never deletes or rewrites existing columns/rows. This
limits — but does not eliminate — the consequence of the missing backup: a *manual schema
rollback* is possible, but a true point-in-time restore is not.

**Finding 8.4 — consistent with repository's own documented position.** `docs/mob03b/DEVICE.md`
states that native-release rollback explicitly excludes any database rollback ("No database
rollback... is part of native rollback"), i.e., the repository's own runbook already treats
database recovery as a separate, out-of-band concern from release rollback — consistent with
what this gate found.

This is the single most consequential open item in this report.

---

## 9. Test evidence

| Test | Previously reported | Independently rerun this session | Result |
|---|---|---|---|
| Mobile Jest | 848/848 | **Rerun in full (76 suites, 848 tests).** 847/848 on the parallel full run; the one failure (`test/Home.test.tsx`, an unrelated bootstrap-rendering test, not touching Systems Lab/v186) was a `5000ms` Jest timeout. Rerun **in isolation**: 19/19 passed in 1.1s. | **VERIFIED PASS** (the full-run failure is a sandbox CPU-contention artifact under this session's parallel test load, not a regression — confirmed deterministic pass in isolation) |
| Expo Doctor | 21/21 | Rerun: `21/21 checks passed. No issues detected!` | **VERIFIED PASS**, exact match |
| v186 PGlite migration test (`test/systems-lab/db/v172.pglite.mjs --v186`) | 42/42 | Rerun in a disposable git worktree detached at the PR head, with `@electric-sql/pglite@0.3` installed into an isolated scratch directory (not a repo dependency). Result: `{"total":42,"passed":42,"failed":0}`, including "tracked migration matches portal mirror," RLS simulation, append-only/no-update-or-delete enforcement, cross-member isolation, admin read-all, `client_attempt_id` idempotency (duplicate insert correctly rejected `23505`), `attempt_type`/`item_id` constraint enforcement, and completion-stickiness of the new trigger. | **VERIFIED PASS**, exact match |
| `node --test test/systems-lab/*.test.mjs` from repo root | README states 91 passed | Rerun from the same worktree: **93 passed, 0 failed** (9 files, including the pitot-static-adjacent `lab-progress`, `account-progress`, `physics-parity`, `release-package`, `v02-framework` suites) | **VERIFIED PASS** on substance (0 failures); the raw count differs from the README's stated 91 by +2 — most likely two tests added to the suite since the README was last written. Not a regression, but flagged rather than silently reconciled. |
| "Systems Lab framework tests: 145/145. Pitot-static tests: 67/67" (as stated in the governing directive) | — | Could not locate any test run, file, or count in this repository that produces exactly 145 or exactly 67. The closest related figures found: `node --test` above (93), and per-file Jest `it()` counts in the three pitot-adjacent Jest files (`systemsLabBridge.test.ts`: 3, `systemsLabProgress.test.ts`: 8, `SystemsLabScreen.test.tsx`: 4). | **NOT VERIFIED.** This appears to be an unreconciled discrepancy between the directive's stated figures and what the repository's own test suites and documentation actually record. It is not being silently assumed to match. |
| Portal evidence isolation: 7/7 | 7/7 (README) | Not independently rerun this session (out of direct scope for the DB migration itself; the README's own figure is adopted without independent reproduction here) | NOT VERIFIED (relies on prior report) |
| Expo production iOS export / `verify-export.mjs` | 75 files checked (README) | Not rerun — unrelated to the database migration and requires a full Expo export build | NOT VERIFIED (relies on prior report) |
| `python systems-lab/smoke.py` | Five touch cycles (README) | Not rerun — unrelated to the database migration | NOT VERIFIED (relies on prior report) |

No test was weakened, skipped, removed, or suppressed in order to produce these results.

---

## 10. Identified risks and blockers

1. **BLOCKER (recovery readiness, §8).** No Supabase-managed backup or PITR exists for this
   production project; whether a manual owner-held export exists is unknown. This is the
   primary reason this gate does not resolve to a plain GO.
2. **Minor, non-blocking.** The directive's stated test-count figures (145/145, 67/67) do not
   match anything found in the repository (§9). This should be clarified with whoever supplied
   those figures before they are relied on again, but it does not change the migration-safety
   conclusion, since the tests that were actually located and rerun all pass.
3. **Minor, non-blocking.** One Jest test (`Home.test.tsx`) is timeout-sensitive under this
   sandbox's full-suite parallel load; it is unrelated to Systems Lab or v186 and passes
   deterministically in isolation, but is worth a flakiness fix independent of this gate.
4. **No blocker found** in the migration's own SQL, in RLS/grants, in constraint/index/trigger
   collision risk, in backward compatibility with the web app or the currently-distributed iOS
   build, or in duplicate-execution risk from v172.

---

## 11. Recommended deployment method (if and when authorized)

Exactly one execution, through the tracked migration process, of
`supabase/migrations/20261214191000_v186_systems_lab_guided_progress.sql` only:

1. Confirm immediately beforehand (not reused from this report) that production is still at
   `v185` with no new migration in between.
2. Obtain and confirm a recovery point before execution — at minimum a manual
   `supabase db dump` (or equivalent) taken and verified by the owner immediately prior, given
   the free-tier backup gap in §8. This is a precondition, not a step this gate performed.
3. Apply via the standard tracked Supabase migration path (e.g., `supabase db push` against
   this single file, or the project's existing tracked-migration apply procedure) — never via
   the portal mirror, and never alongside a separate v172 apply.
4. Immediately after, rerun the relevant sections of `docs/mob03b/v186-preflight.sql` (column,
   constraint, index, trigger, function existence checks) to confirm the migration applied as
   expected, plus the post-migration checklist in §12.
5. Do not merge PR #385 or trigger any build/release step as part of this database step — those
   are separate, independently gated actions per `docs/mob03b/MOB03C.md`.

---

## 12. Post-migration verification checklist

- [ ] `select version from supabase_migrations.schema_migrations order by version desc limit 1;` returns `20261214191000`
- [ ] `portal_lesson_progress` has `step_index` and `content_version` columns with the expected CHECK constraints
- [ ] `systems_lab_attempts` has `item_id` and `client_attempt_id` columns; `attempt_type_check` allows both `knowledge_check` and `diagnostic_scenario`; `systems_lab_attempts_client_attempt_uidx` exists
- [ ] `guard_systems_lab_guided_progress()` function and trigger exist and are scoped to the two guided `lesson_id` keys only
- [ ] Existing 3 `portal_lesson_progress` rows and 1 `systems_lab_attempts` row are unchanged (same values, same row count or expected growth only)
- [ ] `get_advisors` (security) shows no new finding on either table
- [ ] A spot-check member session can still read/write their own lesson progress and insert a lab attempt (existing web app behavior unaffected)
- [ ] `compute_readiness_snapshot()` output for a sampled profile is unchanged by the migration

---

## 13. Remaining owner authorization requirements

This report is a readiness gate, not an authorization. Before v186 is applied to production,
the owner must separately and explicitly authorize:

1. **Execution of migration v186 itself**, via the tracked process in §11 — not yet authorized.
2. **Resolution of the recovery-readiness gap in §8** — either by taking and verifying a manual
   backup immediately before execution, by upgrading the Supabase plan to restore automated
   backups/PITR, or by knowingly accepting the no-backup risk in writing.
3. **Clarification of the 145/67 test-count discrepancy in §9** — not blocking, but should be
   resolved so future reports cite figures that actually trace to a real test run.
4. Separately, and out of scope for this database gate: the device/iOS release gates described
   in `docs/mob03b/MOB03C.md`, which remain independently blocked pending their own owner
   authorizations.

**No migration, merge, deployment, backup, recovery operation, RLS/grant change, or Edge
Function deployment was performed in the course of producing this report.** This gate stops
here, pending explicit owner authorization to proceed.
