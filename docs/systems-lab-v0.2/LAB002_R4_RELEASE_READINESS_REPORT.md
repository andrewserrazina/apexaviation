# LAB002-R4: Release-readiness report (Systems Lab v0.2 #362 and LAB 002 polish #374)

Prepared 2026-12-11. **Nothing in this report was executed against production.** Nothing was merged, deployed, promoted or applied. Migration v172 and the Cloudflare settings are untouched.

## Update: after SEO06 merge (2026-12-11, latest)

**Owner acceptances recorded (development milestones, not instructor approvals):**
- the offline v172 result (32/32, limitations kept);
- the carburetor-designation evidence. The specification amendment stays **proposed**, pending explicit instructor approval and package 0.1.2;
- the restored fixed balance-web geometry, in principle. The distinction from pendulum dampers is preserved, and no further geometry changes were requested.

**SEO06 #376** (owner-authorised):
- marked ready and merged with a merge commit: **`c859832`**;
- Cloudflare Pages `apexaviation` production deployment succeeded;
- the production `sitemap.xml` is byte-identical to the merge commit: 60 unique URLs, only the Elgin entry removed, all other `<loc>`/`lastmod` pairs unchanged;
- `/flight-training-elgin` returns 200 with `noindex, follow`.

| Branch | Head | Main merged | Suites | Offline v172 |
|---|---|---|---|---|
| #362 `claude/systems-lab-v0.2` | `7f33b3e` (code identical to `dd3ccc3`) | `c859832` | unit 78, engine 54, v0.2 146, package 83, pitot 67: all pass | **32/32** on `7f33b3e` (and `dd3ccc3`) |
| #374 `claude/lab002-r2-polish` | see PR description (restack `87bf7ad`) | via #362 | unit 84, engine 76, v0.2 146, package 83, pitot 67: all pass | n/a (no DB change) |

GitHub CI results are in the PR descriptions.

**Separate CI item: Supabase Preview.**
- On `main` it fails with "Remote migration versions not found in local migrations directory", at `2273b59`, `08a8859` and `c859832`. It is skipped on PR branches.
- Cause: the live project has migrations applied directly that aren't in `supabase/migrations/`.
- It existed before this work and isn't caused by #362, #374 or #376. #362 adds nothing under `supabase/`, so the integration can't apply v172 (runbook §6a).

**Still open:**
- FAA DRS authentication;
- instructor approval: callouts, the carburetor amendment / package 0.1.2, and the technical review;
- physical devices;
- backup / recovery point;
- Cloudflare packaging;
- v172 production apply;
- the #362 and #374 merges;
- LAB 002 promotion.

## Update: final pre-deployment preparation (2026-12-11, later)

