# Systems Lab v0.2: final integration review (owner review gate)

Date 2026-12-06. **Status: STOPPED AT THE OWNER ACCEPTANCE GATE** (acceptance addendum, §15). Nothing merged,
deployed, migrated or promoted. Instructor approval was given by the owner on 2026-12-06 and is recorded in
INSTRUCTOR_REVIEW_PACKAGE.md §E; Claude recorded it and did not review independently.
This updates FINAL_REVIEW_PACKAGE.md for the new production baseline; the other v0.2 documents still apply.

## 1. Current production baseline

| Repository | Production `main` | Notes |
|---|---|---|
| apexaviation | **39b6282** (Merge PR #361, Project Takeoff Stage 1 + pricing fix) | 19 commits after the v0.2 base e01a337 |
| APOS | **0aa6214** (Merge PR #11, O-360 four-stroke) | Unchanged since v0.2 was built |
| Supabase (production) | Latest migration `v171_geographic_qualification` (20261206012441) | Read-only `list_migrations`; v169–v171 are Project Takeoff |

Other release candidates reviewed:

| PR | Head | State | Relation to Systems Lab |
|---|---|---|---|
| #361 Project Takeoff Stage 1 | 6bb40b5 | Merged to production | Now integrated into the Systems Lab branch |
| #360 Content Quality & Organic Growth (Stage 2) | c7079c9 | Open, not merged | Contains Stage 1. No new migrations. Simulated on top of Systems Lab only (§3) |
| #362 Systems Lab website | see §2 | Open, draft | This release |
| APOS #12 | 1792325 | Open, draft | Tests and docs only |

## 2. Integrated release candidates

| Repository | Branch | Tested commit | What it is |
|---|---|---|---|
| apexaviation | `claude/systems-lab-v0.2` | **d929626** (code) | v0.2 + merge of main 39b6282 (12befd2) + v172 renumbering (4adf9fc) + narrow fixes (this pass) |
| APOS | `systems/v0.2-foundation` | **1792325** | Unchanged; base = current APOS main |

Integration method: an ordinary merge commit of `origin/main` into the branch (no rebase, no force-push, history kept).
Overlap with Stage 1: one file, `site/analytics-events.js` (both event-list additions kept; git auto-merged; file
parses). GitHub now reports #362 as mergeable (`clean`); the earlier "not mergeable" state was GitHub's view before
main settled, and the trial merge had no conflicts.

Stage 2 (#360) was **not** merged into the branch. It was simulated in a throwaway worktree (d929626 + #360,
commit 129e663, not pushed): clean merge, no conflicts; results in §12. Stage 2's own files overlapping Systems
Lab: `site/analytics-events.js`, `site/portal.html` (portal menu link), both auto-merged.

Narrow fixes in this pass (each a demonstrated issue, not a redesign):

1. Migration renumbered v169 → v172 (§3).
2. Lab pages used a 2.0 MB PNG as their tab icon; now the site's own `/favicon.svg`, like every other page (§10).
3. `lib/track.js` comment claimed consent handling that does not exist; corrected. New test: lab pages load no
   third-party tags, so lab analytics stay first-party (§9).

## 3. Migration collision resolution

- Production applied Project Takeoff `v169_waitlist_submission_failure_log`, `v170_flight_training_funnel_stats`,
  `v171_geographic_qualification` on 2026-12-06. Stage 2 adds none. **Next free identifier: v172.**
- `portal/supabase-portal-schema-v169-systems-lab-progress.sql` → `…-v172-systems-lab-progress.sql` (git rename, SQL
  unchanged; header records the original number for traceability). Test renamed `test/systems-lab/db/v172.pglite.mjs`.
  References updated in the guard test, `lib/progress.js` comments and all v0.2 docs. `site/script.js`'s "v169"
  refers to Project Takeoff's migration and was left alone.
- No object overlap: v169–v171 touch `waitlist_submission_failures`, `get_flight_training_funnel_stats()` and
  `leads`; v172 touches `portal_lesson_progress` and `systems_lab_attempts`. Production shapes of both lab tables
  (information_schema, pg_policies, pg_constraint; metadata only) are unchanged since v168.
- Isolated test (PGlite 0.3, PostgreSQL 17, local only), database built in production order
  **v168 → v169 → v170 → v171 → v172**: **32/32**. Covers RLS and ownership; scenario id required for diagnostic rows
  (NULL rejected) and forbidden for knowledge checks; idempotent retries (duplicate `client_attempt_id` → 23505, one
  row); multiple attempts kept; append-only; cross-device resume from the server row; newer row wins; another
  content version restarts at step 0 keeping completion; existing v168 rows and ordinary lesson rows unchanged;
  re-runnable; no triggers; no functions; policies on every non-lab table identical before/after; Takeoff
  `leads.geographic_qualification` intact; `get_flight_training_funnel_stats()` still works for admins and refuses
  students. Readiness isolation: `portal/test/labEvidenceIsolation.test.js` (only v168/v172 mention lab tables;
  no trigger, function, update or delete in either; readiness functions never read lab tables) passes.
- Lock impact: both tables are small in production (32 kB and 48 kB, no user triggers). v172's `ALTER TABLE`s,
  constraint checks and the non-concurrent unique index take brief exclusive locks on these two tables only.

## 4. Regression failure reconciliation

The "5 failing portal tests" are an **environment artefact of this Windows machine**, not code defects and not
regressions. Git here has `core.autocrlf=true` (system gitconfig), so sources are checked out with CRLF. Six test
files read source text and search for strings containing `\n` (e.g. `'async function sendEmail(\n  supabase: any,'`),
or `eval` a CRLF-sliced snippet; on CRLF checkouts they report "Function not found", "Unexpected identifier" or a
failed `toContain`. Two of the files fail to load at all, which is why test totals differ between runs.

| Tree | Commit | CRLF checkout (this machine's default) | LF checkout (as in CI/Linux) |
|---|---|---|---|
| 1. Original Systems Lab baseline | e01a337 | 1373 pass / 5 fail (6 files) | **1495 / 1495 pass** |
| 2. Current production main | 39b6282 | 1389 pass / 5 fail (same 6 files) | **1511 / 1511 pass** |
| 3. Integrated release candidate | d929626 | 1390 pass / 5 fail (same 6 files; measured at 4adf9fc) | **1512 / 1512 pass** |
| 4. Simulated Stage 2 integration | 129e663 (local) | 1417 pass / 5 fail (same 6 files; measured on 4adf9fc + #360) | **1539 / 1539 pass** |

Same dependencies in all four (portal `package-lock.json` identical across e01a337, main, RC and #360). Affected
files and disposition, all **environment (line endings)**: `abandonedCheckoutRecovery`, `dpeProviderErrorHandling`
(load error), `globalSendCapAndRecoverySafety` (load error), `prepPackConversionSprint`,
`readinessFunnelInstrumentationRepair`, `stripeWebhookRetry` (2 tests). No test was changed, skipped or weakened.
RC vs main: +1 test (the extended lab guard), 0 new failures. Stage 1's preflight reported Stage 2 at 1,538/1,538;
the simulation here gives 1,539 = 1,538 + that one guard.
Recommendation (separate from this release): make those six tests normalise `\r\n`, or add `.gitattributes`
`* text=auto eol=lf` for `portal/`, so Windows checkouts stop reporting false failures.

## 5. Technical source comparison (TCDS E-286 Rev 21)

**Not performed. The gate `tcds_latest_compared` stays open.** Attempts on 2026-12-06:

| Source | Result |
|---|---|
| `courses.etlaviation.com/…/HO-360-Type-Certificate-Data-Sheet-E-286.pdf` (third-party copy) | Host does not resolve (DNS `ENOTFOUND`) from this environment |
| `drs.faa.gov` | Not reachable by automated clients (browser-only app); the Chrome extension was not connected |
| Web search for an FAA-hosted Rev 21 | None found; public references cite Rev 20 (Aug 2009) |

No finding about Rev 21 is claimed. The model and all engine facts still cite Rev 20 (APOS source register).
**Owner to supply:** the PDF of FAA TCDS **E-286 Revision 21** (Lycoming O-360 series; the directive gives the
date as 30 April 2013), ideally downloaded from DRS so currency can be confirmed (a DRS page screenshot showing it
is the current revision is enough for that). Comparison then covers: O-360-A4M row and Notes for rated power/rpm,
bore/stroke/displacement, compression ratio 8.5:1, timing 25° BTC, Slick 4051/4050 magnetos, MA-4-5 carburetor,
dry weight 261 lb, rotation and numbering notes. If nothing affecting the model changed, the result is documented
and no approved asset is regenerated.

## 6. ACS mapping status

**Element-level mapping not done.** `faa.gov/…/private_airplane_acs_6.pdf` returned **HTTP 403** to automated
retrieval (same as v0.2). No element codes are invented or shown. Current task-level tags (unchanged, matching the
portal's production `acs_tasks`): pitot lab PA.I.G Operation of Systems and PA.IX.C Systems and Equipment
Malfunctions; engine lab PA.I.G. **Owner to supply:** FAA-S-ACS-6C (the PDF from the ACS index page). Mapping then
uses each element's exact wording, one row per scenario, lesson and check item, in INSTRUCTOR_REVIEW_PACKAGE.md
(section C, item X2).

## 7. Instructor review package

`docs/systems-lab-v0.2/INSTRUCTOR_REVIEW_PACKAGE.md`, generated from the content files by
`test/systems-lab/tools/build-review-package.mjs` (quoted text is exactly what students see). Every item has an id,
the exact text, the simulation state (setup actions) or screenshot, sources, Claude's proposed disposition, and
blank decision and comment fields. **No approval is recorded.**

| Section | Items | Simulated / described |
|---|---|---|
| A1 Pitot normal behaviour, failure modes, instrument responses, alternate static limitation | 4 states + 1 | (reviewed 2026-11-29; reconfirm optional) |
| A2 Pitot Diagnose ps-dx-01 … 06, every choice with verdict and feedback | 6 | 01–05 simulated; **06 described** |
| B1 Engine specification (all cite TCDS Rev 20) | 1 table | Proposed **hold** until Rev 21 compared |
| B2 Modelling assumptions and disclaimer | 7 + disclaimer | — |
| B3 Strokes, timing modes; B4 guided lesson; B5 knowledge check | 4 + 2, 8, 7 | Lesson steps drive the model |
| B6 Component descriptions | 8 parts | — |
| B7 Engine Diagnose o3-dx-01 … 04 | 4 | 01–02 simulated; **03–04 described** (03/04 also cite FAA-H-8083-32, edition to confirm) |
| C Cross-cutting (self-check wording, ACS tags, hub wording, safety framing) | 4 | — |

## 8. Physical-device acceptance checklist (owner-operated)

**Preview URLs** (Cloudflare branch previews; update automatically on each push; DRAFT modes visible):

- Hub: `https://claude-systems-lab-v0-2.apexaviation.pages.dev/systems-lab/`
- Pitot lab: `https://claude-systems-lab-v0-2.apexaviation.pages.dev/systems-lab/pitot-static`
- Engine lab: `https://claude-systems-lab-v0-2.apexaviation.pages.dev/systems-lab/o360-engine`
- Same paths on `https://claude-systems-lab-v0-2.apexadvantage.pages.dev` (second Pages project, same commit).

Sign in with your own member account on the preview (portal login link in the lab header). Progress written on a
preview goes to the production database (v168 tables), as the v0.1 acceptance test did; without v172, lesson
position stays on the device and scenario results are not saved.

Devices: **required** iPhone + Safari; tablet + native browser; each in portrait and landscape. **Recommended**
Android phone (Chrome); an older/slower phone; desktop Safari.

| # | Check (each device, each orientation) | Pass when |
|---|---|---|
| 1 | Authentication | Sign in from a lab; you return to the same lab, signed in |
| 2 | Hub | Both labs listed; Lab 003+ "in development", not tappable; continue card opens the right lab |
| 3 | Component selection | Tap the pitot mast / an engine part: label and panel text appear |
| 4 | Camera | One-finger orbit, pinch zoom; page does not scroll while orbiting |
| 5 | Simulation transport | Engine play/pause/step; crank angle and stroke labels change |
| 6 | Guided lesson | Next/Back through all 8 steps; text matches the model |
| 7 | Knowledge check | Answer all; score and feedback shown |
| 8 | Diagnose | Open a scenario; observations match instruments; choose; feedback per choice |
| 9 | Sticky viewport | Portrait: the model/instruments stay visible while reading steps and answering |
| 10 | Scrolling and touch | No horizontal scroll; no stuck scroll; no accidental zoom on double-tap |
| 11 | Safe areas | Nothing under the notch/home indicator; landscape side insets respected |
| 12 | Readability | Body text readable without zooming; contrast fine in sunlight |
| 13 | Reduced motion | With "Reduce Motion" on: engine does not autoplay |
| 14 | WebGL fallback | Not normally testable on a phone; on desktop Chrome, disable hardware acceleration: text view appears |
| 15 | Leave and reopen | Leave a lesson at step 4, reopen: resumes at 4 (same device) |
| 16 | Resource cleanup | Switch pitot ↔ engine 5 times: no slowdown, no "page reloaded" / tab crash |

Record per device:

| Device | OS version | Browser + version | Orientation | Failed checks (#) | Defect notes | Tester / date |
|---|---|---|---|---|---|---|
| | | | | | | |

Chromium device emulation (§12) is **not** physical-device or Safari/WebKit testing; none of this has been done yet.

## 9. Analytics and privacy findings

| Category | What exists | Lab involvement |
|---|---|---|
| Essential functionality | Supabase session; lesson position in `localStorage`; progress rows (v168/v172) | Lab uses; needed to provide the feature |
| First-party learning analytics | `window.apexTrack` → `analytics_events` (Supabase), with `apex_anon_id` cookie/localStorage, UTM/referrer/click-id attribution, `device_type`, `profile_id` | **The 9 lab events go here only** |
| Third-party analytics | GA4 (G-JFPBCF2GXE), Microsoft Clarity on marketing pages | **Not loaded on lab pages** |
| Advertising tracking | Meta Pixel, TikTok pixel on marketing pages; `apexTrack` forwards to `gtag`/`fbq` **if present** | **Not loaded on lab pages**, so nothing forwarded |

Verified: none of the three lab pages or their scripts load or call GA4, Meta, Clarity, TikTok or other ad tags
(new test in `v02-framework.test.mjs`); `portal.html` loads none either. The site has **no consent mechanism**
(no banner, no consent check in `apexTrack`, no Global Privacy Control handling); `privacy.html` discloses GA4,
Clarity, Meta and TikTok and that they may set cookies. The lab events are learning milestones for signed-in
members, first-party, deduplicated, with no per-frame events, so **no corrective action is needed in the lab
before release**. The new guard test keeps it that way: adding an ad tag to a lab page would also forward learning
events to Meta/Google and is now caught.

Separately scoped recommendation (not part of this release; not implemented): a privacy/consent review of the
marketing pages covering Meta/TikTok advertising pixels, GA4/Clarity and the `apexTrack`→`fbq` forwarding;
decide on an opt-out/consent banner and Global Privacy Control handling; then update `privacy.html`. Legal
obligations depend on where visitors are and the business's size, so the owner should confirm them with counsel.

## 10. Performance backlog

Verified: `site/apexfacivon.png` is 2,040,337 bytes (1536×1024 PNG). It was **not** site-wide: only the three
Systems Lab pages used it as their icon (the pitot page since v0.1); every other page, including the portal, uses
`/favicon.svg` (91 KB). Browsers fetch the icon on each cold load, so it was the largest download on every lab
page. Fix (narrow, brand preserved): lab pages now use `/favicon.svg` like the rest of the site. The PNG file is
left in place. Remaining site-wide item (not Systems Lab): `favicon.svg` embeds a 512×512 PNG as base64 (91 KB) —
a 32×32 PNG/ICO plus a 180×180 `apple-touch-icon` would be a few KB; recommend as a separate small PR.

## 11. Cross-repository release sequence

Recommended order (every step needs separate owner authorization; Cloudflare deploys on merge to `main`):

1. **Content Quality & Organic Growth (#360)** first, per the owner's priority. Verified compatible: simulated
   merge with Systems Lab is clean and the portal suite passes (§4).
2. **Instructor review + physical-device pass** on the Systems Lab preview (§7, §8). Can run in parallel with 1.
3. **Apply v172** (owner, usual migration path). Either order is safe (verified, not assumed from "additive"):
   production code before v172 never sends the new columns and its knowledge-check rows satisfy the new checks
   (PGlite test); v0.2 code before v172 falls back to the on-device copy and drops scenario saves. Recommended
   **before** the website merge so server-side resume works from the first visit, and so the migration can be
   verified on its own: the two new columns, the widened `attempt_type` check, the unique index.
4. **Merge website PR #362** after #360 (re-test the merge if #360 changes it; current simulation is clean).
   Production then shows: hub; pitot Explore/Learn/Check; engine lab still unlinked; Diagnose hidden.
5. **Promote content** after instructor sign-off: small follow-up PR setting `diagnose: draft → released` (and the
   engine lab `candidate → released` only after the Rev 21 comparison and engine review).
6. **APOS #12** any time: it adds one test file and one unsigned review document, changes no model, package or
   approval and implies no instructor approval. Independent of the website.

Rollback: unchanged (DEPLOYMENT_AND_ROLLBACK_PLAN.md).

## 12. Validation results (exact commits)

Website code candidate **d929626** (branch head adds documentation commits only). APOS **1792325**.
Stage 2 simulation **129e663** = d929626 + #360 head c7079c9 (local, not pushed). All browser runs: Chromium 1255,
Playwright device emulation, Windows, local server; **not physical devices, not Safari/WebKit**.

| Suite | Commit | Result |
|---|---|---|
| Lab unit tests incl. browser/APOS parity fixtures, release gating, analytics dedupe, third-party-tag guard (`node --test test/systems-lab/`) | d929626 | **67/67** |
| e2e Pitot-Static (desktop, iPhone, small Android) | d929626 | **67/67** |
| e2e Inside the Engine | d929626 | **54/54** |
| e2e v0.2: hub on 7 viewports, production-host gating, Diagnose, resume, analytics rows/events, no-WebGL, reduced motion, 200 % zoom, keyboard, tap targets, perf/heap | d929626 | **146/146** |
| Isolated migration v172 (PGlite, production order v168→v171→v172) | d929626 | **32/32** |
| Portal vitest, LF checkout (incl. readiness isolation guard `labEvidenceIsolation`) | d929626 | **1512/1512** |
| Portal vitest, LF checkout, Stage 2 simulation | 129e663 | **1539/1539** |
| Portal vitest, LF checkout, production main / original base | 39b6282 / e01a337 | 1511/1511 / 1495/1495 |
| Portal production build (`vite build`) | d929626 | Success |
| Portal lint (`oxlint`) | d929626 vs 39b6282 | Exit 0; 17 warnings, identical to main (none new) |
| APOS full regression (`unittest discover`, 2026-12-06) | 1792325 | **459/459** (520 s) |
| Site build | — | None: `site/` is static (Cloudflare Pages serves it as-is); preview deploy of 11e2db6 succeeded on both Pages projects |

Release gating verified (v0.2 e2e, production-host emulation via a non-preview hostname with a stubbed signed-in
client): only the released pitot lab is linked; the engine lab is listed as in review and not linked; Diagnose is
hidden in both labs; `#diagnose` in the URL falls back to Explore; draft JSON is never fetched by the page.
Direct-URL reachability of files is covered in §13 B5. Authentication and entitlement: labs require a signed-in
member and no purchase (unchanged since v0.1; e2e uses a stubbed session; no entitlement code touched). Analytics:
9 events, each once per key per page load, carrying `profile_id`; no per-frame events; no third-party forwarding
on lab pages. Readiness scoring: untouched; guarded by the portal test above and the PGlite "no functions/triggers"
checks.

Cold-load performance (emulated desktop, local server) after the icon fix: hub 465 ms / 351 KB (was 2254 KB);
pitot 746 ms / 2728 KB (was 4631 KB; largest now the aircraft model 1456 KB); engine 957 ms / 1117 KB (was 3020 KB).
JS heap after 4 pitot↔engine round trips: 5.1, 5.1, 5.2, 5.2 MB (no growth).

**Not tested:** physical devices; Safari/WebKit; screen readers (VoiceOver/TalkBack); real network conditions;
v172 on a real Supabase instance (only PGlite); a signed-in run against production data with v172; the TCDS and
ACS comparisons (documents unavailable).

## 13. Remaining release blockers

| # | Blocker | Blocks | Owner action |
|---|---|---|---|
| B1 | ~~Instructor review not done~~ **Closed 2026-12-06**: owner-provided approval of the whole package, recorded against exact content (INSTRUCTOR_REVIEW_PACKAGE.md §E) | — | Promotion itself still needs owner authorization (§15) |
| B2 | TCDS E-286 Rev 21 not compared | Engine lab release (gate `tcds_latest_compared`) | Supply the Rev 21 PDF |
| B3 | Physical-device pass not done | Website merge (owner's acceptance) | Run §8 |
| B4 | v172 not applied | Server-side resume and saved scenario results (not the merge itself) | Approve migration |
| B5 | Draft and candidate content is reachable by direct URL | Merge of #362 | **Resolved in code** by the release packager; needs the Cloudflare build setting (§15.2) |
| — | ACS element codes | Nothing (task-level tags only shown) | Supply FAA-S-ACS-6C when convenient |

B5 detail (superseded by §15.2): gating is navigation gating, not access control (documented in `lib/release.js` and SYSTEMS_LAB.md;
labs are free to members and every `site/` file is public). After merge, the draft files
`/systems-lab/content/*-diagnose.json` and `o360-four-stroke-components.json` would be fetchable by URL, though
no production page shows them (verified: the UI loads them only on preview hosts; `#diagnose` falls back). The
candidate engine page is **already** reachable at `/systems-lab/o360-engine` in production today (since Lab 002,
2026-12-01), labelled CANDIDATE and unlinked. Options: (a) accept, as today; (b) merge without the three draft
JSON files and add them in the promotion PR after review (recommended if drafts must not be public; one small
change at merge time); (c) host-aware blocking with a Cloudflare Pages Function (new infrastructure; not
recommended for this release).

## 14. Recommendation

**NO-GO for production today**, because the owner's acceptance items are open: B1 instructor review, B3
physical-device pass, and the B5 decision.

**GO for owner review:** the integrated branch is technically ready to merge once those close. It is mergeable,
conflict-free with production and with Stage 2, every suite passes on the exact candidate, and the migration is
correctly numbered and tested against the current production schema. B2 (Rev 21) blocks only releasing the engine
lab, and B4 (v172) blocks only server-side saving, not the merge.

## 15. Acceptance addendum (2026-12-06, Final Acceptance & Release Packaging Directive)

Nothing merged, deployed, migrated or promoted. Stops at the owner acceptance gate.

### 15.1 Exact hashes

| Item | Commit |
|---|---|
| Production `main` | 39b6282 |
| Systems Lab release candidate, code (`claude/systems-lab-v0.2`, PR #362) | **9cd2ca6** (approval record 19cf80f; later commits on the branch are docs only) |
| Pitot-Static Diagnose promotion (`claude/systems-lab-v0.2-promote-pitot-diagnose`, not merged, no PR) | a328ba1 (on 9cd2ca6) |
| Stage 2, PR #360 | **c9d9568** (current; it moved twice during this pass: c7079c9 → 8b8af09 → c9d9568) |
| Local simulated merges, never pushed | 58544eb = 9cd2ca6 + c9d9568; 79e2236 = 9cd2ca6 + 8b8af09 |
| APOS PR #12 | 1792325 (unchanged; on current APOS main 0aa6214) |

### 15.2 Draft-content packaging decision and direct-URL verification

Production today (read-only check of `apexaviationtx.com` and `apexaviation.pages.dev`):
`/systems-lab/o360-engine`, `/systems-lab/content/o360-four-stroke-lesson.json` and
`/systems-lab/packages/o360-engine/0.1.1/manifest.json` all return **200**. Served bytes equal `main`'s, so Cloudflare
serves `site/` as is.

Decision implemented (simplest option that does not rely on hidden navigation): **package the deploy artifact from
an allowlist**. `scripts/systems-lab/package-site.mjs` copies `site/` and, for production, keeps under
`site/systems-lab/` only the framework files plus the assets of labs and modes whose status in `content/labs.json`
is `released`. Every other file is copied byte for byte. Unreleased lab pages get a 302 to the hub, placed before the
404 catch-all. Previews (any other branch) get the full tree. With no branch signal it packages for production
(fail closed), and any missing asset or kept file that imports an excluded one fails the build. The approved
Pitot-Static lab is unchanged. The production hub lists Lab 002 as "In technical review", unlinked.

Production artifact today leaves out 10 files: both diagnose JSONs, the engine components and lesson JSONs, the
engine page, `o360-app.js`, `o360.css`, `lib/o360-cycle.js`, `lib/engine3d.js` and the engine package manifest.
After the pitot promotion it leaves out 9.

Verified in isolation (`test/systems-lab/e2e/package.e2e.mjs`: packaged artifact served with Cloudflare Pages
rules emulated locally; nothing deployed): **83/83** on 9cd2ca6. This covers:
- every excluded URL, plus alternate spellings (query strings, `.html`, trailing slash, directory, case, `//`, `./`,
  `%00`), returns 404 or a redirect to the hub, with no draft text in any response;
- this holds under both orderings of redirects and assets;
- kept URLs return 200 and the preview artifact serves the drafts;
- in Chrome on a preview-gated host and an iPhone-emulated production-like host: the hub links only Pitot-Static;
- the pitot page shows Explore, Learn and Check only, the lesson and the 6-question check render, and the engine URL
  lands on the hub;
- no draft requests and no console errors.

The promotion branch passes 85/85. `test/systems-lab/release-package.test.mjs` also checks:
- the exact excluded set;
- byte identity outside the lab;
- the `_redirects` diff;
- that no ≥40-character string from any excluded file appears anywhere in the artifact;
- fail-closed behaviour.

**Not yet effective.** Cloudflare must run the packager. That is a build-setting change on project `apexaviation`
(build command and output directory; DEPLOYMENT_AND_ROLLBACK_PLAN.md step 2), and is **awaiting owner approval**.
Until then, merging #362 would publish the drafts, and production keeps serving the engine page as it does today.

Exposure this does not remove, which needs owner action:
1. **The GitHub repository is public.** All draft content is readable on GitHub regardless of the site.
2. **Branch previews (`*.pages.dev`) are public by URL.** Enable Cloudflare Access for preview deployments if
   previews must be "authorized" only.
3. **Past production deployments stay reachable at their unique `<hash>.apexaviation.pages.dev` URLs**, including
   the current engine page. Delete old deployments in the dashboard if that matters.
4. **Browsers that already fetched the engine package** keep their copy, because `/systems-lab/packages/*` is
   cached as immutable. This is client cache, not a server URL.

Also fixed: the bare production alias `apexaviation.pages.dev` was treated as a preview host, so draft navigation
would have shown there. It is no longer treated as a preview.

### 15.3 Latest Stage 2 compatibility (c9d9568)

| Check | 9cd2ca6 (release candidate) | 9cd2ca6 + c9d9568 | 9cd2ca6 + 8b8af09 |
|---|---|---|---|
| Merge conflicts | — | **0** | 0 |
| Portal vitest (LF checkout) | 1512/1512 (50 files) | **1561/1561 (52 files)** | 1556/1556 |
| Portal build / oxlint | OK / exit 0, 17 warnings | OK / exit 0, 17 warnings | OK / exit 0, 17 warnings |
| Lab unit tests | 78/78 | 78/78 | 78/78 |
| e2e pitot / engine / v0.2 / package | 67/67, 54/54, 146/146, 83/83 | 67/67, 54/54, 146/146, 83/83 | same |
| v172 PGlite (production order v168 → Takeoff v169–v171 → v172) | 32/32 | 32/32 | 32/32 |

- **Project Takeoff conversion gating and duplicate-lead prevention:** after the merge, `site/script.js` and
  `portal/test/submitWaitlistForm.test.js` are byte-identical to #360. They pass inside the 1561, including:
  - no ad conversion on CRM failure (form or exit popup);
  - no ad conversion on a duplicate;
  - no second conversion on a repeated submission;
  - event ordering.
- **Lab analytics events:** the merged `site/analytics-events.js` keeps all nine lab events in the allowlist (lab
  unit test).
- **Portal navigation:** the menu entry and the portal-login destinations are covered by v0.2 e2e and lesson-content
  tests.
- **Migrations:** #360 adds no SQL; migration compatibility is unchanged.
- **Branch base:** #360 is not based on current `main`. GitHub reports both #360 and #362 mergeable and clean, and
  `main` + c9d9568 merges cleanly.

### 15.4 Migration readiness (v172)

- The SQL is unchanged. No defect was found on re-review: it is additive, existing rows satisfy the new checks, and
  it is safe before or after the web merge.
- Read-only today: production history still ends at `v171_geographic_qualification`, and the schema matches v172's
  expectations (`attempt_type` check = knowledge_check only; none of the four new columns exist).
- Preflight, verification and recovery steps are now in DEPLOYMENT_AND_ROLLBACK_PLAN.md. They include rechecking the
  next free number immediately before applying.
- Recommended: apply v172 before the website merge, and in any case before the pitot promotion, or diagnostic
  attempts are not saved.

### 15.5 Instructor review status

- The owner (Andrew Serrazina, CFI/CFII) approved the complete package on 2026-12-06.
- Recorded in INSTRUCTOR_REVIEW_PACKAGE.md §E and `instructor-approval-record.json` against the reviewed package
  (7016064) and each content file's git blob.
- Claude recorded it; it is not an independent technical review.
- A test fails if any approved instructional content changes afterwards. Release metadata is excluded, so promotion
  is not a content change.

Effects:
- **Pitot-Static Diagnose** is ready for promotion as an independent change (a328ba1). Promotion is not authorized
  by the approval alone.
- **Engine lab** stays `candidate` and out of the production artifact until TCDS E-286 current-revision
  verification, the Rev 20 / current comparison and R7 are done.
- APOS release gates are unchanged: APOS #12 changes no packages.

### 15.6 Physical-device acceptance status

**Not performed.** All browser results above are Chromium with device emulation.

The §8 checklist stands, with one change: use review mode, e.g.
`https://claude-systems-lab-v0-2.apexaviation.pages.dev/systems-lab/?review` (promotion preview:
`https://claude-systems-lab-v0-2-prom.apexaviation.pages.dev/systems-lab/?review`).

Review mode:
- works only on branch-preview hosts and is remembered for the tab;
- needs no sign-in;
- drops the Supabase client;
- shows a banner;
- writes nothing.

Verified on the real preview (desktop and iPhone emulation), 9/9:
- 0 write requests and 0 requests to Supabase while using the hub, pitot Check and Diagnose, and the engine lab;
- without `?review`, the sign-in gate still redirects.

**Disclosure:** previews use the production Supabase project. Signing in on a preview *without* review mode writes
lab views, lesson position, self-check attempts and analytics rows to production under that account.

Record Safari and physical-device results in §8 separately from these emulation results.

### 15.7 Privacy, performance, APOS

- **Favicon and analytics:** the favicon fix and the third-party-tag guard test are unchanged and passing.
- **First-party lab analytics:** still limited to the nine learning events. Review mode suppresses them on previews.
- **Consent:** they are not assumed exempt from consent obligations; the separate marketing-site privacy and consent
  review recommendation (§9) stands. No consent platform was added.
- **APOS #12** (1792325, draft):
  - adds only `tests/test_pitot_static_matrix.py` and a review document;
  - no model, package, promotion, approval or deployment dependency;
  - 459/459 at that commit.

  Ready for separate owner merge authorization. Its document still reads "not approved" as of 2026-12-05; the
  approval is recorded in this repository.

### 15.8 Remaining release blockers (register)

| # | Item | Blocks | Owner action |
|---|---|---|---|
| B1 | Instructor review | — | **Closed** (owner-provided approval, §15.5) |
| B2 | TCDS E-286 current revision not verified or compared; R7 edition | Engine lab release only | Supply the current TCDS (DRS) and FAA-H-8083-32 edition |
| B3 | Physical-device and Safari pass | Owner's acceptance of the merge | Run §8 with `?review` |
| B4 | v172 not applied | Server-side resume, saved scenario results, the pitot promotion | Approve migration (preflight §15.4) |
| B5 | Packager not wired into Cloudflare | Merging #362 without publishing drafts | Approve the build-setting change (§15.2) |
| B6 | Public repo, public previews, old deployment URLs | Nothing in this release; residual exposure | Decide on Access / deployment cleanup (§15.2) |
| — | ACS element codes | Nothing | Supply FAA-S-ACS-6C when convenient |

**Recommendation: NO-GO for production today** (B3, B4, B5 open). **GO for owner acceptance.**

Sequence:
1. #360.
2. Packager build settings together with the #362 merge.
3. v172, either before (preferred) or right after.
4. Promotion a328ba1.
5. Engine lab only after B2.
6. APOS #12 at any time.
