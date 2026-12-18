# DB01 — Discrepancy Classification and Remediation Plan

**Phase:** A (Read-Only Discovery and Reconciliation)
**Date:** 2026-12-08

This document consolidates every discrepancy identified in `DB01_MIGRATION_INVENTORY.md` and
`DB01_SCHEMA_RECONCILIATION.md` into the classification scheme the directive specifies (A–H), then
proposes the smallest safe remediation for each. **No remediation step in this document has been
executed.** All of it requires a separate, explicit owner decision — see `DB01_OWNER_REVIEW.md`.

## 1. Consolidated discrepancy classification

Discrepancies are grouped by type where multiple migrations share the same cause, evidence, and
remediation — classifying all 88 individually would repeat the same five rows 68 times with no added
information. Each group states its member count and lists representative examples.

### Group 1 — Applied in production, file exists only under `portal/supabase-portal-schema-v*.sql`

- **Classification:** H (CI configuration / migration-directory mismatch), primary; also effectively
  A from the CI integration's point of view, since that location is invisible to it.
- **Count:** ~68 of 88 production migrations (automated match, see reconciliation doc §2 for
  methodology/limits).
- **Evidence:** Direct file listing (`portal/supabase-portal-schema-v*.sql`, 169 files) and
  `supabase_migrations.schema_migrations` query, cross-referenced by name.
- **Affected objects:** The majority of the live `public` schema — essentially all schema history
  from `v100` onward that has a `vNNN` portal file.
- **Probable cause:** Migrations were authored and applied via direct SQL execution against the live
  project (not `supabase db push`), with the SQL file committed afterward to `portal/` as a
  human-readable record using a different naming convention, never fed through the CLI.
- **Production impact:** None directly — the schema itself is live and correct per the spot checks in
  the reconciliation doc. The impact is entirely on tooling: CI cannot validate against a correct
  baseline.
- **Security implications:** None identified directly from this group. Indirect risk: without a
  working CI baseline, a future migration with a real security defect (e.g. a missing RLS policy)
  would not be caught by the preview mechanism, which currently cannot function at all.
- **Dependencies:** Resolving this is the single highest-leverage fix in this plan (see §2, Step 1).
- **Recommended remediation:** Repo-only. Copy/adapt each `portal/` file's content into a correctly
  named `supabase/migrations/<exact-production-version>_<name>.sql` file. No SQL content is invented —
  every file in this group already has its real, applied SQL committed; the fix is purely about
  location and filename.
- **Confidence:** High (content exists and matches; only the packaging is wrong).

### Group 2 — Applied in production, no file under any convention, on any branch

- **Classification:** A (applied migration with missing local file).
- **Count:** 2 hand-confirmed (`v165_leads_location_segment`, `v166_internal_admin_secrets`); up to 13
  more flagged by automated matching but not independently hand-verified in this pass (see
  reconciliation doc §2 — these 13 carry classification **G**, not A, until manually confirmed).
- **Evidence:** `git log --all --diff-filter=A` across every branch returns zero results for the two
  hand-confirmed cases; live schema objects (`leads.location_segment`, `internal_admin_secrets` table)
  confirmed to exist via `information_schema`.
- **Affected objects:** `public.leads.location_segment` (column); `public.internal_admin_secrets`
  (table, full structure not enumerated in this pass).
- **Probable cause:** Same as Group 1 (direct SQL execution), but in these two cases the
  post-application step of committing the file to `portal/` was skipped entirely — most plausibly
  because the `vNNN` label was reused later for an unrelated migration (`v165_formalize_fleet_schema`,
  `v166_instructor_invoice_read_access`), which may have led to the original file being overwritten,
  or it may simply never have been created. This audit cannot distinguish between those two
  explanations from available evidence.
- **Production impact:** None to the running system (both objects are live and functioning, as far as
  this read-only pass can tell). The impact is to auditability and future-migration safety: nobody can
  currently see the original rationale, constraints, or exact DDL for these two changes without a
  database introspection pass like the one performed here.
- **Security implications:** `internal_admin_secrets` by name suggests sensitive content; this audit
  did **not** query its contents or row data (metadata/structure only, per the directive's explicit
  prohibition), so no security finding is made about its contents — only about the fact that its
  defining migration is unrecoverable from source control.
- **Dependencies:** None blocking other work, but should be fixed before any future migration reuses
  the `v165`/`v166` labels again.