| Item | Result |
|---|---|
| Branches | `main` is now `12364c8` (OPS01 #375 merged, step 1 of the accepted order). #362 re-merged with it: **`58f5d43`**, no conflicts, `portal.html` keeps the phone row and the hub link. #374 restacked: see the PR head. All suites pass on both: #362 unit 78, engine 54, v0.2 146, package 83, pitot 67; #374 unit 84, engine 76, v0.2 146, package 83, pitot 67 |
| TCDS Rev 21 | Retrieved (2 byte-identical third-party copies, SHA-256 `7ff02bbc…58ae2`, 13 pages, Rev 21, April 30, 2013; -A4M listed). Comparison: **11 same, 1 different (A9 carburetor: Rev 21 Note 9 says LVC-5-5BPA, the manifest says MA-4-5)**. FAA DRS authentication not achieved. Detail: `LAB002_R4_TECHNICAL_VALIDATION_REQUIREMENTS.md` |
| Note 12 (crankshaft dampers) | The -A4M has no pendulum dampers, but IPC PC-306-A4M Fig. 6 shows integral balance webs. The R4 lobe removal was reverted to the accepted R3 geometry, now documented as fixed balance webs (`LAB002_TECHNICAL_RECONCILIATION.md`) |
| A9 carburetor | Reconciled: LVC-5-5BPA is Lycoming's designation, cross-referenced to MA-4-5 by SI 1523G. Student-facing amendment proposed, not applied |
| v172 offline test (later) | **32/32 pass** (PGlite 0.3.16, #362 `58f5d43`) |
| v172 offline test | Authorised and run: 32/32 pass (see below) |
| Live database (read-only) | Newest applied migration v171. The schema matches what v172 expects (runbook §0) |
| SEO06 | **Draft PR #376**: removes only the Elgin sitemap entry. Portal 52/52 files, 1,590/1,590 tests, lint exit 0, build succeeds. Not merged |

**Gates still pending** (none verified):
- physical devices (G4, L4);
- instructor acceptance of the callouts and the technical review (L2, L3);
- database recovery point (runbook P6);
- Cloudflare packaging (G1);
- v172 (G2);
- all merge authorisations (G3, #374, #376);
- TCDS authentication and the A9 decision (L1).

## Verdict

| Release | Decision | Why |
|---|---|---|
| **#362 Systems Lab v0.2** (hub, Pitot-Static Explore/Learn/Check; LAB 002 listed "In technical review") | **NO-GO today. GO once gates G1–G4 are met by the owner.** No engineering blocker remains. | Needs owner actions: Cloudflare packager wiring, v172 apply, merge authorisation, owner phone check |
| **#374 LAB 002 polish** (merged into #362's branch, still excluded from production) | **NO-GO for merge before #362.** After #362 it can merge safely: production packaging keeps LAB 002 out | Stacked on #362 |
| **LAB 002 promotion to RELEASED** | **NO-GO** | Gates L1–L5 open: TCDS Rev 21, instructor technical review, revised callouts plus acceptance, physical devices |

## 1. Branch reconciliation

| Branch / PR | Before | After | Conflicts |
|---|---|---|---|
| `claude/systems-lab-v0.2` (#362) | `17bf076`, 40+ commits behind main | **`bc73ebf`**: merge of main `08a8859` (#363–#373) | **None.** `site/portal.html` and `site/portal-login.html` changed on both sides and auto-merged: main changed colour tokens and an ISA row, v0.2 changed the Systems Lab nav link. Separate hunks |
| `claude/lab002-r2-polish` (#374) | `00f823c` on old v0.2 | **`7624193`**: merge of updated v0.2 | **None** |

**Main's new Systems Lab files:**
- `site/apex-advantage-systems-lab.html` (#363) lists Lab 002 as "Currently under instructor technical review before release". That stays accurate.
- It has no links into `/systems-lab/`.
- The sitemap lists only the marketing page. The lab pages carry `noindex, nofollow`.

### Coordination with OPS01 (#375, business phone number)

- I didn't touch the OPS01 branch (`claude/business-phone-rollout`, head `79aa3df`).
- The only file it shares with #362/#374 is `site/portal.html`. OPS01 adds a Phone row in the membership panel; v0.2 changes the nav link.
- A trial merge of OPS01 onto `7624193` applied cleanly (not committed). **Either PR can merge first.** If #362 lands first, OPS01's merge still auto-resolves, and the reverse is also true.
- Recommended order: OPS01 first, because it is independent and doesn't need Cloudflare build changes. Then re-run the Systems Lab suites on #362 before merging it.

## 2. Regression results (2026-12-10/11)

| Suite | #362 at `bc73ebf` | #374 at `7624193` |
|---|---|---|
| `node --test test/systems-lab/` | 78 / 78 | 84 / 84 |
| `e2e/o360.e2e.mjs` (engine lab, 3 devices plus reduced motion) | 54 / 54 | 76 / 76 |
| `e2e/v02.e2e.mjs` (hub, both labs, 6 profiles, 200 % zoom, no-WebGL) | 146 / 146 | 146 / 146 |
| `e2e/package.e2e.mjs` (production packaging) | 83 / 83 | 83 / 83 |
| `e2e/lab.e2e.mjs` (pitot-static) | 67 / 67 | 67 / 67 |

**Not run locally:**
- `portal/` vitest: no `node_modules` here, so it was taken from GitHub CI instead.

**GitHub CI on `bc73ebf`:**
- `physics-parity-and-content`: success.
- Cloudflare Pages `apexaviation` and `apexadvantage` and Workers `apexaviationgroup` preview builds: success.
- `lint-test-build`: **failure**, 51 of 52 test files passing (including v0.2's `labEvidenceIsolation.test.js`). The one failure is `cityPagesSeoConsolidation.test.js` → "lists no noindexed city page" (`flight-training-elgin` is in `sitemap.xml` but noindexed).
- **That exact failure is on `main` `08a8859` too.** The SEO work merged in #370–#372 introduced it; #362 neither causes nor touches it. Someone needs to fix it on main (SEO owner); it's out of scope here and not a v0.2 blocker.
- Root `test/*.test.mjs`: 0/2, **failing identically on `main`**. They import compiled output (`test/__v119_compiled`, `__mobile_push_token_compiled`) produced by a build step this environment doesn't run. Not related to these PRs.
- Physical devices: see section 5.

## 3. Release-only packaging (verified)

`scripts/systems-lab/package-site.mjs` was run on `7624193`, which includes #374's draft callouts.

| Channel | Result |
|---|---|
| `CF_PAGES_BRANCH=main` (production) | copied 185, **excluded 11**, plus redirects `/systems-lab/o360-engine` and `/systems-lab/o360-engine.html` → `/systems-lab/` (302) |
| Any other branch (preview) | copied 196, excluded 0 (full tree, for review) |

**The 11 files excluded in production:**
- **Pitot-static:** `content/pitot-static-diagnose.json`. It leaves the exclusion list once the owner-approved pitot Diagnose promotion merges.
- **Engine lab, 10 files:**
  - `content/o360-four-stroke-callouts.json`
  - `content/o360-four-stroke-components.json`
  - `content/o360-four-stroke-diagnose.json`
  - `content/o360-four-stroke-lesson.json`
  - `lib/engine3d.js`
  - `lib/o360-cycle.js`
  - `o360-app.js`
  - `o360-engine.html`
  - `o360.css`
  - `packages/o360-engine/0.1.1/manifest.json`

With only #362 merged, the count is 10: #374's callouts file does not exist yet.

**Limitation:** packaging protects the production domain and `apexaviation.pages.dev`, which builds from `main`. It does not protect branch previews (`*.apexaviation.pages.dev`), which are public and serve the full tree. See `docs/seo/alternate-host-indexing-2026-12-10.md` for the Cloudflare Access option. Enabling it would also gate the review previews.

## 4. Cloudflare configuration changes required (owner, dashboard)

**Only one project changes: Cloudflare Pages `apexaviation`**, which serves `site/` to apexaviationtx.com.

| Setting (Workers & Pages → `apexaviation` → Settings → Build) | Today | Required |
|---|---|---|
| Build command | (none) | `node scripts/systems-lab/package-site.mjs --src site --out dist` |
| Build output directory | `site` | `dist` |
| Root directory | repository root (assumed) | unchanged. If it's set to `site`, use `node ../scripts/systems-lab/package-site.mjs --src . --out ../dist` and output `../dist` |
| Environment | production and preview | both. The script picks the channel from `CF_PAGES_BRANCH` |

- **Timing:** apply in the same sitting as the #362 merge. Until then `main` has no script, the build fails, and Cloudflare keeps serving the last good deployment. Nothing breaks live, but nothing new deploys either. That would block OPS01 or any other main deploy, so **don't change the settings ahead of the merge**.
- **Verify:** the build log shows `systems-lab packager: channel=production copied=… excluded=10`. Then the URL checks in `DEPLOYMENT_AND_ROLLBACK_PLAN.md` "Verification after each step", row 4.
- **Rollback:** clear the build command and set the output directory back to `site`.
- **No change** to:
  - Pages project `apexadvantage` (the React portal, root `portal/`)
  - Workers project `apexaviationgroup` (`group/` only; its separate build-scope proposal is on `claude/cloudflare-build-scope`)
  - DNS, Access, Workers routes, `_headers` or `_redirects`

## 5. Physical-device acceptance (outstanding: none performed yet)

Every device result so far comes from emulation: Playwright with SwiftShader. Emulation doesn't count toward these gates.

| Area | Document | Needed for |
|---|---|---|
| Hub, Pitot-Static lab, sign-in, progress, portal Systems Lab card | `INSTRUCTOR_REVIEW_CHECKLIST.md` "Mobile reading on your own phone"; `FINAL_INTEGRATION_REVIEW.md` | **G4** (#362 release) |
| LAB 002 engine lab: 3-D model, opening state, callouts, performance, reduced motion, no-WebGL, orientation | `LAB002_R3_DEVICE_ACCEPTANCE_CHECKLIST.md` | **L4** (LAB 002 release) |

**Minimum device set:**
- a current iPhone (Safari)
- an SE-class iPhone
- a mid-range Android (Chrome)
- a tablet
- a desktop with two browsers

**Must-measure items that emulation can't give:**
- frame rate while playing the engine on the mid-range Android and the older iPhone
- device heat after 2 minutes of play
- that nothing renders while paused, checked via battery and heat
- touch orbit and pinch behaviour
- VoiceOver and TalkBack announcements

## 6. Instructor content and technical validation

- **Callouts (R4 item 1): blocked.** The owner's revised callout text hasn't been received. The draft file still holds the R3 wording with `status: "draft"`, preview-only gating and production exclusion. When the text arrives, replace it verbatim, bump the version, regenerate the digest in `LAB002_R3_CALLOUTS_ACCEPTANCE.md`, and keep draft status until approval is recorded.
- **90° start:** preserved (`EXPLORE_START_CRANK = 90`), and asserted in unit and e2e tests.
- **TCDS and technical review:** the requirements are written in `LAB002_R4_TECHNICAL_VALIDATION_REQUIREMENTS.md`:
  - Gate A: Rev 20 → Rev 21 comparison table, 12 items
  - Gate B: model behaviour, approximations, R3 geometry, draft content, R7/R4 references

## 7. GO / NO-GO gates

### #362: Systems Lab v0.2 to production

| Gate | Owner | Status |
|---|---|---|
| G0: #362 reconciled with main, all suites green | Claude | **MET** (`7f33b3e`, `main` `c859832`) |
| G1: Cloudflare `apexaviation` packager wired, same sitting as the merge (section 4) | Owner | OPEN |
| G2: v172 preflight then apply. Live read-only check 2026-12-11: newest applied migration v171, schema as expected. Offline PGlite test (P5) 32/32 on `7f33b3e`. Recovery point (P6) not verified | Owner | OPEN |
| G3: explicit owner merge authorisation for #362. GitHub CI on `bc73ebf` has no new failures: the only failure, the `flight-training-elgin` sitemap test, also fails on `main` | Owner | OPEN (CI part MET) |
| G4: owner phone check of hub and pitot lab (section 5, first row) | Owner | OPEN |
| G5: post-deploy URL verification (`DEPLOYMENT_AND_ROLLBACK_PLAN.md`) | Claude, on authorisation | after G1–G3 |

### #374: LAB 002 polish into v0.2

| Gate | Status |
|---|---|
| Reconciled with updated v0.2, all suites green | **MET** (`7624193`) |
| Draft callouts excluded from production | **MET** (verified, section 3) |
| Owner merge authorisation (merge after #362, or into v0.2 before #362) | OPEN |

### LAB 002 promotion to RELEASED

| Gate | Status |
|---|---|
| L1: TCDS E-286 Rev 21 supplied and compared (Gate A) | **Partly met. Comparison complete; authentication and A9 open.** Rev 21 retrieved (2 identical third-party copies, SHA-256 `7ff02bbc…58ae2`, 13 pages, dated April 30, 2013) and the 12-item comparison is done: 11 same, **A9 carburetor differs** (Rev 21 lists LVC-5-5BPA for the -A4M; the manifest says MA-4-5). **OPEN:** official FAA DRS authentication, and the reviewer's decision on A9 |
| L2: instructor technical review signed (Gate B) | OPEN. Includes the R4 crank-cheek correction (Note 12: no dampers on the -A4M) |
| L3: owner's revised callouts incorporated and acceptance recorded | Incorporated: 0.2.0, commit `8f66e4c`. Acceptance OPEN |
| L4: physical-device checklist passed | OPEN |
| L5: owner promotion authorisation; then status `candidate → released`, packager allowlist, new package version | OPEN |

## 8. Owner decisions requested

1. Send the revised "Why it matters" callout text (R4 item 1).
2. Supply the TCDS E-286 Rev 21 PDF.
3. Choose the merge order: recommended OPS01 #375 → #362 with the Cloudflare packager wiring and v172 → #374.
4. Do the physical-device passes, or nominate a tester.
