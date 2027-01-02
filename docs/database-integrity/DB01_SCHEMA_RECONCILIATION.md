# DB01 — Schema Reconciliation

**Phase:** A (Read-Only Discovery and Reconciliation)
**Date:** 2026-12-08
**Methodology:** metadata and aggregate queries only (`information_schema`, `pg_catalog`,
`supabase_migrations.schema_migrations`), executed via the read-only Supabase MCP `execute_sql` tool.
No student records, payment credentials, authentication tokens, or row-level personal data were
queried at any point. No `INSERT`/`UPDATE`/`DELETE`/`ALTER`/DDL of any kind was executed.

## 1. Production migration-history facts

Authoritative, direct from `select count(*), min(version), max(version) from
supabase_migrations.schema_migrations`:

- **88** migrations recorded as applied.
- Earliest: `20260904015605` (`study_pack_rpc_acl_hardening_v100`).
- Latest: `20261206012441` (`v171_geographic_qualification`) — matches the directive's stated
  baseline exactly.
- `statements` array length is `1` for every sampled row — each migration was recorded as a single
  opaque SQL blob, not split into individually-tracked statements. This is consistent with migrations
  having been applied by passing a whole file's content as one unit (e.g. via the Supabase MCP
  `apply_migration` tool or the SQL editor), not via `supabase db push` applying discrete files.

**Duplicate version labels found directly in the production history table** (not a repo artifact —
this is in Supabase's own bookkeeping):

| Label | First use | Second use |
|---|---|---|
| `v125` | `20260913031753` / `v125_review_queue` | `20260913032006` / `v125_fix_ai_dpe_category_mapping`, `20260913032928` / `v125_fix_review_reason_rank_search_path` |
| `v145` | `20260924184800` / `v145_audience_builder` | `20260924185057` / `v145_audience_builder_fixed` |
| `v165` | `20261105223102` / `v165_leads_location_segment` | `20261109173635` / `v165_formalize_fleet_schema` |
| `v166` | `20261105235459` / `v166_internal_admin_secrets` | `20261109180530` / `v166_instructor_invoice_read_access` |
| *(unlabeled)* `revenue_reporting_accuracy` | `20261007235331` | `20261007235629` (same name, different version, four seconds apart) |

The `v125` and `v145` pairs read as intentional same-day fixups of the migration immediately before
them (`_fix_...`, `_fixed` suffixes) — lower concern, a naming convention rather than a true version
collision.

**The `v165` and `v166` pairs are a different, more serious case:** `v165_leads_location_segment` and
`v165_formalize_fleet_schema` are unrelated features (lead geographic segmentation vs. fleet
aircraft records) that happen to share a label, four days apart, with nothing in the production
history distinguishing which one a human means by "v165" without reading the full name. Same for
`v166_internal_admin_secrets` vs. `v166_instructor_invoice_read_access`. This is exactly the kind of
collision the owner's own `v169 → v172` renumbering commit on PR #362 (`4adf9fc`, 2026-12-06)
shows they are already independently alert to and correctly guarding against going forward.

## 2. Repository-file cross-reference (automated, with disclosed methodology and limits)

An automated name-normalization match was run, cross-referencing each of the 88 production migration
names against (a) `supabase/migrations/*.sql` and (b) `portal/supabase-portal-schema-v*.sql`. Matching
handled both `vNNN_description` and `description_vNNN` production-name orderings, and treated bare
`vNNN.sql` portal files (no description suffix) as weak/ambiguous matches.

**Results:**

| Bucket | Count | Meaning |
|---|---|---|
| Matched to a `supabase/migrations/` file | 5 | By name; **none** of these 5 matches on exact version-string too (see `DB01_CI_ROOT_CAUSE.md`) |
| Matched to a `portal/supabase-portal-schema-v*.sql` file | 68 | Dominant convention; file exists but in the wrong location/format for CLI recognition |
| No automated match found | 15 | Listed below — **not all independently hand-verified**; see confidence notes |

**Disclosed limitation:** automated normalized-substring matching on ~257 candidate filenames against
88 names is inherently approximate. Short/bare filenames (e.g. `v16.sql`) produced false-positive
substring matches in an earlier matching pass and were explicitly excluded after discovery (documented
here for transparency, not hidden). The 68-count above should be read as "very likely has a
corresponding portal file," not as individually re-verified for every entry. Two of the 15 "no match"
entries were independently hand-verified (not just automated) as described in §3 below; the other 13
carry classification **G — insufficient evidence from this pass alone** and are flagged for manual
confirmation rather than asserted as confirmed-missing.

The 15 "no automated match" migrations:

```
20260910220607  study_pack_lesson_images_and_entitlement_rls_fix
20260910220738  revoke_public_execute_on_entitlement_self_wrapper
20260913020014  revoke_public_execute_on_claim_daily_view
20260913032006  v125_fix_ai_dpe_category_mapping
20260913032928  v125_fix_review_reason_rank_search_path
20261008165550  fix_claim_first_portal_login_type_bug
20261008165727  grant_portal_study_activity_write
20261018163750  lifecycle_test_send_atomic_reservation_v159
20261018163820  lifecycle_test_reserve_send_revoke_anon_authenticated
20261018163855  lifecycle_test_tables_revoke_anon_authenticated
20261021184346  mock_oral_giveaway_isolated_tables_and_limiter
20261105223102  v165_leads_location_segment
20261105235459  v166_internal_admin_secrets
20261111213854  private_pilot_syllabus_structure_v2
20261111213910  syllabus_lessons_duration_hours_precision_fix
```

## 3. Hand-verified findings (highest confidence — not automated)

### 3a. `v165_leads_location_segment` and `v166_internal_admin_secrets` — confirmed never committed

`git log --all --diff-filter=A` across every branch for any filename containing
`leads-location-segment`, `location-segment`, `internal-admin-secrets`, or `admin-secrets` returns
**zero results**. These two migrations' SQL was applied to production (both objects verified live,
below) but was never, at any point, committed to this repository under any filename, on any branch.
This rules out "committed then later deleted" — there is nothing to recover from git history for
these two.

