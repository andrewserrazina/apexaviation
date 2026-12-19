# Analytics Event Dictionary

Source of truth for every custom event this codebase fires, client or
server, and what it actually means. Written alongside the analytics
reliability pass (GA4 purchase dedup, `portal_first_login` fix,
`EVENT_ALLOWLIST` reconciliation, Marketing & Funnel dashboard — see
`portal/supabase-portal-schema-v83.sql`) specifically so raw event counts
never get misread again the way `portal_first_login`'s ~11.5-events-per-user
GA4 reading did.

Every entry below was verified against a real call site in the code, not
carried forward from an older list — see "Trigger" for the exact file/
function. "Destinations" uses: **GA4** (`gtag('event', ...)`), **Meta**
(Meta Pixel, `fbq`), **DB** (first-party `analytics_events` table, which is
what the Marketing & Funnel dashboard and `portal/src/pages/Analytics.jsx`
actually query — see `ANALYTICS_MAINTENANCE_NOTES.md` for why GA4 itself is
never queried directly for either dashboard).

## How to read "Expected frequency"

This is the check against misreading raw counts. If GA4 (or the internal
`analytics_events` table) ever shows a number wildly outside what's listed
here, that's a signal something's firing wrong — the way `portal_first_login`
firing ~11.5x/user was cause, not typo, for the previous audit.

---

## Custom funnel events (via `apexTrack()`, `site/analytics-events.js`)

Every event below goes to **GA4 + Meta (custom) + DB** in one call, with
`traffic_source`/`traffic_medium`/`campaign`/`device_type` automatically
attached to every one (see `utmProps()`). Properties listed are *in
addition to* those automatic ones.

### `landing_page_viewed`
**Trigger:** Page load on `apex-advantage-private-pilot.html`,
`apex-advantage.html`, `checkride-prep.html`.
**Properties:** `product` (`ground_school_private_pilot` / `apex_advantage_portal` / `checkride_prep`), `price` (checkride-prep only).
**Expected frequency:** ~1 per visit to one of these pages (can repeat per visit, not deduped).

### `pricing_viewed`
**Trigger:** Pricing section scrolls into view (IntersectionObserver, `threshold: 0.4`) on `checkride-prep.html`. Fires once per page load.
**Properties:** `product: 'checkride_prep'`.
**Expected frequency:** ≤1 per page load.

### `registration_started`
**Trigger:** "Create account" CTA clicked — `apex-advantage.html`'s free-account section, or `portal-login.html`'s Checkride Prep signup form's first interaction.
**Properties:** `location`, `product` (portal-login.html only).
**Expected frequency:** ~1 per person who begins a signup attempt.

### `registration_completed`
**Trigger:** Signup form successfully creates an account — `portal-login.html`'s free-account handler and both instant-access (Checkride Prep / Ground School Pack) handlers.
**Properties:** `product`, `checkride_timing`, `profile_id`, `checkout_step` (instant-access paths only).
**Expected frequency:** Exactly 1 per real account created (each path creates at most one account; a 409 "already exists" response never reaches this line).

### `product_preview_viewed`
**Trigger:** Product-screenshots section scrolls into view on `checkride-prep.html`; opening a locked-widget preview (`upgrade_prompt`-adjacent, portal-stable.js `product_preview_viewed` calls); viewing a Ground School class row; viewing the GS calendar on `apex-advantage-private-pilot.html`.
**Properties:** `product` (`checkride_prep` / `ground_school` / `ground_school_class`), `class_id` (Ground School only).
**Expected frequency:** Can repeat per session — this is an interest/preview signal, not a one-time milestone.

