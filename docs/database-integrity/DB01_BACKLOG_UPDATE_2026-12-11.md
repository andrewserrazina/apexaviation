# DB01: Backlog update, 2026-12-11 (read-only re-check)

This updates the Phase A audit (2026-12-08, against `2e4a750`) after the Systems Lab and SEO06 work. Everything here comes from read-only queries and the GitHub Checks API.

**Nothing was changed:**
- no migration repair;
- no schema change;
- no CI check disabled;
- no migration file moved or renamed.

The remediation plan (`DB01_REMEDIATION_PLAN.md`) still needs separate owner approval at each step.

## 1. Production migration history (unchanged since Phase A)

Query: `supabase_migrations.schema_migrations` on project `wqzfhcjsfzwrimvsudxy`, 2026-12-11, read-only.

| Measure | Value |
|---|---|
| Applied migrations | **88** (same as Phase A) |
| Applied since 2026-12-08 | **0** |
| First version | `20260904015605` |
| Latest version | `20261206012441`, `v171_geographic_qualification` |
| Version format | all 88 are 14-digit timestamps (`YYYYMMDDHHMMSS`) |
| v172 (Systems Lab progress) | **not applied**. Validated offline only: 32/32 in PGlite at #362 `7f33b3e` |

## 2. Repository migration locations (`main` `c859832`)

| Location | Contents | Read by the Supabase GitHub integration? |
|---|---|---|
| `supabase/migrations/` | **6 files**, unchanged since Phase A. 8-digit date prefixes (`20261021_…`, `20261111_…` ×2, `20261112_…`, `20261113_…` ×2); one still named `_DRAFT` | **Yes**: the only directory it reads |
| `portal/supabase-portal-schema-v*.sql` | **169 files**, newest v171. v162 has two files; there are no files for the v165/v166 migrations that have no source anywhere (Group 2) | No |
| `portal/supabase/config.toml` | Edge Function `verify_jwt` settings only; no project link | No (not the repository root) |
| `supabase/config.toml` at the root | **does not exist** | n/a |
| `portal/supabase/functions/` | Edge Functions. OPS01 (`cd2bb64`) changed five of them (phone number only): no SQL | No |
| `.github/workflows/` | `portal-ci.yml`, `systems-lab-ci.yml`, `mobile-ci.yml`. **None mentions Supabase**: "Supabase Preview" is the hosted Supabase GitHub App, not an Actions job | n/a |
| Systems Lab v172 (#362) | `portal/supabase-portal-schema-v172-…` convention on the #362 branch. **Nothing under `supabase/`** | No, so merging #362 cannot apply v172 through the integration |

## 3. CI integration behaviour ("Supabase Preview" check)

Observed on `main`'s last 8 first-parent commits:

| Commit | Change | Conclusion | Message |
|---|---|---|---|
| `c859832` | SEO06 #376 merge | failure | "Remote migration versions not found in local migrations directory." |
| `12364c8` | OPS01 #375 merge | **skipped** | "This git branch is not associated with any Supabase Branch." |
| `08a8859` | #373 merge | failure | same as above |
| `2273b59` | #372 merge | failure | same |
| `6c48c35` | #371 merge | failure | same |
| `707d821` | #370 merge | failure | same |
| `80089da` | #369 merge | failure | same |
| `7a078d9` | #368 merge | failure | same |

On PR branches (for example #362 `7f33b3e`, #374 `5d06696`, #376 `d59ec76`) the check is **skipped**. So the failure only shows after a merge to `main`, as Phase A §7 noted.

**What the evidence shows:**
1. The failure is **independent of what the commit changes**. SEO06 changed only `site/sitemap.xml` and docs, and still failed. The integration compares the whole remote history with `supabase/migrations/` on every production-branch push.
2. The cause is unchanged since Phase A:
   - 88 remote versions, with only 6 local files;
   - even those 6 use 8-digit versions, not 14-digit.
3. **One anomaly, unexplained (classification G):** `12364c8` was skipped, with a "not associated with any Supabase Branch" message, instead of failing. It is an ordinary GitHub merge commit on `main`, like its neighbours. The integration's own logs or dashboard settings would be needed to explain it, and that is outside this read-only pass. No skipped run should be read as a pass.
4. The red check **does not mean a deployment failed**. On the same commits, Cloudflare Pages (`apexaviation`, `apexadvantage`), Workers and `lint-test-build` all succeeded.

## 4. Proposed reconciliation approach (unchanged in substance; sequencing for the backlog)

All steps need separate owner approval. The status column is today's state.

| Step | What | Risk | Status |
|---|---|---|---|
| R1 | Repository only. Mirror production history into `supabase/migrations/`: one file per applied version, named `<exact 14-digit version>_<name>.sql`, with content taken from the existing `portal/` files. Includes renaming the 6 existing files to their exact production versions and dropping the stale `_DRAFT` framing on the mock-oral file | None to production | **Proposed**, waiting for owner approval |
| R2 | Repository only. Rebuild files for migrations with no source (`v165_leads_location_segment`, `v166_internal_admin_secrets`, plus the ~13 unconfirmed, after a hand-check), labelled as reconstructions from the live schema | None to production | **Proposed** |
| R3 | Verify, read-only: `supabase migration list` (linked) or an equivalent query, to show local and remote agree for all 88 before anything else | None | After R1/R2 |
| R4 | Change to production bookkeeping only (`supabase_migrations.schema_migrations`), if R3 still shows gaps, e.g. `supabase migration repair` | Production-adjacent; not the application schema | **Separate authorisation required.** Not done |
| R5 | Convention going forward: new migrations, starting with **v172**, are committed as `supabase/migrations/<version>_<name>.sql`. Decide then whether `portal/` copies continue as a human record. For v172, either the integration applies it on merge or it stays a manual step, but not both | Process | Owner decision; v172 still blocked on owner authorisation |
| R6 | Look into the `12364c8` skip in the Supabase dashboard (branching / GitHub integration settings) | None | Proposed (owner has dashboard access) |

**Expected result:** after R1–R4, "Supabase Preview" should pass on `main` and become a real check for future migrations. Until then it stays red on every `main` push, whatever the change. Release decisions should keep treating it as a known, pre-existing item and not as a gate signal.

## 5. Effect on current work

- **#362 / #374 (Systems Lab):** no effect. Neither touches `supabase/`. v172 remains a manual, owner-authorised step per `DEPLOYMENT_RUNBOOK_PR362.md` §6a.
- **SEO06 (#376, merged):** its red "Supabase Preview" is this pre-existing item. The production deployment was successful.
