# Systems Lab v0.2: deployment and rollback plan

**Not executed. Every step below needs explicit owner approval at the time.** Production deploy happens by merging
to `main` (Cloudflare Pages project `apexaviation` serves `site/`, today without a build step); database changes are
separate and manual. Updated 2026-12-06 (acceptance pass): release packaging, v172 preflight, pitot promotion.

## Order

0. **Preview review** (no production effect). Branch preview of `claude/systems-lab-v0.2`; append `?review` to use
   review mode (no sign-in, nothing written to production; FINAL_INTEGRATION_REVIEW.md, acceptance addendum).
1. **Merge #360** (Project Takeoff Stage 2), independently of this plan.
2. **Wire the release packager** (Cloudflare dashboard, owner). Without it, merging #362 publishes the draft and
   candidate files at their URLs. Settings for project `apexaviation`, all environments:
   - Build command: `node scripts/systems-lab/package-site.mjs --src site --out dist`
   - Build output directory: `dist`
   - (If the project's root directory is `site`, use `node ../scripts/systems-lab/package-site.mjs --src . --out ../dist`
     and output `../dist`, or set the root directory to the repository root.)
   Production (`CF_PAGES_BRANCH=main`) gets released lab content only; other branches get the full tree. Until #362
   is merged the script does not exist on `main`: set these settings and merge #362 in the same sitting, or the
   `main` build fails (Cloudflare keeps serving the last good deployment, so a failed build changes nothing live).
3. **Apply v172** (preflight below). Additive; re-runnable; no downtime.
4. **Merge #362**. Production then serves: hub, Pitot-Static Explore/Learn/Check; Lab 002 listed "In technical
   review"; `/systems-lab/o360-engine` redirects to the hub. Verification below.
5. **Promote Pitot-Static Diagnose** (owner-approved 2026-12-06): merge branch
   `claude/systems-lab-v0.2-promote-pitot-diagnose` (status `draft → released`, tests updated in the same commit).
   Needs v172 first, or scenario attempts are not saved.
6. **Engine lab**: stays out of production until TCDS E-286 current-revision verification and comparison and R7.
7. **APOS #12**: independent; tests and documentation only.

## v172 preflight (read-only, immediately before applying)

1. `list_migrations` (or `select version, name from supabase_migrations.schema_migrations order by version desc limit 5`):
   the newest entry must still be `v171_geographic_qualification`. If anything newer exists, renumber v172 to the next
   free number (file name, header, `test/systems-lab/db/`, docs) and rerun the PGlite test before applying.
2. Schema matches what v172 expects (checked 2026-12-06, unchanged since v168):
   ```sql
   select conname, pg_get_constraintdef(oid) from pg_constraint
    where conrelid = 'public.systems_lab_attempts'::regclass and contype = 'c';
   -- expect systems_lab_attempts_attempt_type_check = CHECK ((attempt_type = 'knowledge_check'::text))
   select column_name from information_schema.columns where table_schema = 'public'
    and table_name in ('systems_lab_attempts', 'portal_lesson_progress')
    and column_name in ('step_index', 'content_version', 'item_id', 'client_attempt_id');
   -- expect 0 rows before the first apply (4 after; a re-run is harmless)
   ```
3. `node test/systems-lab/db/v172.pglite.mjs` (from a PGlite install; 32/32) on the exact commit being applied.
4. Recovery point: confirm the project's point-in-time recovery or take a backup before applying.

## Verification after each step

| Step | Check (read-only unless stated) |
|---|---|
| 2 | Cloudflare build log shows `systems-lab packager: channel=production … excluded=10` (9 after pitot promotion) |
| 3 | The four columns exist; `attempt_type` check lists both types; `systems_lab_attempts_item_id_check` and `systems_lab_attempts_client_attempt_uidx` exist; policies on both tables unchanged (`pg_policies`); `list_migrations` shows v172 |
| 4 | Direct URLs on the production domain: `/systems-lab/content/pitot-static-diagnose.json`, `/systems-lab/content/o360-four-stroke-*.json`, `/systems-lab/packages/o360-engine/0.1.1/manifest.json`, `/systems-lab/o360-app.js` → 404; `/systems-lab/o360-engine` → 302 to `/systems-lab/`; `/systems-lab/` and `/systems-lab/pitot-static` load signed-in; no console errors |
| 5 | Diagnose tab visible for Pitot-Static only; `/systems-lab/content/pitot-static-diagnose.json` → 200; engine URLs still 404/302 |

## Rollback

| Change | Rollback | Data impact |
|---|---|---|
| Packager wiring | Clear the build command and set the output directory back to `site` | None (but drafts become reachable again once #362 is on `main`) |
| Website | Revert the merge commit on `main` (Cloudflare redeploys) or roll back the Pages deployment | None; rows stay valid |
| v172 | Normally leave in place (additive; old code ignores new columns). If removal is required: drop the unique index and the two check constraints, restore `attempt_type in ('knowledge_check')` **only after deleting diagnostic rows**, drop the four columns | Deleting diagnostic rows loses those self-check attempts; needs owner approval |
| Content promotion | Revert the promotion commit (status back to `draft`) | None |

## Not included

No entitlement, pricing or readiness change; no edge-function deploy; no production data edits.
