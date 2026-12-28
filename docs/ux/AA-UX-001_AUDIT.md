# AA-UX-001: Apex Advantage unified learning experience, current-state audit

Issue: #399 · Date: 2026-12-18 · Status: **draft for owner review** · Base: `main` @ `1948ce8`

This is a discovery document. It changes no code, data, pricing, entitlements or released Systems Lab
behaviour. It is kept separate from SL-001 (#397 / draft PR #398).

Companion documents:

| Doc | Contents |
|---|---|
| `AA-UX-001_AUDIT.md` (this file) | Method, inventory, journeys, friction log, data/access/ACS, analytics assessment, decision memo |
| `AA-UX-001_IA_AND_WIREFRAMES.md` | Proposed IA, desktop/mobile wireframes, next-action rules, lessons → lab → practice → progress integration |
| `AA-UX-001_MEASUREMENT_PLAN.md` | Event names, funnels, baselines to pull, privacy rules, experiment design |
| `AA-UX-001_ROADMAP.md` | Phased roadmap with estimates, dependencies, risks, rollback and acceptance criteria |

## 0. Method and limits

- **Code reading only**, on `main`. Line numbers refer to `1948ce8`.
- **Not exercised signed in.** No student, free or paid test account was used, and no device build was run.
  Anything that depends on runtime behaviour is marked *verify*.
- **No production data was queried.** The issue allows first-party engagement data "where permitted"; no
  permission or read-only analytics credential was given for this task, so every baseline in the
  measurement plan is a query to run, not a number. **No statement in these documents describes how
  students actually behave.** Feature availability is never treated as usage.
- Labels used throughout: **[E]** evidence in code or schema (with a file reference); **[H]** hypothesis that
  needs data or a user test; **[D]** decision for the owner.
- Scope: the student-facing web portal and `mobile-expo/`. The obsolete top-level `mobile/` was not opened.
  The React `portal/` app is the staff/CRM app and is only covered where it touches students.

## 1. Which code is "the Apex Advantage web portal"

| Surface | Code | Who uses it |
|---|---|---|
| Student web portal | `site/portal.html` (2,146 lines) + `site/portal-stable.js` (11,205 lines) + `site/portal.css` | Apex Advantage members [E] |
| Systems Lab (web) | `site/systems-lab/` (`index.html` hub, `pitot-static.html`, `o360-engine.html`) | Every signed-in member, standalone pages [E] `docs/SYSTEMS_LAB.md` |
| Public acquisition pages | `site/*.html` (readiness assessment, DPE questions, checkride prep, pricing, SEO pages) | Visitors |
| Login / signup | `site/portal-login.html`, `portal-reset-password.html`, `portal-signup-success.html`, `mobile-auth-redirect.html` | Everyone |
| Staff app | `portal/` (Vite + React Router, `portal/src/App.jsx`) | Admin, instructors, office, flight students. `PortalSelector.jsx` sends Apex Advantage students back to the student portal [E] |
| Native app | `mobile-expo/` (Expo Router, `app/`) | Members on iOS/Android |
| Shared server | `portal/supabase/functions/*` (edge functions), `portal/supabase-portal-schema-v*.sql` (migrations up to v186) | Both clients |
| Shared DTO | `shared/mobile-dto/` | Mobile contract |

## 2. Current-state inventory

### 2.1 Web student portal navigation (`site/portal.html:76-215`)

The portal is a single page; sections are `<section id="section-*">` toggled by `showSection()`
(`portal-stable.js:414`) and addressed by URL hash (`#dpe-library`). Hash URLs are bookmarkable and are used
by `portal-login.html?dest=` (`portal-login.html:548`).

| Group (sidebar label) | Item | `data-section` / href | Gate | Notes |
|---|---|---|---|---|
| — | Home | `dashboard` | signed in | |
| Learn | Ground School | `ground-school` | hidden unless existing history [E] `:90` | Product discontinued; legacy access only |
| Learn | ACS Lessons | `checkride-prep` | **Checkride Prep** | Same section id as the product name |
| Learn | Systems Lab (NEW) | `/systems-lab/` (link, leaves the SPA) | server-authoritative All-Access entitlement | Premium feature; free accounts retain saved records but not interactive access |
| Learn | Module Workbook | `guided-notes` | per-module access, hidden otherwise | |
| Practice | Ask Andrew (TEST) | `ask-andrew` | admin only | Preview |
| Practice | DPE Question Bank | `dpe-library` | Checkride Prep | |
| Practice | AI Oral Exam Practice | `ai-dpe-practice` | Checkride Prep | |
| Practice | Scenario Center | `scenarios` | Checkride Prep | |
| Practice | Checkride Binder Builder | `checkride-binder` | Checkride Prep | A planning tool, not practice |
| Practice | Book a Mock Oral | `mock-oral` | signed in (paid booking) | A purchase, not practice |
| Practice | Private Instruction | `private-instruction` | signed in (paid booking) | A purchase, not practice |
| Practice | Study Packs | `study-packs` | per-pack entitlement | Reading material, not practice |
| Progress | Readiness & Analytics | `progress` | Checkride Prep | |
| Progress | Missions | `missions` | Checkride Prep | |
| Progress | Pilot Journey | `pilot-journey` | Checkride Prep | |
| Resources | Free Resources | `free-resources` | signed in | Hosts `dpe-questions`, `radio-calls`, `spin-awareness`, `weight-balance` sub-sections |
| Resources | Download Vault | `vault` | Checkride Prep | |
| Community | Success Wall | `success-wall` | signed in | |
| Account | Account Management | `account` | signed in | Also holds Achievements, Refer a Friend, Billing, Training Report, Delete Account (`:1872-2040`) |
| Account | Admin Analytics | `admin` | admin | |

**Count:** 7 group labels, up to 21 items; a typical free or Checkride Prep member sees 17 (Ground School,
Module Workbook, Ask Andrew and Admin hidden). 9 items carry a lock for free members
(`GATED_SECTIONS`, `portal-stable.js:412`).

### 2.2 Web dashboard (`site/portal.html:222-760`)

Cards on the Home section, in DOM order, with their own visibility rules [E]:

| # | Card | id | What it asks the student to do |
|---|---|---|---|
| 1 | Refer a friend | `referralPromoBanner` | Share a link |
| 2 | Welcome onboarding | `welcomeOnboardingCard` (`:253`, renderer `portal-stable.js:7292`) | Onboarding survey / first activity |
| 3 | Training plan ready | (`:286`) | Start plan |
| 4 | First activation | `firstActivationCard` (`:302`, `:7193`) | Celebrate, then continue |
| 5 | Readiness plan | `readinessPlanCard` (`:321`, `renderReadinessPlanCard` `:9270`) | Free action, then paid step |
| 6 | Today at Apex + Continue Training | `todayAtApexPrimaryLabel`, `continueTrainingBtn` (`:384-386`, `renderMyTraining` `:9690`) | **Primary CTA** |
| 7 | Recent training | `recentTrainingBlock` (`:405`) | Resume a module |
| 8 | Review queue | `reviewQueueWidget` (`:415`) | Review due items |
| 9 | Question of the day | `qotdQuestion` (`:459`) | Answer |
| 10 | Apex Challenge | `challengeCard` (`:504`) | Answer |
| 11 | Practice for the oral (Mock Oral, Private Instruction) | `mockOralDashboardCard`, `privateInstructionDashboardCard` (`:520-545`) | Book (paid) |
| 12 | Checkride countdown, readiness ring, streak, weak areas | `checkrideCountdownCard` (`:552-660`) | Set date / open readiness |
| 13 | Recommended next step | `recommendedNextStepCard` (`:667`, `renderRecommendedNextStep` `:8778`) | Stage-based CTA |
| 14 | Readiness baseline / latest | `readinessBaselineCard`, `readinessLatestCard` (`:677-690`) | Open assessment result |
| 15 | Testimonial prompt | `testimonialPromptCard` (`:694`) | Write testimonial |
| 16 | Weekly progress | `weeklyProgressCard` (`:721`) | — |

### 2.3 Native app (`mobile-expo/app/`)

Bottom tabs (`app/(app)/_layout.tsx`): **Home · Practice · ACS · Oral · Library**. Hidden routes reached from
cards: `profile`, `review`, `ground-school`, `training-report`, `delete-account`.

| Tab / route | File | Gate | Contents |
|---|---|---|---|
| Home (free) | `index.tsx:98-121` | — | Countdown, Daily Question, Free Readiness Assessment (opens web), Free vs Paid, paywall teaser |
| Home (paid) | `index.tsx:125-230` | `access.checkride_prep` | Countdown, Daily Question, XP/Streak/Rank, ReadinessCard, Today's Drill, Weak Areas, "Continue Studying → View My Recommendation" (opens Training Report) |
| Practice | `practice/index.tsx` | LockedState `:193` | Today's Drill, Continue Practice, Review Queue card, DPE Question Library, Scenario Training Center, On-Demand (5/10/20/Rapid Fire), Weak-area practice |
| ACS | `acs.tsx` | LockedState `:209` | ACS Explorer: evidence and coverage per area/task |
| Oral | `oral/index.tsx` | LockedState `:102` | AI DPE text oral, resume, recent sessions |
| Library | `library/index.tsx` | per pack | Systems Lab card, Ground School card, Study Packs |
| Systems Lab | `library/systems-lab/index.tsx`, `pitot-static.tsx` | signed in | Pitot-static only (engine lab is web-only) |
| Profile | `profile.tsx` | — | Training Report, notifications, Delete Account |
| Auth | `app/(auth)/*` | — | Sign in/up, check email, forgot/reset password |

Purchase on iOS is Apple IAP (`components/CheckridePrepPaywall.tsx`, `hooks/useCheckridePrepPurchase.ts`,
`mobile-iap-verify-purchase`). It appears on the free Home screen and on every locked screen: `LockedState`
renders the same `CheckridePrepPaywall` (`components/StateViews.tsx:70-76`) [E]. *(Corrected 2026-12-18 in
AA-UX-002: an earlier draft said locked tabs had no purchase path.)* The Library tab follows a separate
"no purchase steering" rule for Study Packs (`library/index.tsx:29-34`).

### 2.4 Web vs native feature matrix

| Capability | Web name | Native name | Parity |
|---|---|---|---|
| Daily question | Question of the Day | Daily Question | Both |
| Curated daily drill | — | Today's Drill | **Native only** |
| DPE question bank | DPE Question Bank | DPE Question Library | Both, **different names** |
| Scenarios | Scenario Center | Scenario Training Center | Both, different names |
| AI oral | AI Oral Exam Practice | Oral / Oral Exam Prep | Both, different names |
| Review queue | Dashboard widget | Practice → Review Queue | Both, different placement |
| Readiness | Readiness & Analytics + dashboard ring | ReadinessCard + ACS tab + Training Report | Both, split differently |
| ACS task breakdown | Inside Readiness detail | ACS tab | Both |
| Ground School / workbook | Module Workbook (+ legacy Ground School) | Library → Ground School | Both |
| Study packs | Study Packs (under Practice) | Library | Both, different group |
| Systems Lab | Learn → link out | Library → Systems Lab | Pitot both; **engine lab web only** |
| Missions, Pilot Journey, Checkride Binder, Vault, Success Wall, Challenge | Yes | — | **Web only** |
| Mock Oral / Private Instruction booking | Yes | — | **Web only**, no native link out [E] |
| Free resources (radio, spin, W&B) | Free Resources | — | Web only |
| Purchase | Stripe (web) | Apple IAP (iOS) | Both, different flows |
| Readiness assessment | Public page `readiness-assessment.html` | Opens web URL | Web |
| Web → app handoff | none found in `portal.html` [E] | — | **Missing** |

## 3. Student journeys (code-traced)

Each step names where it lives. *verify* = needs a signed-in pass.

**J1 New visitor → free member.** Public page (`readiness-assessment.html`, `dpe-questions.html`,
`checkride-prep.html`) → `portal-login.html?dest=…` signup (`create-free-account` edge function) →
`portal.html#dashboard`. On first load the dashboard can show Welcome onboarding, Training-plan-ready and,
if an assessment is linked, the Readiness plan card, **three intro cards competing above Today at Apex**
(F2). First Training Plan task is "Answer today's oral exam question" (free) — good [E]
`portal-stable.js:9395-9410`.

**J2 Free member, return visit.** Training Plan tasks for a locked member are: QOTD, then **"Unlock the
Checkride Prep System"**, then either Private Instruction (early stage) or **"Try your first training
scenario" which also opens the unlock modal** (`:9425-9432`) [E]. Two of three plan "tasks" are paywalls
(F5). Nine sidebar items are locked; clicking any replaces the page with the unlock modal and resets to
Home (`showSection`, `:416-423`) — the member never sees a preview of the locked section (F6).

**J3 Readiness-assessment lead.** Assessment completed on the public page → signup → `computeReadinessRoute()`
(`:9129`) routes on `checkride_timing` × `training_stage` (deliberately not on score — production scores
clustered above 80%, per the code comment) → `readinessPlanCard`. Meanwhile `computeTrainingPlan()` and
`renderRecommendedNextStep()` each produce their own next action (F1).

**J4 Paid member, daily loop (web).** Home → Today at Apex primary CTA (from `computeTrainingPlan()`: imminent
class › QOTD › overdue review in weakest category › weakest category › scenario in that category › other
reviews › AI DPE) → practice section → back to Home. Readiness lives in the dashboard ring and in
`#progress`. Daily Drill does not exist on web [E] (F9).

**J5 Paid member, daily loop (native).** Home → Today's Drill → session → completion → Home. Weak areas on
Home link to practice. "Continue Studying" opens the Training Report rather than an action (F10).

**J6 Purchase (web).** Unlock modal (`openUnlockModal`, `:727`) → `create-checkout-session` → Stripe →
`portal.html?unlocked=1` → server re-check of `profiles.checkride_prep_unlocked` before `purchase_completed`
fires [E] (`ANALYTICS_EVENT_DICTIONARY.md` §purchase_completed). Correct order: conversion only after
confirmed success.

**J7 Purchase (iOS).** Free Home → `CheckridePrepPaywall` → StoreKit → `mobile-iap-verify-purchase` → bootstrap
refresh. **No first-party analytics event on any step** (F12).

**J8 Systems Lab.** Web: sidebar link leaves the SPA to `/systems-lab/` (own session check, own header); no
way back to a specific portal section except the browser or the lab's own nav *verify*. Native: Library →
Systems Lab → pitot. Lab self-checks are stored in `systems_lab_attempts` (v168/v186) and **must not** feed
readiness (`portal/test/labEvidenceIsolation.test.js`) [E]. No lesson, weak area or readiness view links into
a lab, and no lab links onward to practice for the same ACS task (F8).

**J9 Mobile handoff.** Native → web: Free Readiness Assessment opens the browser (`index.tsx:249`); auth links
use `mobile-auth-redirect.html`. Web → native: nothing in the portal tells a member an app exists [E] (F11).

## 4. Prioritised friction log

Severity: **S1** blocks or misleads; **S2** costly friction; **S3** polish. Effort: S < 1 day, M 1–3 days, L > 3 days.

| # | Sev | Finding | Evidence | Recommendation | Effort |
|---|---|---|---|---|---|
| F1 | S1 | **Three independent "what next" engines on one Home.** Today at Apex (`computeTrainingPlan`), Recommended Next Step (conversion state) and Readiness Plan (assessment route) can name three different actions at once. Their own comments say each is "never a second recommendation engine". | `portal-stable.js:9370`, `:8778`, `:9129`; cards 5, 6, 13 in §2.2 | One deterministic next-action resolver with ranked rules and a visible reason (IA doc §4). Keep the other cards as secondary context | M |
| F2 | S1 | **Home has 16 cards**; on a phone the primary CTA (card 6) sits below up to five promos/intros. | §2.2 | Fixed Home order: next action first, then streak/readiness, then everything else collapsed | M |
| F3 | S1 | **Two definitions of weak area** (coverage vs evidence) still in use: weak-areas list and training plan can disagree. | Prior audit A1 (`docs/STUDENT_PORTAL_AUDIT_2026-11.md`); `weakestCategory()` `:9020` vs `snapshotWeakestCategory()` `:9041` | Snapshot first, coverage fallback, and label which is shown ("based on answers" vs "based on what you've opened") | S |
| F4 | S2 | **Practice group mixes four kinds of thing**: practice (bank, AI oral, scenarios), planning (binder), purchases (mock oral, private instruction) and reading (study packs). | `portal.html:127-163` | Practice = things you answer; Book = things you buy time for; Learn = things you read or explore | S |
| F5 | S2 | **Free Training Plan is mostly paywall.** Two of three "tasks" open the unlock modal; one is labelled as a scenario but is a paywall. | `:9425-9432` | Free plan tasks must be doable free (QOTD, assessment, free resources, Systems Lab); one clearly-labelled upgrade card | S |
| F6 | S2 | **Locked sections cannot be previewed.** Clicking any of 9 locked items opens the modal and resets to Home. | `showSection` `:416-423` | Show a section preview (what's inside, sample item, why it helps) with one upgrade action; keep server-side gating unchanged | M |
| F7 | S2 | **Naming drift between web and native** (Question Bank / Library, Scenario Center / Training Center, AI Oral Exam Practice / Oral, Readiness & Analytics / ACS / Training Report) and within web ("ACS Lessons" is section `checkride-prep`; Progress group vs "Readiness & Analytics"). | §2.4 | One glossary, used by both clients (IA doc §2). [D] product names are the owner's call | S |
| F8 | S2 | **Learning surfaces don't link to each other by ACS task.** Weak area → question category only; lesson → no lab; lab → no practice; readiness → no lab. | Prior audit A2; §3 J8 | Pathway links keyed by `acs_tasks` / `content_acs_mappings` (IA doc §5) | M |
| F9 | S2 | **Daily Drill is native-only**; web has QOTD + Challenge instead. Same student sees different daily habits per device. | `mobile-expo/hooks/useDailyDrill.ts`; no drill code in `portal-stable.js` [E] | Offer Today's Drill on web from the same `mobile-daily-drill` contract | M |
| F10 | S3 | **Native "Continue Studying" opens a report, not an action.** | `index.tsx:226-227` | Point it at the resolved next action; keep report under Progress | S |
| F11 | S3 | **No web → app handoff** and no app → web link for Mock Oral / Private Instruction booking. | §2.4 | Account: "Get the app"; native Profile: "Book a mock oral (opens web)" — subject to App Store rules [D] | S |
| F12 | S1 (measurement) | **Native app has almost no product analytics**: only Systems Lab milestones insert into `analytics_events`. Purchases, sessions, drills, tab views: none. | `mobile-expo/lib/systemsLab/progress.ts:33` is the only `analytics_events` writer under `mobile-expo/` [E] | Measurement plan §3 (server-side events from existing edge functions first) | M |
| F13 | S2 (measurement) | **No navigation-level event on web**: section views are not tracked generally, so nav consolidation cannot be measured today. | `runSectionEnterEffects` `:464-482` tracks only a few sections | Add `portal_section_viewed` before any nav change (baseline first) | S |
| F14 | S3 | **Systems Lab leaves the SPA** with a different header; return path to the portal section is browser back *verify*. | `portal.html` link `href="/systems-lab/"` | Consistent "Back to Learn" in lab header; deep links `#learn` | S |
| F15 | S3 | **Account page is a drawer of unrelated things** (achievements, referral, training report, ground school sessions, delete). | `portal.html:1872-2040` | Move Achievements/Training Report to Progress; keep Account for profile, purchases, billing, settings | S |
| F16 | S2 | **Dashboard data load fires ~21 queries at once** (slow on mobile networks). | Prior audit A8, `loadProgress()` `:2635` | Load Home-critical data first | M |
| F17 | S3 | **Accessibility, from markup:** nav items are `<button>`s with inline SVG lacking `aria-hidden` (except Systems Lab), lock icons have no text alternative ("locked" not announced), many headings are styled `<h3>` without an `<h2>` per section. | `portal.html:78-210` | Add `aria-hidden` to icons, `aria-label` "(locked)", heading order audit; native uses `accessibilityHint` well [E] | S |

Items the prior audit already raised and that remain open on `main`: A1→F3, A2→F8, A3 (scenario "Reviewed"
is self-declared), A4→F4/F2, A8→F16. A5/A6 (Systems Lab link and lab results) are done on `main` [E].

## 5. Data, access and ACS (source of truth)

### 5.1 Access control

| Gate | Where enforced | Client hint |
|---|---|---|
| Signed in | Supabase auth; `portal-login.html` redirect; Expo `(app)/_layout.tsx` redirect | — |
| Checkride Prep | `profiles.checkride_prep_unlocked`; server: `get-premium-content`, mobile edge functions return locked; RLS per table | `GATED_SECTIONS` (`portal-stable.js:412`), `access.checkride_prep` (mobile bootstrap) |
| Ground School module | `requireModuleAccess()` (`portal/supabase/functions/_shared/premiumAccess.ts`), `module_companion_content` RLS (v88) | `hasAnyModuleAccess()` |
| Study pack | `study_pack_entitlements` + `get-study-pack-content` | pack `owned` |
| Systems Lab | **Sign-in only, by owner decision.** Static files are public; this is not access control (`docs/SYSTEMS_LAB.md`) | not `data-gated` |
| Admin / instructor | `is_admin()` RPC checks, `ProtectedRoute roles` in `portal/` | `member.role` |

**Rule for any IA change:** navigation can hide, group or rename; it must never become the access boundary.
Every gate above stays server-side and unchanged.

### 5.2 Progress and readiness

| Concept | Table / function | Written by | Counts as evidence |
|---|---|---|---|
| Demonstrated answers | `task_evidence`, `task_evidence_sources` | `record_task_evidence_internal()` (service role only, v139) from practice, drills, checkride mode (v113/117/118/143), module quiz MC (`record_ground_school_evidence`, v127), review outcomes (v127/132/136) | **Yes, the only source** |
| Readiness | `compute_readiness_snapshot()` v3 deterministic (v135) → `readiness_snapshots` | Server | Reads `task_evidence` only |
| Scope | `get_readiness_scoped_acs_tasks()`; `acs_tasks.dpe_category`, `digital_assessment_supported` (v126) | Migration | 19 of 61 PPL tasks assessable (`SPRINT_3_UNIFIED_READINESS_REPORT.md`) |
| Content → ACS | `content_acs_mappings` (v112, v126, v133, v138) | Migration (hand-curated) | Mapping only |
| Coverage ("studied") | `portal_question_progress`, `portal_scenario_progress`, `portal_lesson_progress` | **Student-writable** (own-row RLS) | No (coverage fallback only) |
| Review queue | `portal_review_items` (v125, v137), `sync_review_queue()` | Server | Review outcomes yes, bounded |
| Systems Lab | `systems_lab_attempts` (v168, v186), `portal_lesson_progress` `lab-*` rows | Browser (self-check) | **No, by design and by test** |
| Streak / XP / missions | `xp_ledger`, mission tables (v111 lockout) | Server | No |
| AI DPE | session tables (v64) | Server | No task evidence; a `recent_ai_dpe_weak` reason code only |

Learning-state vocabulary already agreed (`docs/PROGRESS_INTEGRATION_PLAN.md` §2): **Viewed · Reviewed ·
Self-check passed · Demonstrated**. Only Demonstrated moves readiness. The IA and wireframes keep these words.

## 6. Analytics: what exists today

| Layer | Status | Evidence |
|---|---|---|
| Web funnel events | Mature: `apexTrack()` → GA4 + Meta + `analytics_events`, enforced allowlist | `site/analytics-events.js:68`, `:692`; `ANALYTICS_EVENT_DICTIONARY.md` |
| Web activation/onboarding | `onboarding_*`, `first_action_presented`, `first_action_completed`, `activation_completed`, `resume_training_clicked` | allowlist [E] |
| Web conversion | `checkout_started`, `purchase_completed` (only after server-confirmed unlock, deduped by session id) | dictionary [E] |
| Web navigation | **None generic**; a handful of section-enter events | F13 |
| Web Systems Lab | `systems_lab_*` milestones via `labTracker.once` | `site/systems-lab/app.js:120-212` |
| Native | **Only `systems_lab_*` milestones** | F12 |
| Server-side | `seven_day_active_user`, `checkout_abandoned`, activation emails | dictionary §server-side |
| Dashboards | `portal/src/pages/Analytics.jsx`, `MarketingFunnel.jsx` (admin) | — |

Baselines were not pulled (see §0). The measurement plan lists the exact queries.

## 7. Decision memo: consolidate, redesign or rebuild

**Recommendation: consolidate.** Keep both codebases, all URLs, all gates and the existing data model. Change
the order, grouping and wording of what students see, and replace three next-action engines with one.

| Option | What it means | For | Against |
|---|---|---|---|
| **Consolidate (recommended)** | Regroup nav, one next-action resolver, pathway links by ACS task, shared glossary, instrument first | Every finding in §4 is about arrangement and wiring, not missing capability [E]; data model is already unified (`task_evidence` → snapshot) [E]; lowest risk to payments/RLS/SEO; each step is reversible behind a flag | `portal-stable.js` stays large; still two front-end stacks |
| Redesign | New visual system and page structure on the current stack | Could fix F2/F17 comprehensively | Visual changes are out of scope for this issue; branding is fixed by `AGENTS.md`; no data yet that visuals are the problem [H] |
| Rebuild | Move the student portal to React (`portal/`) or a shared web/native codebase | One stack long-term | Months of parity work; re-implements gates and checkout flows (high risk to F6/J6); blocks Systems Lab and readiness work in flight |

Evidence for "consolidate": the issues are duplicated engines (F1), arrangement (F2, F4, F15), naming (F7),
missing links (F8) and missing measurement (F12, F13). None needs a new platform. A rebuild may become right
later; revisit after Phase 3 with measured data.

**Five or six top-level destinations on mobile?** Recommend **five tabs: Home · Learn · Practice · Progress ·
Account**, with Systems Lab inside Learn (with a Home entry point when it is the next action) rather than its
own tab. Reasons: native already ships five tabs and iOS/Android tab bars fit five comfortably [E];
Systems Lab has one native lab today (pitot) [E], too thin for a tab; it is a *way of learning*, so it belongs in
Learn. Web keeps six groups in the sidebar because the sidebar has room. Full rationale and the adaptive
alternative are in the IA doc §3. [H] confirm with a five-user tree test before Phase 2.

### Open questions for the owner [D]

1. Product names: keep "ACS Lessons", "DPE Question Bank", "AI Oral Exam Practice", or adopt one glossary
   (IA doc §2) across web and native? (Branding/naming is the owner's, per `AGENTS.md`.)
2. Is a read-only preview of locked sections acceptable (sample content), or must locked sections stay fully hidden?
3. May the native app link out to the web for Mock Oral / Private Instruction booking (App Store review)?
4. Grant a read-only analytics role (or run the baseline queries yourself) so Phase 0 has real numbers?
5. Should Missions / Pilot Journey / Checkride Binder come to native, or stay web-only by design?
6. Should Daily Drill replace or sit alongside QOTD + Challenge on web?

### What this audit did not do

No screenshots: no signed-in session was used and this issue forbids deployments; the wireframes are
low-fidelity text diagrams. No user research. No production data. No `mobile/` review.
