# Deployment runbook: PR #362 Systems Lab v0.2

Prepared 2026-12-11. **Nothing in this runbook has been executed.** Every step marked *Owner* needs the owner's explicit authorisation at the time it is done. The order was accepted by the owner on 2026-12-11; that acceptance is not authorisation to run it.

Accepted order:
1. OPS01 #375
2. **#362, together with the Cloudflare packaging change and migration v172**
3. #374
4. LAB 002 promotion, separately, after its engine gates

This runbook covers step 2. It replaces the ordering section of `DEPLOYMENT_AND_ROLLBACK_PLAN.md` for this release; that file's v172 rollback detail still applies.

## 0. Current production state (read-only checks, 2026-12-11)

### Website: Cloudflare Pages `apexaviation` → apexaviationtx.com (Systems Lab URLs checked at `main` `08a8859`. `main` is now `c859832`: OPS01 #375 and SEO06 #376, neither of which changes a Systems Lab URL. SEO06 deployed 2026-12-11; production sitemap has 60 URLs, Elgin excluded and still `noindex, follow`)

| URL on apexaviationtx.com | Today | After step 2 |
|---|---|---|
| `/systems-lab/` | 404 (no hub yet) | 200, hub |
| `/systems-lab/pitot-static` | 200 (v0.1 lab) | 200 (v0.2 lab) |
| `/systems-lab/o360-engine` | **200: the LAB 002 prototype is live**, unlisted, `noindex`, labelled candidate | **302 → `/systems-lab/`** |
| `/systems-lab/o360-app.js`, `/systems-lab/content/o360-four-stroke-lesson.json`, `/systems-lab/packages/o360-engine/0.1.1/manifest.json` | **200** | **404** |
| `/systems-lab/content/pitot-static-diagnose.json` | 404 | 404 (until pitot Diagnose is promoted) |
| `/systems-lab/content/o360-four-stroke-callouts.json` | 404 | 404 (the file only exists in #374) |
| `/portal` Systems Lab nav link | `/systems-lab/pitot-static` | `/systems-lab/` |

**Visible change to note:**
- After step 2, the direct-URL engine prototype goes away.
- So do the existing `?dest=systems-lab-o360-engine` sign-in deep links. They now end on the hub, which lists Lab 002 as "In technical review".
- This is intentional: LAB 002 is not released. Mention it to anyone who was given the prototype link.

**Build settings today:**
- No build command.
- Output directory `site`, per `DEPLOYMENT_AND_ROLLBACK_PLAN.md`.
- The owner should confirm both in the dashboard before changing anything: Workers & Pages → `apexaviation` → Settings → Build. Claude has no dashboard access.

**Other Cloudflare projects: no change.**
- Pages `apexadvantage`: the React portal, root `portal/`.
- Workers `apexaviationgroup`: `group/`.

### Database: Supabase project `ApexAdvantage` (`wqzfhcjsfzwrimvsudxy`)

Read-only checks run 2026-12-11:

| Check | Result | Expected |
|---|---|---|
| Newest applied migration (`list_migrations`) | `20261206012441 v171_geographic_qualification` | v171. **v172 is the next free number; no renumbering needed today** |
| `systems_lab_attempts_attempt_type_check` | `CHECK ((attempt_type = 'knowledge_check'::text))` | as shown |
| New columns `step_index`, `content_version`, `item_id`, `client_attempt_id` | 0 present | 0 before the first apply |
| Indexes on `systems_lab_attempts` | `pkey`, `profile_lab_idx` | no `client_attempt_uidx` yet |
| Policies | `systems_lab_attempts`: admins read, members insert own, members read own. `portal_lesson_progress`: admins view all, users manage own | unchanged by v172 |
| Rows in `systems_lab_attempts` | 1 | kept. v172 is additive |

## 1. Prerequisites: all must be true before starting

| # | Prerequisite | Who | Status 2026-12-11 |
|---|---|---|---|
| P1 | OPS01 #375 merged and live, or explicitly deferred | Owner | **MET**: merged to `main` as `12364c8`. #362 re-merged with it (`7ac8197`); `portal.html` keeps both the phone row and the hub link |
| P2 | #362 re-merged with the then-current `main` if `main` moved again. All Systems Lab suites pass on the final head | Claude | **Met** on the head recorded in §7 (`main` `c859832`). Re-check if `main` moves |
| P3 | GitHub CI on the final head: `physics-parity-and-content` and `lint-test-build` pass (the Elgin failure was resolved by SEO06 #376, merged `c859832`) | Claude | See §7 |
| P4 | Owner phone check of hub and pitot-static on the #362 preview (`IPHONE_TEST_CHECKLIST.md`, part A) | Owner | OPEN |
| P5 | v172 offline test passes (32/32) on the exact commit (procedure below) | Claude (owner authorised 2026-12-11) | **MET** on the head recorded in §7 (also 32/32 at `58f5d43` and `dd3ccc3`). **Re-run if the shipped commit differs** |
| P6 | Recovery point: the owner confirms point-in-time recovery is enabled for `ApexAdvantage` (Dashboard → Database → Backups), or takes a manual backup | Owner | **OPEN** (not verified) |
| P7 | A quiet window of about 30 minutes, with the owner at the Cloudflare dashboard and someone able to run the checks | Owner | OPEN |

### P5 result (2026-12-11, owner-authorised)

| | |
|---|---|
| Commit tested | `58f5d4303beb9ae5d992e6a3c518e846db1b7bfc` (`claude/systems-lab-v0.2`) |
| Environment | Node v26.13.1, npm 11.20.0, **@electric-sql/pglite 0.3.16** (PostgreSQL 17 in WASM), installed with `--no-save` in an isolated scratch folder outside every repository |
| Database | In-memory PGlite, built from production migrations v168 → v169 → v170 → v171 → v172. **No connection to Supabase or production** |
| Result | **32 / 32 passed, 0 failed** |
| Checks | applies cleanly and re-runs; existing rows unchanged; knowledge-check and diagnostic inserts; duplicate `client_attempt_id` → 23505 (treated as saved); per-member independence; no inserts for others; `item_id` rules; unknown `attempt_type` rejected; append-only (no update/delete); own-rows read and admin read-all; lesson position save, uniqueness, sticky completion, resume read-back; no cross-member writes; `step_index` / `content_version` bounds; view-marker upsert; no triggers; no new functions; multiple attempts kept; mastery levels from stored rows; cross-device resume; server-newer-wins; restart-on-content-version-change keeps completion; non-lab policies identical; v171 `leads.geographic_qualification` intact; v170 funnel stats still run for an admin and refuse a student |
| Repository effect | none: worktree clean before and after, no `node_modules` or lockfile change |

**Limitations:**
- PGlite isn't the hosted Supabase stack. `auth.uid()` and the `authenticated` role are simulated, and the RLS policies are recreated from `pg_policies` as read on 2026-12-05, then re-checked read-only on 2026-12-11 (§0).
- Project Takeoff objects are stubbed to the shapes v169–v171 need.
- Hosted features (PostgREST, Realtime, extensions) aren't exercised.
- The result applies only to the commit above.

### P5 procedure (as run)

Everything happens in a scratch folder outside the repository. No repository dependency, lockfile, production database or migration record is touched.

```sh
SCRATCH="<session scratchpad>/pglite-v172"     # outside the repo
REPO="C:/Apex/apexaviation-v02"                 # worktree at the exact #362 commit being shipped
mkdir -p "$SCRATCH" && cd "$SCRATCH"
npm init -y >/dev/null
npm i --no-save --no-audit --no-fund @electric-sql/pglite@0.3   # downloads PGlite (WASM Postgres 17) from npm
cp "$REPO/test/systems-lab/db/v172.pglite.mjs" .                 # ESM bare imports resolve next to the script, not via NODE_PATH
node v172.pglite.mjs "$REPO" results.json                         # expect 32/32, no FAIL lines
git -C "$REPO" rev-parse HEAD                                     # record the commit tested
```

The test builds a fresh in-memory database in production order: v168, then v169–v171 (read from `$REPO/portal/`), then v172. It checks the schema, constraints, RLS and the client writes in `site/systems-lab/lib/progress.js`. It never connects to Supabase. Afterwards, delete `$SCRATCH`.

## 2. Sequence (one sitting)

| Step | Action | Who | Verify before continuing |
|---|---|---|---|
| S1 | **Preflight, read-only.** Re-run section 0's database checks. If anything newer than v171 exists, **stop**: renumber v172 (file name, header, `test/systems-lab/db/`, docs) and re-run P5 | Claude | The section 0 table still matches |
| S2 | **Apply v172**: `portal/supabase-portal-schema-v172-systems-lab-progress.sql` via `apply_migration` named `v172_systems_lab_progress`. It is additive and safe to re-run. Old live code ignores the new columns, so it is safe before the website change | Owner, or Claude when told to | 4 columns exist; `attempt_type` check lists `knowledge_check` and `diagnostic_scenario`; `systems_lab_attempts_item_id_check` and `systems_lab_attempts_client_attempt_uidx` exist; `pg_policies` matches section 0; existing row intact; `list_migrations` shows v172 |
| S3 | **Cloudflare packaging** (section 3). Save the settings. Don't trigger a deploy: `main` doesn't contain the script yet | Owner | Settings saved |
| S4 | **Merge #362** into `main`: a merge commit, not squash, to keep the approval-record commit references | Owner | GitHub shows merged; Cloudflare starts the `main` build |
| S5 | **Watch the build log** | Owner | The log contains `systems-lab packager: channel=production copied=… excluded=10` and the build succeeds. If it fails, see R1 |
| S6 | **Production smoke tests** (section 4) | Claude | All pass |
| S7 | Record the deployment (commit, time, build ID, results) in `docs/systems-lab-v0.2/RELEASE_NOTES.md` on a follow-up branch | Claude | n/a |

**Why S2 comes before S4:** the v0.2 pages write `step_index`, `content_version` and diagnostic attempts. Before v172 those writes fail and the lab keeps working and keeps a local copy (`lib/progress.js` writes are best-effort), but nothing is saved to the member's account. Applying first avoids that window.

**Why S3 is in the same sitting as S4:** if the build command is set and `main` has no script, every `main` build fails. Cloudflare keeps serving the last good build, but OPS01 or any other change would also stop deploying.

## 3. Cloudflare packaging configuration (exact)

Workers & Pages → **`apexaviation`** → Settings → Build. Apply to **both Production and Preview** environments.

| Setting | Set to |
|---|---|
| Framework preset | None |
| Build command | `node scripts/systems-lab/package-site.mjs --src site --out dist` |
| Build output directory | `dist` |
| Root directory | leave as is (repository root). **If it is `site`**: command `node ../scripts/systems-lab/package-site.mjs --src . --out ../dist`, output `../dist` |
| Environment variables | none needed. Cloudflare sets `CF_PAGES_BRANCH`: `main` builds production (released lab files only); any other branch builds the full preview tree. With no branch set, the script defaults to production, so excluding drafts is the fail-safe |
| Node version | the image default runs the script; it has no dependencies |

What production excludes with #362 alone (10 files; verified locally on `bc73ebf`):
- **Pitot-static:** `content/pitot-static-diagnose.json`.
- **LAB 002 engine lab, 9 files:**
  - `content/o360-four-stroke-components.json`
  - `content/o360-four-stroke-diagnose.json`
  - `content/o360-four-stroke-lesson.json`
  - `lib/engine3d.js`
  - `lib/o360-cycle.js`
  - `o360-app.js`
  - `o360-engine.html`
  - `o360.css`
  - `packages/o360-engine/0.1.1/manifest.json`

It also appends `/systems-lab/o360-engine` and `/systems-lab/o360-engine.html` → `/systems-lab/` (302) to `_redirects`.

## 4. Production smoke tests (S6)

Run against `https://apexaviationtx.com`, and repeat the inaccessibility block on `https://apexaviation.pages.dev`, which builds from `main` too.

**Must load (200, no console errors):**
- [ ] `/` and `/portal` (signed out shows sign-in), `/apex-advantage-systems-lab`
- [ ] `/systems-lab/` hub: Pitot-Static lab card with Explore/Learn/Check; Lab 002 only in the "In technical review" list, with no launch link
- [ ] `/systems-lab/pitot-static` signed in: Explore, Learn and Check work; a Check attempt saves a row in `systems_lab_attempts` with `attempt_type = 'knowledge_check'` and `content_version` set
- [ ] Portal nav "Systems Lab" goes to `/systems-lab/`; `portal-login?dest=systems-lab` lands on the hub after sign-in
- [ ] OPS01 phone row still present in `/portal` membership panel (if P1 merged)

**Must be inaccessible (unreleased engine and Diagnose content):**

| URL | Expected |
|---|---|
| `/systems-lab/o360-engine` and `/systems-lab/o360-engine.html` | 302 → `/systems-lab/` |
| `/systems-lab/o360-app.js`, `/systems-lab/o360.css` | 404 |
| `/systems-lab/lib/engine3d.js`, `/systems-lab/lib/o360-cycle.js` | 404 |
| `/systems-lab/content/o360-four-stroke-lesson.json`, `-components.json`, `-diagnose.json`, `-callouts.json` | 404 |
| `/systems-lab/packages/o360-engine/0.1.1/manifest.json` | 404 |
| `/systems-lab/content/pitot-static-diagnose.json` | 404 |
| Pitot-static lab page | no Diagnose tab visible |

Scripted form of the inaccessibility block (read-only):
```sh
for u in o360-engine o360-engine.html o360-app.js o360.css lib/engine3d.js lib/o360-cycle.js \
  content/o360-four-stroke-lesson.json content/o360-four-stroke-components.json \
  content/o360-four-stroke-diagnose.json content/o360-four-stroke-callouts.json \
  packages/o360-engine/0.1.1/manifest.json content/pitot-static-diagnose.json; do
  printf '%-48s ' "$u"; curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' "https://apexaviationtx.com/systems-lab/$u"; done
```

Any 200 in that block means packaging didn't run. Do **R1** immediately.

## 5. Rollback

| Trigger | Action | Effect / data |
|---|---|---|
| **R1**: build failed, or drafts reachable after deploy | Cloudflare → `apexaviation` → Deployments → roll back to the previous production deployment (immediate). Then fix: confirm the build settings and re-run, or revert the merge | Restores the pre-merge site, including the live engine prototype. No data impact |
| **R2**: site defect after deploy | Revert the #362 merge commit on `main` (`git revert -m 1 <merge>`), with owner approval; Cloudflare redeploys. Or Pages rollback as R1 | v172 can stay: old code ignores the new columns. Rows written by v0.2 stay valid |
| **R3**: packaging settings must be undone | Clear the build command; output directory back to `site` | **Only after** reverting #362. Otherwise drafts become reachable at their URLs |
| **R4**: v172 must be removed (rare) | Per `DEPLOYMENT_AND_ROLLBACK_PLAN.md` "Rollback": drop the unique index and two checks; restore the `attempt_type` check **only after deleting diagnostic rows**; drop the four columns | Loses diagnostic attempts and step progress. Needs owner approval and the P6 recovery point |

## 6a. Supabase GitHub integration ("Supabase Preview" check)

- On pushes to `main`, the Supabase GitHub integration fails with **"Remote migration versions not found in local migrations directory."** This happened at `2273b59`, `08a8859` and `c859832`, and is skipped on PR branches.
- **Cause:** the live project has migrations applied directly (for example v168–v171) that aren't in `supabase/migrations/`. This repository keeps portal migrations as `portal/supabase-portal-schema-v*.sql`.
- **Effect on this release:**
  - #362 adds **nothing** under `supabase/`, so the integration can't apply v172 on merge. v172 stays a deliberate manual step (S2).
  - The check stays red after S4. It isn't caused by #362, and it isn't a deployment failure of the website.
- Fixing the drift (pulling remote migration history into `supabase/migrations/`, or reconfiguring the integration) is a separate owner/DB decision. Out of scope here; see DB01 #364.

## 6. Out of scope for this runbook

- #374 (step 3): merge after #362 is live. Production output stays the same except that the callouts file is excluded (11 files), and the smoke test's inaccessibility block applies unchanged.
- Pitot Diagnose promotion: owner-approved 2026-12-06, but it is a separate merge of `claude/systems-lab-v0.2-promote-pitot-diagnose`, after v172.
- LAB 002 promotion (step 4): blocked by TCDS Rev 21, instructor technical review, callout acceptance and device gates (`LAB002_R4_RELEASE_READINESS_REPORT.md`, on the #374 branch).
- Branch previews stay public (`*.apexaviation.pages.dev`) and serve drafts. Gating them is a separate owner decision: `docs/seo/alternate-host-indexing-2026-12-10.md`.

## 7. Verification record (2026-12-11, after SEO06)

| Item | Result |
|---|---|
| `main` | `c859832`: merge of SEO06 #376 (owner-authorised), deployed to production. Sitemap 60 URLs; Elgin excluded, still `noindex, follow` |
| #362 reconciled | `dd3ccc3` merges `main` `c859832`. No conflicts. Later commits on this branch are documentation-only (this runbook); the exact head is in the PR description |
| Systems Lab suites at `dd3ccc3` | unit 78/78, engine e2e 54/54, v0.2 e2e 146/146 (6 profiles, 200 % zoom, no-WebGL), package e2e 83/83, pitot e2e 67/67 |
| Offline v172 (PGlite 0.3.16, Node v26.13.1) | 32/32 at `dd3ccc3`, re-run on the final documentation head (see PR description) |
| Repository effect of the tests | none (worktree clean) |
