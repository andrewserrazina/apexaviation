# DB01 — Migration Inventory

**Phase:** A (Read-Only Discovery and Reconciliation)
**Date:** 2026-12-08
**Branch:** `claude/db01-migration-integrity-audit`
**Repository commit at time of audit:** `2e4a75058355ed874c3e8af6326c034635e84a83` (production `main`)
**Supabase project:** `wqzfhcjsfzwrimvsudxy` (`ApexAdvantage`, Postgres 17.6.1.127, `ACTIVE_HEALTHY`)

This document is read-only discovery output. It makes no schema changes, applies no migrations, and
does not execute `supabase migration repair`, `db push`, or `db reset`.

## 1. Re-verified baseline (do not assume prior references)

| Reference | Status at time of this audit |
|---|---|
| PR #360 | `merged: true`, merge commit `5a31c84ee26426f62de48714beb46a540164e8d2` |
| PR #361 | `merged: true`, merge commit `39b628251576f6387eae914485f88c318c7e5044` |
| PR #362 | `merged: false`, `state: open`, `draft: true`, head `86a5733f5b55062bbc0f6917d48bad73ca928cc6` |
| PR #363 | `merged: true`, merge commit `2e4a75058355ed874c3e8af6326c034635e84a83` |
| Latest production migration (`supabase_migrations.schema_migrations`) | `20261206012441` / `v171_geographic_qualification` |
| v172 | Exists only as `portal/supabase-portal-schema-v172-systems-lab-progress.sql` on PR #362 (unmerged). Explicitly marked `NOT APPLIED. Apply only with owner approval.` Not present in production migration history. |

All of these match the directive's stated baseline. No drift found at this level.

## 2. Migration-management conventions found

**Finding: at least four distinct, mutually incompatible conventions coexist in this repository for
representing database schema changes.** This plurality of conventions is the central fact this audit
keeps returning to — it is the common root of nearly everything in §6 of
`DB01_SCHEMA_RECONCILIATION.md` and all of `DB01_CI_ROOT_CAUSE.md`.

### Convention 1 — `supabase/migrations/` (Supabase CLI standard location/format)

This is the only directory in the repository that the Supabase CLI and its GitHub integration
recognize as a migration source by convention (filename pattern `<14-digit-timestamp>_<name>.sql`).

Current contents (6 files, all added since 2026-11-10):

| File | Introduced in | Notes |
|---|---|---|
| `20261021_mock_oral_giveaway_entries_DRAFT.sql` | `8592a91` (2026-07 era, oldest commit touching the directory precedes this; file content/date suggest later addition — see note below) | Filename says `DRAFT`; still reads "apply only after Official Rules and age/geography eligibility are approved" |
| `20261111_instrument_rating_syllabus_structure.sql` | `c824a74` | |
| `20261111_private_pilot_syllabus_structure.sql` | `ca69c91` | |
| `20261112_commercial_pilot_syllabus_structure.sql` | `a47a2de` | |
| `20261113_crm_v02_advisor_fixups.sql` | `a110259` | |
| `20261113_crm_v02_unified_lead_pipeline.sql` | `1cb4742` | |

**Critical detail:** none of these 6 filenames use the full-precision timestamp format Supabase itself
recorded when each migration was actually applied. Compare:

| Local file prefix | Production `version` (exact, from `schema_migrations`) |
|---|---|
| `20261111_private_pilot_syllabus_structure` | `20261111213759` (name: `private_pilot_syllabus_structure`) |
| `20261111_instrument_rating_syllabus_structure` | `20261111235110` |
| `20261112_commercial_pilot_syllabus_structure` | `20261112014753` |
| `20261113_crm_v02_unified_lead_pipeline` | `20261113152442` |
| `20261113_crm_v02_advisor_fixups` | `20261113152605` |
| `20261021_mock_oral_giveaway_entries_DRAFT` | **No exact match** — closest production entry is `20261021184346 / mock_oral_giveaway_isolated_tables_and_limiter`, a different name entirely (see `DB01_SCHEMA_RECONCILIATION.md` §3 for the content comparison) |