- **Recommended remediation:** Reverse-engineer a faithful-to-current-schema migration file from live
  `information_schema` output and commit it to `supabase/migrations/` with the migration's exact
  production version string, clearly annotated as a reconstruction (not the original author's words)
  with the date of reconstruction and this audit as its source. This is a repository-only, zero-risk
  change — it documents what already exists; it changes nothing in the database.
- **Confidence:** High that the objects exist as described; **medium** that a reconstructed DDL file
  would be byte-identical to whatever was originally run (comments, exact constraint names, etc. may
  differ) — flagged explicitly in the reconstructed file itself, not silently presented as original.

### Group 3 — `mock_oral_giveaway`: file exists, but name and content both diverge from production

- **Classification:** C (naming mismatch) and D (schema differs from file).
- **Count:** 1 (version `20261021184346`).
- **Evidence:** Detailed in `DB01_SCHEMA_RECONCILIATION.md` §3b — committed file still reads
  `-- Draft migration: apply only after Official Rules and age/geography eligibility are approved`
  and is named `..._entries_DRAFT.sql`; production's actual recorded migration name is
  `mock_oral_giveaway_isolated_tables_and_limiter`; a direct count shows 2 `%giveaway%` tables in
  production against 1 documented in the file.
- **Affected objects:** `public.mock_oral_giveaway_entries` (matches file exactly) plus one
  additional, undocumented table (name/structure not identified in this pass).
- **Probable cause:** The feature evolved after this file was committed (likely to add rate-limiting,
  per the production migration's own name), and the committed file was never updated to match, nor
  renamed/reclassified out of "DRAFT" status.
- **Production impact:** Low directly, but the stale "DRAFT... not yet approved" header is actively
  misleading to any future engineer reading the repository — it understates that this feature is live.
- **Security implications:** Unknown for the undocumented second table without further investigation
  (not performed in this pass, to stay within metadata/aggregate-query scope without speculative
  follow-on queries beyond what the directive's examples called for).
- **Dependencies:** None blocking.
- **Recommended remediation:** Rename/update the committed file to match what is actually live (drop
  the "DRAFT" framing, document the second table once its structure is confirmed), and add it properly
  to `supabase/migrations/` with the correct production version string.
- **Confidence:** High for the naming mismatch; medium for the full shape of the second table (its
  identity was not independently queried in this pass).

### Group 4 — `supabase/migrations/` files that exist but don't match production's version-string format

- **Classification:** C (identifier/naming mismatch).
- **Count:** 6 (all current contents of `supabase/migrations/`, including the Group 3 file above).
- **Evidence:** Table in `DB01_MIGRATION_INVENTORY.md` §2, Convention 1.
- **Affected objects:** None at the schema level — this is purely a bookkeeping/identifier problem.
- **Probable cause:** Whoever committed these files used the date they were working on the migration,
  not the exact timestamp Supabase's `apply_migration` call later assigned when it was actually run.
- **Production impact:** Directly contributes to the CI failure (`DB01_CI_ROOT_CAUSE.md` §3) —
  even these correctly-located files may not be recognized as matching.
- **Security implications:** None.
- **Dependencies:** Should be corrected as part of the same pass as Group 1 (both are "fix the
  filename to match the exact production version string").
- **Recommended remediation:** Rename each file in place to use its migration's exact
  `supabase_migrations.version` value as the filename prefix.
- **Confidence:** High.

### Group 5 — Duplicate version labels in production history itself (`v125`, `v145`, `v165`, `v166`, unlabeled `revenue_reporting_accuracy`)

- **Classification:** C (identifier/naming mismatch) — but this one lives in Supabase's own history
  table, not a repository artifact.
- **Count:** 5 pairs (`DB01_SCHEMA_RECONCILIATION.md` §1).
- **Evidence:** Direct `schema_migrations` query.
- **Affected objects:** None directly (each migration in a pair affects different, unrelated objects).
- **Probable cause:** The `vNNN` human label was assigned independently each time, without checking
  what the next truly-unused number was, in a project with no single system of record for "what's the
  next version." `v125`/`v145` look like intentional same-day fixup labeling; `v165`/`v166` look like
  genuine accidental reuse across unrelated features four days apart.
- **Production impact:** None to running code. Risk is entirely forward-looking: confusion for a
  human or an agent reasoning about "what does v165 refer to," exactly the problem the owner's own
  `v169 → v172` renumbering commit (PR #362, `4adf9fc`) was written to avoid.
- **Security implications:** None directly.
- **Dependencies:** None blocking, but directly relevant to why v172's renumbering was the right call
  (see §3 below).
- **Recommended remediation:** No change to production history (out of scope, and not safely
  reversible). Going forward: adopt a single authoritative "next version number" source (see §2, Step
  4) so this cannot recur.
- **Confidence:** High (directly queried, not inferred).

### Group 6 — Pre-versioning baseline files and test-harness SQL

- **Classification:** F (historical discrepancy with no current functional impact).
- **Count:** 3 baseline files + 5 test-harness files (`DB01_MIGRATION_INVENTORY.md` Conventions 3–4).
- **Evidence:** File inspection; none of these correspond to any `schema_migrations` row by design
  (baseline files predate migration tracking; test-harness files never touch the real project).
- **Recommended remediation:** None required. Documented here only so a future reader does not
  mistake them for additional missing migrations.
- **Confidence:** High.

## 2. Remediation plan — smallest safe strategy, repository-only steps first

**Step 1 (repo-only, zero production risk): reconstruct `supabase/migrations/` as a complete,
accurate mirror of production history.**
For each of the ~68 Group 1 migrations, create `supabase/migrations/<exact-version>_<name>.sql`
copying the existing `portal/` file's real content verbatim (not rewritten, not summarized). For the
6 Group 4 files, rename in place to the exact version string. For the 2 confirmed Group 2 cases,
add a clearly-labeled reconstruction from live schema introspection. For the 13 unconfirmed-by-hand
items, do a short, targeted manual check per migration (git history + live schema, the same method
used for the 2 confirmed ones) before deciding between "copy existing content" and "reconstruct from
schema" — do not guess. This step touches only files in the repository; it does not call
`apply_migration`, `db push`, `db reset`, or `migration repair`, and does not change anything in the
live database.

**Step 2 (repo-only): fix Group 3's stale "DRAFT" framing** once the second undocumented table's
structure is confirmed (a short follow-up read-only query, not performed in this pass).

**Step 3 (owner-decision, production-adjacent but not a schema change): reconcile the CLI's own
migration-history bookkeeping.** Once Step 1 makes the local directory a complete, exact mirror of
`supabase_migrations.schema_migrations`, the Supabase CLI/GitHub integration may still need an explicit
`supabase migration repair` (or equivalent) run to make its own internal state agree that these
files are already applied — otherwise a future `db push` could attempt to re-run already-applied SQL.
**This command was explicitly listed as not authorized in this phase and was not run.** It touches the
migration-history table (not application schema) but is still a production-adjacent action that
requires its own, separate owner authorization before execution, exactly as the directive's
authorization boundaries specify. Recorded here as the next step, not taken.

**Step 4 (repo-only, process change): establish one going-forward convention.** Recommended: every
future migration is authored and committed directly as a properly named
`supabase/migrations/<timestamp>_<name>.sql` file and applied via that same file (whether through the
CLI or through a tool that is given that exact file's content and timestamp), retiring new
`portal/supabase-portal-schema-vN` files as the system of record. The human-readable `vNNN` label can
continue to live inside the file's own header comment (as `v171_geographic_qualification` already does
internally) for cross-reference, without being the filename or a second, divergent source of truth.
This prevents both the location problem (Group 1) and the version-number-collision problem (Group 5)
going forward.

**Step 5 (repo-only, CI improvement): add a lightweight repository-side check** that fails a PR when a
new file is added under `portal/supabase-portal-schema-v*.sql` without a matching file in
`supabase/migrations/`, to catch any regression back into Group 1's pattern before it accumulates
again. Not built in this phase (would require writing new CI config, outside this audit's read-only
authorization) — recommended as follow-on work.

## 3. v172 readiness re-evaluation

v172 (`portal/supabase-portal-schema-v172-systems-lab-progress.sql`, on unmerged draft PR #362) was
re-read directly as part of this audit. Findings:

- **Identifier availability:** `v172` is genuinely unused in both the `portal/` convention and
  production's `schema_migrations` table (confirmed: latest applied is `v171`). The owner's own
  `4adf9fc` commit already performed exactly this check independently on 2026-12-06 before renumbering
  away from a `v169` that had since been consumed by Project Takeoff. No collision risk found.
- **Required predecessor migrations:** The file's own header states "Requires v168" — `v168
  systems_lab_attempts` is confirmed live in production (§4, `DB01_SCHEMA_RECONCILIATION.md`). The
  predecessor chain is satisfied.
- **Compatibility with existing records:** Both changes are additive-only (`add column if not
  exists`, with existing rows left `NULL`). The file's own comment states existing behavior is
  preserved for rows with `NULL` values in the new columns. This was not independently re-derived
  (would require re-deriving the full `portal_lesson_progress`/`systems_lab_attempts` application
  logic, out of scope for this audit), but the migration's self-description and its additive-only SQL
  shape are consistent with that claim.
- **Constraints and RLS implications:** The file adds two `CHECK` constraints (bounded `step_index`,
  bounded `content_version` length) and one partial unique index on `systems_lab_attempts`. It
  introduces no new RLS policy and relies on "the existing member-own-row policy" per its own comment
  — this audit confirmed RLS is enabled on all 126 public tables (§5,
  `DB01_SCHEMA_RECONCILIATION.md`) but did **not** independently re-verify that the *specific* existing
  policy on `portal_lesson_progress`/`systems_lab_attempts` correctly scopes the new columns (reading
  one more policy definition was within easy reach but was deprioritized given the volume of
  higher-priority findings in this pass — flagged as a quick, low-risk follow-up, not skipped out of
  difficulty).
- **Cross-device progress / diagnostic attempt persistence:** addressed directly by the migration's
  two additions (`step_index`/`content_version` for resumable lesson position; `client_attempt_id`
  unique index for idempotent retry-safe diagnostic attempts) — this is exactly what those fields are
  for, per the file's own comments, and the design (client-generated idempotency key + unique partial
  index) is a sound, standard pattern for the stated goal.
- **Rollback/recovery:** Entirely additive DDL (new columns, new constraints, new index) with no data
  migration and no destructive operation. A rollback would be a straightforward
  `drop column`/`drop constraint`/`drop index`, though this audit did not draft that rollback script
  (out of scope: drafting it is a schema-change-adjacent artifact, and the directive's scope for this
  phase is discovery, not producing new migration-adjacent SQL beyond what's needed to document
  findings).

**Does the identified migration-history drift materially affect v172's own safety?** No — v172's
content, predecessor chain, and identifier are independently sound regardless of the drift. **It does,
however, materially affect how safely v172 could be *applied and later audited*:** applying it the same
way most of the 88 prior migrations were applied (direct execution, committed to `portal/` only) would
simply add a 69th entry to Group 1 rather than fixing anything, and would continue to make the
`Supabase Preview` check meaningless for it. The recommendation is that v172 (whenever separately
authorized) be the **first** migration applied under the Step 4 convention above — committed from the
start as a properly named `supabase/migrations/` file — rather than perpetuating the pattern this audit
exists to document. **v172 remains unapplied. This audit does not apply it.**

## 4. Future membership / `entitlement_grants` architecture readiness

No `entitlement_grants` table, migration, or design document exists anywhere in this repository today
(`git grep -i entitlement_grants` across `main` and the open `systems-lab-v0.2` branch returns
nothing) — this is a clean-slate future proposal, not yet started. Given that, readiness is assessed
against prerequisites rather than against an existing design:

- **Migration-management readiness: not yet met.** Starting entitlement/subscription schema work under
  the current dual-convention, partially-unrecoverable migration history would both (a) add a new,
  especially sensitive (billing/access-control) migration into the same broken bookkeeping this audit
  documents, and (b) make that migration just as hard to audit later as the 2 confirmed Group 2 cases
  already are. **Recommendation: complete Step 1–2 of this plan (repo-only) before any
  entitlement-related migration is drafted**, so that migration — unlike most of its 88 predecessors —
  has a correct, CI-visible file from the moment it is written.
- **Security/schema-integrity readiness: a qualified yes, with one caveat.** The aggregate RLS finding
  (0 of 126 tables with RLS disabled, 240 policies present) is a reassuring baseline — there is no
  evidence of an existing systemic RLS gap that entitlement work would inherit. The caveat: this audit
  did not review the *content* of any existing RLS policy for correctness (only presence/absence), so
  "RLS is universally enabled" should not be read as "every policy is correctly scoped" — that
  question is out of this phase's scope and would need its own review once an entitlement design
  exists to review against.
- **No blocking schema conflict identified:** nothing in the current 126-table, 130-function schema
  was found to collide with or complicate a future `entitlement_grants` table by name or evident
  purpose (no existing table/function with that name or an obvious near-collision was found).

**No entitlement table was created. No subscription-related schema change was made.** This section is
assessment only, per the directive's explicit prohibition.
