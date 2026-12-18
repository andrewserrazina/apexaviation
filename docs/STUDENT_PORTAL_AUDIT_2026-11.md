# Student portal audit (Part A) — 2026-11-30

Scope: the member portal in `site/` (`portal.html`, `portal-stable.js`, ~11,100 lines), not the `portal/` staff app.
Method: code reading. **Not tested signed in as a student** (no test member account was used), so every finding
below is evidence from code; items marked *verify* need a signed-in pass before work starts.

## 1. What already works

| Area | Evidence |
|---|---|
| Progress is server-side and per member, so it survives devices and sessions | `loadProgress()` `portal-stable.js:2710` reads `portal_question_progress`, `portal_scenario_progress`, `portal_lesson_progress`, `portal_study_activity`, `portal_achievements` and more |
| Review queue | `renderReviewQueueWidget()` `:2683` |
| Evidence-based readiness | `computeReadiness()` `:3602`, `snapshotWeakestCategory()` (Sprint 3 Part F, below `:8946`) |
| Missions and achievements | `renderMissions()` `:4918`, `renderAchievements()` `:4875` |
| Scenarios with a link to their ACS lesson | `renderScenarios()` `:3331` builds `lesson-<category>` |
| Mock Oral and Private Instruction booking | `data-section="mock-oral"`, `"private-instruction"` in `portal.html` |
| Analytics | `window.apexTrack` (`analytics-events.js:720`), dedupe keys per funnel in localStorage |

## 2. Findings, ranked

| # | Finding | Evidence | Fix | Effort | Impact |
|---|---|---|---|---|---|
| A1 | **Two definitions of "weakest area".** The Weak Areas widget ranks by % of questions *ticked as studied*; the Training Plan and Readiness rank by answer evidence. The same student can be told two different weak areas on one dashboard. | `renderWeakAreas()` `:3990` uses `categoryPct()` (coverage); `weakestCategory()` `:8946` is coverage, `snapshotWeakestCategory()` is evidence | Make the widget use the readiness snapshot when present, coverage as fallback, and label which one is shown | S (½ day) | High: trust in readiness, which drives Mock Oral purchase |
| A2 | **Weak areas never route to a lesson or scenario.** Clicking a weak area goes to the question category only. | `renderWeakAreas()` row click → `goToCategory()` | Add a "study this" strip per weak area: ACS lesson, matching scenarios, then questions (all keyed by the same category) | M (1–2 days) | High: closes the weak area → lesson → practice loop |
| A3 | **Scenario "Reviewed" is self-declared.** Completion is a checkbox, so it feeds coverage without evidence. | "Mark as reviewed" checkbox `data-studied` in `renderScenarios()` (~`:3367`), independent of "Reveal model answer"; counted at `:3442` | Count a scenario as reviewed only after the model answer is revealed, or ask one check question; keep the checkbox as "I'm done" | M | Medium: makes coverage meaningful |
| A4 | **Navigation is long and flat.** About 20 sidebar sections; most members see only "ACS Lessons" under Learn; the mobile menu is a single hamburger list. | `data-section` list in `portal.html` | Group into Learn / Practice / Book / Account and surface "Continue where you left off" at the top. No redesign | M | Medium: discovery of paid features |
| A5 | **Systems Lab is not reachable from the portal on `main`.** The menu link exists only on the unmerged pitot branch. | `portal.html:99-105` on `claude/systems-lab-pitot-static` only | Lands with PR #349; add the engine lab under the same entry when approved | S | Medium |
| A6 | **Lab results are not saved.** The quiz fires an analytics event only. | `o360-app.js` `createQuiz(... onResult: apexTrack)` | Write `portal_lesson_progress` (`lesson_id = 'lab-o360-four-stroke'`) with the existing `upsertRow` pattern (`:2548`, `:2895`) and map the lab to its ACS area. *verify* RLS and any `lesson_id` constraint | S–M | Medium: lab work counts toward progress |
| A7 | **Systems Lab access is sign-in only, not entitlement.** Any signed-in member can open the page. | `docs/SYSTEMS_LAB.md` ("access is not access control") | Decide whether labs are free-with-account or paid; if paid, serve the package server-side | Decision | Commercial |
| A8 | **Portal load fires 21 queries at once.** Slow on mobile networks; any failure degrades the dashboard. | `loadProgress()` `:2710–2732` | Load dashboard-critical data first, the rest when its section opens | M | Medium: mobile speed |

## 3. Recommended order

1. A1 (half a day, removes a visible contradiction).
2. A6 + A5 together with the Systems Lab merge.
3. A2, then A3.
4. A4 and A8 as a separate, measured change (before/after timings).

No portal redesign is proposed.