The repository's own timestamp is date-only (8 digits); Supabase's recorded version is full
`YYYYMMDDHHMMSS` (14 digits). Even where the name matches, the version string does not match
character-for-character. This is evaluated further in `DB01_CI_ROOT_CAUSE.md`.

### Convention 2 — `portal/supabase-portal-schema-v<N>[-description].sql` (legacy incremental, non-CLI location/format)

**169 files**, in `portal/`, not `supabase/migrations/`. Inspection of individual files (e.g. v169,
v170, v171) confirms these are small, incremental, single-purpose SQL files — not full schema
dumps — functionally equivalent in content and intent to a proper CLI migration file, but:

- Located outside the directory the Supabase CLI/GitHub integration reads.
- Named with a project-internal version label (`v171-geographic-qualification`) rather than a
  timestamp.
- Never passed through `supabase migration new` / `supabase db push`, based on the complete absence
  of any `supabase/config.toml` project link at the repository root (see Convention 5 below) and the
  mismatched versioning scheme.

This is overwhelmingly the dominant convention by file count and by how most of production's schema
history was actually authored and reviewed in this repository. Production's `schema_migrations.name`
column frequently embeds the exact same `vNNN_description` label used in these filenames (e.g.
`v168_systems_lab_attempts`, `v171_geographic_qualification`), which is strong evidence that these
files are in fact the source-of-record for most of what is live in production today — they were just
never applied via the CLI mechanism that would make the GitHub integration aware of them.

### Convention 3 — Pre-versioning baseline schema dumps

Three files predate the versioned convention and represent one-time, manually-run baseline setup
scripts (each begins with "Run this in your Supabase SQL editor"):

- `portal/supabase-schema.sql` (118 lines — `profiles` table + RLS, the original apexadvantage base)
- `site/supabase-portal-schema.sql` (156 lines — early portal engagement schema)
- `site/supabase-portal-schema-v2.sql` (239 lines — early portal retention/revenue schema)

These are historical and have no corresponding entry in `supabase_migrations.schema_migrations` by
design — they predate the migration-history table being used at all, or were applied before version
tracking began. Not classified as a discrepancy on their own; flagged here only as a fourth distinct
file convention a future reader needs to know is not "missing migrations."

### Convention 4 — Test harness SQL (not production migrations)

`test/sql/*.sql` (`01_fixtures.sql`, `00_harness_schema.sql`, `v146_revenue_funnel_harness.sql`,
`v149_checkride_binder_harness.sql`, `v156_attribution_harness.sql`) — these build an isolated
in-memory/PGlite test schema for the portal test suite. Not applied to any real Supabase project,
not part of this audit's production reconciliation, included here only for completeness of the
inventory per the directive's explicit instruction to enumerate every migration-adjacent convention.

### Convention 5 — Edge Function config (not a migration mechanism, included for completeness)

`portal/supabase/config.toml` exists and configures `verify_jwt` per Edge Function. It contains **no**
`project_id`/`project_ref` and its own header comment instructs: "Run `supabase link --project-ref
<your-project-ref>` once before deploying" — confirming the repository has never been committed-config
linked to project `wqzfhcjsfzwrimvsudxy` via the CLI. **There is no `supabase/config.toml` at the
repository root at all** — only this Edge-Function-scoped one under `portal/`. This absence is itself
a finding, developed further in `DB01_CI_ROOT_CAUSE.md`.

## 3. Summary table — do multiple conventions contribute to the drift?

**Yes, conclusively.** At minimum:

- Convention 1 (`supabase/migrations/`, CLI-recognized) covers 6 of 88 production-applied migrations,
  and even those 6 use a version-string format production's own history does not match exactly.
- Convention 2 (`portal/supabase-portal-schema-v*.sql`) covers the large majority of the remainder by
  name-pattern (quantified precisely in `DB01_SCHEMA_RECONCILIATION.md` §2), but sits in a location
  and format the CLI/GitHub integration does not read at all.
- A residual set of production migrations (quantified in `DB01_SCHEMA_RECONCILIATION.md` §2) has no
  file under **either** convention, anywhere in git history, on any branch — their SQL exists only as
  already-applied production schema.

This plurality of conventions, not any single bad migration, is the structural cause investigated in
`DB01_CI_ROOT_CAUSE.md`.
