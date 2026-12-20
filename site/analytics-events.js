// Shared conversion-funnel event tracker for the Apex Advantage funnel:
// marketing site -> portal-login.html -> member portal.
//
// Before this file, gtag()/fbq() calls were scattered ad hoc across pages
// under inconsistent, page-specific names (e.g. "checkride_prep_cta_click"
// only on checkride-prep.html), and there was no way to query the funnel
// without pulling reports from GA4/Meta's own dashboards. apexTrack(name,
// props) fires the SAME named event to GA4 + Meta Pixel (when present)
// AND logs a row to the first-party `analytics_events` table (see
// supabase-portal-schema-v39.sql), so a simple SQL funnel report works
// without a GA4/Meta reporting-API integration. Requires portal-supabase.js
// to be loaded first for the DB write; gtag/fbq firing works without it.
//
// EVENT_ALLOWLIST documents every event name apexTrack() is actually
// called with somewhere in this codebase -- reconciled against a full
// grep of every apexTrack( call site (site/*.html, portal-stable.js) as
// of the analytics reliability pass, not carried forward from an older
// list. An unlisted name still fires (this is a console.warn, not a hard
// block -- see track() below), so this array is a data-quality/developer
// aid, not an enforcement gate: its only job is to stay an accurate map
// of what's real.
//
// Previously stale in two directions: this comment used to claim
// readiness_assessment_started/_completed had no real trigger yet ("those
// features don't exist yet") when readiness-assessment.html has fired
// both since the Readiness Assessment shipped; and the array itself was
// missing twelve event names already live in production (the whole
// readiness sub-funnel past _started/_completed, the Ground School
// schedule/class-select/reserve-form steps, the portal-activation-CTA
// pair, and content_deeplink_topic_matched). Also removed: six names with
// no apexTrack call anywhere in the repo (walkthrough_video_started/
// _completed, onboarding_completed, quiz_completed, refund_requested,
// ai_dpe_started, ground_school_calendar_viewed, ground_school_class_
// viewed, ground_school_full_pack_viewed, checkride_prep_viewed) --
// aspirational names for features that were never built this way, not
// real gaps.
//
// Scope: this list is specifically the custom funnel events apexTrack()
// sends to GA4 + Meta + analytics_events. It deliberately does NOT
// include: Meta's own standard events (apexTrackStandard() -- ViewContent,
// InitiateCheckout, Lead, CompleteRegistration -- go to Meta only, by
// design, see trackStandard() below); legacy page-specific gtag() calls
// that bypass apexTrack entirely (checkride_prep_page_view/_cta_click/
// _checkout_start/_secondary_cta_click, dpe_questions_page_view/
// _cta_click, lead_gen_download_page_view, ground_school_cta_click, the
// GA4-standard sign_up event -- all in site/checkride-prep.html,
// site/dpe-questions.html, site/checkride-guide-download.html,
// site/apex-advantage-private-pilot.html, site/portal-login.html); or
// GA4's own automatic events (page_view, scroll, session_start) or
// Enhanced Ecommerce purchase, none of which go through apexTrack.
// checkout_abandoned/seven_day_active_user/activation_email_N_sent are
// logged server-side directly to analytics_events (send-lifecycle-emails,
// create-free-account) with no client-side apexTrack call at all, so they
// stay out of this client-side list too -- see docs/
// ANALYTICS_EVENT_DICTIONARY.md for the complete picture across all of
// the above, client and server.
//
// Abandoned Checkout Recovery Repair (v152): checkout_recovery_1_sent/
// checkout_recovery_2_sent (send-lifecycle-emails' processAbandonedCheckouts/
// processAbandonedCheckoutsFollowup) and checkout_recovered (stripe-webhook,
// fired only once Stripe confirms a charge whose checkout_session_attempts
// row carries utm_campaign=abandoned_checkout) are the same kind of
// server-side-only event as checkout_abandoned above, for the same reason.
// checkout_recovery_1_clicked/checkout_recovery_2_clicked ARE real
// apexTrack() calls (site/portal-stable.js's recovery-email click-tracking
// IIFE) and are listed below alongside the rest.
(function () {
  var EVENT_ALLOWLIST = [
    // Marketing site / acquisition
    'landing_page_viewed', 'pricing_viewed', 'registration_started', 'registration_completed',
    'product_preview_viewed', 'checkout_started', 'purchase_completed',
    'early_access_cta_click',
    // Taylor flight-training landing page (flight-training-taylor.html) --
    // fired once per successful interest-list-form submission on that page.
    'landing_page_lead_submitted',
    // Project Takeoff Phase B, B2.1 local flight-training funnel taxonomy.
    // waitlist_form_started fires once per form on first field interaction
    // (script.js's wireWaitlistFormStarted()). flight_training_lead_created
    // is the backend-confirmed counterpart to landing_page_lead_submitted
    // above -- it only fires once capture-waitlist-lead's CRM write (the
    // authoritative persistence path, see that function's own header
    // comment) actually succeeds, not merely once the form was submitted.
    'waitlist_form_started', 'flight_training_lead_created',
    'instrument_cost_article_cta_click',
    'private_cost_article_cta_click',
    'training_estimator_viewed', 'training_estimator_program_selected',
    'training_estimator_preset_selected', 'training_estimator_interaction',
    'training_estimator_copied', 'training_estimator_printed', 'training_estimator_plan_clicked',
    // Abandoned Checkout Recovery Repair (v152) -- the _clicked half of the
    // checkout_recovery_N_sent/_clicked/checkout_recovered funnel (see the
    // header comment above for the full event list and which half of each
    // pair is server-side-only).
    'checkout_recovery_1_clicked', 'checkout_recovery_2_clicked',
    // Ground School funnel
    'ground_school_schedule_viewed', 'ground_school_class_selected', 'ground_school_reserve_form_opened',
    'ground_school_class_purchased',
    // Ground School conversion-redesign pass (site/apex-advantage-private-
    // pilot.html) -- IntersectionObservers on the new above-the-fold value
    // section and the full-course Checkride Prep bonus callout. CTA clicks
    // on this page already fire via the existing data-apx-cta/gtag()
    // click-tracking mechanism, so no new "*_cta_clicked" events were added.
    'ground_school_value_section_viewed', 'ground_school_checkride_bonus_viewed',
    // Curriculum booking UX pass (same file) -- fires when a visitor
    // actually opens a module's "See Available Dates" panel. Selecting a
    // session from that panel reuses the existing ground_school_class_
    // selected/ground_school_reserve_form_opened events verbatim (same
    // user action as the class grid), so only this one new event was
    // needed to complete the funnel.
    'ground_school_available_dates_opened',
    // Apex Advantage Mock Orals ($129/2-hour ACS-based product --
    // site/apex-advantage-mock-oral.html, portal.html's #mock-oral
    // section). mock_oral_session_started/mock_oral_session_completed
    // are instructor-side actions in the separate React admin app
    // (portal/src), which doesn't load this file -- those write to the
    // same analytics_events table directly instead of through
    // apexTrack(), so they exist in the data but not in this JS
    // allowlist. Documented together with these in
    // ANALYTICS_EVENT_DICTIONARY.md.
    'mock_oral_page_view', 'mock_oral_booking_started', 'mock_oral_checkout_started', 'mock_oral_purchase_completed',
    'mock_oral_booking_completed', 'mock_oral_intake_completed', 'mock_oral_report_viewed',
    'mock_oral_recheck_clicked', 'mock_oral_recheck_purchased',
    // Instructor-credibility + conversion pass -- the guest booking panel
    // (openMoBookingFlow/moWireSlotButtons in apex-advantage-mock-oral.html)
    // had two real invisible steps between "viewed the page" and "started
    // checkout": whether real open times actually loaded, and whether the
    // visitor picked one. mock_oral_cta_click (plain gtag, not in this
    // apexTrack pipeline) only confirms the button was clicked, not that
    // availability loaded or a slot was chosen -- these two close that gap
    // without duplicating it.
    'mock_oral_availability_viewed', 'mock_oral_slot_selected',
    // Conversion pass -- checkride-prep.html's checkout section now
    // cross-sells the Mock Oral ($129) to Checkride Prep buyers, since
    // the two products are complementary (question bank vs. live
    // rehearsal) rather than competing. checkride_prep_mock_oral_
    // crosssell_click (plain gtag, like mock_oral_cta_click above) just
    // confirms the cross-sell CTA was clicked.
    // Apex Advantage Private Instruction ($55/hour flat rate, every
    // certificate level -- replaces the discontinued group Ground
    // School product. site/apex-advantage-private-instruction.html,
    // portal.html's #private-instruction section). Same shape as the
    // Mock Oral events above (page view, availability/slot-selection
    // visibility, booking start/purchase); ground_school_* names above
    // are kept as-is for historical data continuity, not repurposed.
    'private_instruction_page_viewed', 'private_instruction_availability_viewed',
    'private_instruction_slot_selected', 'private_instruction_booking_started',
    'private_instruction_booking_purchased', 'private_instruction_cta_click', 'private_instruction_time_requested', 'home_cta_click', 'austin_cta_click',
    // Checkride Binder Builder landing page (site/apex-advantage-
    // checkride-binder.html) -- a feature spotlight for the digital
    // binder bundled into Checkride Prep, not a separate product. Its
    // CTA clicks reuse plain gtag() (data-apx-cta), the same pattern
    // mock-oral/airspace-mastery already use for their own click events,
    // so only the page-view needed a real apexTrack() name here.
    'checkride_binder_landing_page_view',
    // Readiness Assessment funnel (site/readiness-assessment.html)
    'readiness_assessment_viewed', 'readiness_assessment_started', 'readiness_question_answered',
    'readiness_assessment_completed', 'readiness_score_viewed', 'readiness_signup_started',
    'readiness_signup_completed', 'readiness_checkride_prep_clicked',
    // Readiness-to-Practice Activation (site/readiness-assessment.html) --
    // a free, short (~5 question) practice session offered directly from
    // the assessment results screen, reusing the same free question bank
    // the assessment itself draws from (never the paywalled DPE_DATA
    // bank). Each name below is a genuinely new, distinct journey moment,
    // not a duplicate of an existing one:
    //   readiness_results_viewed: the full-breakdown-with-CTA render
    //     itself (renderFullResults()). Distinct from readiness_score_
    //     viewed above, which fires at the score-REVEAL moment (sometimes
    //     pre-auth, behind the gate) -- this fires once, post-auth, when
    //     the full report (and the new practice CTA) actually renders.
    //   readiness_practice_cta_clicked / readiness_practice_started /
    //     readiness_practice_completed / readiness_practice_results_
    //     viewed: the new practice session's own click/start/finish/
    //     results-shown moments. Deliberately NOT named or merged with
    //     practice_started/practice_completed below -- those belong to
    //     the separate, paywalled Checkride Mode / DPE Rapid Fire
    //     feature (portal-stable.js startPractice()/endPractice()) and
    //     conflating the two would make that feature's own funnel
    //     unreadable.
    //   readiness_upgrade_offer_viewed / readiness_upgrade_clicked: the
    //     secondary Checkride Prep offer shown on the practice completion
    //     screen, for a visitor who does not yet own it. Never fired for
    //     an already-unlocked member, who sees a "continue" action
    //     instead of an upgrade pitch. checkout_started/purchase_completed
    //     need no new trigger here -- the click lands on the existing
    //     portal-login.html upgrade deep link, which already instruments
    //     checkout downstream.
    'readiness_results_viewed', 'readiness_practice_cta_clicked', 'readiness_practice_started',
    'readiness_practice_completed', 'readiness_practice_results_viewed',
    'readiness_upgrade_offer_viewed', 'readiness_upgrade_clicked',
    // Readiness -> Checkride Prep bridge (site/portal-stable.js,
    // enforceUpgradeDeepLink()/openUnlockModal()): fires only when a
    // member's own readiness_assessment_leads row exists, so the pitch
    // they see references their real score/weak areas. _offer_viewed is
    // the personalized-pitch equivalent of checkride_prep_upgrade_
    // modal_opened; _free_action_clicked is the "try something free
    // first" secondary link inside that same pitch.
    'readiness_checkride_prep_offer_viewed', 'readiness_free_action_clicked',
    // Readiness Plan card (site/portal-stable.js's renderReadinessPlanCard(),
    // fed by computeReadinessRoute()) -- Readiness Bridge Phase 3/4. Fires
    // once per view when the card itself becomes visible (any Foundation/
    // Active Prep/Imminent route) and once per view when its "Ready To Go
    // Further?" paid step becomes visible; the paid CTA click is its own
    // event. The free action's click deliberately reuses readiness_free_
    // action_clicked above (tagged source: 'readiness_plan_card') rather
    // than a new name, since it's the same real user action.
    'readiness_plan_viewed', 'readiness_paid_recommendation_viewed', 'readiness_paid_recommendation_clicked',
    // Low-commitment alternative on the same card (Growth Sprint Phase 0
    // follow-up) -- $19 Airspace Mastery offered alongside the $29
    // Checkride Prep pitch for members not ready to commit yet.
    'readiness_low_commitment_clicked',
    // Refer-a-Friend program (site/portal-stable.js) -- added because the
    // program had zero measurable funnel: 172 members have a code
    // auto-provisioned and zero have ever referred anyone, but neither the
    // Account page's "Refer a Friend" card nor the Dashboard promo banner
    // (added 2026-09-30 specifically to fix low visibility) fired a single
    // analytics event, so there was no way to tell "nobody saw it" from
    // "they saw it and declined" -- see ANALYTICS_EVENT_DICTIONARY.md.
    'referral_promo_banner_viewed', 'referral_link_copied', 'referral_promo_dismissed',
    // Post-purchase activation (portal-login.html)
    'portal_activation_cta_viewed', 'portal_activation_cta_clicked',
    // Member-upgrade deep link (?upgrade=checkride-prep) -- real triggers
    // in site/portal-stable.js's enforceUpgradeDeepLink().
    'checkride_prep_upgrade_deeplink_viewed', 'checkride_prep_upgrade_modal_opened',
    // Deep-linked content matching (site/portal-stable.js)
    'content_deeplink_topic_matched',
    // Portal activation + onboarding (site/portal-stable.js). onboarding_
    // viewed/completed and first_action_presented/completed +
    // activation_completed were added in the activation-optimization
    // pass -- onboarding_training_goal_saved/onboarding_focus_area_saved/
    // onboarding_first_training_started already covered training_stage_
    // selected/focus_area_selected/first_action_started, so those weren't
    // duplicated under new names (see ANALYTICS_EVENT_DICTIONARY.md).
    'portal_first_login', 'first_lesson_started', 'first_lesson_completed',
    'onboarding_viewed', 'onboarding_training_goal_saved', 'onboarding_focus_area_saved', 'onboarding_completed',
    'onboarding_first_training_started', 'first_action_presented', 'first_action_completed', 'activation_completed',
    // Ground School Module Workbook (site/portal-stable.js) -- scored
    // Knowledge Check quiz, per-module (get-module-companion-content /
    // module_quiz_attempts, supabase-portal-schema-v88.sql).
    'module_quiz_completed',
    // Free/paid conversion widgets (site/portal-stable.js)
    'upgrade_prompt_viewed', 'upgrade_prompt_clicked',
    // New Member Activation sequence -- real trigger in
    // site/portal-stable.js's activation-email click-tracking IIFE.
    // The _sent half of this funnel is logged server-side directly to
    // analytics_events (create-free-account/index.ts and
    // send-lifecycle-emails/index.ts's processNewMemberActivation), so
    // it deliberately isn't in this client-side allowlist.
    'activation_email_1_clicked', 'activation_email_2_clicked', 'activation_email_3_clicked', 'activation_email_4_clicked',
    // Apex Advantage Study Packs (site/apex-advantage-airspace-mastery.html,
    // portal.html's #study-packs section) -- generic study pack engine,
    // Airspace Mastery is Pack #1. Real triggers in site/portal-stable.js's
    // Study Pack module and the purchase-pixel IIFE for ?studypackunlocked=1.
    'study_pack_sales_page_view', 'study_pack_checkout_started', 'study_pack_purchase_completed',
    'study_pack_opened', 'study_pack_lesson_started', 'study_pack_lesson_completed',
    'study_pack_knowledge_check_completed', 'study_pack_scenario_submitted',
    'study_pack_checkride_corner_viewed', 'study_pack_mastery_attempted', 'study_pack_mastery_passed',
    'study_pack_resource_downloaded',
    // Today at Apex / daily training loop (site/portal-stable.js, Sprint 1
    // dashboard redesign). These are the genuinely missing canonical
    // student-product events identified in that sprint's audit -- names
    // that already had a real equivalent (module_completed ~=
    // module_quiz_completed above, first_training_action_presented/
    // started ~= first_action_presented/onboarding_first_training_started)
    // were deliberately NOT duplicated under a second name. Meaningful
    // training actions for the Weekly Active Learner metric (a student
    // active on >=2 distinct days in a rolling 7-day window) --
    // documented in the Sprint 1 report, not a new admin dashboard.
    'qotd_completed', 'practice_started', 'practice_completed',
    'resume_training_clicked', 'training_plan_action_clicked',

    // Sprint 2 — Digital Workbook + My Review Queue. workbook_response_saved
    // and confidence_rating_set fire from wireModuleCompanionRich()'s shared
    // rating/autosave wiring; workbook_response_saved is session-deduped
    // (see workbookResponseAnalyticsFired in portal-stable.js) so it fires
    // at most once per response per page load regardless of autosave
    // frequency. review_queue_viewed/review_session_started/
    // review_item_completed/review_session_completed fire from the My
    // Review Queue surface and review session flow.
    'workbook_response_saved', 'confidence_rating_set',
    'review_queue_viewed', 'review_session_started', 'review_item_completed', 'review_session_completed',

    // Sprint 3 -- unified ACS evidence + actionable Readiness. These track
    // interactions with the new Readiness Detail view, never renders of
    // it -- readiness_detail_viewed fires once per open (not per re-render
    // while data streams in), readiness_category_opened once per category
    // a member expands, readiness_action_clicked once per routed action
    // button. compute_readiness_snapshot() itself (the RPC) never emits
    // analytics on every run -- only these UI interaction points do.
    'readiness_detail_viewed', 'readiness_category_opened', 'readiness_action_clicked',

    // Sprint 4 -- instructor-ready Training Report, migrated onto the
    // unified v2 snapshot. training_report_viewed fires once per open
    // (the overlay opening, not per re-render while the snapshot/
    // aggregates load); training_report_printed on the toolbar's Print
    // button; training_report_priority_clicked once per routed "Areas
    // to Address" row action (reuses the same Sprint 3 routing
    // primitives Readiness Detail already tracks readiness_action_
    // clicked for, so no category/action-type payload is duplicated
    // here).
    'training_report_viewed', 'training_report_printed', 'training_report_priority_clicked',

    // Revenue Funnel + Attribution Integrity sprint -- Checkride Prep
    // checkout observability (Section 4). checkride_prep_offer_viewed is
    // the one canonical "the unlock modal opened" event, fired from every
    // openUnlockModal() call site regardless of trigger (dashboard locked
    // widget, sidebar, Training Plan task, deep link) -- previously only
    // the readiness-personalized path logged anything
    // (readiness_checkride_prep_offer_viewed, kept as-is for its existing
    // consumers) and the plain-pitch path logged nothing at all.
    // checkout_started (pre-existing name, reused per the "don't create
    // duplicate events" instruction -- see mock_oral_checkout_started/
    // study_pack_checkout_started for the established convention) now
    // also fires from the unlock modal's own "Unlock Now" button, closing
    // the real gap where a click that actually calls create-checkout-
    // session for Checkride Prep produced no analytics signal at all
    // until Stripe redirected back successfully. checkout_session_create_
    // failed and checkout_cancelled complete the lifecycle: the former
    // for a create-checkout-session request that errored or never
    // returned a URL, the latter for Stripe's own cancel_url return trip
    // (previously silent -- see the cancel-return IIFE in
    // site/portal-stable.js and create-checkout-session's updated
    // cancel_url for unlock-checkride-prep/signup-and-unlock-checkride-prep).
    'checkride_prep_offer_viewed', 'checkout_session_create_failed', 'checkout_cancelled',
    // Checkride Binder Builder (site/portal-stable.js) -- bundled into the
    // existing Checkride Prep unlock, no new entitlement. checkride_binder_
    // opened fires once per visit to the feature; _section_viewed once per
    // workbook section opened; _all_complete once, the first time every
    // one of the 20 master-checklist sections reads 100% complete.
    'checkride_binder_opened', 'checkride_binder_section_viewed', 'checkride_binder_all_complete',
    // Systems Lab (site/systems-lab/lib/track.js, docs/systems-lab-v0.2/
    // ANALYTICS_EVENT_REGISTER.md). Learning milestones only, each deduped
    // per page load: never per animation frame, slider move or hover.
    // _opened and _quiz_completed already fired from the labs but were
    // never listed, and before v0.2 the lab pages did not load this file,
    // so window.apexTrack was undefined there and no lab event was sent.
    'systems_lab_hub_viewed', 'systems_lab_opened', 'systems_lab_mode_entered',
    'systems_lab_lesson_started', 'systems_lab_lesson_resumed', 'systems_lab_lesson_completed',
    'systems_lab_quiz_completed', 'systems_lab_scenario_started', 'systems_lab_scenario_completed'
  ];

  // Checkride Prep Personalized Pitch A/B test (site/portal-stable.js) --
  // no new event names. checkride_prep_offer_viewed, readiness_checkride_
  // prep_offer_viewed, checkout_started, checkout_session_create_failed,
  // and purchase_completed all optionally carry two extra properties when
  // the member is part of the experiment population (has usable readiness
  // context, does not already own Checkride Prep):
  //   experiment: 'checkride_prep_personalized_pitch_v1'
  //   variant:    'control' | 'personalized'
  // A member with no usable readiness context never receives these
  // fields -- they are outside the experiment entirely, not "in the
  // control group." See CHECKRIDE_PREP_PITCH_EXPERIMENT_REPORT.md.

  // readiness-assessment.html/checkride-prep.html/apex-advantage.html etc.
  // are canonically served from apexaviationtx.com; the member portal
  // (portal.html/portal-login.html) is on advantage.apexaviationtx.com --
  // a DIFFERENT origin as far as localStorage is concerned. An anon_id
  // written on one was never readable on the other, so every visitor
  // whose journey crossed that boundary (readiness assessment -> signup
  // -> portal is the common case) silently got a brand-new, unrelated
  // anon_id the moment they landed on the portal subdomain -- funnel RPCs
  // saw two disconnected anonymous visitors instead of one real person.
  // A cookie scoped to the shared parent domain (.apexaviationtx.com) is
  // visible from both; localStorage is kept only as a same-origin cache
  // (avoids a cookie round-trip on repeat reads) and a fallback if
  // cookies are ever blocked.
  function cookieDomain() {
    return /(^|\.)apexaviationtx\.com$/.test(location.hostname) ? '.apexaviationtx.com' : null;
  }
  function getCookie(name) {
    try {
      var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
      return m ? decodeURIComponent(m[1]) : null;
    } catch (e) { return null; }
  }
  function setCookie(name, value, days) {
    try {
      var domain = cookieDomain();
      var expires = new Date(Date.now() + days * 86400000).toUTCString();
      document.cookie = name + '=' + encodeURIComponent(value) + ';expires=' + expires + ';path=/' + (domain ? ';domain=' + domain : '') + ';SameSite=Lax';
    } catch (e) { /* cookie write failed -- localStorage/in-memory fallback below still works for this page load */ }
  }
  function anonId() {
    try {
      // Cookie first (cross-subdomain source of truth); localStorage as a
      // same-origin cache AND as the migration path for a visitor whose
      // only existing anon_id predates this fix (promotes it to a cookie
      // instead of silently minting a new, unrelated id for them).
      var id = getCookie('apex_anon_id') || localStorage.getItem('apex_anon_id');
      if (!id) {
        id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2));
      }
      localStorage.setItem('apex_anon_id', id);
      setCookie('apex_anon_id', id, 395); // ~13 months -- matches GA4's own default _ga cookie lifetime convention
      return id;
    } catch (e) { return null; }
  }

  function deviceType() {
    var w = window.innerWidth || document.documentElement.clientWidth || 1024;
    if (w < 640) return 'mobile';
    if (w < 1024) return 'tablet';
    return 'desktop';
  }

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];

  // Acquisition & Revenue Attribution Repair -- click IDs survive even
  // when a platform strips/rewrites utm_ params on the redirect (a real,
  // observed gap: a tagged ad click with no utm_source at all still
  // carries fbclid/gclid, which is real channel signal we were
  // discarding). Same first-touch/last-touch persistence pattern as the
  // UTM_KEYS above -- captured only on a fresh landing, first-touch never
  // overwritten.
  var CLICK_ID_KEYS = ['fbclid', 'gclid', 'msclkid', 'ttclid', 'gbraid', 'wbraid'];

  function captureClickIdsAndReferrer(params) {
    var clickIds = {};
    var sawAny = false;
    CLICK_ID_KEYS.forEach(function (k) {
      var val = params.get(k);
      if (val) { clickIds[k] = val; sawAny = true; }
    });
    if (sawAny) {
      var json = JSON.stringify(clickIds);
      localStorage.setItem('apex_click_ids', json);
      if (!localStorage.getItem('apex_click_ids_first')) localStorage.setItem('apex_click_ids_first', json);
    }
    // document.referrer -- where the visitor actually came from (ad
    // platform, search engine, direct), distinct from apex_landing_page
    // (which URL on OUR site they landed on). Only written alongside a
    // fresh UTM/click-id touch, same "real new touch" gating as
    // apex_landing_page, so an internal in-app navigation never
    // overwrites it with an empty/same-origin referrer.
    try {
      if (document.referrer) {
        localStorage.setItem('apex_referrer', document.referrer);
        if (!localStorage.getItem('apex_referrer_first')) localStorage.setItem('apex_referrer_first', document.referrer);
      }
    } catch (e) { /* document.referrer blocked -- fine, omit */ }
    return sawAny;
  }

  // True only for the exact page load where a fresh utm_ param was seen
  // in the URL -- distinguishes "this visit is a new tagged touch" from
  // every other call to utmProps() that's just reading back whatever's
  // already in localStorage from an earlier visit. syncLastTouchIfFresh()
  // below uses this so an internal in-app navigation (portal section
  // switch, plain link click with no tracking params) never gets
  // mistaken for a new acquisition touch.
  var freshUtmSeenThisLoad = false;

  // Captures utm_source/medium/campaign/content/term (+ landing page +
  // timestamp) on every landing and remembers them in localStorage under
  // two separate sets of keys:
  //   apex_<utm_key>        -- latest touch, overwritten every time a new
  //                             UTM param shows up in the URL. Used for
  //                             "which campaign generated this purchase"
  //                             (attached to checkout attempts) and to
  //                             keep profiles.last_touch_* current for
  //                             members who return via a new tagged link
  //                             after signing up.
  //   apex_<utm_key>_first  -- first touch, written once and never
  //                             overwritten again. Used for "which ad
  //                             generated this member" (attached to
  //                             profiles at signup).
  // Both survive across pages/visits on the same origin via localStorage,
  // which is how a registration or checkout on a later page/visit still
  // carries the original traffic source instead of losing it after the
  // first hop.
  function utmProps() {
    var out = {};
    try {
      var params = new URLSearchParams(window.location.search);
      var sawFreshUtm = UTM_KEYS.some(function (k) { return params.has(k); });
      // Acquisition & Revenue Attribution Repair -- a tagged ad click that
      // arrives with NO utm_ params but a real click id (fbclid/gclid/...)
      // is still a genuine new touch; previously only a fresh utm_ param
      // counted, so this class of arrival silently never updated landing
      // page/timestamp/first-touch-anon-id at all.
      var sawFreshClickId = CLICK_ID_KEYS.some(function (k) { return params.has(k); });
      var sawFreshTouch = sawFreshUtm || sawFreshClickId;
      if (sawFreshUtm) {
        UTM_KEYS.forEach(function (k) {
          var val = params.get(k) || '';
          localStorage.setItem('apex_' + k, val);
          if (!localStorage.getItem('apex_' + k + '_first')) localStorage.setItem('apex_' + k + '_first', val);
        });
      }
      captureClickIdsAndReferrer(params);
      if (sawFreshTouch) {
        freshUtmSeenThisLoad = true;
        localStorage.setItem('apex_landing_page', window.location.href);
        localStorage.setItem('apex_last_touch_at', new Date().toISOString());
        if (!localStorage.getItem('apex_landing_page_first')) localStorage.setItem('apex_landing_page_first', window.location.href);
        if (!localStorage.getItem('apex_first_touch_at')) localStorage.setItem('apex_first_touch_at', new Date().toISOString());
        // Provenance: which anon_id was actually behind the first touch,
        // recorded directly (not just inferable later via
        // analytics_identity_map, which only links whatever anon_id is
        // active AT SIGNUP -- this captures it at the moment of the touch
        // itself, before any of that exists).
        if (!localStorage.getItem('apex_first_touch_anon_id')) {
          var firstTouchAnon = anonId();
          if (firstTouchAnon) localStorage.setItem('apex_first_touch_anon_id', firstTouchAnon);
        }
      }
      out.traffic_source = localStorage.getItem('apex_utm_source') || null;
      out.traffic_medium = localStorage.getItem('apex_utm_medium') || null;
      out.campaign = localStorage.getItem('apex_utm_campaign') || null;
      // Revenue Funnel + Attribution Integrity sprint: traffic_content/
      // traffic_term were captured into localStorage (apex_utm_content/
      // apex_utm_term, see the block above) since day one but never
      // actually attached to the per-event properties every apexTrack()
      // call sends -- content/term-level campaign reporting (e.g. "which
      // specific ad creative") was structurally impossible from event
      // data alone even though the raw values were sitting right there.
      // Purely additive: every existing consumer of utmProps()'s three
      // original keys is unaffected.
      out.traffic_content = localStorage.getItem('apex_utm_content') || null;
      out.traffic_term = localStorage.getItem('apex_utm_term') || null;
      // Acquisition & Revenue Attribution Repair -- click ids + referrer
      // attached to every event's properties, same additive spirit as
      // content/term above.
      var rawClickIds = localStorage.getItem('apex_click_ids');
      out.click_ids = rawClickIds ? JSON.parse(rawClickIds) : null;
      out.referrer = localStorage.getItem('apex_referrer') || null;
    } catch (e) { /* localStorage unavailable (private mode, etc.) -- fine, just omit */ }
    return out;
  }

  // Latest-touch UTM snapshot, for passing along to create-checkout-session
  // (persisted per-purchase on checkout_session_attempts -- see
  // supabase-portal-schema-v58.sql).
  function getUtm() {
    var out = {};
    try {
      UTM_KEYS.forEach(function (k) {
        out[k.replace('utm_', '')] = localStorage.getItem('apex_' + k) || null;
      });
    } catch (e) { /* localStorage unavailable -- omit */ }
    return out;
  }

  // If (and only if) THIS page load's URL carried a fresh utm_ param,
  // push the current latest-touch snapshot to the signed-in member's
  // profile (last_touch_* columns, supabase-portal-schema-v83.sql) so a
  // member who returns via a new tagged link well after signup doesn't
  // have that touch stranded in localStorage forever -- profiles.
  // signup_utm_* stays frozen at first touch on purpose; this is the
  // separate, updatable "most recent tagged visit" record. No-ops
  // silently if the visitor isn't signed in yet (pre-signup UTM already
  // rides along at signup time via getFirstTouchUtm(), below) or if
  // apexSupabase isn't loaded on this page.
  function syncLastTouchIfFresh() {
    try {
      if (!freshUtmSeenThisLoad || !window.apexSupabase) return;
      window.apexSupabase.auth.getSession().then(function (res) {
        var session = res && res.data && res.data.session;
        if (!session) return;
        var utm = getUtm();
        window.apexSupabase.rpc('update_last_touch_attribution', {
          p_source: utm.source, p_medium: utm.medium, p_campaign: utm.campaign,
          p_content: utm.content, p_term: utm.term,
          p_landing_page: localStorage.getItem('apex_landing_page') || window.location.href,
        }).catch(function () { /* best-effort -- a failed attribution sync must never block the page */ });
      }).catch(function () { /* no session -- fine, nothing to sync yet */ });
    } catch (e) { /* localStorage/apexSupabase unavailable -- fine, just skip */ }
  }

  // First-touch UTM snapshot, for passing along to create-free-account /
  // signup-and-unlock-* (persisted once on profiles.signup_utm_* -- see
  // supabase-portal-schema-v58.sql). Falls back to latest-touch if this
  // visitor's first-touch keys were never set (e.g. localStorage was
  // cleared between their first visit and signing up) -- a slightly
  // stale attribution is still more useful than none.
  function getFirstTouchUtm() {
    var out = {};
    try {
      UTM_KEYS.forEach(function (k) {
        out[k.replace('utm_', '')] = localStorage.getItem('apex_' + k + '_first') || localStorage.getItem('apex_' + k) || null;
      });
    } catch (e) { /* localStorage unavailable -- omit */ }
    return out;
  }

  // ── Referral (?ref=<code>) capture ──
  // The portal's "Refer a Friend" panel (site/portal-stable.js) already
  // generates shareable links like contact.html?ref=<CODE>, but nothing
  // in the codebase ever read that param -- referral attribution was
  // silently dead on arrival, for every referral ever shared, since the
  // feature shipped. Captured unconditionally the moment this script
  // loads (not tucked inside track(), unlike the UTM capture above,
  // which only runs as a side effect of an apexTrack() call happening to
  // fire on this exact page -- contact.html, where referral links
  // currently point, has no such call and would otherwise still lose it)
  // so it survives via localStorage to whatever page the visitor
  // eventually signs up on, same first-touch/never-overwritten pattern
  // as the UTM keys. Forwarded by portal-login.html's signup handler
  // into create-free-account, which calls record_referral_signup() --
  // see supabase-portal-schema-v73.sql.
  (function captureRef() {
    try {
      var ref = new URLSearchParams(window.location.search).get('ref');
      if (ref && /^[A-Za-z0-9_-]{1,40}$/.test(ref) && !localStorage.getItem('apex_ref_first')) {
        localStorage.setItem('apex_ref_first', ref);
      }
    } catch (e) { /* localStorage unavailable -- omit */ }
  })();

  function getFirstTouchRef() {
    try { return localStorage.getItem('apex_ref_first') || null; } catch (e) { return null; }
  }

  // First-touch landing page + timestamp, for create-free-account (see
  // getFirstTouchUtm() above for the matching source/medium/campaign/
  // content/term -- kept as a separate getter since it's new as of this
  // release and profiles.signup_utm_* predates it).
  function getFirstTouchLanding() {
    try {
      return {
        landing_page: localStorage.getItem('apex_landing_page_first') || null,
        at: localStorage.getItem('apex_first_touch_at') || null,
      };
    } catch (e) { return { landing_page: null, at: null }; }
  }

  // Acquisition & Revenue Attribution Repair -- click ids + referrer,
  // first-touch and latest-touch, same shape/reasoning as the UTM getters
  // above. Passed alongside utm_first/utm to create-free-account/
  // create-checkout-session so a click-id-only arrival (no utm_source at
  // all) is never silently lost.
  function getFirstTouchClickIds() {
    try {
      var raw = localStorage.getItem('apex_click_ids_first') || localStorage.getItem('apex_click_ids');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function getClickIds() {
    try {
      var raw = localStorage.getItem('apex_click_ids');
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function getFirstTouchReferrer() {
    try { return localStorage.getItem('apex_referrer_first') || localStorage.getItem('apex_referrer') || null; } catch (e) { return null; }
  }
  function getReferrer() {
    try { return localStorage.getItem('apex_referrer') || null; } catch (e) { return null; }
  }
  function getFirstTouchAnonId() {
    try { return localStorage.getItem('apex_first_touch_anon_id') || null; } catch (e) { return null; }
  }

  // "Signup-touch" -- whatever touch is actually active RIGHT NOW, at the
  // moment an account is being created, bundled as one snapshot distinct
  // from getFirstTouchUtm() (the visitor's very first-ever touch, which
  // this signup may be happening long after). The two are only ever the
  // SAME values when this is also this visitor's first visit -- that's
  // the common case, which is exactly why this distinction didn't exist
  // before: it only matters for the member who first found Apex organically
  // weeks ago, then actually converted off a later retargeting touch
  // (paid social, an email click) -- previously that retargeting touch
  // was invisible at signup time, visible only transiently in last-touch
  // localStorage. NULL fields throughout mean "no fresh tagged touch was
  // ever recorded for this browser," never fabricated.
  function getSignupTouch() {
    var utm = getUtm();
    return {
      source: utm.source, medium: utm.medium, campaign: utm.campaign, content: utm.content, term: utm.term,
      referrer: getReferrer(),
      click_ids: getClickIds(),
      landing_page: (function () { try { return localStorage.getItem('apex_landing_page') || null; } catch (e) { return null; } })(),
      at: (function () { try { return localStorage.getItem('apex_last_touch_at') || null; } catch (e) { return null; } })(),
    };
  }

  // Runs unconditionally at script load (same reasoning as captureRef()
  // above: a page that never happens to call apexTrack() this session --
  // e.g. a member landing straight on a portal section with no funnel
  // event firing yet -- must still capture a fresh utm_ param and sync it
  // to the profile rather than losing it).
  utmProps();
  syncLastTouchIfFresh();

  // apexTrack() is called inline in the middle of real signup/checkout
  // handlers (see portal-login.html) -- an uncaught throw here (a stray
  // mock without .from() in a test, a network hiccup, anything) would
  // abort the rest of that synchronous handler too, silently breaking
  // the actual redirect/success-view code that runs after the tracking
  // call. Tracking must never be able to take the product down with it,
  // so every bit of work below is wrapped defensively.
  // AA-UX-003 (#404), owner decision 2026-12-19: Google and Meta receive
  // only what ad attribution and conversion reporting need, never account
  // ids, browser ids, ad click ids, referrers, checkout session ids,
  // learning data (scores, readiness bands, categories, module/lesson ids,
  // checkride timing, answers) or free text. The first-party
  // analytics_events row below still gets every property (v187 controls
  // which profile it may claim). Everything not listed here is dropped,
  // and a listed string that looks like an id, email, URL or query string
  // is dropped too, so a careless call site can't leak one.
  var AD_PLATFORM_KEYS = [
    'traffic_source', 'traffic_medium', 'campaign', 'traffic_content', 'traffic_term', 'device_type',
    'product', 'tier', 'price', 'checkout_step', 'pack_id', 'certificate_type',
    'location', 'source', 'source_context', 'landing_page', 'destination', 'program',
    'content', 'mode', 'surface', 'feature', 'widget', 'trigger', 'experiment', 'variant', 'cta_variant',
    'view_mode', 'has_availability', 'slots_count',
  ];
  var ID_LIKE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|@|:\/\/|[?&][^=\s]*=|^cs_/i;
  function adPlatformProps(props) {
    var out = {};
    for (var i = 0; i < AD_PLATFORM_KEYS.length; i++) {
      var key = AD_PLATFORM_KEYS[i];
      var value = props[key];
      if ((typeof value === 'number' && isFinite(value)) || typeof value === 'boolean') out[key] = value;
      else if (typeof value === 'string' && value.length > 0 && value.length <= 100 && !ID_LIKE.test(value)) out[key] = value;
    }
    return out;
  }

  function track(eventName, properties) {
    try {
      if (EVENT_ALLOWLIST.indexOf(eventName) === -1) {
        console.warn('apexTrack: "' + eventName + '" is not in the funnel EVENT_ALLOWLIST — add it to site/analytics-events.js if this is a real new funnel step.');
      }

      var props = utmProps();
      props.device_type = deviceType();
      if (properties) {
        for (var k in properties) if (properties.hasOwnProperty(k)) props[k] = properties[k];
      }

      var adProps = adPlatformProps(props);
      if (window.gtag) gtag('event', eventName, adProps);
      if (window.fbq) fbq('trackCustom', eventName, adProps);

      if (window.apexSupabase && typeof window.apexSupabase.from === 'function') {
        window.apexSupabase.from('analytics_events').insert({
          event_name: eventName,
          anon_id: anonId(),
          profile_id: props.profile_id || null,
          properties: props,
        }).then(function (res) {
          if (res && res.error) console.error('apexTrack: analytics_events insert failed', res.error);
        }).catch(function (e) { console.error('apexTrack: analytics_events insert threw', e); });
      }
    } catch (e) {
      console.error('apexTrack: tracking "' + eventName + '" failed, continuing anyway', e);
    }
  }

  // Fires a standard Meta Pixel event (ViewContent, Lead,
  // CompleteRegistration, InitiateCheckout) via fbq('track', ...) --
  // deliberately separate from apexTrack/trackCustom above. Meta's own
  // ad-optimization and reporting treat "standard" events specially
  // (they're what Ads Manager's built-in conversion picker expects), so
  // these fire under their real Meta name rather than being folded into
  // the custom funnel-event system. No analytics_events DB write here on
  // purpose -- apexTrack already logs the equivalent funnel-shaped event
  // (registration_started/registration_completed/checkout_started etc.)
  // for first-party reporting; this is purely the Meta-side signal.
  // Purchase itself is NOT included here -- it already has its own
  // dedup-by-session_id handling inline in portal-stable.js/
  // portal-login.html and must stay that way to avoid double-counting
  // revenue.
  function trackStandard(eventName, properties) {
    try {
      // Meta standard events carry content_name/value/currency only.
      var standard = {};
      var src = properties || {};
      if (typeof src.content_name === 'string' && src.content_name.length <= 100 && !ID_LIKE.test(src.content_name)) standard.content_name = src.content_name;
      if (typeof src.value === 'number' && isFinite(src.value)) standard.value = src.value;
      if (typeof src.currency === 'string' && /^[A-Z]{3}$/.test(src.currency)) standard.currency = src.currency;
      if (window.fbq) fbq('track', eventName, standard);
    } catch (e) {
      console.error('apexTrackStandard: tracking "' + eventName + '" failed, continuing anyway', e);
    }
  }

  window.apexTrack = track;
  window.apexTrackStandard = trackStandard;
  window.apexAdPlatformProps = adPlatformProps; // exposed for tests and QA
  window.apexGetUtm = getUtm;
  window.apexGetFirstTouchUtm = getFirstTouchUtm;
  window.apexGetFirstTouchRef = getFirstTouchRef;
  window.apexGetFirstTouchLanding = getFirstTouchLanding;
  window.apexSyncLastTouchIfFresh = syncLastTouchIfFresh;
  window.apexGetAnonId = anonId;
  window.apexGetFirstTouchClickIds = getFirstTouchClickIds;
  window.apexGetClickIds = getClickIds;
  window.apexGetFirstTouchReferrer = getFirstTouchReferrer;
  window.apexGetReferrer = getReferrer;
  window.apexGetFirstTouchAnonId = getFirstTouchAnonId;
  window.apexGetSignupTouch = getSignupTouch;
})();
