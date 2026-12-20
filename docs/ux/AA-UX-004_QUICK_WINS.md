# AA-UX-004: Phase 1 learning-UX quick wins

Issue #411, from the AA-UX-001 roadmap (#399, PR #400). Everything here is behind
`ux_quick_wins_v1`, which ships **off** on web and native. With the flag off, the portal and
the app behave as they do in production today; §3.2 shows the flag-off dashboard is identical
to `main`.

Owner direction on PR #412 (2026-12-20) is applied in this revision: the five product decisions
are in §6; QA evidence is in §3.

## 1. The flag

| Client | Off (shipped) | On |
|---|---|---|
| Web portal and Systems Lab hub | `SHIPPED_DEFAULT = false` in `site/ux-quick-wins.js` | **QA preview, preview hosts only:** add `?ux_quick_wins_v1=1` on a Cloudflare Pages preview deployment (`*.apexadvantage.pages.dev`, e.g. the branch preview) or on `localhost`. Kept in `sessionStorage` for that tab; `=0` or closing the tab clears it. On every other host, including `apexaviationtx.com` and the production alias `apexadvantage.pages.dev`, the parameter and any stored choice are ignored. **Production switch:** set `SHIPPED_DEFAULT = true`. |
| Native (Expo) | `EXPO_PUBLIC_UX_QUICK_WINS_V1` unset in every `eas.json` profile | Set `EXPO_PUBLIC_UX_QUICK_WINS_V1=on` for one build profile (for example, a TestFlight build). Inlined at build time. |

The host check is not authorization and grants nothing: the flag changes presentation only.
Entitlements, prices, checkout and readiness scoring are never read or written by
`ux-quick-wins.js`, and the paid sections stay gated server-side and by `GATED_SECTIONS`
whatever the flag says. If `ux-quick-wins.js` fails to load, `portal-stable.js` treats the flag
as off.

## 2. What changes with the flag on

