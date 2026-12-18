# DB01 — CI Failure Root Cause

**Phase:** A (Read-Only Discovery and Reconciliation)
**Date:** 2026-12-08
**Check investigated:** `Supabase Preview` (reported `failure` on every sampled commit; failure
annotation: `Remote migration versions not found in local migrations directory.`)

## 1. Which migration directory does CI read?

**No workflow file in this repository configures or even mentions a "Supabase Preview" check.**
`.github/workflows/` contains exactly two files, `systems-lab-ci.yml` and `portal-ci.yml`; neither
references Supabase in any way (`grep -n -i supabase` on both returns nothing).

**There is no `supabase/config.toml` at the repository root.** The only `config.toml` anywhere in the
repository is `portal/supabase/config.toml`, which exclusively configures Edge Function `verify_jwt`
settings and explicitly carries no project link (its own header comment instructs "Run `supabase link
--project-ref <your-project-ref>` once before deploying" — i.e. linking has only ever been expected to
happen locally/ephemerally, never committed).

**Conclusion:** `Supabase Preview` is not a repository-defined GitHub Actions job. It is the hosted
Supabase-GitHub App integration (configured on the Supabase dashboard side, linking this repo to
project `wqzfhcjsfzwrimvsudxy`, outside of any file this audit can read). By Supabase's own documented
convention, that integration reads migrations from the standard CLI location, **`supabase/migrations/`
at the repository root** — the only directory in this repository that matches that convention. This
explains why the 169-file `portal/supabase-portal-schema-v*.sql` convention is invisible to it: it is
not a location the integration is aware of at all, regardless of its content.

## 2. Which remote history does it compare against?

Supabase's own `supabase_migrations.schema_migrations` table in the live project — the same table
queried directly for this audit (`DB01_SCHEMA_RECONCILIATION.md` §1). This is standard behavior for
the Supabase CLI/GitHub integration and is not something this repository configures either; it is a
property of the linked project.

## 3. Exact versions responsible for the failure

`supabase/migrations/` contains 6 files; `supabase_migrations.schema_migrations` contains 88 rows.

- **At minimum ~15–17 production migrations have no committed file under any convention this audit
  could find** (`DB01_SCHEMA_RECONCILIATION.md` §2–3), two of which (`v165_leads_location_segment`,
  `v166_internal_admin_secrets`) were independently hand-confirmed never committed anywhere, on any
  branch.
- **A further ~68 have a file, but only under `portal/supabase-portal-schema-v*.sql`** — invisible to
  the integration regardless of content, because of location and filename format alone.
- **Even the 6 files that are in the correct directory do not match on exact version string.** The
  Supabase CLI matches migrations by exact version identifier (the leading digits before the first
  underscore). The repository's 6 files use an 8-digit, date-only prefix (`20261113_...`); the
  corresponding production rows use a 14-digit, full-timestamp version (`20261113152442`). These are
  different strings. Whether the integration's comparison logic tolerates this difference was not
  something this read-only audit could test directly (that would require triggering a new preview
  build, which is outside the authorized scope), so this is flagged as **a plausible contributing
  factor, not a confirmed one** — but at minimum, it means that *even in the best case*, only 6 of 88
  migrations have any chance of being recognized, and 82 definitely cannot be, regardless of the exact
  answer to the format-tolerance question.

**Net effect: the overwhelming majority of production's real migration history (at least 82 of 88,
and very plausibly all 88) has no file the integration can match against "local migrations
directory."** This, directly, is the literal condition the failure message describes.

## 4. When did the failure first appear?

The GitHub Checks API only exposes current check-run state per commit, not a run-history timeline, so
this audit cannot pinpoint an exact first-failing commit with certainty. What was directly confirmed:

| Commit | Date checked | `Supabase Preview` conclusion |
|---|---|---|
| `7c7b0f7` | 2026-12-01 | `failure` |
| `e01a337` | 2026-12-01 | `failure` |
| `39b62825...` (PR #361 merge) | 2026-12-06 | `failure` |
| `5a31c84e...` (PR #360 merge) | 2026-12-06 | `failure` |
| `2e4a7505...` (PR #363 merge) | 2026-12-07 | `failure` |

Failing consistently across every sampled point from 2026-12-01 onward. **Structurally, the failure
almost certainly predates this window by a wide margin**: the `supabase/migrations/` directory itself
was only first created on 2026-11-10 (commit `b09448f`), while the earliest production migration
(`study_pack_rpc_acl_hardening_v100`) was applied 2026-09-04 — meaning for more than two months, 68+
migrations were applied to production while the directory the integration reads didn't exist in the
repository at all. The check could only have been passing, if ever, before the Supabase GitHub App was
first connected to this repository — a date this audit has no way to determine from inside the repo.
**Classified as G (insufficient evidence to determine the exact first occurrence)**, with the
structural reasoning above offered as the best available inference, not asserted as fact.

## 5. Do CI and production use different migration conventions?

**Yes, unambiguously**, and this is the whole root cause in one sentence: production's actual schema
has overwhelmingly been built and applied through an out-of-band process (very likely direct
`execute_sql`/`apply_migration` calls against the live database by Claude sessions across this
project's history, given the `portal/supabase-portal-schema-vN` files' clear 1:1 correspondence to
most production migration names), with the resulting SQL committed to the repository afterward as a
human/audit record — but never through `supabase db push`, so the CLI/GitHub integration's own
bookkeeping (`supabase/migrations/` + the exact-version-match comparison) was never kept in sync.

## 6. Does the failure block meaningful validation of future migrations?

**Yes.** As long as the committed `supabase/migrations/` directory and production's recorded history
disagree this extensively, the "preview" feature's entire purpose — spinning up a branch database from
migrations and confirming new ones apply cleanly on top of a known-good base — cannot function
correctly: the base it would start from (whatever the integration reconstructs from the 6 local files)
is not the actual production schema. A future migration that applies cleanly in that preview branch
provides **no reliable signal** that it will apply cleanly against real production, and conversely a
preview failure for an unrelated reason would be indistinguishable from this pre-existing, structural
failure. This is the direct reason the directive is right not to treat "green CI" as this phase's
acceptance criterion, and why `DB01_REMEDIATION_PLAN.md` treats directory reconciliation as a
prerequisite for v172 and any future membership-entitlement migration, independent of either one's own
schema safety.

## 7. Per-PR-context observation (continuity note from the prior Systems Lab engagement)

Every PR-context check observed in the preceding Systems Lab marketing-page work (PRs #360, #361,
#363) showed `Supabase Preview` as `skipped` on the pull request's own check-run list, but `failure`
once merged to `main` (confirmed again directly in this audit for `2e4a75058355ed874c3e8af6326c034635e84a83`,
§4 above). This is consistent with the integration only attempting a real preview-branch build on
pushes to the production branch, skipping it for ordinary PR commits — meaning this failure was, and
remains, invisible at PR-review time and only surfaces after merge, which is itself worth the owner's
attention as a process gap independent of the underlying migration-directory problem.