### `checkout_started`
**Trigger:** Any checkout entry point clicked — Ground School class reserve form, Ground School Pack unlock, Checkride Prep "Unlock Now"/CTA, Checkride Prep instant-access redirect-to-Stripe step.
**Properties:** `product`, `checkout_step` (`cta_click` / `redirect_to_stripe`), `location`, `price`/`value`, `purchase_type` (Ground School: `single_class`).
**Expected frequency:** ~1–2 per real checkout attempt (a purchase's own flow can log this at both the CTA-click and redirect-to-Stripe steps — see `checkout_step`).

### `purchase_completed`
**Trigger:** A verified success-redirect URL param, confirmed against the real purchase/profile record — see `site/portal-stable.js`'s four post-Stripe-redirect blocks (`?unlocked=1`, `?registered=1`, `?mockoral=1`, `?groundschoolpack=1`) plus the two "instant access" registration-completed paths.
**Properties:** `product` (`checkride_prep` / `membership` / `ground_school_class` / `ground_school_pack` / `mock_oral`), `price` (the real charged amount, never a guessed static value), `session_id` (the Stripe Checkout Session id — added alongside the GA4 dedupe fix so this event and GA4's own `purchase` event can be cross-checked for duplicates), `tier` (membership only).
**Destinations note:** the parallel GA4 Enhanced Ecommerce `purchase` event (see below) is a *separate* `gtag()` call, not fired via `apexTrack()` — both exist and both should agree in count.
**Expected frequency:** Exactly 1 per real transaction. Each call site is guarded by a `localStorage` key scoped to the Stripe `session_id`, so a page refresh/bfcache restore of the same success URL does not double-fire this specific event (unlike the historical GA4 `purchase` bug, which lacked this guard — see the dedicated GA4 Ecommerce `purchase` entry below).

### `ground_school_class_purchased`
**Trigger:** Fires alongside `purchase_completed` specifically for single-class Ground School purchases (`?registered=1` redirect).
**Properties:** `price`.
**Expected frequency:** Exactly 1 per single-class GS purchase — a subset/duplicate-by-design of `purchase_completed(product=ground_school_class)`, kept as its own name for continuity with the pre-existing GS growth funnel in `portal/src/pages/Analytics.jsx`.

### `early_access_cta_click`
**Trigger:** Checkout CTA clicked on `checkride-prep.html` while `window.cpEarlyAccessActive !== false` (the live-pricing script has confirmed the Aug 2026 Early Access promo price is showing).
**Properties:** `product`, `promotional_price`, `regular_price`, `deadline`, `location`.
**Expected frequency:** Additive to `checkout_started` on the same click, not a replacement — expect matching or near-matching counts to `checkout_started(product=checkride_prep)` while the promo is live.

### `ground_school_schedule_viewed`
**Trigger:** Class-schedule calendar renders on `apex-advantage-private-pilot.html` page load.
**Properties:** `product: 'ground_school_private_pilot'`.
**Expected frequency:** ~1 per page load.

### `ground_school_class_selected`
**Trigger:** Visitor clicks a specific class row/date in the schedule.
**Properties:** `class_id` / class metadata (see call site for exact shape).
**Expected frequency:** Can repeat per visit as someone browses multiple classes.

### `ground_school_reserve_form_opened`
**Trigger:** The "reserve seat" form modal is opened for a selected class.
**Expected frequency:** ~1 per real reservation attempt, can repeat if abandoned and reopened.

### `ground_school_value_section_viewed`
**Trigger:** Added in the Sept 2026 conversion-redesign pass. IntersectionObserver (`threshold: 0.4`, disconnects after first fire) on the new "More than a ground school. A complete training system." value section, which now sits directly below the hero/trust bar — i.e. within the first 10–20% of the mobile page, the zone Clarity data showed heavy early drop-off from.
**Properties:** `product: 'ground_school_private_pilot'`.
**Expected frequency:** ~1 per page load that scrolls past the hero. Compare against `landing_page_viewed` to gauge how many visitors now get past the point Clarity flagged as the abandonment zone.

### `ground_school_checkride_bonus_viewed`
**Trigger:** Added in the same pass. IntersectionObserver (`threshold: 0.4`, disconnects after first fire) on the compact "Full Course Bonus" callout (free Checkride Prep Pack with the $400 complete course), inside the `#full-pack` section.
**Properties:** `product: 'ground_school_private_pilot'`.
**Expected frequency:** ~1 per page load that scrolls to the full-course section. CTA clicks near this callout are already covered by the existing `data-apx-cta`/`ground_school_cta_click` GA4 click-tracking mechanism — no separate click event was added for it.

### `ground_school_available_dates_opened`
**Trigger:** Added in the curriculum-booking UX pass. Fires when a visitor clicks a curriculum module's "See Available Dates" button and it actually opens (not on close, not on page render — each of the 20 module cards in `#curriculum` is wired on load, but the event only fires on the click that expands the panel).
**Properties:** `module_id` (e.g. `PPL-M05`), `module_number`, `module_name`, `phase` (the module's phase title, e.g. "Pilot Foundations"), `available_session_count` (real count of currently-scheduled sessions for that module, 0 included), `source_context: 'curriculum'`.
**Expected frequency:** Once per module-open interaction; can repeat if a visitor opens multiple modules or reopens the same one. This is the one new step needed to complete the curriculum funnel: `landing_page_viewed` → `ground_school_available_dates_opened` → `ground_school_class_selected` → `ground_school_reserve_form_opened` → `checkout_started` → `purchase_completed`. Selecting a specific session from the opened panel reuses `ground_school_class_selected`/`ground_school_reserve_form_opened` verbatim (identical event shape to the same actions on the `#upcoming-classes` class grid) — same user action, same source of truth (`get_upcoming_ground_school_classes`), so no separate "session selected from curriculum" event was added.

### `readiness_assessment_viewed`
**Trigger:** `readiness-assessment.html` page load.
**Properties:** UTM/source context (`getUtmAndSource()`).
**Expected frequency:** ~1 per visit.

### `readiness_assessment_started`
**Trigger:** The first question of the 20-question assessment begins.
**Properties:** `product: 'checkride_prep'`.
**Expected frequency:** ≤ viewed, ~1 per real attempt.

### `readiness_question_answered`
**Trigger:** Each of the 20 questions is answered.
**Properties:** `question_number`, `category`.
**Expected frequency:** Up to 20 per completed assessment — the one event in this dictionary expected to fire many times per user by design.

### `readiness_assessment_completed`
**Trigger:** The 20th question is answered and a score is computed.
**Expected frequency:** ≤1 per real completed assessment (a retake would count as a second legitimate completion, not a bug).

### `readiness_score_viewed`
**Trigger:** The score-reveal screen renders — fires twice per completion by design, once pre-email-gate and once post-gate.
**Properties:** `score`, `readiness_band`, `gated` (`true`/`false`).
**Expected frequency:** ~2 per completed assessment (one `gated:true`, one `gated:false`) — not a duplicate.

### `readiness_signup_started` / `readiness_signup_completed`
**Trigger:** The post-score email-gate form is opened / submitted successfully.
**Properties:** `mode` (`login` / `signup`).
**Naming note (funnel-coherence pass):** despite the name, this does NOT always mean a new Apex account was created. `mode: 'signup'` does — `create-free-account` just succeeded — but `mode: 'login'` is an EXISTING member re-authenticating to retake the assessment, not a registration. The Marketing & Funnel dashboard's Readiness Assessment Funnel labels these separately ("Account Created" = `mode:'signup'` only; "Gate Login Completed" = `mode:'login'`, shown as its own stat) rather than combining them under one misleading "Signup Completed" total — see `get_readiness_funnel_stats()`, v85. The raw event name and its `mode` property are unchanged; only the dashboard label was corrected.
**registration_completed bridge (funnel-coherence pass):** `mode:'signup'` now ALSO fires `registration_completed` immediately after, so a real new account created via the Readiness Assessment counts in the Executive Funnel's Registration Completed step too — before this fix, these two funnels disagreed on total registrations for the same date range because this page's signups were invisible to the Executive Funnel entirely.
**Expected frequency:** ~1 each per real gate interaction.

### `readiness_checkride_prep_clicked`
**Trigger:** The "Unlock Checkride Prep" CTA is clicked from the results screen (`renderFullResults()`).
**Properties:** `score`, `readiness_band`.
**Coverage gap found and fixed (funnel-coherence pass):** `renderFullResults()` — and therefore this event — is only ever reached via the LOGIN path (an existing member re-authenticating in `handleGateLogin()`). The SIGNUP path (`handleGateSignup()`, a brand-new visitor) calls `renderSignupPending()` instead ("check your email") and never shows this CTA at all. Since new signups are the dominant path for a cold lead-magnet funnel, this event reading 0 was **real user behavior, not a tracking failure** — B and D from the original audit combined: the CTA both exists-and-works for the login path, and is architecturally unreachable for the signup path. Fixed by routing new signups' post-password-set landing through the real, already-instrumented `?upgrade=checkride-prep` deep link instead of a bare, untracked hash (`readiness-assessment.html`'s `dest: 'checkride-prep'`, `portal-reset-password.html`'s special case for that value) rather than fabricating a click that never happened. `get_readiness_funnel_stats()` (v85) now counts EITHER this event OR `checkride_prep_upgrade_modal_opened` (the new-signup path's real equivalent, once identity resolves through `analytics_identity_map`) as "reached the Checkride Prep CTA."
**Expected frequency:** ~1 per real click-through (login path) or real upgrade-modal open (signup path, post-fix). This is the event the Readiness → Checkride Prep purchase-conversion KPI is built on.

### `portal_activation_cta_viewed` / `portal_activation_cta_clicked`
**Trigger:** The "your class is booked, activate your account" banner is shown / clicked on `portal-login.html`, for a Ground School purchaser who hasn't yet created a portal account.
**Expected frequency:** ~1 each per real GS purchaser landing on that screen.

### `checkride_prep_upgrade_deeplink_viewed` / `checkride_prep_upgrade_modal_opened`
**Trigger:** A member arrives on the portal via `?upgrade=checkride-prep` (`enforceUpgradeDeepLink()`, `site/portal-stable.js`); the second fires when that same deep link auto-opens the unlock modal.
**Expected frequency:** ~1 each per real deep-link visit.

### `readiness_checkride_prep_offer_viewed`
**Trigger:** `openUnlockModal()` is opened with real readiness context (the caller's own `readiness_assessment_leads` row exists) -- currently only reachable via `enforceUpgradeDeepLink()`'s `?upgrade=checkride-prep` path, so in practice this fires once per personalized-pitch view for a Readiness Assessment signup. Every other `openUnlockModal()` call site (sidebar locked items, Training Plan tasks, etc.) still opens the generic modal and does not fire this event.
**Properties:** `profile_id`, `score`, `weakest_category_1`, `weakest_category_2` -- all read from that member's real stored result, never hardcoded.
**Expected frequency:** ~1 per real personalized-pitch view. This is the event the Readiness → Checkride Prep bridge's "did they actually see their own result before the ask" step is built on.

### `readiness_free_action_clicked`
**Trigger:** The "Try today's free oral exam question first" secondary link inside the personalized unlock modal is clicked (only rendered when `readiness_checkride_prep_offer_viewed` also fires). Also fires from the Readiness Plan card's free-action button (`renderReadinessPlanCard()`, Readiness Bridge Phase 3/4) -- same real user action (the free, weak-area-linked recommendation was clicked), just a second real trigger surface.
**Properties:** `profile_id`. From the Readiness Plan card: additionally `source: 'readiness_plan_card'`, `route`. (No `source` property from the unlock modal -- treat its absence as `'unlock_modal'`.)
**Expected frequency:** Should be well below `readiness_checkride_prep_offer_viewed`'s count -- this is the "give value before the ask" off-ramp, not the primary path.

### `readiness_plan_viewed`
**Trigger:** `renderReadinessPlanCard()` (`site/portal-stable.js`) renders the top-of-dashboard Readiness Plan card visible for a member with a completed, profile-linked Readiness Assessment (`computeReadinessRoute()` returns non-null). Guarded by a session-local flag so a re-render (e.g. after `loadGroundSchool()` resolves) never double-fires it. Never fires for a member with no linked assessment -- the card stays `hidden` and this whole card is invisible to them.
**Properties:** `profile_id`, `route` (`'foundation'` | `'active_prep'` | `'imminent'`), `score`, `weakest_category_1`, `weakest_category_2` -- all read from that member's real stored Readiness Assessment result, never hardcoded or score-bucketed.
**Expected frequency:** ~1 per dashboard session for a Readiness-linked member. This is the "did they actually see their personalized plan" step the Readiness → paid-product bridge funnel is built on -- the direct successor to `readiness_checkride_prep_offer_viewed`'s older, single-deep-link-only version of the same idea.

### `readiness_paid_recommendation_viewed`
**Trigger:** The Readiness Plan card's "Ready To Go Further?" paid step becomes visible -- gated on the card's free action having a real completion signal (`categoryPct()` for an unlocked member's weak-area category, or the daily question's own `studied` flag for a locked member), matching the "free value before the paid ask" requirement. Guarded so a re-render never double-fires it.
**Properties:** `profile_id`, `route`, `product` (`'ground_school'` | `'checkride_prep'` | `'mock_oral'`).
**Expected frequency:** Should be below `readiness_plan_viewed`'s count -- only fires once the member has engaged with the free recommendation first.

### `readiness_paid_recommendation_clicked`
**Trigger:** The Readiness Plan card's paid CTA button is clicked. For the `checkride_prep` product this opens the personalized unlock modal (`openUnlockModal(ctx)`), which then separately fires its own `readiness_checkride_prep_offer_viewed` once the modal itself renders -- that is a later, nested funnel step, not a duplicate of this click event.
**Properties:** `profile_id`, `route`, `product`.
**Expected frequency:** Should be well below `readiness_paid_recommendation_viewed`'s count -- this is the actual paid-CTA-click step ahead of `checkout_started`.

### `content_deeplink_topic_matched`
**Trigger:** A `?topic=` deep link successfully matches a known content category.
**Properties:** `topic`, `category`.
**Expected frequency:** ~1 per matched deep-link visit.

### `portal_first_login`
**Trigger:** The FIRST time a profile ever successfully claims `claim_first_portal_login()` (an atomic, single-conditional-UPDATE Postgres RPC — see `supabase-portal-schema-v83.sql`). Called from `checkLifecycleMilestones()` on every dashboard render, but the RPC itself guarantees the tracking side-effect only actually runs on the one call, across every tab/device/browser, that wins the claim.
**Properties:** `profile_id`.
**Expected frequency:** Exactly 1 per profile, for the lifetime of that profile. **This was the event confirmed firing ~11.5x/user before this fix** — the old implementation decided "is this the first login" from an in-memory flag seeded by a non-atomic SELECT-then-INSERT against `portal_events`, which two tabs/devices for the same profile could both pass before either INSERT landed. If this ever again shows meaningfully more than 1 event per profile going forward, that's a real regression, not measurement noise.

### `first_lesson_started` / `first_lesson_completed`
**Trigger:** The AI DPE Practice section is opened for the first time in a session / a member's first DPE question or scenario is marked studied and its confirmation email sends.
**Properties:** `profile_id`, `feature` (`ai_dpe_practice`, `first_lesson_started` only).
**Expected frequency:** `first_lesson_completed` ≤1 per profile ever (guarded by `loggedEventTypes['first_question_completed']`, a `portal_events`-seeded flag). **Activation-optimization pass fix:** this used to be gated on `DPE_DATA.some(d => studied[d.id])` — and `DPE_DATA` (the full question bank) is only ever populated for `checkride_prep_unlocked` members, so a FREE member completing the free daily question never satisfied this check at all, even though the row was really written. Now reads `studied` directly (`hasMeaningfulActivity()`, `site/portal-stable.js`), so it fires correctly for free and paid members alike. `first_lesson_started` is a per-session interest signal, not a lifetime-once milestone, so it can repeat.

### `onboarding_viewed`
**Trigger:** The welcome-onboarding card (`showWelcomeOnboarding()`) is actually shown. **New in the activation-optimization pass.** Fires whenever `member.trainingStage` is still unset on a portal load — no longer tied to the one-shot `portal_first_login` claim (see below).
**Properties:** `profile_id`.
**Expected frequency:** Can repeat across sessions for a member who hasn't completed onboarding yet (by design — this is the fix for the root cause below), then stops forever once `training_stage` is set.

### `onboarding_training_goal_saved` / `onboarding_focus_area_saved` / `onboarding_first_training_started`
**Trigger:** Each step of the new-member welcome-onboarding wizard is completed — training stage picked / focus area picked / "Start Training" clicked on the recommended first task. These three already covered `training_stage_selected`/`focus_area_selected`/`first_action_started` from the activation-optimization brief, so no duplicate events were added under those names.
**Properties:** `training_stage` / `primary_focus_area` / `task`.
**Expected frequency:** ≤1 each per profile, **now genuinely enforced by data (training_stage/primary_focus_area being non-null), not by a one-shot claim** — this is the root-cause fix. Previously, `showWelcomeOnboarding()` was shown only inside `claimFirstPortalLoginOnce()`'s one-time-ever branch, so a member who dismissed the card or closed the tab before finishing it lost any future chance to complete it, which is the direct explanation for `training_stage`/`primary_focus_area` reading `not_set` for most of the current signup cohort. The onboarding card now reappears on every login until these fields are actually set (`onboarding_viewed`/`maybeShowWelcomeOnboarding()`, `site/portal-stable.js`).

### `onboarding_completed`
**Trigger:** Both `training_stage` and `primary_focus_area` are known (fires the moment the focus-area step is answered, immediately before the first-action recommendation is shown). **New in the activation-optimization pass.**
**Properties:** `training_stage`, `primary_focus_area`.
**Expected frequency:** ≤1 per profile — a funnel step, not activation itself (see `activation_completed` below; Phase 10 of the brief is explicit that finishing onboarding must never be conflated with real training activity).

### `first_action_presented`
**Trigger:** The onboarding wizard's "First Mission" recommendation is computed and shown (same `computeTrainingPlan()` call `onboarding_first_training_started` and the dashboard's Training Plan card both already use — no second recommendation engine). **New in the activation-optimization pass.**
**Properties:** `recommended_action` (the task's label), `training_stage`.
**Expected frequency:** ≤1 per profile.

### `first_action_completed` / `activation_completed`
**Trigger:** The first time `claim_activation_completed()` (atomic, same single-conditional-UPDATE pattern as `claim_first_portal_login()` — see `supabase-portal-schema-v84.sql`) is won for a profile, checked via `hasMeaningfulActivity()` (any DPE question/scenario in `studied`, or any AI DPE session — deliberately NOT `DPE_DATA`-gated, so this fires correctly for free members). Both event names fire together from the same claim; kept as two names because the brief asked for both (`first_action_completed` for the onboarding funnel, `activation_completed` for the activation KPI itself) rather than because they measure different things. **New in the activation-optimization pass.**
**Properties:** `profile_id`, `training_stage`.
**Expected frequency:** Exactly 1 per profile, for the lifetime of that profile — same guarantee as `portal_first_login`, via the same atomic-claim mechanism. Also drives the in-app "First Training Session Complete" confirmation card (`showFirstActivationCelebration()`).

### `module_quiz_completed`
**Trigger:** A member submits the scored Knowledge Check quiz on a Ground School module's companion page (Module Workbook). **New with the Ground School Module Companion pass** (`supabase-portal-schema-v88.sql`).
**Properties:** `module_id` (e.g. `PPL-M01`), `score`, `total` (multiple-choice questions only — short-answer/scenario questions are self-graded against a shown model answer, not scored numerically).
**Expected frequency:** Can repeat per profile per module — a member may retake a module's quiz any number of times; each attempt is also recorded in `module_quiz_attempts` for progress tracking.

### `upgrade_prompt_viewed` / `upgrade_prompt_clicked`
**Trigger:** A locked-widget upgrade prompt scrolls into view / is clicked anywhere in the portal.
**Properties:** `widget` (the locked-widget's identifier).
**Expected frequency:** Can repeat per session — a free member may see/click this many times before ever converting.

### `activation_email_1_clicked` … `activation_email_4_clicked`
**Trigger:** The arriving page's URL still carries `utm_campaign=new_member_activation&utm_content=welcome_N`, checked once on load in `portal-stable.js`'s activation-email click-tracking IIFE.
**Expected frequency:** ≤1 per email per profile (a member could click the same email link twice across two page loads, which would double-count — a known, accepted limitation, not something this pass fixes).

### `referral_promo_banner_viewed` / `referral_link_copied` / `referral_promo_dismissed`
**Trigger:** The Dashboard's Refer-a-Friend promo banner (`renderReferralPromoBanner()`, `portal-stable.js`) becomes visible to a member who hasn't referred anyone yet / either referral-link copy button ("Get My Referral Link" on the banner, or "Copy Link" on the Account page's own Refer a Friend card) is clicked / the banner's dismiss ("×") is clicked.
**Properties:** `profile_id` on all three; `referral_link_copied` also carries `source` (`'dashboard_banner'` or `'account_page'`) so the two entry points can be told apart.
**Why this exists:** before this pass, neither entry point fired any event at all — 172 members had a referral code auto-provisioned and zero had ever made a referral, and there was no way to tell "nobody saw/clicked it" from "they saw it and declined." This is the diagnostic instrumentation for that gap, not a fix to the program itself.
**Expected frequency:** `referral_promo_banner_viewed` ≤1 per profile per page session (deduped client-side — the banner's own render function can re-run several times in one session as other data loads); the click events can repeat per session.

---

## Apex Advantage Mock Orals ($129/2-hour ACS-based product)

Landing page: `site/apex-advantage-mock-oral.html`. Booking/intake/report:
`portal.html`'s `#mock-oral` section (`portal-stable.js`). Distinct from
the older $99/60-minute request-queue product, which has no dedicated
funnel instrumentation beyond the generic `checkout_started`/
`purchase_completed` (`product: 'mock_oral'`) already in place.

### `mock_oral_page_view`
**Trigger:** Landing page load, and clicking into the portal's Mock Oral nav/dashboard-card entry points.
**Expected frequency:** Can repeat per visit/session — no dedup, matching `landing_page_viewed`'s own convention.

### `mock_oral_checkout_started`
**Trigger:** A signed-in member clicks a specific open time slot to book it.
**Properties:** `product`, `price`, `certificate_type`.

### `mock_oral_purchase_completed` / `mock_oral_booking_completed`
**Trigger:** Both fire together on the `?mockoralv2=1` success redirect, deduped by `session_id` via the same `localStorage`-keyed pattern as every other product's purchase confirmation on this page. `purchase_completed` (`product: 'mock_oral_v2'`) feeds the revenue-by-product dashboard; `mock_oral_booking_completed` is the funnel-specific milestone.
**Expected frequency:** Exactly 1 per real booking.

### `mock_oral_intake_completed`
**Trigger:** Student saves the Mock Oral intake form (`mock_oral_intakes` upsert succeeds).
**Properties:** `certificate_type`.
**Expected frequency:** Can re-fire if a student edits and re-saves their intake — not currently deduped, since re-saving is a legitimate, expected action.

### `mock_oral_report_viewed`
**Trigger:** Student opens their completed Performance Report.
**Expected frequency:** Can repeat per visit.

### `mock_oral_recheck_clicked` / `mock_oral_recheck_purchased`
**Trigger:** `_clicked` fires when a "Book My Recheck" button is clicked (report view); `_purchased` fires once `book_mock_oral_recheck()` actually succeeds. Not a real Stripe purchase — a recheck is already paid for as part of an `includes_recheck` product, so this is a direct slot claim, not a second checkout.

### `mock_oral_session_started` / `mock_oral_session_completed`
**Trigger:** Instructor clicks "Begin Mock Oral" / "Finish Assessment" in the React admin app (`portal/src/pages/MockOralAssessment.jsx`).
**Note:** That app doesn't load `site/analytics-events.js`, so these are inserted directly into `analytics_events` with the same `{event_name, profile_id, properties}` shape `apexTrack()` itself writes, rather than through the client helper — they exist in the same table and are queryable the same way, just not listed in `EVENT_ALLOWLIST` (which only governs the browser-side helper).

---

## Meta-only standard events (via `apexTrackStandard()`) — never reach GA4 or the DB

Deliberately separate from the funnel system above: Meta's Ads Manager
conversion picker expects these exact standard names, and `apexTrack()`
already logs the equivalent funnel-shaped event for first-party reporting,
so there is no `analytics_events` row for any of these.

| Event | Trigger |
|---|---|
| `ViewContent` | Landing on `checkride-prep.html`; opening the Checkride Prep widget preview in the portal |
| `InitiateCheckout` | Every checkout entry point (GS class, GS full pack, Checkride Prep, Mock Oral, GS upgrade) |
| `Lead` | Free-account signup submitted |
| `CompleteRegistration` | First-ever portal login (same atomic claim as `portal_first_login`) |
| `Purchase` | Same four success-redirects as `purchase_completed`, deduped by its own `session_id`-keyed `localStorage` guard — kept independent of `apexTrack()` specifically so this dedupe logic can never be accidentally shared/broken by a change to the custom-event system |

---

## Legacy direct `gtag()` calls — GA4 only, bypass `apexTrack()` entirely

Kept for continuity with pre-existing GA4 history/reports (see the comment
in `site/checkride-prep.html`) — not a bug, but these have **no first-party
row** in `analytics_events`, so the Marketing & Funnel dashboard cannot see
them and substitutes the nearest `apexTrack()` equivalent where one exists
(documented per-section in the dashboard itself).

| Event | Trigger | First-party stand-in used by the dashboard |
|---|---|---|
| `checkride_prep_page_view` | Page load, `checkride-prep.html` | `landing_page_viewed(product=checkride_prep)` |
| `checkride_prep_cta_click` / `checkride_prep_checkout_start` | Primary CTA clicked (fires both) | `checkout_started(product=checkride_prep, checkout_step=cta_click)` |
| `checkride_prep_secondary_cta_click` | Secondary/anchor-jump CTA clicked | none |
| `dpe_questions_page_view` | Page load, `dpe-questions.html` | none |
| `dpe_questions_cta_click` | CTA clicked | none |
| `lead_gen_download_page_view` | Page load, `checkride-guide-download.html` | none |
| `ground_school_cta_click` | Any GS CTA click (hero, class row, view-toggle tab) | `checkout_started(product=ground_school_class)` for the reservation path |
| `sign_up` (GA4 standard event) | Account created, `portal-login.html` | `registration_completed` |

---

## GA4 Enhanced Ecommerce `purchase`

A **separate** `gtag('event', 'purchase', ...)` call from `purchase_completed`
above — same four success-redirect blocks in `site/portal-stable.js`, fired
alongside (not instead of) `purchase_completed`.

**Properties:** `transaction_id` (the Stripe Checkout Session id — added in
this pass; previously absent, see below), `currency`, `value`, `items[]`
(`item_name`, `item_variant` where applicable, `price`, `quantity`).

**Expected frequency:** Exactly 1 per real transaction — enforced two ways
as of this pass: (1) a `localStorage` guard keyed on the same Stripe
session id used everywhere else on that success page, and (2) GA4's own
server-side de-duplication of ecommerce events sharing a `transaction_id`
within a property. **Before this pass, this call had neither** — no
`transaction_id` at all and no dedupe guard, unlike the Meta/`apexTrack`
calls sitting right next to it on the same success page — so a refresh or
back-forward-cache restore of a `?unlocked=1`/`?registered=1`/`?mockoral=1`/
`?groundschoolpack=1` URL could log the same sale's revenue to GA4 a second
(or Nth) time. **Historical GA4 revenue totals recorded before this fix may
still be inflated and were not and cannot be retroactively corrected** —
use the Marketing & Funnel dashboard's Revenue section (sourced from
`purchase_completed`'s own verified `price` property) for anything that
needs to be trustworthy.

---

## Server-side-only events — logged directly to `analytics_events`, no browser involved

No `apexTrack()` call exists for any of these; they're inserted directly
by Supabase Edge Functions (`create-free-account`, `send-lifecycle-emails`)
running on a cron/webhook, so they never reach GA4 or Meta at all.

| Event | Trigger |
|---|---|
| `seven_day_active_user` | Daily cron finds a profile active 7+ days after signup |
| `checkout_abandoned` | Daily cron finds a started-but-never-completed checkout session (`checkout_session_attempts`, no matching completion) |
| `activation_email_1_sent` … `_4_sent` | Each step of the new-member activation email sequence is sent — the server-side half of the `activation_email_N_clicked` events above |

---

## GA4 automatic events — not custom, not in `EVENT_ALLOWLIST` by design

`page_view` fires on every one of the ~204 pages carrying the base
`gtag.js` snippet, automatically, on `gtag('config', ...)` — no custom code
involved. GA4's Enhanced Measurement features (scroll, outbound clicks,
file downloads, site search) are a property-level toggle in GA4 Admin, not
something this codebase configures — see `ANALYTICS_MAINTENANCE_NOTES.md`
for the manual checklist.

---

## AA-UX-002 first-party engagement events (inactive until approved)

Defined in `shared/engagement/dictionary.json`, documented in
`docs/ux/AA-UX-002_ENGAGEMENT_EVENT_DICTIONARY.md`. Emitted by `site/engagement-events.js` (web) and
`mobile-expo/lib/engagement` (native) **only when their kill switches are on**. Both default to `off`.

These do **not** go through `apexTrack()` and are **not** in `EVENT_ALLOWLIST`: they go to `analytics_events` only,
never GA4 or Meta. Every row carries `properties.schema_version`, `platform`, `client_event_id` and `session_id`.

| Event | Platforms |
|---|---|
| `portal_section_viewed` | web |
| `next_action_shown` / `next_action_clicked` | web (native after the Home resolver) |
| `learning_content_started` / `learning_content_completed` | web, native |
| `practice_session_started` / `practice_session_completed` | web, native |
| `daily_drill_shown` / `daily_drill_started` / `daily_drill_completed` | native |
| `paywall_viewed` | web, native |
| `app_screen_viewed` | native |

No client purchase, checkout or registration event exists in this set; conversions are derived from payment tables
(`docs/ux/AA-UX-002_COHORT_QUERIES.sql` Q6–Q7).