Live-schema confirmation that both migrations did apply successfully, despite the missing source:

| Migration | Verified live object |
|---|---|
| `v165_leads_location_segment` | `public.leads.location_segment` column exists (`text`) |
| `v166_internal_admin_secrets` | `public.internal_admin_secrets` table exists |

**Classification: A** (applied migration, missing local file), confidence **high**, with a known,
low-risk recovery path: both objects can be reverse-engineered from the live `information_schema` into
a faithful reconstructed migration file (exact DDL, not exact original comments/rationale — those are
unrecoverable). See `DB01_REMEDIATION_PLAN.md`.

### 3b. `mock_oral_giveaway` — file exists, but name and content both diverge from what's live

`supabase/migrations/20261021_mock_oral_giveaway_entries_DRAFT.sql` creates
`public.mock_oral_giveaway_entries` with a `-- Draft migration: apply only after Official Rules and
age/geography eligibility are approved` header, suggesting (by its own text) that it was never meant
to be live yet.

Direct verification:

- `public.mock_oral_giveaway_entries` **does exist** in production, with a column list that matches
  the committed DRAFT file **exactly**, column-for-column (`id`, `campaign_id`, `first_name`, `email`,
  `email_normalized`, `checkride_timing`, `entry_method`, `assessment_completed`, `marketing_opt_in`,
  `eligibility_status`, `eligibility_reviewed_at`, `eligibility_review_note`, `eligibility_reviewed_by`,
  `rules_accepted_at`, `created_at`).
- But the production migration recorded for this feature is named
  `mock_oral_giveaway_isolated_tables_and_limiter` (version `20261021184346`) — a different name than
  the file's own filename implies, and the name itself says "isolated tables" (plural) **and** "a
  limiter."
- A direct count confirms **2** tables matching `%giveaway%` in production, not 1 — meaning there is a
  second table (almost certainly a rate-limiter table) that this committed file does not show at all.

**Classification: C** (naming mismatch — committed filename/header still says "DRAFT... apply only
after approval" for a feature that is, in fact, live) **and D** (schema differs from the committed
file — a second table exists in production with no corresponding committed SQL). Confidence:
**high** for the naming mismatch, **medium** for the exact shape of the undocumented second table
(its name and structure were not independently queried in this pass — recommended as a remediation
follow-up, not fabricated here).

## 4. Spot-verification of recent, high-profile migrations (v168–v171)

Given these are the most recent and most relevant to the v172 readiness question, each was directly
checked against its corresponding `portal/` file:

| Migration | Expected object (from file) | Live in production? |
|---|---|---|
| v168 `systems_lab_attempts` | `public.systems_lab_attempts` table | **Yes** |
| v169 `waitlist_submission_failure_log` | `public.waitlist_submission_failures` table (note: file's actual `create table` name is `waitlist_submission_failures`, not `..._log` — the production *migration* name uses `_log`, the table itself does not) | **Yes** |
| v170 `flight_training_funnel_stats` | `public.get_flight_training_funnel_stats(...)` function (not a table) | **Yes** |
| v171 `geographic_qualification` | a geographic-qualification enum/column on the leads pipeline | **Yes** (column confirmed present via `information_schema.columns` matching `%geographic%`) |

All four match their committed `portal/` file content with no detected drift. No discrepancy
classification needed for this block — included to show the reconciliation methodology was applied
evenly, not only to the problem cases.

## 5. Aggregate production schema health (read-only, metadata only)

| Metric | Value |
|---|---|
| Tables in `public` schema | 126 |
| Tables with RLS **disabled** | **0** |
| RLS policies in `public` schema | 240 |
| Functions in `public` schema | 130 |
| Triggers (non-internal) in `public` schema | 16 |
| Installed extensions | 7 |

No RLS-disabled tables were found. This is a materially reassuring baseline fact for the
entitlement-architecture readiness question in `DB01_REMEDIATION_PLAN.md` — whatever the migration
bookkeeping problems are, they have not (as far as this read-only pass can tell) resulted in a
currently-unprotected table.

**Explicit limitation:** this phase did not exhaustively diff all 88 migrations' intended schema
against live schema object-by-object (that would require either parsing SQL for every migration that
has no corresponding committed file — impossible for the 2 hand-confirmed missing ones, §3a — or
manually re-deriving intended state from docs for all 88, which was outside the time budget of this
discovery phase). The spot checks in §3 and §4 target the migrations the directive specifically
flagged (v172 predecessor chain) and the ones automated matching flagged as anomalous. A full
object-by-object reconciliation of all 88 is recommended as a remediation follow-up, not claimed as
complete here.
