# DB01 — Owner Review

**Phase:** A (Read-Only Discovery and Reconciliation) — complete
**Date:** 2026-12-08
**Branch:** `claude/db01-migration-integrity-audit`
**Repository commit this audit was performed against:** `2e4a75058355ed874c3e8af6326c034635e84a83`
**Supabase project:** `wqzfhcjsfzwrimvsudxy`

This is a summary for decision-making. Full evidence is in the other four documents in this folder:
`DB01_MIGRATION_INVENTORY.md`, `DB01_SCHEMA_RECONCILIATION.md`, `DB01_CI_ROOT_CAUSE.md`,
`DB01_REMEDIATION_PLAN.md`.

## What's actually broken

Not a bad migration. A **structural mismatch between how this project has actually built its
database and the one place its CI integration knows to look.** For two-plus years of work, most
production schema changes were applied directly against the live database and then committed to the
repository afterward as a record — but under `portal/supabase-portal-schema-v<N>.sql`, a
project-specific convention, not the Supabase CLI's own `supabase/migrations/` directory. The
Supabase GitHub integration (the `Supabase Preview` check) only ever reads the latter. Of 88
migrations genuinely applied to production, only 6 have any file in the directory it reads — and even
those 6 use a different timestamp format than what's recorded as applied, so they may not be
recognized either.

**Net result:** `Supabase Preview` has been failing, probably for most or all of this project's
history, and cannot currently do its job (validating a future migration against a correct baseline)
regardless of what that future migration contains.

## What's not broken

- **Production schema itself looks healthy.** 126 tables, **zero** with RLS disabled, 240 RLS
  policies, no signs of a systemic access-control gap.
- **The recent, directive-relevant migrations (v168–v171) are all exactly where they should be** —
  committed, applied, and verified matching, with no drift found.
- **v172 (Systems Lab diagnostic-mode progress tracking) is itself safe** — additive-only, correct
  predecessor chain, no identifier collision, sound idempotency design. It was **not** applied.

## What needs your decision

1. **Approve Step 1 of the remediation plan (repo-only, zero production risk): reconstruct
   `supabase/migrations/` as a complete, accurate mirror of what's actually in production.**
   This copies existing, already-applied SQL into correctly named/located files — it changes nothing
   in the database. Recommended default: yes.
2. **Separately approve (later, its own authorization): reconciling the CLI's own migration-history
   bookkeeping** (e.g. `supabase migration repair`) once Step 1 is done. This is production-adjacent
   (touches Supabase's migration-history table, not your application schema) and was intentionally
   **not** run in this phase, per your explicit boundary. Needs its own go-ahead when you're ready.
3. **Two migrations (`v165_leads_location_segment`, `v166_internal_admin_secrets`) have no source file
   anywhere in git history** — confirmed, not assumed. Both are live and working; nothing to fix
   functionally. The only options are (a) reconstruct a best-effort migration file from the live
   schema (flagged clearly as a reconstruction, not the original), or (b) leave as-is and accept the
   gap. Recommend (a) — cheap, zero-risk, and closes an audit gap.
4. **~13 more migrations were flagged by automated name-matching as possibly missing a file, but were
   not individually hand-verified in this pass** (listed in `DB01_SCHEMA_RECONCILIATION.md` §2). These
   carry the lowest-confidence classification (G) deliberately — recommend a short manual-confirmation
   pass (same method used for the 2 confirmed cases) before deciding what, if anything, to reconstruct
   for each.
5. **v172 remains blocked**, not by its own content, but by this process gap: recommend it become the
   first migration applied under a corrected, single convention (committed as a proper
   `supabase/migrations/` file from the start) rather than adding a 69th entry to the same broken
   pattern. Still requires its own separate production-change authorization when you're ready — this
   audit does not grant or imply that.
6. **No `entitlement_grants`/membership work exists yet.** Recommend it wait until Step 1–2 of the
   remediation plan land, so the first entitlement-related migration (unlike most of its 88
   predecessors) has a correct, auditable file from day one. The RLS baseline (0 disabled tables) is a
   good sign going in; policy *content* correctness for a new entitlement design is a separate,
   later review once that design exists.
7. **Two unrelated production migrations quietly share the same version label** (`v165` used twice,
   `v166` used twice, four days apart each time, for unrelated features). Nothing to fix retroactively
   — flagged so you have visibility, and because it's exactly the failure mode your own `v169 → v172`
   renumbering already correctly avoided once.

## Explicitly NOT done in this phase (per your authorization boundaries)

- No production migration repair, schema change, or data modification of any kind.
- v172 was not applied.
- No RLS or privilege change.
- No Edge Function deployment.
- No entitlement table created, no subscription change.
- PR #362 was not merged or touched.
- No instructional content was promoted.
- `Supabase Preview` was not suppressed, silenced, or worked around — it is still red, deliberately,
  pending your decision on §1 above.

## Bottom line

**Production remains NO-GO for database modifications**, exactly as your directive states. This audit
found the drift to be real, structural, and well-evidenced, but **not a sign of active schema damage**
— it's a bookkeeping gap between how work actually got done and how the tooling expects it to have
been done. The smallest safe fix (Step 1, repository-only) is ready for your approval whenever you
want it; everything production-adjacent waits for you, as instructed.

**Train Beyond the Checkride.**