| Item | Finding | Change |
|---|---|---|
| Free Training Plan | F5 | Tasks are only things a free account can start: today's oral exam question, the 7-Day Checkride Challenge (current day), the listed Systems Lab, Free Resources. The upgrade moves to one separate card after the plan: eyebrow **Optional upgrade**, headline **Unlock Checkride Prep**, text "You don't need it to finish today's plan: everything above is free. Checkride Prep adds the DPE Question Bank, Scenarios, AI Oral Practice and Readiness tracking." and a "See what's included" button that opens the existing unlock modal. The list is limited to what `checkride_prep_unlocked` opens; Study Packs and Private Instruction are sold separately and are not mentioned. |
| Private Instruction | Owner decision 3 | Not in the upgrade card or the free plan. It stays discoverable as its own service: the **Private Instruction** sidebar item, the Home "Book Now" card, and `#private-instruction` (all unchanged). |
| Weak area | F3 | Training Plan focus = first row of Home's Weak Areas widget (same `rankWeakAreas()` call). Labels say what it's based on: "least evidence of readiness so far" (answers, readiness snapshot) or "% of questions studied" (coverage fallback). When every assessed area has strong evidence, the plan says "Strong evidence in every assessed ACS area" instead of naming a coverage "weak" area that Home says is fine (a real contradiction today). The question bank's "Suggested for you" strip and Your Week use the same rule. |
| Accessibility (web) | F17 | Nav gets `aria-label="Portal sections"`, decorative icons `aria-hidden`, locked items a screen-reader note "(locked: part of Checkride Prep)", the current item `aria-current="page"`. A nav click moves focus to the new section's heading (not when the unlock modal opens). Training Plan rows and the three plan panels are keyboard-operable (Enter/Space) with a visible focus ring. The checkride date field gets an accessible name ("Expected checkride date") and a keyboard focus ring (its inline style removed the outline); the QA axe scan found it. |
| Systems Lab return | F14 | Hub page (`/systems-lab/`) shows "Back to Learn" next to the existing "Back to portal". It goes to `/portal.html#learn`, a new alias: ACS Lessons for paid members, Home for free members (Learn's paid sections would otherwise open the paywall). Flag off, `#learn` is an unknown hash, which already falls back to Home. The released lab pages pinned by the SL-001 release gate (`pitot-static.html`, `o360-engine.html`) are not changed. |
| Names | F7, owner decision 4 | Web sidebar and each section's product-name heading use the approved names: **DPE Question Bank**, **Scenarios**, **AI Oral Practice**, **Readiness**, **Study Packs**. Text only: section ids, hash URLs, `?dest=` values, DB enums and analytics event names are unchanged. Native labels are not changed in this PR (§5). |
| Native Continue Studying | F10 | Paid members' card opens, in order: an unfinished practice session, an unfinished AI oral session, today's drill (if not completed), otherwise the Practice hub (naming the top weak area). It never opens the Training Report, which stays on Profile ("Open Training Report", tested in both flag states). Targets are existing Expo routes, so deep links are unchanged. Free Home is unchanged. |

Not changed: prices, checkout, Apple IAP, entitlements, RLS, readiness scoring, ACS evidence,
account deletion, analytics events and the engagement kill switches, routes and `?dest=` values,
the obsolete `mobile/` folder, SL-001 files.

## 3. QA evidence

### 3.1 Environment and accounts

| | |
|---|---|
| Date | 2026-12-19 / 20 |
| Code | branch `claude/aa-ux-004-quick-wins` (this PR) and `origin/main` 36f620e for the flag-off parity run |
| Browser | Chromium 1255 (Playwright 1.66.1 driver), desktop 1280×900, 375×812 @2x, 640×450 @2x (= 1280 px at 200 % zoom) |
| Accessibility engine | axe-core 4.14.1, tags `wcag2a wcag2aa wcag21a wcag21aa wcag22aa` |
| Session | **Fixture session, not a real sign-in.** The page files are served locally; `portal-supabase.js` is replaced by a fixture client (`aa-ux-004-qa/harness/fake-supabase.js`) holding two synthetic accounts, "QA Free Fixture" (free, pre-solo) and "QA Paid Fixture" (Checkride Prep unlocked, readiness snapshot with evidence / none / all-strong). Writes are recorded, never sent. Every other request (Google Tag Manager, Meta, Clarity, Supabase) was aborted; only Google Fonts loaded. No production account, data or service was used. |
| Re-run | `node docs/ux/aa-ux-004-qa/harness/qa.js <site dir> <main site dir> <screenshot dir> <out.json>` (needs `playwright-core` and `axe-core`; not part of CI). Raw output: `aa-ux-004-qa/results.json`. |

### 3.2 Results

| Check | Flag off | Flag on | Result |
|---|---|---|---|
| Flag-off parity with `main` (free and paid fixtures) | Dashboard text, plan rows and sidebar labels identical to `main` | — | Pass |
| Free plan | 3 rows; "Unlock the Checkride Prep System" and "Explore 1-on-1 Private Instruction" are tasks ([off](aa-ux-004-qa/plan-free-none-off.png)) | 4 free rows, upgrade card separate ([on](aa-ux-004-qa/plan-free-none-on.png), [card](aa-ux-004-qa/upgrade-card-free-none-on.png)) | Pass |
| Free plan rows by keyboard (Enter on each) | — | Question → Home, Challenge → Home, Lab → `/systems-lab/pitot-static`, Free Resources → Free Resources; **no row opened the unlock modal** | Pass |
| Upgrade card button | — | Opens the existing unlock modal (only path to it from the plan) | Pass |
| Paid, evidence snapshot | "Review Performance (40% complete)" ([off](aa-ux-004-qa/plan-paid-evidence-off.png)) | "Practice Performance (least evidence of readiness so far)", focus "Based on your answers · Performance" = Weak Areas first row ([on](aa-ux-004-qa/plan-paid-evidence-on.png)) | Pass |
| Paid, no snapshot (coverage fallback) | "Review Weather (20% complete)" ([off](aa-ux-004-qa/plan-paid-none-off.png)) | "Review Weather (20% of questions studied)", focus "Based on questions marked studied" ([on](aa-ux-004-qa/plan-paid-none-on.png)) | Pass |
| Paid, all areas strong | Plan names Weather as focus while Weak Areas says every area is strong ([off](aa-ux-004-qa/plan-paid-allstrong-off.png), production bug) | "Strong evidence in every assessed ACS area", focus "Strong in every assessed area" ([on](aa-ux-004-qa/plan-paid-allstrong-on.png)) | Pass. QA found and fixed a stale "Based on questions marked studied" label in this state. |
| Hash links, free (`#learn #free-resources #scenarios #checkride-prep #progress #study-packs #private-instruction`, unknown) | Home, Free Resources, unlock modal ×3, Study Packs, Private Instruction, Home | identical | Pass |
| Hash links, paid (same list) | Home for `#learn`; every other hash opens its section | `#learn` → ACS Lessons; all others identical | Pass (only `#learn` differs, by design) |
| Systems Lab hub | "Back to Learn" hidden; "Back to portal" present | Both visible ([hub](aa-ux-004-qa/lab-hub-on.png)); Back to Learn → free: Home, paid: ACS Lessons, no modal, flag kept in the tab | Pass |
| Host gate (same files under each hostname, `?ux_quick_wins_v1=1`) | — | `apexaviationtx.com`: flag stays off; branch preview host and `localhost`: on | Pass |
| Keyboard: nav activation | Focus stays on the nav button | Focus moves to the section `<h1>` | Pass |
| Keyboard: Tab order reaches plan rows and panels | 0 stops (rows are not focusable today) | 14 stops, solid gold focus outline | Pass |
| 375 px | — | No horizontal overflow, free and paid ([free](aa-ux-004-qa/375-free-on.png), [paid](aa-ux-004-qa/375-paid-on.png)) | Pass |
| 200 % zoom | — | No horizontal overflow, free and paid ([free](aa-ux-004-qa/zoom200-free-on.png), [paid](aa-ux-004-qa/zoom200-paid-on.png)) | Pass |
| axe, portal Home | free 8 `color-contrast` + 1 `label`; paid 11–13 `color-contrast` + 1 `label` | Same `color-contrast` counts; `label` fixed | No new violations. Remaining contrast findings are pre-existing (§3.4). |
| axe, Systems Lab hub | 0 | 0 | Pass |
| Page errors | Only aborted tracker loads (`net::ERR_FAILED`) | same | Pass |
| Writes attempted (recorded, not sent) | free: `portal_referral_codes` upsert, `analytics_events` insert; paid: referral upsert | identical | No new writes from the flag |

### 3.3 Automated suites

| Suite | Result |
|---|---|
| Portal vitest (`portal/`) | 2110 / 2110 (34 in `uxQuickWins.test.js`) |
| Portal oxlint | exit 0, no errors (warnings pre-existing) |
| Portal vite build | passes |
| Native jest (`mobile-expo/`) | 867 / 867 in 81 suites, including `ProfileTrainingReport.test.tsx` (Training Report reachable from Profile, both flag states) |
| Native `tsc --noEmit` | clean |
| Native eslint, changed files | 0 errors, 0 warnings |
| Systems Lab `node --test test/systems-lab/` | 117 / 117 |
| SL-001 release gate `mobile-expo/systems-lab/release.test.mjs` | 3 / 3 |

`lab:verify` fails on Windows only (path separator in `mobile-expo/systems-lab/release.mjs`,
unchanged by this PR); CI runs it on Linux.

### 3.4 Not done, and why

These require things this environment does not have. Release readiness is **not** claimed
until they are done.

| Required check | Status | What is needed |
|---|---|---|
| Signed-in free and paid portal sessions on the branch preview, flag off and on | **Blocked.** No QA accounts are designated (AA-UX-003 Q2: none known) and accounts are not guessed or created without approval. §3.2 used a fixture session instead. | Owner signs in to `https://claude-aa-ux-004-quick-wins.apexadvantage.pages.dev/portal.html?ux_quick_wins_v1=1` with one free and one paid test account and repeats §3.2 rows 2–12, or designates test accounts for QA. |
| Native paid member on device: practice › oral › drill › Practice fallback, Training Report, both flag states | **Blocked.** Windows host: no iOS simulator or device; a TestFlight build needs separate approval. Covered by jest (`continueStudying`, `Home`, `useActiveResumePointers`, `ProfileTrainingReport`). | A TestFlight build with `EXPO_PUBLIC_UX_QUICK_WINS_V1=on` and one without, after web QA (owner decision 5). |
| VoiceOver | **Not run** (no macOS / iOS). jsdom and axe confirm the nav names, locked notes and `aria-current` are in the accessibility tree. | Owner pass: VoiceOver on Safari (sidebar, plan rows, upgrade card) and on the app Home. |
| Text-only scaling (iOS Larger Text, browser minimum font size) | Browser page zoom at 200 % passed; text-only scaling not run. | Owner pass on device. |
| Pre-existing contrast | The sidebar group labels (`.portal-nav__section-label`) and some dashboard captions fail WCAG AA contrast with the flag off and on. Not changed here: the fix is a colour change, which AGENTS.md reserves for the owner. | Owner decision on a lighter label colour (separate PR). |

## 4. Rollback

- Web: set `SHIPPED_DEFAULT` back to `false` (or never change it); previews only exist on
  preview hosts and end when the tab closes. Code revert: revert the PR. No data, schema or
  settings are involved.
- Native: remove `EXPO_PUBLIC_UX_QUICK_WINS_V1` from the build profile and rebuild; or revert.

## 5. Names (F7)

Approved by the owner (PR #412): **DPE Question Bank**, **Scenarios**, **AI Oral Practice**,
**Readiness**, **Study Packs**.

| Concept | Web, flag off (today) | Web, flag on (this PR) | Native (unchanged here) |
|---|---|---|---|
| Question bank | DPE Question Bank (nav); "DPE Questions Library" (section eyebrow) | DPE Question Bank (both) | "DPE Question Library" (Practice screens, paywall) |
| Scenarios | Scenario Center (nav); "Scenario Training Center" (eyebrow) | Scenarios (both) | Scenario Training Center (paywall copy) |
| AI oral | AI Oral Exam Practice (nav); "AI DPE Practice" (section heading) | AI Oral Practice (both) | AI Oral Practice; "Oral" tab |
| Readiness | Readiness & Analytics (nav and eyebrow) | Readiness (both) | ACS Explorer, Training Report |
| Study Packs | Study Packs | Study Packs | Library Study Packs |

Applied conservatively: web sidebar and section headings only, behind the flag. Route ids,
`?dest=` values, DB enums, deep links and analytics event names are unchanged. Not changed and
proposed for a separate PR: native screen titles and the native `CheckridePrepPaywall` copy
(paywall copy sits next to the Apple IAP flow, so it gets its own review), the web unlock-modal
intro ("AI Oral Exam Practice"), and marketing pages.

## 6. Owner decisions (PR #412, 2026-12-20) and how they are applied

| # | Decision | Applied |
|---|---|---|
| 1 | Keep `?ux_quick_wins_v1=1` for controlled preview testing only; before production activation remove it or gate it; never treat a query parameter as authorization; keep a safe internal QA path. | Gated now: the parameter works only on Cloudflare preview deployments and localhost and is ignored on production hosts (tested, §3.2). It never grants access. The QA path is the branch preview URL. Before activation, the owner can also remove the override entirely (delete the `isPreviewHost` branch in `resolveFlag`); nothing else depends on it. |
| 2 | Upgrade card headline "Unlock Checkride Prep"; say it is optional and not required to complete today's free plan; accurate entitlement copy. | Done (§2). Copy lists only sections `checkride_prep_unlocked` opens. |
| 3 | Remove Private Instruction from the software-upgrade card; keep it discoverable as a separately bookable service. | Done. The sidebar item, Home "Book Now" card and `#private-instruction` are unchanged; the sidebar item and the hash are covered by tests and §3.2. |
| 4 | Approved names; no renames of route ids, DB enums, deep links or analytics events; apply conservatively or propose broader changes separately. | Web labels behind the flag (§5); broader native and paywall copy proposed separately. |
| 5 | Web first after QA, then native TestFlight validation and separate mobile release approval. | Activation order: (1) owner completes §3.4 web checks on the preview; (2) separate approval to set `SHIPPED_DEFAULT = true` and deploy web; (3) TestFlight build with `EXPO_PUBLIC_UX_QUICK_WINS_V1=on`, device QA; (4) separate mobile release approval. |
