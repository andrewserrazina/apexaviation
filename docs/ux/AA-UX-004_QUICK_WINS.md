# AA-UX-004: Phase 1 learning-UX quick wins

Issue #411, from the AA-UX-001 roadmap (#399, PR #400). Everything here is behind
`ux_quick_wins_v1`, which ships **off** on web and native. With the flag off, the portal and
the app behave as they do in production today.

## 1. The flag

| Client | Off (shipped) | On |
|---|---|---|
| Web portal and Systems Lab hub | `SHIPPED_DEFAULT = false` in `site/ux-quick-wins.js` | Per-tab owner preview: open any portal page with `?ux_quick_wins_v1=1` (kept in `sessionStorage` for that tab; `=0` or closing the tab clears it). Production switch: set `SHIPPED_DEFAULT = true`. |
| Native (Expo) | `EXPO_PUBLIC_UX_QUICK_WINS_V1` unset in every `eas.json` profile | Set `EXPO_PUBLIC_UX_QUICK_WINS_V1=on` for one build profile (for example, a TestFlight build). Inlined at build time. |

If `ux-quick-wins.js` fails to load, `portal-stable.js` treats the flag as off.

## 2. What changes with the flag on

| Item | Finding | Change |
|---|---|---|
| Free Training Plan | F5 | Tasks are only things a free account can start: today's oral exam question, the 7-Day Checkride Challenge (current day), the listed Systems Lab, Free Resources. "Unlock the Checkride Prep System" moves to a separate **Optional upgrade** card after the plan. Early-stage members (just starting, pre-solo) also see Private Instruction as a link inside that card, not as a task. |
| Weak area | F3 | Training Plan focus = first row of Home's Weak Areas widget (same `rankWeakAreas()` call). Labels say what it's based on: "least evidence of readiness so far" (answers, readiness snapshot) or "% of questions studied" (coverage fallback). When every assessed area has strong evidence, the plan no longer names a coverage "weak" area that Home says is fine (a real contradiction today). The question bank's "Suggested for you" strip and Your Week use the same rule. |
| Accessibility (web) | F17 | Nav gets `aria-label="Portal sections"`, decorative icons `aria-hidden`, locked items a screen-reader note "(locked: part of Checkride Prep)", the current item `aria-current="page"`. A nav click moves focus to the new section's heading (not when the unlock modal opens). Training Plan rows and the three plan panels are keyboard-operable (Enter/Space) with a visible focus ring. |
| Systems Lab return | F14 | Hub page (`/systems-lab/`) shows "Back to Learn" next to the existing "Back to portal". It goes to `/portal.html#learn`, a new alias: ACS Lessons for paid members, Home for free members (Learn's paid sections would otherwise open the paywall). Flag off, `#learn` is an unknown hash, which already falls back to Home. The released lab pages pinned by the SL-001 release gate (`pitot-static.html`, `o360-engine.html`) are not changed. |
| Native Continue Studying | F10 | Paid members' card opens, in order: an unfinished practice session, an unfinished AI oral session, today's drill (if not completed), otherwise the Practice hub (naming the top weak area). It never opens the Training Report, which stays on Profile ("Open Training Report"). Targets are existing Expo routes, so deep links are unchanged. Free Home is unchanged. |
| Terminology | F7 | No label changes. Glossary and owner decisions in §5. |

Not changed: prices, checkout, Apple IAP, entitlements, RLS, readiness scoring, ACS evidence,
account deletion, analytics events and the engagement kill switches, routes and `?dest=` values,
the obsolete `mobile/` folder, SL-001 files.

## 3. Testing matrix

| Area | Flag off | Flag on | How |
|---|---|---|---|
| Free plan, standard member | Same 3 tasks as today, 2 open the paywall | 4 free tasks, 0 paywalls; upgrade card separate | `portal/test/uxQuickWins.test.js` runs the real `computeTrainingPlan()` |
| Free plan, early-stage member | Same Private Instruction task | Private Instruction only inside the card | same |
| Free plan progress | — | Challenge day, finished challenge, passed lab | same |
| Paid plan labels | "Review X (N% complete)" as today | Evidence or coverage label | same |
| Weak area: snapshot | — | Plan focus = Home widget first row | same |
| Weak area: no snapshot | — | Coverage fallback, labelled | same |
| Weak area: all strong | Names a coverage area (bug, pinned) | No weak area, matches Home | same |
| Nav a11y | Static markup untouched | Label, hidden icons, locked notes (9), `aria-current`, idempotent | jsdom on real `portal.html` |
| Heading focus, keyboard rows | — | Focus moves; Enter/Space activate once | jsdom |
| Systems Lab link | Hidden; Back to portal kept | Visible, `/portal.html#learn` | jsdom on real hub HTML |
| Native flag | Off unless `=on`; no profile sets it | — | `test/uxFlags.test.ts` |
| Native Continue Studying | Same "View My Recommendation" card; storage not read | Resume practice › oral › drill › Practice hub; never Training Report | `test/continueStudying.test.ts`, `test/Home.test.tsx`, `test/useActiveResumePointers.test.tsx` |
| Existing suites | `lockedWidgetGroupUnlock`, `weakAreasEvidenceRanking`, `gatedSectionFallback`, `labEvidenceIsolation`, `HomeFocusRefresh`, `entitlementGating` unchanged and green | | |

Local results: portal vitest 2102/2102, oxlint 0 errors, vite build passes; mobile jest
865/865, `tsc --noEmit` clean, eslint 0 errors in changed files; Systems Lab node tests 45/45
for the three suites touching the hub. `lab:verify` fails on Windows only (path separator in
`mobile-expo/systems-lab/release.mjs`, unchanged); CI runs it on Linux.

### Manual QA (not automated)

No signed-in browser or device session was available, so these need an owner pass on the
branch's Cloudflare preview (`?ux_quick_wins_v1=1`) and a TestFlight build with the env var:

1. Free account: every Training Plan row opens a free activity; the upgrade card's button opens
   the unlock modal; Today at Apex's primary button is a free task.
2. Paid account with readiness data: plan "Primary Focus" equals the first Weak Areas row.
3. Keyboard only: Tab through the sidebar and plan; Enter opens items; focus lands on the section
   heading; a locked item opens the modal and focus stays in it.
4. Screen reader (VoiceOver): locked items read "locked: part of Checkride Prep".
5. 375 px width and 200 % browser zoom / text size: plan, upgrade card and sidebar wrap without
   clipping. Native: iOS Larger Text at the largest setting on Home.
6. Systems Lab hub → Back to Learn: paid lands on ACS Lessons, free on Home.
7. Native paid: start a practice session, leave it, return Home → Continue Studying resumes it.

## 4. Rollback

- Web: set `SHIPPED_DEFAULT` back to `false` (or never change it); previews end when the tab
  closes. Code revert: revert the PR. No data, schema or settings are involved.
- Native: remove `EXPO_PUBLIC_UX_QUICK_WINS_V1` from the build profile and rebuild; or revert.

## 5. Terminology glossary (F7): proposal, no labels changed

| Concept | Web today | Native today | Proposed (both) | Owner decision? |
|---|---|---|---|---|
| Question bank | DPE Question Bank | DPE Question Library (screen), Practice tab | DPE Question Bank | Yes: Bank vs Library |
| Scenarios | Scenario Center | Scenario Training Center | Scenarios (section), Scenario Training (activity) | Yes |
| AI oral | AI Oral Exam Practice / AI DPE Practice | Oral (tab), Oral Exam Prep (screen) | AI Oral Practice (tab may stay "Oral") | Yes |
| Readiness | Readiness & Analytics | ACS Explorer, Training Report | Readiness (area); ACS Explorer and Training Report as views inside it | Yes |
| ACS lessons | ACS Lessons (section `checkride-prep`) | ACS (tab) | ACS Lessons | No (labels only) |
| Systems Lab | Systems Lab | Systems Lab (in Library) | Systems Lab | No |

Route names (`#dpe-library`, `#scenarios`, `/(app)/oral`, …) stay as they are in every case.

## 6. Owner decisions

1. Keep the `?ux_quick_wins_v1=1` per-tab preview, or remove it before activation.
2. Copy of the Optional upgrade card ("Unlock the Checkride Prep System" / "See what's included").
3. Private Instruction for early-stage members: inside the optional card (this PR) vs dropped.
4. Glossary names in §5.
5. When to turn the flag on: web first, then a TestFlight build.
