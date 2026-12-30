(function () {
  'use strict';

  /* ── Checkride Prep Personalized Pitch A/B test ───────────────────
     Revenue Funnel + Attribution Integrity sprint's follow-up
     recommendation: does showing the existing weak-area-personalized
     pitch (previously shown to 100% of eligible members, every time)
     more consistently actually move modal-open -> checkout-started
     conversion, versus today's generic pitch? One experiment, one
     treatment arm, 50/50. See openUnlockModal() further down for where
     this is applied, and CHECKRIDE_PREP_PITCH_EXPERIMENT_REPORT.md for
     the full design. Declared here, at the very top of the file, rather
     than alongside openUnlockModal(), for purchase attribution. */
  var CHECKRIDE_PREP_PITCH_EXPERIMENT = 'checkride_prep_personalized_pitch_v1';

  // Deterministic 50/50 bucketing -- a pure function of (experiment key,
  // subject id), so the SAME member lands in the SAME bucket on every
  // modal open, every page refresh, every session, and even weeks later
  // at purchase time -- with no server round trip, no new table, and
  // nothing stored client-side to lose or tamper with. Never derive a
  // variant from Math.random() or anything else that can change between
  // calls for the same member. FNV-1a, 32-bit -- a standard, well-
  // distributed non-cryptographic hash; cryptographic strength is
  // irrelevant here, only stable, even distribution across the two
  // buckets is.
  function experimentVariant(experimentKey, subjectId) {
    if (!subjectId) return null;
    var str = experimentKey + ':' + subjectId;
    var hash = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = (hash * 0x01000193) >>> 0;
    }
    return (hash % 100) < 50 ? 'control' : 'personalized';
  }

  // Best-effort only -- recovers which experiment bucket a Checkride Prep
  // purchaser was in, purely from their own profile id, using the SAME
  // deterministic bucketing function the modal used when it opened (no
  // stored/threaded state needed -- see experimentVariant() above). Only
  // tags the purchase when this profile actually has usable readiness
  // context (the same test openUnlockModal() below already runs before
  // ever showing personalized copy), so a purchaser outside the
  // experiment population is never mislabeled with a variant. Every step
  // is wrapped so a lookup failure here can never block the real purchase
  // tracking that calls it.
  function resolveCheckridePrepPitchExperimentTag() {
    if (!window.apexSupabase) return Promise.resolve(null);
    try {
      return apexSupabase.auth.getUser().then(function (userRes) {
        var uid = userRes && userRes.data && userRes.data.user && userRes.data.user.id;
        if (!uid) return null;
        return apexSupabase.from('readiness_assessment_leads')
          .select('weakest_category_1, weakest_category_2')
          .eq('profile_id', uid)
          .order('created_at', { ascending: false })
          .limit(1)
          .then(function (res) {
            var lead = res && res.data && res.data[0];
            var hasUsableContext = !!(lead && (lead.weakest_category_1 || lead.weakest_category_2));
            if (!hasUsableContext) return null;
            return { experiment: CHECKRIDE_PREP_PITCH_EXPERIMENT, variant: experimentVariant(CHECKRIDE_PREP_PITCH_EXPERIMENT, uid) };
          }, function () { return null; });
      }, function () { return null; });
    } catch (e) {
      return Promise.resolve(null);
    }
  }

  /* ── Checkout cancelled — Checkride Prep ───────────────────────
     Revenue Funnel + Attribution Integrity sprint (Section 4). Stripe's
     own cancel_url return trip for the unlock-checkride-prep and
     signup-and-unlock-checkride-prep purposes now carries
     ?checkout_cancelled=1&product=checkride_prep (create-checkout-session
     /index.ts) -- previously this landed the member back on the
     dashboard with zero analytics signal at all, leaving no way to tell
     "started checkout, then backed out" apart from "never started
     checkout." Runs unconditionally at load like the purchase-pixel IIFEs
     above, since a cancelled checkout can land a signed-out visitor here
     too (signup-and-unlock-checkride-prep's cancel_url is portal-
     login.html, not portal.html -- see that page's own copy of this
     block). No dedupe needed: a cancel return trip is a one-shot
     navigation, not a page a browser would realistically reload with the
     same query string still attached, and even a rare double-count here
     carries no revenue-accuracy risk the way purchase_completed does. */
  (function () {
    var params = new URLSearchParams(window.location.search);
    if (params.get('checkout_cancelled') !== '1') return;
    var product = params.get('product') || 'unknown';
    if (window.apexTrack) apexTrack('checkout_cancelled', { product: product });
    params.delete('checkout_cancelled');
    params.delete('product');
    var cleanedSearch = params.toString();
    if (history.replaceState) history.replaceState(null, '', window.location.pathname + (cleanedSearch ? '?' + cleanedSearch : '') + window.location.hash);
  })();

  /* ── New Member Activation email click tracking ───────────────
     activation_email_N_sent is logged server-side (create-free-account
     and send-lifecycle-emails' processNewMemberActivation both write
     directly to analytics_events, same pattern as checkout_abandoned).
     This is the _clicked half of that funnel -- fires once per page load
     whenever the arriving URL still carries the utm_campaign=
     new_member_activation marker, whether that's a direct hit (member
     already had a session) or the tail end of a logged-out round trip
     through portal-login.html/portal-reset-password.html, both of which
     now forward these same UTM params rather than dropping them (see
     portalDestUrl() and portal-reset-password.html's reset handler).
     Independent of the auth guard below, same reasoning as the Purchase-
     tracking IIFEs above: this only needs the URL, not a signed-in
     session, and must still fire even if this exact load is the one that
     gets bounced to login. */
  (function () {
    var params = new URLSearchParams(window.location.search);
    if (params.get('utm_campaign') !== 'new_member_activation') return;
    var content = params.get('utm_content') || '';
    var match = /^welcome_([1-4])$/.exec(content);
    if (!match || !window.apexTrack) return;
    apexTrack('activation_email_' + match[1] + '_clicked', {});
  })();

  /* ── Abandoned Checkout Recovery Repair (v152): recovery-email click
     tracking ───────────────────────────────────────────────────
     Same shape as the activation-email click tracking immediately above --
     checkout_recovery_N_sent is logged server-side (send-lifecycle-emails'
     processAbandonedCheckouts/processAbandonedCheckoutsFollowup, straight
     to analytics_events). This is the _clicked half: fires once per page
     load whenever the arriving URL still carries utm_campaign=
     abandoned_checkout&utm_content=recovery_1|recovery_2 (see
     abandonedCheckoutCtaUrl() in that same file), whether this is a direct
     hit or the tail end of a logged-out round trip through
     portal-login.html. Independent of the auth guard below, same
     reasoning as the activation-email IIFE. checkout_recovered (the
     actual completed-purchase event) is separate and fires server-side
     from stripe-webhook only once Stripe confirms the charge -- this
     event is just "they clicked," never conflated with "they bought." */
  (function () {
    var params = new URLSearchParams(window.location.search);
    if (params.get('utm_campaign') !== 'abandoned_checkout') return;
    var content = params.get('utm_content') || '';
    var match = /^recovery_([12])$/.exec(content);
    if (!match || !window.apexTrack) return;
    apexTrack('checkout_recovery_' + match[1] + '_clicked', {});
  })();

  /* ── Auth guard — real Supabase session + profile ────────────── */
  var member = null;
  var accessToken = null;

  // Phase 9B.1: builds and navigates to the exact same login URL the
  // no-session branch below has always produced -- preserving the
  // ?upgrade=checkride-prep deep link, the #hash-based dest (every
  // lifecycle/activation email link), the Ground School ?registered=1
  // purchase context, and every utm_* param. Factored out (unchanged
  // logic, just given a name) so the new stale-refresh-token recovery
  // path a few lines down can route through the identical redirect
  // instead of duplicating this block.
  function redirectToLoginPreservingContext() {
    var deepLinkParams = new URLSearchParams(window.location.search);
    var loginUrl = 'portal-login.html';
    var loginQs = [];
    if (deepLinkParams.get('upgrade') === 'checkride-prep') {
      loginQs.push('dest=checkride-prep');
    } else if (deepLinkParams.get('registered') === '1') {
      // GS -> Portal Growth Funnel, section 3 -- an anonymous $25 Ground
      // School purchaser (checkout never requires an account) landing
      // here with no session used to lose every bit of purchase context
      // right at this point: only dest/UTMs forwarded below, silently
      // dropping registered=1, amount_cents, class_title/class_when,
      // email, and name. Forwarding them lets portal-login.html show
      // real "You're booked for X on Y" copy and a prefilled signup
      // form instead of a bare, contextless login screen.
      loginQs.push('dest=ground-school', 'registered=1');
      ['amount_cents', 'class_title', 'class_when', 'email', 'name'].forEach(function (k) {
        if (deepLinkParams.has(k)) loginQs.push(k + '=' + encodeURIComponent(deepLinkParams.get(k)));
      });
    } else if (window.location.hash) {
      var hashDest = window.location.hash.slice(1);
      if (/^[a-z0-9-]{1,60}$/.test(hashDest)) loginQs.push('dest=' + hashDest);
      // Enrollment intent keeps its entry source through sign-in/sign-up.
      if (hashDest === 'membership' && deepLinkParams.has('source')) loginQs.push('source=' + encodeURIComponent(deepLinkParams.get('source')));
    }
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach(function (k) {
      if (deepLinkParams.has(k)) loginQs.push(k + '=' + encodeURIComponent(deepLinkParams.get(k)));
    });
    if (loginQs.length) loginUrl += '?' + loginQs.join('&');
    window.location.href = loginUrl;
  }

  // Phase 9B.1: same narrow classifier semantics already reviewed in
  // portal/src/lib/authErrors.js (the React portal's equivalent fix) --
  // recognizes only the documented Supabase Auth codes for a refresh
  // token that can never succeed again, via the public AuthApiError shape
  // (.name/.code/.message), never a private/internal API. Reimplemented
  // locally rather than shared via import: this file is a classic
  // non-module browser script with no bundler, and introducing one just
  // to share ~10 lines would be a bigger change than the fix itself.
  function isStaleRefreshTokenError(error) {
    if (!error || error.name !== 'AuthApiError') return false;
    if (error.code === 'refresh_token_not_found' || error.code === 'refresh_token_already_used') return true;
    return typeof error.message === 'string' && /refresh token not found/i.test(error.message);
  }

  var authReady = apexSupabase.auth.getSession().then(function (res) {
    var session = res.data.session;

    if (!session && isStaleRefreshTokenError(res.error)) {
      // Confirmed-dead refresh token (production logs: refresh_token_not_found).
      // Clear only this browser/device's local Supabase auth state, then
      // follow the exact same login redirect the ordinary no-session path
      // already uses below -- deep-link/UTM/registration context survives
      // identically either way, and no raw Supabase error is ever shown.
      return apexSupabase.auth.signOut({ scope: 'local' }).catch(function () {
        // Best-effort cleanup only -- the redirect below still runs
        // regardless of whether this network call itself completes.
      }).then(function () {
        redirectToLoginPreservingContext();
        return Promise.reject('no-session');
      });
    }

    if (!session) {
      // Ordinary no-session -- this also covers a transient/network
      // getSession() error that isn't a confirmed stale token (not
      // classified above): no signOut is called, nothing stored locally
      // is destroyed, the visitor just sees the normal login screen with
      // their destination/deep-link/UTM context preserved, same as today.
      redirectToLoginPreservingContext();
      return Promise.reject('no-session');
    }

    accessToken = session.access_token;
    return apexSupabase.from('profiles').select('*').eq('id', session.user.id).single().then(function (profRes) {
      var profile = profRes.data;
      member = {
        id: session.user.id,
        name: (profile && profile.full_name) || session.user.email,
        email: (profile && profile.email) || session.user.email,
        role: profile && profile.role,
        certificateStatus: (profile && profile.certificate_status) || 'None',
        memberSince: profile && profile.created_at,
        checkridePrepUnlocked: false,
        groundSchoolPackUnlocked: false,
        serverAccessKnown: false,
        serverAccess: null,
        checkrideTiming: profile && profile.checkride_timing,
        trainingStage: profile && profile.training_stage,
        primaryFocusArea: profile && profile.primary_focus_area,
        currentRating: (profile && profile.current_rating) || 'private',
        nextRatingInterest: profile && profile.next_rating_interest,
        totalXp: (profile && profile.total_xp) || 0,
        currentRank: (profile && profile.current_rank) || 'student_pilot',
        streakFreezesBanked: (profile && profile.streak_freezes_banked) || 0,
        hasMembership: false,
        // Set from email-preferences.html (self-update RLS on profiles,
        // no new policy needed). Gates checkWeakAreaEmail() below, the
        // one client-triggered send that's marketing/engagement rather
        // than a milestone tied to something the member actually did --
        // same split send-lifecycle-emails/index.ts's server-side cron
        // follows for its own weak-area sequence.
        emailMarketingOptOut: !!(profile && profile.email_marketing_opt_out)
      };
      return loadServerAccessWithRetry().then(function () {
        populateMember();
        applyUnlockState();
        applyUnlockPricing();
        // Fire-and-forget: loads this member's own readiness-assessment
      // result (if any) as early as possible in the session, so every
      // unlock-modal trigger point -- not just the one-shot
      // ?upgrade=checkride-prep deep link -- can show the personalized
      // "train your weak areas" pitch instead of the generic one. See
      // loadMemberReadinessContext()/openUnlockModal(). Also re-renders
      // the Readiness Plan card once this resolves -- initPortalData()'s
      // own renderReadinessPlanCard() call can run before this fetch
      // completes, and a fire-and-forget promise that resolves after the
      // first render must not leave the card permanently hidden for a
      // fresh Readiness signup (Test 1).
      loadMemberReadinessContext().then(function () { renderReadinessPlanCard(); });
      // Fire-and-forget: feeds the 7-day inactivity nudge
      // (send-lifecycle-emails, Phase 3) a real "last seen" signal.
      // Once per page load is enough — this isn't a click-tracking beacon.
      apexSupabase.from('profiles').update({ portal_last_active_at: new Date().toISOString() }).eq('id', member.id);
      // Server-authoritative XP for opening today's Dispatch (+5, once
      // per member-local day -- see log_daily_dispatch_open() in
      // supabase-portal-schema-v47.sql). Fire-and-forget, same as above;
      // a failure here should never block the portal from loading.
      apexSupabase.rpc('log_daily_dispatch_open').then(function (res) {
        if (res && res.error) console.warn('log_daily_dispatch_open failed:', res.error);
      });
      return Promise.all([loadPremiumContent(), loadMembershipCapability()]).then(function () {
        return initPortalData();
      });
      });
    });
  }).catch(function (e) { if (e !== 'no-session') console.error(e); });

  // One automatic retry for a transient get-portal-access failure (cold
  // start, brief network drop). A failure is still never treated as access:
  // if the retry also fails the result stays "unknown" and gated sections
  // stay locked, exactly as before.
  var ACCESS_RETRY_DELAY_MS = 1200;
  function loadServerAccessWithRetry() {
    return loadServerAccess().then(function (ok) {
      if (ok) return;
      return new Promise(function (resolve) { setTimeout(resolve, ACCESS_RETRY_DELAY_MS); }).then(loadServerAccess).then(function () {});
    });
  }

  function loadServerAccess() {
    member.serverAccessKnown = false;
    return apexSupabase.functions.invoke('get-portal-access', {
      headers: { Authorization: 'Bearer ' + accessToken },
      body: {},
    }).then(function (res) {
      var access = res && res.data && res.data.access;
      if (res.error || !access || !access.checkridePrep || !access.groundSchool || !access.membership ||
          !Array.isArray(access.groundSchool.moduleIds) || !Array.isArray(access.checkridePrep.certificateKeys)) {
        throw new Error('Server access result unavailable');
      }
      member.serverAccess = access;
      member.serverAccessKnown = access.serverAccessKnown === true;
      member.checkridePrepUnlocked = access.checkridePrep.unlocked === true;
      member.groundSchoolPackUnlocked = access.groundSchool.packUnlocked === true;
      member.hasMembership = access.membership.active === true;
      var askNav = document.getElementById('askAndrewNavItem');
      if (askNav && member.hasMembership) askNav.hidden = false;
      return true;
    }).catch(function (error) {
      // Unknown access is never treated as access. This also prevents a
      // stale profile flag or a transient endpoint failure from opening a
      // gated section while the authoritative result is unavailable.
      member.serverAccess = null;
      member.serverAccessKnown = false;
      member.checkridePrepUnlocked = false;
      member.groundSchoolPackUnlocked = false;
      member.hasMembership = false;
      console.error('loadServerAccess failed:', error);
      return false;
    });
  }

  /* ── Membership capability check — for gating Membership-exclusive
     sections (Ask Andrew) client-side. Same "UI convenience, not the
     security boundary" caveat as loadPremiumContent below: the real
     enforcement is ai-cfi-chat's requireCapability() check against
     get_member_capabilities() server-side (supabase-portal-schema-v51/
     v53.sql). Admins always pass client-side too, matching every other
     gated section in this file. */
  function loadMembershipCapability() {
    return Promise.resolve(member.serverAccessKnown && member.hasMembership === true);
  }

  /* ── Premium content — fetched server-side, never bundled here ──
     DPE_DATA/CATEGORY_META/QUICK_REF/FRAMEWORK_LESSON/CHECKRIDE_DAY_LESSON
     start empty above. get-premium-content only returns real content if
     the caller's own account has checkride_prep_unlocked = true (403
     otherwise) — this is the actual server-side enforcement; the nav
     gating in showSection() is a UI convenience on top of it, not the
     security boundary. */
  function loadPremiumContent() {
    if (!member.checkridePrepUnlocked) return Promise.resolve();

    return apexSupabase.functions.invoke('get-premium-content', {
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (res.error || !res.data) {
        extractInvokeError(res).then(function (msg) { console.error('loadPremiumContent failed:', msg); });
        return;
      }
      var data = res.data;

      (data.categories || []).forEach(function (c) {
        CATEGORY_META[c.id] = { label: c.label, section: c.section_label, intro: c.intro };
      });

      DPE_DATA.length = 0;
      (data.questions || []).slice().sort(function (a, b) { return a.sort_order - b.sort_order; }).forEach(function (q) {
        DPE_DATA.push({
          id: q.id, section: q.category, q: q.question, model: q.model_answer,
          mistakes: q.common_mistakes, evaluating: q.dpe_evaluating, acs: q.acs_reference,
          application: q.real_world_application
        });
      });
      DPE_DATA.forEach(function (item) { item.sectionLabel = CATEGORY_META[item.section].label; });

      SCENARIO_IDS.length = 0;
      (data.questions || [])
        .filter(function (q) { return q.is_scenario; })
        .sort(function (a, b) { return a.scenario_order - b.scenario_order; })
        .forEach(function (q) { SCENARIO_IDS.push(q.id); });
      SCENARIOS.length = 0;
      SCENARIO_IDS.forEach(function (id) {
        var q = DPE_DATA.filter(function (d) { return d.id === id; })[0];
        if (!q) return;
        SCENARIOS.push({ id: 'scenario-' + q.id, sourceId: q.id, category: q.section, tag: q.sectionLabel, title: q.q, brief: q.application, model: q.model, mistakes: q.mistakes, evaluating: q.evaluating, acs: q.acs });
      });

      QUICK_REF.length = 0;
      (data.quickReference || []).slice().sort(function (a, b) { return a.sort_order - b.sort_order; }).forEach(function (s) {
        QUICK_REF.push({ id: s.id, title: s.title, subtitle: s.subtitle, rows: s.rows });
      });

      (data.lessons || []).forEach(function (l) {
        var target = l.id === FRAMEWORK_LESSON.id ? FRAMEWORK_LESSON : (l.id === CHECKRIDE_DAY_LESSON.id ? CHECKRIDE_DAY_LESSON : null);
        if (!target) return;
        target.title = l.title;
        target.meta = l.meta;
        target.parts = l.parts;
      });
      // computeQotdQuestion() now runs once, in initPortalData() below,
      // after this and loadMembershipCapability() have both resolved --
      // no need to pre-populate it here too.
    }).catch(function (err) { console.error('loadPremiumContent error', err); });
  }

  apexSupabase.auth.onAuthStateChange(function (event) {
    if (event === 'SIGNED_OUT') window.location.href = 'portal-login.html';
  });

  function initials(name) {
    var parts = name.trim().split(/\s+/);
    var i = parts[0] ? parts[0][0] : '';
    var j = parts.length > 1 ? parts[parts.length - 1][0] : '';
    return (i + j).toUpperCase();
  }

  function firstName(name) {
    return name.trim().split(/\s+/)[0];
  }

  function populateMember() {
    document.getElementById('topbarAvatar').textContent = initials(member.name);
    document.getElementById('topbarName').textContent = firstName(member.name);
    document.getElementById('welcomeHeading').textContent = ApexCommandCenter.welcomeHeading(member.name);
    renderWelcomeStage();
    document.getElementById('accountAvatar').textContent = initials(member.name);
    document.getElementById('accountName').textContent = member.name;
    document.getElementById('accountEmail').textContent = member.email;
    document.getElementById('accountRole').textContent = member.role ? member.role.charAt(0).toUpperCase() + member.role.slice(1) : '—';
    document.getElementById('accFullName').value = member.name;
    document.getElementById('accCertGoal').value = member.certificateStatus;
    var since = member.memberSince ? new Date(member.memberSince) : new Date();
    document.getElementById('memberSince').textContent = since.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }

  // Compact header: shows the self-reported training stage when known (the
  // real profiles.training_stage onboarding answer), a plain fallback when not.
  function renderWelcomeStage() {
    var el = document.getElementById('welcomeStage');
    if (!el || !member) return;
    var label = ApexCommandCenter.stageLabel(member.trainingStage);
    el.hidden = false;
    el.textContent = label ? 'Training stage: ' + label : 'Training stage: not set yet';
    el.classList.toggle('cc-stage--unset', !label);
  }

  /* ── Toast ──────────────────────────────────────────────────── */
  var toastEl = document.getElementById('portalToast');
  var toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2600);
  }

  /* ── Section navigation ─────────────────────────────────────── */
  var navItems = document.querySelectorAll('.portal-nav__item[data-section]');
  var sections = document.querySelectorAll('.portal-section');
  var sidebar = document.getElementById('portalSidebar');
  var overlay = document.getElementById('sidebarOverlay');

  var GATED_SECTIONS = ['checkride-prep', 'dpe-library', 'ai-dpe-practice', 'scenarios', 'progress', 'vault', 'missions', 'pilot-journey', 'checkride-binder'];

  function showSection(id) {
    if (!document.getElementById('section-' + id)) id = 'dashboard';
    if (member && !member.checkridePrepUnlocked && GATED_SECTIONS.indexOf(id) !== -1) {
      // Deny access, but don't leave the (empty) gated section active behind
      // the modal -- fall through to dashboard just like the guided-notes/
      // ask-andrew guards below, instead of returning with the gate check's
      // target section still marked .active from a stale earlier call.
      closeSidebar();
      openUnlockModal();
      id = 'dashboard';
    }
    // Module Workbook requires real access to at least one Ground School
    // module -- a member who hasn't bought anything (e.g. clicked a stale
    // link, or called this from the console) gets bounced to the
    // dashboard instead of ever seeing the section become active. The other
    // half of this guard is enforceGuidedNotesAccess(), which catches the
    // same case on first page load, before member data is known yet. Real
    // enforcement is still server-side -- see requireModuleAccess().
    if (id === 'guided-notes' && member && !hasAnyModuleAccess()) id = 'dashboard';
    // Group Ground School is fully discontinued -- no new registration is
    // offered anywhere, so a member with no existing history has nothing
    // to do here. The other half of this guard is enforceGroundSchoolAccess(),
    // which catches a bookmarked/typed #ground-school hash on first page
    // load, before member data is known yet.
    if (id === 'ground-school' && member && !hasGroundSchoolHistory()) id = 'dashboard';
    // Ask Andrew is an All-Access benefit. ai-cfi-chat enforces it server-side.
    if (id === 'ask-andrew' && member && member.role !== 'admin' && !member.hasMembership) id = 'dashboard';
    sections.forEach(function (s) { s.classList.toggle('active', s.id === 'section-' + id); });
    navItems.forEach(function (b) {
      var isActive = b.dataset.section === id;
      b.classList.toggle('active', isActive);
      if (isActive) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    revealActiveNavItem();
    window.scrollTo(0, 0);
    if (history.replaceState) history.replaceState(null, '', '#' + id);
    closeSidebar();
    if (!member) return;
    runSectionEnterEffects(id);
  }
  window.apexShowSection = showSection;

  // The per-section on-enter side effects (data loads + analytics), split
  // out of showSection() so initPortalData() can replay them below.
  // showSection(initial) at script init (further down) always runs
  // synchronously, before authReady's .then() has had a chance to run even
  // one microtask -- so `member` is unconditionally undefined on that very
  // first call, for every section, every load. Landing directly on a
  // non-dashboard hash (a reload, a bookmark, a shared link -- anything
  // that isn't a fresh in-app nav click) always hit the `!member` guard
  // above and silently skipped this block, e.g. Ground School staying on
  // "Loading sessions..." forever with no retry. initPortalData() runs
  // once member is actually loaded, so replaying this there for whatever
  // section the URL hash says is active is the real first execution --
  // never a duplicate, since the guarded call above never got this far.
  function runSectionEnterEffects(id) {
    if (id === 'admin' && member.role === 'admin') loadAdminDashboard();
    if (id === 'guided-notes' && hasAnyModuleAccess()) loadGuidedNotes();
    if (id === 'success-wall') renderSuccessWall();
    if (id === 'ground-school') {
      loadGroundSchool();
      logEventOnce('ground_school_calendar_viewed');
      if (window.apexTrack) apexTrack('product_preview_viewed', { product: 'ground_school' });
    }
    if (id === 'checkride-prep') {
      logEventOnce('checkride_prep_viewed');
      if (window.apexTrack) apexTrack('product_preview_viewed', { product: 'checkride_prep' });
      if (window.apexTrackStandard) apexTrackStandard('ViewContent', { content_name: 'Checkride Prep Pack' });
    }
    if (id === 'ai-dpe-practice' && window.apexTrack) apexTrack('first_lesson_started', { profile_id: member.id, feature: 'ai_dpe_practice' });
    if (id === 'ask-andrew') loadAskAndrewHistory();
    if (id === 'study-packs') loadStudyPacksCatalog();
    if (id === 'checkride-binder') loadCheckrideBinder();
  }

  /* ── Sidebar groups + mobile drawer (APEX-ADV-DASH-002-R5) ──
     Groups are disclosure buttons (aria-expanded/aria-controls) that
     toggle the `hidden` attribute of their body, so collapsed links leave
     the tab order. Navigation entitlement is unchanged: showSection()
     still gates, and the server still enforces. */
  var sidebarToggleBtn = document.getElementById('portalSidebarToggle');
  var drawerMq = window.matchMedia ? window.matchMedia('(max-width: 900px)') : null;

  function setNavGroupOpen(toggle, open) {
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    var body = document.getElementById(toggle.getAttribute('aria-controls'));
    if (body) body.hidden = !open;
  }

  document.querySelectorAll('.portal-nav__group-toggle, .portal-nav__item--more').forEach(function (toggle) {
    toggle.addEventListener('click', function () {
      setNavGroupOpen(toggle, toggle.getAttribute('aria-expanded') !== 'true');
    });
  });

  // The group holding the active page is always open so the active
  // indicator is never hidden inside a collapsed group.
  function revealActiveNavItem() {
    var active = document.querySelector('.portal-nav__item.active[data-section]');
    if (!active) return;
    var body = active.closest('.portal-nav__group-body');
    while (body) {
      var toggle = document.querySelector('[aria-controls="' + body.id + '"]');
      if (toggle) setNavGroupOpen(toggle, true);
      body = body.parentElement ? body.parentElement.closest('.portal-nav__group-body') : null;
    }
  }

  // Off-canvas drawer: when closed on a narrow viewport it is inert so
  // keyboard/AT users can't tab into invisible links.
  function syncDrawerState() {
    var isDrawer = !!(drawerMq && drawerMq.matches);
    var isOpen = sidebar.classList.contains('open');
    if (isDrawer && !isOpen) sidebar.setAttribute('inert', ''); else sidebar.removeAttribute('inert');
    if (sidebarToggleBtn) sidebarToggleBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
  }
  if (drawerMq) {
    if (drawerMq.addEventListener) drawerMq.addEventListener('change', syncDrawerState);
    else if (drawerMq.addListener) drawerMq.addListener(syncDrawerState);
  }

  function openSidebar() {
    sidebar.classList.add('open'); overlay.classList.add('show');
    syncDrawerState();
    var first = sidebar.querySelector('.portal-nav__item.active, .portal-nav__item:not([hidden])');
    if (first) first.focus();
  }
  function closeSidebar() {
    var wasOpen = sidebar.classList.contains('open');
    var focusInside = sidebar.contains(document.activeElement);
    sidebar.classList.remove('open'); overlay.classList.remove('show');
    syncDrawerState();
    if (wasOpen && focusInside && sidebarToggleBtn) sidebarToggleBtn.focus();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sidebar.classList.contains('open')) closeSidebar();
  });

  navItems.forEach(function (btn) {
    btn.addEventListener('click', function () { showSection(btn.dataset.section); });
  });
  // "Daily Training Plan" is an anchor on the dashboard, not a separate page.
  document.querySelectorAll('[data-nav-anchor]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      var target = a.getAttribute('data-nav-anchor');
      showSection('dashboard');
      ccScrollToAndFocus(target);
    });
  });
  document.querySelectorAll('[data-goto]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.preventDefault();
      showSection(el.dataset.goto);
    });
  });

  document.getElementById('portalSidebarToggle').addEventListener('click', openSidebar);
  overlay.addEventListener('click', closeSidebar);

  var initial = (window.location.hash || '#dashboard').replace('#', '');
  showSection(initial);
  syncDrawerState();

  /* ── Sign out ───────────────────────────────────────────────── */
  function signOut() {
    apexSupabase.auth.signOut().then(function () {
      window.location.href = 'portal-login.html';
    });
  }
  document.getElementById('signOutBtn').addEventListener('click', signOut);
  var signOutBtn2 = document.getElementById('signOutBtn2');
  if (signOutBtn2) signOutBtn2.addEventListener('click', signOut);

  // supabase-js's functions.invoke() throws a FunctionsHttpError on any
  // non-2xx response, whose .message is ALWAYS the generic literal "Edge
  // Function returned a non-2xx status code" -- regardless of what the
  // function's own response body actually says. The real message create-
  // checkout-session sent (e.g. "Invalid or expired session", "Checkride
  // Prep is already unlocked on this account", or the Stripe/auth error
  // that actually caused a 500) is still sitting in the unconsumed
  // Response object at res.error.context, readable via .json(). Confirmed
  // against the actual @supabase/functions-js source (FunctionsClient.ts):
  // on failure `data` is always null and `error.context` is the raw,
  // never-yet-read Response. Used by both checkout flows below so a
  // failure actually tells the member (and us) what went wrong instead of
  // a useless generic string.
  function extractInvokeError(res) {
    if (res.data && res.data.error) return Promise.resolve(res.data.error);
    var fallback = (res.error && res.error.message) || 'Could not start checkout. Please try again.';
    if (res.error && res.error.context && typeof res.error.context.json === 'function') {
      return res.error.context.json().then(function (body) {
        return (body && body.error) || fallback;
      }).catch(function () { return fallback; });
    }
    return Promise.resolve(fallback);
  }

  // A membership-only response is a supported route, not a generic
  // checkout failure. Follow the server-provided destination.
  function redirectMembershipFromCommercialResponse(res) {
    if (res && res.data && res.data.code === 'membership_only') {
      window.location.href = res.data.redirect_to || '/membership';
      return Promise.resolve(true);
    }
    var context = res && res.error && res.error.context;
    if (!context || typeof context.clone !== 'function') return Promise.resolve(false);
    return context.clone().json().then(function (body) {
      if (body && body.code === 'membership_only') {
        window.location.href = body.redirect_to || '/membership';
        return true;
      }
      return false;
    }).catch(function () { return false; });
  }

  /* ── Unlock state: nav lock badges + blurred dashboard widgets ─ */
  function applyUnlockState() {
    var unlocked = !!(member && member.checkridePrepUnlocked);
    document.querySelectorAll('.portal-nav__item[data-gated="true"] [data-lock-icon]').forEach(function (el) {
      el.style.display = unlocked ? 'none' : '';
    });
    // Screen-reader availability text for every gated item, including the
    // secondary ones that show no lock icon.
    document.querySelectorAll('.portal-nav__item[data-gated="true"] [data-lock-note]').forEach(function (el) {
      el.hidden = unlocked;
    });
    document.querySelectorAll('.portal-nav__item[data-gated="true"]').forEach(function (el) {
      el.classList.toggle('is-locked', !unlocked);
    });
    document.querySelectorAll('[data-locked-widget]').forEach(function (card) {
      var overlay = card.querySelector('.portal-locked-widget__overlay');
      // querySelectorAll, not querySelector -- a consolidated group (e.g.
      // data-widget="secondary-metrics") wraps several widgets' content
      // blocks under one overlay, not just one.
      var contents = card.querySelectorAll('.portal-locked-widget__content');
      if (overlay) overlay.style.display = unlocked ? 'none' : 'flex';
      contents.forEach(function (content) {
        content.style.filter = unlocked ? 'none' : '';
        content.style.pointerEvents = unlocked ? 'auto' : 'none';
      });
    });
  }

  /* ── Live price preview — the "$29 · Tap to unlock" labels and the
     unlock modal's price both read the real price from
     get_checkride_prep_pricing() rather than a hardcoded string, so a
     future price change still only needs to touch that one function. ── */
  // $29 is now the permanent price (supabase-portal-schema-v158.sql) --
  // no more founding-seat cap or launch-window deadline, so there's no
  // more urgency/countdown copy to show here.
  function applyUnlockPricing() {
    if (member && member.checkridePrepUnlocked) return;
    apexSupabase.rpc('get_checkride_prep_pricing', { p_profile_id: member ? member.id : null }).then(function (res) {
      var row = res.data && res.data[0];
      if (res.error || !row) return;
      var priceLabel = '$' + Math.round(row.amount_cents / 100);
      document.querySelectorAll('.portal-locked-widget__overlay small').forEach(function (el) {
        el.textContent = priceLabel + ' · Tap to unlock';
      });
      var modalPrice = document.getElementById('unlockModalPrice');
      var modalNote = document.getElementById('unlockModalPriceNote');
      if (modalPrice) modalPrice.textContent = priceLabel;
      if (modalNote) modalNote.textContent = 'One-time payment — unlocked for life';
      // Every "Unlock the Complete Prep Pack" CTA across the free guide
      // pages and the Free Resources hub (site/portal.html) mirrors the
      // same live price rather than a static "$29" hardcoded per copy of
      // the button.
      document.querySelectorAll('.portal-live-price').forEach(function (el) {
        el.textContent = priceLabel;
      });
    }).catch(function (e) { console.error('applyUnlockPricing failed', e); });
  }

  function lockedWidgetName(el) {
    var card = el.closest('[data-locked-widget]');
    return (card && card.dataset.widget) || 'unknown';
  }

  document.querySelectorAll('[data-unlock-trigger]').forEach(function (el) {
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      if (window.apexTrack) apexTrack('upgrade_prompt_clicked', { widget: lockedWidgetName(el) });
      openUnlockModal();
    });
  });

  // upgrade_prompt_viewed -- fires once per widget the first time its
  // overlay actually scrolls into view. An unlocked widget's overlay is
  // display:none (see applyUnlockState above) and never intersects, so
  // this naturally only counts free members actually seeing the prompt.
  if (window.apexTrack && window.IntersectionObserver) {
    var upgradePromptSeen = {};
    var upgradePromptObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var widget = lockedWidgetName(entry.target);
        if (upgradePromptSeen[widget]) return;
        upgradePromptSeen[widget] = true;
        apexTrack('upgrade_prompt_viewed', { widget: widget });
      });
    }, { threshold: 0.5 });
    document.querySelectorAll('[data-unlock-trigger]').forEach(function (el) { upgradePromptObserver.observe(el); });
  }

  /* ── Unlock Checkride Prep modal ────────────────────────────── */
  var unlockModalOverlay = document.getElementById('unlockModalOverlay');
  var unlockModalCta = document.getElementById('unlockModalCta');
  var unlockModalError = document.getElementById('unlockModalError');

  // unlockModalCtaLabel tracks the CTA's resting-state text so the
  // checkout-error recovery path below (which resets the button after a
  // failed create-checkout-session call) restores the right label --
  // "Unlock Now" normally, or the readiness-aware label when this open
  // was triggered with real assessment context (see readinessContext
  // param below).
  var unlockModalCtaLabel = 'Unlock Now';

  // Checkride Prep Personalized Pitch A/B test -- the variant (if any)
  // shown the last time openUnlockModal() ran, read by the CTA click
  // handler below so checkout_started/checkout_session_create_failed can
  // carry the same experiment tag as the offer the member actually saw.
  // null for every member outside the experiment population.
  var activeUnlockModalVariant = null;

  // Checkride Prep Personalized Pitch A/B test -- the two readiness-level
  // framings for the treatment arm. Kept as one small function (rather
  // than inlined in openUnlockModal()) so they're easy to compare side by
  // side. Never calls a category an outright "weakness" for a high
  // scorer -- weakLabels is always just that member's own two RELATIVELY
  // lowest categories, even at 95%+ overall -- so score >= 80 (Nearly
  // Ready/Strong Readiness bands) gets a "stay sharp" framing instead of
  // a "fix gaps" one. See CHECKRIDE_PREP_PITCH_EXPERIMENT_REPORT.md for
  // the full experiment design and copy guardrails.
  function checkridePrepPersonalizedCopy(effectiveContext, weakLabels) {
    var labelText = weakLabels.join(' and ');
    var highReadiness = typeof effectiveContext.score === 'number' && effectiveContext.score >= 80;
    if (highReadiness) {
      return {
        heading: 'Keep Your Strong Readiness Score Consistent',
        summary: "You're scoring well overall -- " + effectiveContext.score + '% (' + effectiveContext.band + ') -- with ' + labelText + ' relatively lower than the rest of your assessment. Checkride Prep keeps every area sharp with continued DPE-style questions, scenario practice, and readiness tracking through checkride day.',
        ctaLabel: 'Keep My Score Sharp'
      };
    }
    return {
      heading: 'Turn Your Readiness Gaps Into a Study Plan',
      summary: 'Your Readiness Assessment flagged ' + labelText + ' as your lowest-scoring areas. Checkride Prep gives you unlimited DPE-style questions and scenario practice targeted at exactly those areas, plus continued readiness tracking as you improve.',
      ctaLabel: 'Train My Weak Areas'
    };
  }

  // memberReadinessContext: { score, band, weakestCats, weakestLabels },
  // loaded once per session (loadMemberReadinessContext(), called right
  // after `member` populates) from the member's own most recent
  // readiness_assessment_leads row. This used to be fetched ONLY inside
  // enforceUpgradeDeepLink()'s one-shot ?upgrade=checkride-prep handler,
  // which made the personalized pitch a single, race-prone chance tied to
  // the very first post-signup page load -- real data showed it firing
  // for only 1 of 14 real "saw the unlock modal" sessions, with no
  // opportunity to ever show it again on any later login or any other
  // unlock trigger (sidebar locked items, Training Plan tasks, etc., all
  // of which call openUnlockModal() with no argument). Caching it here
  // instead means every trigger point shows the real score/weak-areas
  // pitch to any member with a linked assessment result, every time, not
  // just a single deep-link visit.
  // Readiness Bridge Phase 2: this is deliberately the SAME cached
  // context every unlock-modal trigger point already reads (see the
  // header comment on memberReadinessContext above) -- extended to also
  // carry checkride_timing so the Readiness Plan routing engine
  // (computeReadinessRoute() below) can use it, rather than adding a
  // second query for the same lead row. Loaded regardless of
  // checkridePrepUnlocked (unlike before) -- an already-unlocked member
  // who arrived via the Readiness Assessment still deserves the
  // personalized "here's what you should train" framing on their
  // Readiness Plan card, they just never see the (irrelevant) unlock
  // pitch this same context also feeds.
  var memberReadinessContext = null;
  var memberReadinessContextPromise = null;
  function loadMemberReadinessContext() {
    if (!member) return Promise.resolve(null);
    if (memberReadinessContextPromise) return memberReadinessContextPromise;
    memberReadinessContextPromise = apexSupabase.from('readiness_assessment_leads')
      .select('score, readiness_level, weakest_category_1, weakest_category_2, checkride_timing')
      .eq('profile_id', member.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .then(function (res) {
        var lead = res && res.data && res.data[0];
        if (!lead) return null;
        var weakestCats = [lead.weakest_category_1, lead.weakest_category_2].filter(Boolean);
        memberReadinessContext = {
          score: lead.score,
          band: lead.readiness_level,
          weakestCats: weakestCats,
          weakestLabels: weakestCats.map(function (c) { return READINESS_CATEGORY_LABELS[c] || c; }),
          // Falls back to the profile's own checkride_timing (kept in
          // sync by the same signup flow, and updatable later via the
          // checkride-date UI) only if this specific lead row somehow
          // predates the column -- normal signups always have both.
          checkrideTiming: lead.checkride_timing || (member && member.checkrideTiming) || null
        };
        return memberReadinessContext;
      }, function () { return null; });
    return memberReadinessContextPromise;
  }

  // readinessContext (optional): { score, band, weakestCats, weakestLabels }.
  // Explicit callers (enforceUpgradeDeepLink()) can still pass this
  // directly; every other call site passes nothing and now falls back to
  // memberReadinessContext automatically, so the personalized pitch shows
  // any time it's available -- not just on the one original deep link.
  // Real data only: weakestCats/weakestLabels come straight from that
  // member's own stored assessment result, never invented, and the block
  // is fully hidden when there's no real data.
  function openUnlockModal(readinessContext) {
    unlockModalError.classList.remove('show');
    var ctxEl = document.getElementById('unlockModalReadinessContext');
    var headingEl = document.getElementById('unlockModalHeading');
    var effectiveContext = readinessContext || (member && !member.checkridePrepUnlocked ? memberReadinessContext : null);
    var weakLabels = effectiveContext && effectiveContext.weakestLabels ? effectiveContext.weakestLabels.filter(Boolean) : [];
    var isEligible = !!(effectiveContext && weakLabels.length);

    // Checkride Prep Personalized Pitch A/B test -- "usable readiness
    // context" (isEligible, above) is unchanged from before this
    // experiment existed: a linked readiness_assessment_leads row with at
    // least one real weak-area label. That population is now split 50/50
    // (control: today's unchanged generic pitch; personalized: the
    // weak-area pitch that used to show to 100% of this population, every
    // time) via a deterministic hash of (experiment key, profile id) --
    // see experimentVariant() at the top of this file. A member with no
    // usable readiness context is never part of this experiment and
    // always sees the unchanged generic pitch, exactly as before. See
    // CHECKRIDE_PREP_PITCH_EXPERIMENT_REPORT.md for the full design.
    var pitchVariant = isEligible ? experimentVariant(CHECKRIDE_PREP_PITCH_EXPERIMENT, member ? member.id : null) : null;
    activeUnlockModalVariant = pitchVariant; // read by the CTA click handler below

    // Revenue Funnel + Attribution Integrity sprint (Section 4) -- the one
    // canonical "offer viewed" event for every openUnlockModal() call site,
    // regardless of trigger. Previously only the personalized/readiness
    // path logged anything (readiness_checkride_prep_offer_viewed below,
    // kept for its own existing consumers) -- a plain dashboard-widget or
    // sidebar trigger produced zero signal that the pitch was even shown.
    // `personalized` now reflects what was actually RENDERED (the
    // personalized-arm outcome of the experiment), not just eligibility --
    // an eligible member bucketed into control sees the same generic
    // pitch an ineligible member does, so both report personalized: false.
    if (window.apexTrack) {
      apexTrack('checkride_prep_offer_viewed', Object.assign({
        profile_id: member ? member.id : null,
        personalized: pitchVariant === 'personalized'
      }, pitchVariant ? { experiment: CHECKRIDE_PREP_PITCH_EXPERIMENT, variant: pitchVariant } : {}));
    }
    if (pitchVariant === 'personalized') {
      var copy = checkridePrepPersonalizedCopy(effectiveContext, weakLabels);
      document.getElementById('unlockModalReadinessScore').textContent =
        'Your Readiness Score: ' + effectiveContext.score + '% (' + effectiveContext.band + ')';
      document.getElementById('unlockModalReadinessSummary').textContent = copy.summary;
      ctxEl.hidden = false;
      headingEl.textContent = copy.heading;
      unlockModalCtaLabel = copy.ctaLabel;
      if (window.apexTrack) {
        apexTrack('readiness_checkride_prep_offer_viewed', {
          profile_id: member ? member.id : null,
          score: effectiveContext.score,
          weakest_category_1: effectiveContext.weakestCats[0] || null,
          weakest_category_2: effectiveContext.weakestCats[1] || null,
          experiment: CHECKRIDE_PREP_PITCH_EXPERIMENT,
          variant: pitchVariant
        });
      }
    } else {
      // Control arm (isEligible but bucketed 'control') and every
      // ineligible member (pitchVariant === null) both land here --
      // today's unchanged generic pitch, preserved exactly as it was
      // before this experiment existed. Do NOT "improve" this branch
      // during the experiment; it is the control group's experience.
      ctxEl.hidden = true;
      headingEl.textContent = 'Unlock the Checkride Prep System';
      unlockModalCtaLabel = 'Unlock Now';
    }
    unlockModalCta.textContent = unlockModalCtaLabel;
    unlockModalOverlay.classList.add('show');
  }
  function closeUnlockModal() { unlockModalOverlay.classList.remove('show'); }

  document.getElementById('unlockModalClose').addEventListener('click', closeUnlockModal);
  unlockModalOverlay.addEventListener('click', function (e) { if (e.target === unlockModalOverlay) closeUnlockModal(); });
  document.getElementById('unlockModalFreeActionBtn').addEventListener('click', function () {
    if (window.apexTrack) apexTrack('readiness_free_action_clicked', { profile_id: member ? member.id : null });
    closeUnlockModal();
    showSection('dashboard');
    var qotdEl = document.getElementById('qotdRevealBtn');
    if (qotdEl) setTimeout(function () { qotdEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 150);
  });

  // #passedOverlay is shared by openMilestoneForm/openDeleteAccountConfirm/
  // openPassedForm/openReadinessReportModal -- each only wires its own inner
  // X button, with no way to dismiss otherwise. Never mattered until the
  // readiness report's content (up to 20 question cards) started scrolling
  // the X out of view along with the rest of the panel (it's position:
  // absolute inside the now-scrollable .portal-practice-panel). One shared
  // backdrop-click-to-close handler, same pattern as unlockModalOverlay
  // above, fixes it for all four regardless of which populated it.
  document.getElementById('passedOverlay').addEventListener('click', function (e) {
    if (e.target === this) this.hidden = true;
  });

  unlockModalCta.addEventListener('click', function () {
    unlockModalError.classList.remove('show');
    unlockModalCta.disabled = true;
    unlockModalCta.textContent = 'Redirecting to secure checkout…';

    // Checkride Prep Personalized Pitch A/B test -- tags this click with
    // the same experiment/variant the member's currently-open modal is
    // actually showing (activeUnlockModalVariant, set by openUnlockModal()
    // above), so modal-open -> checkout-started conversion is measurable
    // per variant. null (member outside the experiment population) adds
    // nothing extra, same as every event below.
    var expTag = activeUnlockModalVariant ? { experiment: CHECKRIDE_PREP_PITCH_EXPERIMENT, variant: activeUnlockModalVariant } : {};


    apexSupabase.functions.invoke('create-checkout-session', {
      body: { purpose: 'unlock-checkride-prep', origin: window.location.origin, utm: window.apexGetUtm ? apexGetUtm() : undefined },
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (res.error || !res.data || !res.data.url) {
        return redirectMembershipFromCommercialResponse(res).then(function (redirected) {
          if (redirected) return;
          return extractInvokeError(res).then(function (msg) {
          unlockModalCta.disabled = false;
          unlockModalCta.textContent = unlockModalCtaLabel;
          unlockModalError.textContent = msg;
          unlockModalError.classList.add('show');
          if (window.apexTrack) apexTrack('checkout_session_create_failed', Object.assign({ product: 'checkride_prep', profile_id: member ? member.id : null, reason: msg }, expTag));
          });
        });
      }
      if (window.apexTrack) apexTrack('checkout_started', Object.assign({ product: 'checkride_prep', checkout_step: 'unlock_modal', profile_id: member ? member.id : null }, expTag));
      if (window.apexTrackStandard) apexTrackStandard('InitiateCheckout', { content_name: 'Checkride Prep Pack' });
      window.location.href = res.data.url;
    }).catch(function () {
      unlockModalCta.disabled = false;
      unlockModalCta.textContent = unlockModalCtaLabel;
      unlockModalError.textContent = 'Could not start checkout. Please try again.';
      unlockModalError.classList.add('show');
      if (window.apexTrack) apexTrack('checkout_session_create_failed', Object.assign({ product: 'checkride_prep', profile_id: member ? member.id : null, reason: 'network_or_invoke_error' }, expTag));
    });
  });

  /* ══════════════════════════════════════════════════════════════
     APEX ADVANTAGE MOCK ORALS ($129/2-hour, ACS-based) — distinct
     product from the legacy $99/60-minute request-queue flow (that
     system, mock_oral_requests/handleMockOralBooking, is untouched;
     only the customer-facing "Book a Mock Oral" entry points now lead
     here instead). Real slot-based scheduling
     (get_mock_oral_availability), server-verified checkout
     (book-mock-oral-v2, stripe-webhook), intake, and a persisted
     report (get_my_mock_oral_report). See supabase-portal-schema-
     v97.sql for the full data model and the double-booking-safety
     reasoning.
     ══════════════════════════════════════════════════════════════ */
  var moProducts = [];
  var moBookings = [];
  var moRescheduleBookingId = null;
  var moIntakeBookingId = null;

  // Converts the slot to a real UTC instant, then lets the browser render
  // both the date and time in the *viewer's own* local timezone --
  // important since a member could be signed in from anywhere, not just
  // Central time. timeZoneName: 'short' asks the browser to label
  // whatever zone it just rendered into, so the abbreviation always
  // matches the clock time shown. A hardcoded 'CT' suffix here (the prior
  // MO_TZ_ABBR lookup, keyed off the *instructor's* timezone) was wrong
  // for any viewer not actually in Central time -- e.g. showing "11:00 PM
  // CT" for a slot that's really 4:00 PM Central, a real mismatch against
  // the admin's own availability table.
  function moFmtDateTime(row) {
    var start = zonedWallClockToUtc(row.class_date, row.start_time, row.timezone);
    var date = start.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    var time = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    return date + ' · ' + time;
  }
  function moPrice(cents) { return '$' + (cents / 100).toFixed(0); }

  function loadMockOralProducts() {
    return apexSupabase.from('mock_oral_products').select('*').eq('active', true).order('sort_order').then(function (res) {
      moProducts = res.data || [];
    });
  }
  function loadMockOralBookings() {
    return apexSupabase.rpc('get_my_mock_oral_bookings').then(function (res) {
      moBookings = res.data || [];
    });
  }
  function refreshMockOral() {
    return Promise.all([loadMockOralProducts(), loadMockOralBookings()]).then(renderMockOralSection);
  }

  function renderMockOralProducts() {
    var el = document.getElementById('mockOralProducts');
    if (!el) return;
    el.style.display = '';
    el.innerHTML = moProducts.map(function (p) {
      return '<div class="mo-product-card' + (p.badge ? ' mo-product-card--featured' : '') + '">' +
        (p.badge ? '<div class="mo-product-card__badge">' + p.badge + '</div>' : '') +
        '<h3>' + p.name + '</h3>' +
        '<p class="mo-product-card__desc">' + p.short_description + '</p>' +
        '<div class="mo-product-card__meta">Up to ' + Math.round(p.duration_minutes / 60) + ' hours</div>' +
        '<div class="mo-product-card__price">' + moPrice(p.price_cents) + '</div>' +
        '<button type="button" class="btn btn--primary" data-mo-select-product="' + p.id + '" style="width:100%">Select</button>' +
        '</div>';
    }).join('');
    el.querySelectorAll('[data-mo-select-product]').forEach(function (btn) {
      btn.addEventListener('click', function () { selectMockOralProduct(btn.dataset.moSelectProduct); });
    });
  }

  function selectMockOralProduct(productId) {
    var scheduleWrap = document.getElementById('mockOralScheduleWrap');
    var slotsEl = document.getElementById('mockOralSlots');
    var errorEl = document.getElementById('mockOralError');
    errorEl.textContent = ''; errorEl.classList.remove('show');
    scheduleWrap.hidden = false;
    slotsEl.innerHTML = '<p style="color:rgba(255,255,255,0.4)">Loading available times…</p>';
    apexSupabase.rpc('get_mock_oral_availability', { p_certificate_type: 'private_pilot' }).then(function (res) {
      var slots = res.data || [];
      if (!slots.length) {
        slotsEl.innerHTML = '<p style="color:rgba(255,255,255,0.5)">No upcoming times are open right now — check back soon, or <a href="contact.html" style="color:var(--gold)">contact us</a>.</p>';
        return;
      }
      slotsEl.innerHTML = slots.map(function (s) {
        return '<button type="button" class="mo-slot" data-mo-slot="' + s.id + '">' + moFmtDateTime(s) + '</button>';
      }).join('');
      slotsEl.querySelectorAll('[data-mo-slot]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (moRescheduleBookingId) rescheduleMockOralTo(btn.dataset.moSlot);
          else bookMockOralSlot(productId, btn.dataset.moSlot);
        });
      });
    });
  }

  function bookMockOralSlot(productId, slotId) {
    var errorEl = document.getElementById('mockOralError');
    var slotsEl = document.getElementById('mockOralSlots');
    errorEl.textContent = ''; errorEl.classList.remove('show');
    slotsEl.querySelectorAll('.mo-slot').forEach(function (b) { b.disabled = true; });
    var product = moProducts.find(function (p) { return p.id === productId; });
    apexSupabase.functions.invoke('create-checkout-session', {
      body: { purpose: 'book-mock-oral-v2', productId: productId, availabilityId: slotId, origin: window.location.origin, utm: window.apexGetUtm ? apexGetUtm() : undefined },
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (res.error || !res.data || !res.data.url) {
        return extractInvokeError(res).then(function (msg) {
          errorEl.textContent = msg;
          errorEl.classList.add('show');
          selectMockOralProduct(productId);
        });
      }
      if (window.apexTrack) apexTrack('mock_oral_checkout_started', { product: productId, price: product ? product.price_cents / 100 : undefined, certificate_type: 'private_pilot' });
      if (window.apexTrackStandard) apexTrackStandard('InitiateCheckout', { content_name: product ? product.name : 'Mock Oral', value: product ? product.price_cents / 100 : undefined, currency: 'USD' });
      window.location.href = res.data.url;
    }).catch(function () {
      errorEl.textContent = 'Could not start checkout. Please try again.';
      errorEl.classList.add('show');
      selectMockOralProduct(productId);
    });
  }

  function startMockOralReschedule(bookingId) {
    var booking = moBookings.find(function (b) { return b.id === bookingId; });
    if (!booking) return;
    moRescheduleBookingId = bookingId;
    document.getElementById('mockOralBookings').style.display = 'none';
    document.getElementById('mockOralBookingFlow').hidden = false;
    document.getElementById('mockOralProducts').style.display = 'none';
    selectMockOralProduct(booking.product_id);
  }

  function rescheduleMockOralTo(newSlotId) {
    var errorEl = document.getElementById('mockOralError');
    apexSupabase.rpc('reschedule_mock_oral_booking', { p_booking_id: moRescheduleBookingId, p_new_availability_id: newSlotId }).then(function (res) {
      if (res.error || res.data !== true) {
        errorEl.textContent = 'That time was just taken, or could not be rescheduled. Please choose another.';
        errorEl.classList.add('show');
        return;
      }
      moRescheduleBookingId = null;
      toast('Your Mock Oral has been rescheduled.');
      document.getElementById('mockOralBookingFlow').hidden = true;
      document.getElementById('mockOralBookings').style.display = '';
      refreshMockOral();
    });
  }

  function cancelMockOralBooking(bookingId) {
    if (!window.confirm('Cancel this Mock Oral booking? This cannot be undone from the portal.')) return;
    apexSupabase.rpc('cancel_mock_oral_booking', { p_booking_id: bookingId }).then(function (res) {
      if (res.error) { toast('Could not cancel. Please try again.'); return; }
      toast('Your Mock Oral has been canceled.');
      refreshMockOral();
    });
  }

  function openMockOralIntake(bookingId) {
    moIntakeBookingId = bookingId;
    document.getElementById('mockOralBookingFlow').hidden = true;
    document.getElementById('mockOralBookings').style.display = 'none';
    var formEl = document.getElementById('mockOralIntakeForm');
    formEl.hidden = false;
    document.getElementById('mockOralIntakeError').textContent = '';
    apexSupabase.from('mock_oral_intakes').select('*').eq('booking_id', bookingId).maybeSingle().then(function (res) {
      var i = res.data || {};
      var setVal = function (id, val) { var el = document.getElementById(id); if (el) el.value = val || ''; };
      setVal('moiCheckrideDate', i.checkride_date);
      setVal('moiDpeName', i.dpe_name);
      setVal('moiDpeLocation', i.dpe_location);
      setVal('moiFlightSchool', i.flight_school);
      setVal('moiInstructorName', i.primary_instructor_name);
      setVal('moiAircraftMake', i.aircraft_make);
      setVal('moiAircraftModel', i.aircraft_model);
      setVal('moiAircraftYear', i.aircraft_year);
      setVal('moiTailNumber', i.tail_number);
      setVal('moiAvionicsType', i.avionics_type);
      setVal('moiAvionicsNotes', i.avionics_notes);
      setVal('moiFlightHours', i.flight_hours);
      setVal('moiKnowledgeScore', i.knowledge_test_score);
      setVal('moiStrongest', i.strongest_areas);
      setVal('moiWeakest', i.weakest_areas);
      setVal('moiSpecialRequests', i.special_requests);
    });
  }

  var moIntakeSaveBtn = document.getElementById('mockOralIntakeSaveBtn');
  if (moIntakeSaveBtn) {
    moIntakeSaveBtn.addEventListener('click', function () {
      var btn = moIntakeSaveBtn;
      var errEl = document.getElementById('mockOralIntakeError');
      errEl.textContent = ''; errEl.classList.remove('show');
      btn.disabled = true;
      btn.textContent = 'Saving…';

      var getVal = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
      var payload = {
        booking_id: moIntakeBookingId,
        certificate_sought: 'private_pilot',
        checkride_date: getVal('moiCheckrideDate') || null,
        dpe_name: getVal('moiDpeName') || null,
        dpe_location: getVal('moiDpeLocation') || null,
        flight_school: getVal('moiFlightSchool') || null,
        primary_instructor_name: getVal('moiInstructorName') || null,
        aircraft_make: getVal('moiAircraftMake') || null,
        aircraft_model: getVal('moiAircraftModel') || null,
        aircraft_year: getVal('moiAircraftYear') || null,
        tail_number: getVal('moiTailNumber') || null,
        avionics_type: getVal('moiAvionicsType') || null,
        avionics_notes: getVal('moiAvionicsNotes') || null,
        flight_hours: getVal('moiFlightHours') ? Number(getVal('moiFlightHours')) : null,
        knowledge_test_score: getVal('moiKnowledgeScore') ? Number(getVal('moiKnowledgeScore')) : null,
        strongest_areas: getVal('moiStrongest') || null,
        weakest_areas: getVal('moiWeakest') || null,
        special_requests: getVal('moiSpecialRequests') || null,
      };
      var phone = getVal('moiPhone');
      if (phone) apexSupabase.from('mock_oral_bookings').update({ phone: phone }).eq('id', moIntakeBookingId);

      function finishSave(reportPath) {
        if (reportPath) payload.knowledge_test_report_path = reportPath;
        apexSupabase.from('mock_oral_intakes').upsert(payload, { onConflict: 'booking_id' }).then(function (res) {
          btn.disabled = false;
          btn.textContent = 'Save Intake';
          if (res.error) { errEl.textContent = res.error.message; errEl.classList.add('show'); return; }
          if (window.apexTrack) apexTrack('mock_oral_intake_completed', { certificate_type: 'private_pilot' });
          toast('Intake saved.');
          document.getElementById('mockOralIntakeForm').hidden = true;
          document.getElementById('mockOralBookings').style.display = '';
          refreshMockOral();
        });
      }

      var fileInput = document.getElementById('moiKtrFile');
      var file = fileInput && fileInput.files[0];
      if (file) {
        var path = moIntakeBookingId + '/' + Date.now() + '_' + file.name;
        apexSupabase.storage.from('mock-oral-uploads').upload(path, file, { upsert: false }).then(function (res) {
          if (res.error) { btn.disabled = false; btn.textContent = 'Save Intake'; errEl.textContent = res.error.message; errEl.classList.add('show'); return; }
          finishSave(path);
        });
      } else {
        finishSave(null);
      }
    });
  }
  var moIntakeCancelBtn = document.getElementById('mockOralIntakeCancelBtn');
  if (moIntakeCancelBtn) {
    moIntakeCancelBtn.addEventListener('click', function () {
      document.getElementById('mockOralIntakeForm').hidden = true;
      document.getElementById('mockOralBookings').style.display = '';
    });
  }

  var MO_READINESS_LABEL = { checkride_ready: 'Checkride Ready', nearly_ready: 'Nearly Ready', needs_targeted_review: 'Needs Targeted Review', not_yet_ready: 'Not Yet Ready' };
  var MO_CATEGORY_LABEL = {
    pilot_qualifications: 'Pilot Qualifications', airworthiness: 'Airworthiness Requirements', weather: 'Weather',
    cross_country_planning: 'Cross-Country Flight Planning', national_airspace_system: 'National Airspace System',
    aircraft_systems: 'Aircraft Systems', performance_limitations: 'Performance & Limitations',
    aerodynamics: 'Aerodynamics', airport_operations: 'Airport Operations', regulations: 'Regulations',
    aeronautical_decision_making: 'Aeronautical Decision Making / Risk Management', emergency_abnormal: 'Emergency / Abnormal Scenarios'
  };
  var MO_RATING_LABEL = { strong: 'Strong', satisfactory: 'Satisfactory', needs_review: 'Needs Review', unsatisfactory: 'Unsatisfactory' };

  function viewMockOralReport(bookingId) {
    document.getElementById('mockOralBookingFlow').hidden = true;
    document.getElementById('mockOralBookings').style.display = 'none';
    var reportEl = document.getElementById('mockOralReportView');
    reportEl.hidden = false;
    reportEl.innerHTML = '<p style="color:rgba(255,255,255,0.4)">Loading your report…</p>';
    if (window.apexTrack) apexTrack('mock_oral_report_viewed', {});

    function wireBack() {
      var back = document.getElementById('moReportBack');
      if (back) back.addEventListener('click', function () {
        reportEl.hidden = true;
        document.getElementById('mockOralBookings').style.display = '';
      });
    }

    apexSupabase.rpc('get_my_mock_oral_report', { p_booking_id: bookingId }).then(function (res) {
      var r = res.data;
      if (!r) {
        reportEl.innerHTML = '<div class="portal-card"><p style="color:rgba(255,255,255,0.5)">Your report isn\'t ready yet — your instructor is still finalizing it.</p><button type="button" class="btn btn--ghost" id="moReportBack" style="margin-top:12px">Back</button></div>';
        wireBack();
        return;
      }
      var categoriesHtml = (r.categories || []).map(function (c) {
        return '<div class="mo-report-cat"><div class="mo-report-cat__head"><strong>' + (MO_CATEGORY_LABEL[c.category] || c.category) + '</strong><span class="mo-rating mo-rating--' + c.rating + '">' + (MO_RATING_LABEL[c.rating] || c.rating) + '</span></div>' +
          (c.notes ? '<p>' + c.notes + '</p>' : '') + '</div>';
      }).join('');
      var stepsHtml = (r.recommended_next_steps || []).map(function (s) {
        return '<li>' + (s.url ? '<a href="' + s.url + '" style="color:var(--gold)">' + s.label + '</a>' : s.label) + '</li>';
      }).join('');

      // Recheck eligibility: the product this booking was purchased
      // under includes a recheck, and no recheck has been booked
      // against it yet (moBookings already holds every booking for this
      // member, including any existing recheck via original_booking_id).
      var thisBooking = moBookings.find(function (b) { return b.id === bookingId; });
      var product = moProducts.find(function (p) { return p.id === (thisBooking && thisBooking.product_id); });
      var hasRecheckAlready = moBookings.some(function (b) { return b.original_booking_id === bookingId; });
      var recheckEligible = product && product.includes_recheck && !hasRecheckAlready;

      reportEl.innerHTML =
        '<div class="portal-card mo-report">' +
        '<div class="portal-header__eyebrow">Apex Advantage · Private Pilot Mock Oral</div>' +
        '<h2 style="color:#fff;font-size:20px;font-weight:800;margin:4px 0 18px">Performance Report</h2>' +
        '<p style="color:rgba(255,255,255,0.6);font-size:13px">' + (r.student_name || '') + (r.assessment_date ? ' · ' + new Date(r.assessment_date).toLocaleDateString() : '') + (r.instructor_name ? ' · ' + r.instructor_name : '') + (r.aircraft ? ' · ' + r.aircraft : '') + '</p>' +
        '<div class="mo-readiness mo-readiness--' + (r.overall_readiness || 'pending') + '"><span>Overall Readiness</span><strong>' + (MO_READINESS_LABEL[r.overall_readiness] || 'Pending') + '</strong></div>' +
        (categoriesHtml ? '<h3 style="color:#fff;margin:24px 0 10px">Category Performance</h3>' + categoriesHtml : '') +
        (r.strongest_areas ? '<h3 style="color:#fff;margin:24px 0 8px">Your Strongest Areas</h3><p style="color:rgba(255,255,255,0.6)">' + r.strongest_areas + '</p>' : '') +
        (r.priority_review_areas ? '<h3 style="color:#fff;margin:24px 0 8px">Priority Review Areas</h3><p style="color:rgba(255,255,255,0.6)">' + r.priority_review_areas + '</p>' : '') +
        (stepsHtml ? '<h3 style="color:#fff;margin:24px 0 8px">Recommended Next Steps</h3><ul style="color:rgba(255,255,255,0.6);padding-left:20px">' + stepsHtml + '</ul>' : '') +
        '<hr style="border:none;border-top:1px solid rgba(255,255,255,0.1);margin:24px 0" />' +
        '<p style="color:rgba(255,255,255,0.35);font-size:12px;line-height:1.6">This assessment represents Apex Aviation\'s training opinion based on the material evaluated during this Mock Oral. It does not guarantee practical-test performance or replace required instructor endorsements.</p>' +
        (recheckEligible ? '<button type="button" class="btn btn--primary" id="moBookRecheckBtn" style="margin-top:18px;margin-right:12px">Book My Recheck</button>' : '') +
        '<button type="button" class="btn btn--ghost" id="moReportBack" style="margin-top:18px">Back</button>' +
        '<div id="moRecheckSlots" class="mo-slot-list" style="margin-top:16px"></div>' +
        '<p id="moRecheckError" class="portal-modal__error"></p>' +
        '</div>';
      wireBack();

      var recheckBtn = document.getElementById('moBookRecheckBtn');
      if (recheckBtn) {
        recheckBtn.addEventListener('click', function () {
          if (window.apexTrack) apexTrack('mock_oral_recheck_clicked', {});
          var slotsWrap = document.getElementById('moRecheckSlots');
          slotsWrap.innerHTML = '<p style="color:rgba(255,255,255,0.4)">Loading available times…</p>';
          apexSupabase.rpc('get_mock_oral_availability', { p_certificate_type: 'private_pilot' }).then(function (slotRes) {
            var openSlots = slotRes.data || [];
            if (!openSlots.length) { slotsWrap.innerHTML = '<p style="color:rgba(255,255,255,0.5)">No upcoming times are open right now — check back soon.</p>'; return; }
            slotsWrap.innerHTML = openSlots.map(function (s) {
              return '<button type="button" class="mo-slot" data-recheck-slot="' + s.id + '">' + moFmtDateTime(s) + '</button>';
            }).join('');
            slotsWrap.querySelectorAll('[data-recheck-slot]').forEach(function (slotBtn) {
              slotBtn.addEventListener('click', function () {
                apexSupabase.rpc('book_mock_oral_recheck', { p_original_booking_id: bookingId, p_availability_id: slotBtn.dataset.recheckSlot }).then(function (rpcRes) {
                  var errEl = document.getElementById('moRecheckError');
                  if (rpcRes.error || !rpcRes.data) {
                    errEl.textContent = rpcRes.error ? rpcRes.error.message : 'That time was just taken. Please choose another.';
                    errEl.classList.add('show');
                    return;
                  }
                  if (window.apexTrack) apexTrack('mock_oral_recheck_purchased', {});
                  toast('Your recheck is booked.');
                  reportEl.hidden = true;
                  document.getElementById('mockOralBookings').style.display = '';
                  refreshMockOral();
                });
              });
            });
          });
        });
      }
    });
  }

  function wireMockOralBookingActions() {
    document.querySelectorAll('#mockOralBookings [data-mo-action]').forEach(function (btn) {
      var bookingId = btn.dataset.booking;
      btn.addEventListener('click', function () {
        var action = btn.dataset.moAction;
        if (action === 'intake' || action === 'view-intake') openMockOralIntake(bookingId);
        else if (action === 'report') viewMockOralReport(bookingId);
        else if (action === 'reschedule') startMockOralReschedule(bookingId);
        else if (action === 'cancel') cancelMockOralBooking(bookingId);
      });
    });
  }

  function renderMockOralSection() {
    var bookingsEl = document.getElementById('mockOralBookings');
    var flowEl = document.getElementById('mockOralBookingFlow');
    if (!bookingsEl || !flowEl) return;
    document.getElementById('mockOralIntakeForm').hidden = true;
    document.getElementById('mockOralReportView').hidden = true;
    bookingsEl.style.display = '';

    // Most recent non-canceled booking (rows are already ordered
    // newest-first by get_my_mock_oral_bookings). A canceled booking is
    // never shown as "your booking" -- the student falls back to the
    // product picker, same as never having booked at all.
    var active = moBookings.find(function (b) { return b.status !== 'canceled'; });

    if (!active) {
      bookingsEl.innerHTML = '';
      flowEl.hidden = false;
      document.getElementById('mockOralProducts').style.display = '';
      document.getElementById('mockOralScheduleWrap').hidden = true;
      renderMockOralProducts();
      return;
    }

    flowEl.hidden = true;

    var start = zonedWallClockToUtc(active.class_date, active.start_time, active.timezone);
    var end = zonedWallClockToUtc(active.class_date, active.end_time, active.timezone);
    var now = new Date();
    var joinWindowStart = new Date(start.getTime() - 15 * 60000);
    var canJoin = active.meeting_url && active.status === 'confirmed' && now >= joinWindowStart && now <= end;
    var isPast = now > end;
    var statusLabel = active.has_report ? 'COMPLETED' : (isPast ? 'AWAITING RESULTS' : 'CONFIRMED');

    bookingsEl.innerHTML =
      '<div class="portal-card mo-booking-card">' +
      '<div class="portal-header__eyebrow" style="margin-bottom:8px">Your Mock Oral' + (active.original_booking_id ? ' (Recheck)' : '') + '</div>' +
      '<h3 style="color:#fff;font-size:19px;font-weight:800;margin-bottom:4px">' + moFmtDateTime(active) + '</h3>' +
      '<p style="color:rgba(255,255,255,0.55);font-size:14px;margin-bottom:4px">' + (active.product_name || 'Private Pilot Mock Oral') + ' · Instructor: ' + (active.instructor_name || 'TBD') + '</p>' +
      '<p style="color:var(--gold);font-size:12px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:18px">' + statusLabel + '</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px">' +
      (active.has_report
        ? '<button type="button" class="btn btn--primary" data-mo-action="report" data-booking="' + active.id + '">View My Report</button>'
        : (active.has_intake
          ? '<button type="button" class="btn btn--ghost" data-mo-action="view-intake" data-booking="' + active.id + '">View Intake</button>'
          : '<button type="button" class="btn btn--primary" data-mo-action="intake" data-booking="' + active.id + '">Complete Intake</button>')) +
      (canJoin ? '<a class="btn btn--primary" href="' + active.meeting_url + '" target="_blank" rel="noopener">Join Session</a>' : '') +
      (!isPast && !active.has_report ? '<button type="button" class="btn btn--ghost" data-mo-action="reschedule" data-booking="' + active.id + '">Reschedule</button>' : '') +
      (!isPast && !active.has_report ? '<button type="button" class="btn btn--ghost" data-mo-action="cancel" data-booking="' + active.id + '">Cancel</button>' : '') +
      '</div></div>';
    wireMockOralBookingActions();

    // Dashboard quicklink card: swap to a results-focused pitch once a
    // report exists, matching the Ground-School-progress-card pattern.
    var dashCard = document.getElementById('mockOralDashboardCard');
    if (dashCard && active.has_report) {
      dashCard.innerHTML =
        '<div class="portal-header__eyebrow" style="margin-bottom:8px">Your Mock Oral Results</div>' +
        '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-bottom:8px">Readiness: ' + (MO_READINESS_LABEL[active.overall_readiness] || 'View your report') + '</h3>' +
        '<button type="button" class="btn btn--primary" id="mockOralDashResultsBtn">View Report</button>';
      // Dynamically-injected, so the one-time page-load [data-goto]
      // delegated wiring (portal-stable.js's showSection dispatch) never
      // reaches this button -- wire it directly instead.
      var dashResultsBtn = document.getElementById('mockOralDashResultsBtn');
      if (dashResultsBtn) dashResultsBtn.addEventListener('click', function () {
        if (window.apexTrack) apexTrack('mock_oral_page_view', {});
        showSection('mock-oral');
      });
    }
  }

  document.querySelectorAll('[data-section="mock-oral"], [data-goto="mock-oral"]').forEach(function (el) {
    el.addEventListener('click', function () { if (window.apexTrack) apexTrack('mock_oral_page_view', {}); });
  });

  /* ── APEX ADVANTAGE PRIVATE INSTRUCTION ($55/hour, flat rate, all
     certificate levels) ── replaces the discontinued $25/class group
     Ground School. Deliberately much simpler than Mock Oral above: no
     product tiers (one flat rate), no intake form, no assessment/report
     -- it's flexible 1-on-1 time, not a fixed curriculum to evaluate
     against. Real slot-based scheduling (get_private_instruction_
     availability), server-verified checkout (book-private-instruction,
     stripe-webhook). See supabase-portal-schema-v161-private-
     instruction.sql for the full data model. */
  var piBookings = [];

  function piFmtDateTime(row) {
    var start = zonedWallClockToUtc(row.class_date, row.start_time, row.timezone);
    var date = start.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
    var time = start.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
    return date + ' · ' + time;
  }

  function loadPrivateInstructionBookings() {
    return apexSupabase.rpc('get_my_private_instruction_bookings').then(function (res) {
      piBookings = res.data || [];
    });
  }
  function refreshPrivateInstruction() {
    return loadPrivateInstructionBookings().then(renderPrivateInstructionSection);
  }

  function loadPrivateInstructionSlots() {
    var slotsEl = document.getElementById('privateInstructionSlots');
    var errorEl = document.getElementById('privateInstructionError');
    errorEl.textContent = ''; errorEl.classList.remove('show');
    slotsEl.innerHTML = '<p style="color:rgba(255,255,255,0.4)">Loading available times…</p>';
    apexSupabase.rpc('get_private_instruction_availability').then(function (res) {
      var slots = res.data || [];
      if (!slots.length) {
        slotsEl.innerHTML = '<p style="color:rgba(255,255,255,0.5)">No upcoming times are open right now — check back soon, or <a href="contact.html" style="color:var(--gold)">contact us</a>.</p>';
        return;
      }
      slotsEl.innerHTML = slots.map(function (s) {
        return '<button type="button" class="mo-slot" data-pi-slot="' + s.id + '">' + piFmtDateTime(s) + '</button>';
      }).join('');
      slotsEl.querySelectorAll('[data-pi-slot]').forEach(function (btn) {
        btn.addEventListener('click', function () { bookPrivateInstructionSlot(btn.dataset.piSlot); });
      });
    });
  }

  function bookPrivateInstructionSlot(slotId) {
    var errorEl = document.getElementById('privateInstructionError');
    var slotsEl = document.getElementById('privateInstructionSlots');
    errorEl.textContent = ''; errorEl.classList.remove('show');
    slotsEl.querySelectorAll('.mo-slot').forEach(function (b) { b.disabled = true; });
    if (window.apexTrack) apexTrack('private_instruction_booking_started', { price: 55 });
    apexSupabase.functions.invoke('create-checkout-session', {
      body: { purpose: 'book-private-instruction', availabilityId: slotId, origin: window.location.origin, utm: window.apexGetUtm ? apexGetUtm() : undefined },
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (res.error || !res.data || !res.data.url) {
        return extractInvokeError(res).then(function (msg) {
          errorEl.textContent = msg;
          errorEl.classList.add('show');
          loadPrivateInstructionSlots();
        });
      }
      if (window.apexTrackStandard) apexTrackStandard('InitiateCheckout', { content_name: 'Apex Advantage Private Instruction', value: 55, currency: 'USD' });
      window.location.href = res.data.url;
    }).catch(function () {
      errorEl.textContent = 'Could not start checkout. Please try again.';
      errorEl.classList.add('show');
      loadPrivateInstructionSlots();
    });
  }

  function cancelPrivateInstructionBooking(bookingId) {
    if (!window.confirm('Cancel this Private Instruction booking? This cannot be undone from the portal.')) return;
    apexSupabase.rpc('cancel_private_instruction_booking', { p_booking_id: bookingId }).then(function (res) {
      if (res.error) { toast('Could not cancel. Please try again.'); return; }
      toast('Your Private Instruction booking has been canceled.');
      refreshPrivateInstruction();
    });
  }

  function wirePrivateInstructionBookingActions() {
    document.querySelectorAll('#privateInstructionBookings [data-pi-action]').forEach(function (btn) {
      var bookingId = btn.dataset.booking;
      btn.addEventListener('click', function () {
        if (btn.dataset.piAction === 'cancel') cancelPrivateInstructionBooking(bookingId);
      });
    });
  }

  function renderPrivateInstructionSection() {
    var bookingsEl = document.getElementById('privateInstructionBookings');
    var flowEl = document.getElementById('privateInstructionBookingFlow');
    if (!bookingsEl || !flowEl) return;

    // Most recent non-canceled booking (rows are already ordered
    // newest-first by get_my_private_instruction_bookings). A canceled
    // booking is never shown as "your booking" -- the student falls
    // back to the slot picker, same as never having booked at all.
    var active = piBookings.find(function (b) { return b.status !== 'canceled'; });

    if (!active) {
      bookingsEl.innerHTML = '';
      flowEl.hidden = false;
      loadPrivateInstructionSlots();
      return;
    }

    flowEl.hidden = true;

    var start = zonedWallClockToUtc(active.class_date, active.start_time, active.timezone);
    var end = zonedWallClockToUtc(active.class_date, active.end_time, active.timezone);
    var now = new Date();
    var joinWindowStart = new Date(start.getTime() - 15 * 60000);
    var canJoin = active.meeting_url && active.status === 'confirmed' && now >= joinWindowStart && now <= end;
    var isPast = now > end;
    var statusLabel = active.status === 'completed' ? 'COMPLETED' : (isPast ? 'AWAITING FOLLOW-UP' : 'CONFIRMED');

    bookingsEl.innerHTML =
      '<div class="portal-card mo-booking-card">' +
      '<div class="portal-header__eyebrow" style="margin-bottom:8px">Your Private Instruction Session</div>' +
      '<h3 style="color:#fff;font-size:19px;font-weight:800;margin-bottom:4px">' + piFmtDateTime(active) + '</h3>' +
      '<p style="color:rgba(255,255,255,0.55);font-size:14px;margin-bottom:4px">1 hour · Instructor: ' + (active.instructor_name || 'TBD') + '</p>' +
      '<p style="color:var(--gold);font-size:12px;font-weight:800;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:18px">' + statusLabel + '</p>' +
      '<div style="display:flex;flex-wrap:wrap;gap:10px">' +
      (canJoin ? '<a class="btn btn--primary" href="' + active.meeting_url + '" target="_blank" rel="noopener">Join Session</a>' : '') +
      (!isPast ? '<button type="button" class="btn btn--ghost" data-pi-action="cancel" data-booking="' + active.id + '">Cancel</button>' : '') +
      '</div></div>';
    wirePrivateInstructionBookingActions();
  }

  document.querySelectorAll('[data-section="private-instruction"], [data-goto="private-instruction"]').forEach(function (el) {
    el.addEventListener('click', function () { if (window.apexTrack) apexTrack('private_instruction_page_viewed', {}); });
  });

  /* ── AI DPE Practice (simulated oral exam) ─────────────────────
     Chat client for the dpe-chat Edge Function. The function itself
     owns all exam logic (question sequencing, follow-ups, the
     debrief) via a Claude call per turn -- this is just render +
     transport. Every response is the same shape regardless of action
     (start/message/end): {sessionId, phase, message, debrief,
     questionsAsked, status}, so one handleTurn() covers all three. */
  (function () {
    var startCard = document.getElementById('aiDpeStart');
    if (!startCard) return; // section not present on this page

    var startBtn = document.getElementById('aiDpeStartBtn');
    var startError = document.getElementById('aiDpeStartError');
    var chatEl = document.getElementById('aiDpeChat');
    var messagesEl = document.getElementById('aiDpeMessages');
    var typingEl = document.getElementById('aiDpeTyping');
    var formEl = document.getElementById('aiDpeForm');
    var inputEl = document.getElementById('aiDpeInput');
    var sendBtn = document.getElementById('aiDpeSendBtn');
    var endBtn = document.getElementById('aiDpeEndBtn');
    var debriefEl = document.getElementById('aiDpeDebrief');

    var sessionId = null;
    var busy = false;

    function escapeHtml(str) {
      var div = document.createElement('div');
      div.textContent = str == null ? '' : String(str);
      return div.innerHTML;
    }

    function addBubble(role, text) {
      var bubble = document.createElement('div');
      bubble.className = 'portal-chat__bubble portal-chat__bubble--' + role;
      bubble.textContent = text;
      messagesEl.appendChild(bubble);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function setBusy(isBusy) {
      busy = isBusy;
      typingEl.hidden = !isBusy;
      inputEl.disabled = isBusy;
      sendBtn.disabled = isBusy;
      endBtn.disabled = isBusy;
      if (isBusy) messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function verdictLabel(v) {
      return v === 'ready' ? 'Ready for Checkride' : v === 'not_yet' ? 'Not Yet — Keep Practicing' : 'Almost There';
    }

    function renderDebrief(debrief) {
      chatEl.hidden = true;
      debriefEl.hidden = false;
      var badgeClass = 'portal-debrief__badge--' + (debrief.overallReadiness || 'almost');
      var strengths = (debrief.strengths || []).map(function (s) { return '<li>' + escapeHtml(s) + '</li>'; }).join('');
      var weaknesses = (debrief.weaknesses || []).map(function (s) { return '<li>' + escapeHtml(s) + '</li>'; }).join('');
      var domains = (debrief.perDomain || []).map(function (d) {
        return '<div class="portal-debrief__domain"><span>' + escapeHtml(d.domain) + ' — ' + escapeHtml(d.note) + '</span>' +
          '<span class="portal-debrief__domain-verdict portal-debrief__domain-verdict--' + escapeHtml(d.verdict) + '">' + escapeHtml(d.verdict) + '</span></div>';
      }).join('');
      debriefEl.innerHTML =
        '<span class="portal-debrief__badge ' + badgeClass + '">' + verdictLabel(debrief.overallReadiness) + '</span>' +
        '<p class="portal-debrief__summary">' + escapeHtml(debrief.summary || '') + '</p>' +
        '<div class="portal-debrief__cols">' +
          '<div><h4 style="color:#fff;font-size:14px;font-weight:700">Strengths</h4><ul class="portal-debrief__list">' + (strengths || '<li>—</li>') + '</ul></div>' +
          '<div><h4 style="color:#fff;font-size:14px;font-weight:700">Focus Areas</h4><ul class="portal-debrief__list">' + (weaknesses || '<li>—</li>') + '</ul></div>' +
        '</div>' +
        (domains ? '<h4 style="color:#fff;font-size:14px;font-weight:700;margin-bottom:10px">By ACS Area</h4>' + domains : '') +
        '<div class="portal-debrief__actions">' +
          '<button class="btn btn--primary" id="aiDpeAgainBtn">Practice Again</button>' +
          '<button class="btn btn--ghost" data-goto="dpe-library" type="button">Review DPE Questions Library</button>' +
        '</div>';
      document.getElementById('aiDpeAgainBtn').addEventListener('click', resetToStart);
      debriefEl.querySelectorAll('[data-goto]').forEach(function (el) {
        el.addEventListener('click', function () { window.apexShowSection(el.dataset.goto); });
      });
    }

    function resetToStart() {
      sessionId = null;
      messagesEl.innerHTML = '';
      debriefEl.hidden = true;
      debriefEl.innerHTML = '';
      chatEl.hidden = true;
      startCard.hidden = false;
      startBtn.disabled = false;
      startBtn.textContent = 'Start Practice Oral Exam';
    }

    function handleTurn(res) {
      setBusy(false);
      var data = res.data;
      sessionId = data.sessionId;
      addBubble('dpe', data.message);
      if (data.phase === 'debrief' || data.status === 'completed') {
        renderDebrief(data.debrief || {});
        // Sprint 4 Part 6 -- dpe-chat's own 'end'/'message' handler
        // awaits the ai_dpe_sessions update (status/debrief/ended_at)
        // and checks its error before ever returning this response, so
        // the session row is already committed server-side by the time
        // this callback runs -- safe to trigger here, not merely because
        // renderDebrief() ran.
        triggerReadinessRefresh();
      }
    }

    startBtn.addEventListener('click', function () {
      startError.classList.remove('show');
      startBtn.disabled = true;
      startBtn.textContent = 'Starting…';

      apexSupabase.functions.invoke('dpe-chat', {
        body: { action: 'start' },
        headers: { Authorization: 'Bearer ' + accessToken }
      }).then(function (res) {
        if (res.error || !res.data || res.data.error) {
          return extractInvokeError(res).then(function (msg) {
            startBtn.disabled = false;
            startBtn.textContent = 'Start Practice Oral Exam';
            startError.textContent = msg;
            startError.classList.add('show');
          });
        }
        startCard.hidden = true;
        chatEl.hidden = false;
        messagesEl.innerHTML = '';
        handleTurn(res);
        inputEl.focus();
      }).catch(function () {
        startBtn.disabled = false;
        startBtn.textContent = 'Start Practice Oral Exam';
        startError.textContent = 'Could not start your session. Please try again.';
        startError.classList.add('show');
      });
    });

    formEl.addEventListener('submit', function (e) {
      e.preventDefault();
      if (busy || !sessionId) return;
      var text = inputEl.value.trim();
      if (!text) return;
      addBubble('student', text);
      inputEl.value = '';
      setBusy(true);

      apexSupabase.functions.invoke('dpe-chat', {
        body: { action: 'message', sessionId: sessionId, message: text },
        headers: { Authorization: 'Bearer ' + accessToken }
      }).then(function (res) {
        if (res.error || !res.data || res.data.error) {
          setBusy(false);
          return extractInvokeError(res).then(function (msg) { addBubble('dpe', 'Sorry — something went wrong on my end: ' + msg); });
        }
        handleTurn(res);
      }).catch(function () {
        setBusy(false);
        addBubble('dpe', 'Sorry — something went wrong on my end. Please try again.');
      });
    });

    endBtn.addEventListener('click', function () {
      if (busy || !sessionId) return;
      setBusy(true);

      apexSupabase.functions.invoke('dpe-chat', {
        body: { action: 'end', sessionId: sessionId },
        headers: { Authorization: 'Bearer ' + accessToken }
      }).then(function (res) {
        if (res.error || !res.data || res.data.error) {
          setBusy(false);
          return extractInvokeError(res).then(function (msg) { addBubble('dpe', 'Sorry — something went wrong on my end: ' + msg); });
        }
        handleTurn(res);
      }).catch(function () {
        setBusy(false);
        addBubble('dpe', 'Sorry — something went wrong ending the session. Please try again.');
      });
    });
  })();

  /* ── Ask Andrew (AI Flight Instructor) ─────────────────────────
     One continuous thread per member (unlike AI DPE Practice's bounded,
     restartable sessions above) -- ai-cfi-chat/index.ts owns all writes
     to ai_cfi_messages; this code only reads history directly (RLS
     select-own) and calls the function to send/receive a turn.
     Gated by member.hasMembership client-side (loadMembershipCapability
     above); the real enforcement is ai-cfi-chat's requireCapability()
     check server-side. */
  var askAndrewLoaded = false;
  var askAndrewBusy = false;

  function addAskAndrewBubble(role, text) {
    var messagesEl = document.getElementById('askAndrewMessages');
    if (!messagesEl) return;
    var bubble = document.createElement('div');
    bubble.className = 'portal-chat__bubble portal-chat__bubble--' + role;
    bubble.textContent = text;
    messagesEl.appendChild(bubble);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function setAskAndrewBusy(isBusy) {
    askAndrewBusy = isBusy;
    var typingEl = document.getElementById('askAndrewTyping');
    var inputEl = document.getElementById('askAndrewInput');
    var sendBtn = document.getElementById('askAndrewSendBtn');
    if (typingEl) typingEl.hidden = !isBusy;
    if (inputEl) inputEl.disabled = isBusy;
    if (sendBtn) sendBtn.disabled = isBusy;
    var messagesEl = document.getElementById('askAndrewMessages');
    if (isBusy && messagesEl) messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function loadAskAndrewHistory() {
    if (!member || !member.hasMembership) return;
    loadCfiQuestions();
    if (askAndrewLoaded) return;
    askAndrewLoaded = true;
    apexSupabase.from('ai_cfi_messages').select('role, content').eq('profile_id', member.id)
      .order('created_at', { ascending: true }).limit(200).then(function (res) {
        var messagesEl = document.getElementById('askAndrewMessages');
        if (!messagesEl) return;
        if (!res.data || !res.data.length) {
          messagesEl.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">Ask anything — regulations, procedures, checkride prep, career questions. Nothing to see yet, so ask your first question below.</p>';
          return;
        }
        messagesEl.innerHTML = '';
        res.data.forEach(function (m) { addAskAndrewBubble(m.role, m.content); });
      });
  }

  /* "Still stuck?" -- goes to the instructor, not the AI. Stored with the DPE
     question discussions so it lands in the same admin inbox and email alerts. */
  var CFI_CHAT_QUESTION_ID = 'ask_andrew';

  function loadCfiQuestions() {
    var listEl = document.getElementById('cfiQuestionList');
    if (!listEl) return;
    apexSupabase.from('portal_question_discussions').select('message, answer, status')
      .eq('profile_id', member.id).eq('question_id', CFI_CHAT_QUESTION_ID)
      .order('created_at', { ascending: false }).limit(20).then(function (res) {
        if (res.error) return;
        listEl.innerHTML = (res.data || []).map(function (q) {
          var reply = q.status === 'answered' ? 'Andrew: ' + escapeHtmlSafe(q.answer) : 'Waiting on Andrew\'s reply (within 24 hours)…';
          return '<div class="portal-ask-andrew__faq-item"><div class="q">You asked: ' + escapeHtmlSafe(q.message) + '</div><div class="a">' + reply + '</div></div>';
        }).join('');
      });
  }

  var cfiForm = document.getElementById('cfiQuestionForm');
  if (cfiForm) {
    cfiForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = document.getElementById('cfiQuestionInput');
      var button = document.getElementById('cfiQuestionBtn');
      var message = input.value.trim();
      if (!message || !member || button.disabled) return;
      button.disabled = true;
      apexSupabase.from('portal_question_discussions').insert({
        profile_id: member.id, question_id: CFI_CHAT_QUESTION_ID, message: message, status: 'open'
      }).then(function (res) {
        button.disabled = false;
        if (res.error) { toast('Could not send: ' + res.error.message); return; }
        input.value = '';
        toast('Sent to Andrew — his reply will appear here within 24 hours.');
        loadCfiQuestions();
      });
    });
  }

  var askAndrewForm = document.getElementById('askAndrewForm');
  if (askAndrewForm) {
    askAndrewForm.addEventListener('submit', function (e) {
      e.preventDefault();
      if (askAndrewBusy) return;
      var inputEl = document.getElementById('askAndrewInput');
      var errorEl = document.getElementById('askAndrewError');
      var text = inputEl.value.trim();
      if (!text) return;
      if (errorEl) errorEl.classList.remove('show');
      var messagesEl = document.getElementById('askAndrewMessages');
      if (messagesEl && messagesEl.querySelector('p')) messagesEl.innerHTML = '';
      addAskAndrewBubble('user', text);
      inputEl.value = '';
      setAskAndrewBusy(true);

      apexSupabase.functions.invoke('ai-cfi-chat', {
        body: { message: text },
        headers: { Authorization: 'Bearer ' + accessToken }
      }).then(function (res) {
        setAskAndrewBusy(false);
        if (res.error || !res.data || res.data.error) {
          return extractInvokeError(res).then(function (msg) {
            if (errorEl) { errorEl.textContent = msg; errorEl.classList.add('show'); }
          });
        }
        addAskAndrewBubble('assistant', res.data.message);
      }).catch(function () {
        setAskAndrewBusy(false);
        if (errorEl) { errorEl.textContent = 'Could not send that. Please try again.'; errorEl.classList.add('show'); }
      });
    });
  }

  /* ── Ground School Scheduling ───────────────────────────────── */
  var groundSchoolLoaded = false;
  var activeGroundSession = null;

  // Admin scheduling only offers 5 fixed IANA zones (AdminGroundSchoolSchedule.jsx
  // TIME_ZONES) -- scheduled_ground_classes.class_date/start_time are a wall-clock
  // time IN THAT ZONE, not the viewer's local zone. `new Date(class_date+'T'+
  // start_time)` silently parses that wall-clock string as if it were already in
  // the browser's own timezone, which is only correct for a Central-time viewer.
  // This converts a wall-clock date/time + IANA zone into the real UTC instant by
  // asking what that same instant looks like in the target zone vs. UTC and
  // correcting for the difference -- handles each zone's own DST rules correctly
  // since toLocaleString reflects the actual offset in effect on that date.
  function tzOffsetMs(instant, timeZone) {
    var parts = {};
    new Intl.DateTimeFormat('en-US', {
      timeZone: timeZone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }).formatToParts(instant).forEach(function (p) { parts[p.type] = p.value; });
    var asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
    return asUtc - instant.getTime();
  }

  // Converts a class's wall-clock date/time + IANA zone (scheduled_ground_
  // classes.timezone) into the real UTC instant. A single offset guess can
  // land on the wrong side of a DST transition, so this takes a second pass
  // using the first guess's instant to re-derive the offset -- only matters
  // for the ~1hr/year transition window, but it's free to get right.
  function zonedWallClockToUtc(dateStr, timeStr, timeZone) {
    var naiveUtc = new Date(dateStr + 'T' + timeStr + 'Z');
    if (!timeZone) return naiveUtc;
    var guess = new Date(naiveUtc.getTime() - tzOffsetMs(naiveUtc, timeZone));
    return new Date(naiveUtc.getTime() - tzOffsetMs(guess, timeZone));
  }

  function fmtSessionDate(iso) {
    return new Date(iso).toLocaleString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  }

  var groundSchoolSessions = [];
  var groundSchoolView = 'cards';
  var groundSchoolCalMonth = new Date();
  var groundSchoolWeekStart = (function () {
    var d = new Date();
    d.setDate(d.getDate() - d.getDay());
    d.setHours(0, 0, 0, 0);
    return d;
  })();

  function loadGroundSchool() {
    if (groundSchoolLoaded) return Promise.resolve();
    groundSchoolLoaded = true;
    var today = new Date().toISOString().slice(0, 10);

    return Promise.all([
      apexSupabase.from('ground_sessions')
        .select('*')
        .gte('scheduled_at', new Date().toISOString())
        .order('scheduled_at'),
      // Admin-scheduled Private Pilot curriculum classes
      // (supabase-portal-schema-v15.sql/v17.sql) -- a separate table from
      // the legacy ground_sessions above, with its own capacity/enrolled
      // tracking maintained server-side by confirm_scheduled_ground_class_
      // enrollment() (v17), so no join/count needed here the way the
      // legacy path needs ground_registrations.
      apexSupabase.from('scheduled_ground_classes')
        .select('*')
        .eq('status', 'published')
        .gte('class_date', today)
        .order('class_date')
        .order('start_time'),
      // Real per-session confirmed counts (v63) -- NOT the embedded
      // `ground_registrations(id, is_waitlisted)` select this used to
      // use, which silently returned only the CALLER's own row (RLS on
      // the embedded table), making every member see a confirmed-count
      // of 0 or 1 regardless of the real headcount.
      apexSupabase.rpc('get_legacy_ground_session_confirmed_counts')
    ]).then(function (results) {
      var confirmedCounts = {};
      (results[2].data || []).forEach(function (row) { confirmedCounts[row.session_id] = row.confirmed_count; });

      var legacy = (results[0].data || []).map(function (s) {
        var confirmed = confirmedCounts[s.id] || 0;
        var alreadyRegistered = myGroundRegistrations.some(function (r) {
          return r.session_id === s.id && r.payment_status !== 'refunded' && r.payment_status !== 'canceled';
        });
        return {
          kind: 'legacy',
          id: s.id,
          title: s.title,
          category: s.category || 'General',
          scheduled_at: s.scheduled_at,
          spotsLeft: s.max_students - confirmed,
          alreadyRegistered: alreadyRegistered,
          packCovers: false
        };
      });
      var scheduled = (results[1].data || []).map(function (s) {
        var alreadyRegistered = myScheduledEnrollments.some(function (e) {
          return e.scheduled_ground_class_id === s.id && e.attendance_status !== 'canceled';
        });
        return {
          kind: 'scheduled_class',
          id: s.id,
          courseId: s.course_id,
          title: s.title,
          category: s.module_title || 'Private Pilot',
          // Wall-clock class_date/start_time are in the class's own
          // timezone column, not the viewer's -- convert to a true UTC
          // instant so every render (Cards/Calendar/Week/modal) shows
          // the correct time for whoever is looking at it, not the
          // class's own local time mislabeled as the viewer's.
          scheduled_at: zonedWallClockToUtc(s.class_date, s.start_time, s.timezone).toISOString(),
          spotsLeft: s.capacity - s.enrolled_count,
          alreadyRegistered: alreadyRegistered,
          packCovers: s.course_id === 'PPL' && member && member.groundSchoolPackUnlocked
        };
      });
      groundSchoolSessions = legacy.concat(scheduled).sort(function (a, b) {
        return new Date(a.scheduled_at) - new Date(b.scheduled_at);
      });

      var emptyEl = document.getElementById('groundSchoolEmpty');
      if (!groundSchoolSessions.length) {
        document.getElementById('groundSchoolList').style.display = 'none';
        emptyEl.style.display = 'block';
        return;
      }
      emptyEl.style.display = 'none';
      renderGroundSchoolView(groundSchoolView);
    });
  }

  // Growth Sprint section 12 -- reuses the exact normalize+word-subset
  // matching approach as matchesTopic()/normalizeTopicWords() in
  // site/apex-advantage-private-pilot.html (duplicated per this codebase's
  // established cross-file convention, since that page has no shared
  // module to import from) to find a real upcoming class whose title or
  // module_title covers a member's weakest ACS category.
  var GS_MATCH_STOPWORDS = { and: 1, the: 1, a: 1, of: 1, for: 1, to: 1 };
  function normalizeGsMatchWords(text) {
    return (text || '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
      .split(/\s+/)
      .filter(function (w) { return w && !GS_MATCH_STOPWORDS[w]; });
  }
  function findGsClassForWeakArea(label) {
    var topicWords = normalizeGsMatchWords(label);
    if (!topicWords.length) return null;
    return groundSchoolSessions.filter(function (s) {
      if (s.alreadyRegistered) return false;
      var haystack = normalizeGsMatchWords((s.category || '') + ' ' + (s.title || ''));
      return topicWords.every(function (w) { return haystack.indexOf(w) !== -1; });
    })[0] || null;
  }

  function renderGroundSchoolView(mode) {
    groundSchoolView = mode;
    var listEl = document.getElementById('groundSchoolList');
    var calEl = document.getElementById('groundSchoolCalendar');
    var weekEl = document.getElementById('groundSchoolWeek');
    listEl.style.display = mode === 'cards' ? 'block' : 'none';
    calEl.style.display = mode === 'calendar' ? 'block' : 'none';
    weekEl.style.display = mode === 'week' ? 'block' : 'none';
    if (mode === 'cards') renderGroundSchoolCards();
    else if (mode === 'calendar') renderGroundSchoolCalendar();
    else renderGroundSchoolWeek();
  }

  document.querySelectorAll('#groundSchoolViewTabs .portal-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('#groundSchoolViewTabs .portal-tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      renderGroundSchoolView(tab.dataset.gsView);
    });
  });

  function renderGroundSchoolCards() {
    var listEl = document.getElementById('groundSchoolList');
    listEl.innerHTML = '';
    listEl.className = 'portal-grid portal-grid--2';
    groundSchoolSessions.forEach(function (s) {
      var full = s.spotsLeft <= 0;
      var registerLabel = s.alreadyRegistered ? 'Already Registered' : (s.packCovers ? 'Register — Included in Your Pack' : (full ? 'Join Waitlist — $25' : 'Register — $25'));
      var card = document.createElement('div');
      card.className = 'portal-card';
      card.innerHTML =
        '<div class="portal-header__eyebrow" style="margin-bottom:8px">' + s.category.toUpperCase() + '</div>' +
        '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-bottom:6px">' + s.title + '</h3>' +
        '<p style="color:rgba(255,255,255,0.55);font-size:13px;margin-bottom:4px">' + fmtSessionDate(s.scheduled_at) + '</p>' +
        '<p style="color:rgba(255,255,255,0.4);font-size:12px;margin-bottom:16px">' + (full && !s.packCovers ? 'Full — join the waitlist' : s.spotsLeft + ' spot' + (s.spotsLeft === 1 ? '' : 's') + ' left') + '</p>' +
        '<button class="btn btn--primary" data-register style="width:100%"' + (s.alreadyRegistered ? ' disabled' : '') + '>' + registerLabel + '</button>';
      if (!s.alreadyRegistered) card.querySelector('[data-register]').addEventListener('click', function () { openGroundSchoolModal(s); });
      listEl.appendChild(card);
    });
  }

  function renderGroundSchoolCalendar() {
    var calEl = document.getElementById('groundSchoolCalendar');
    var year = groundSchoolCalMonth.getFullYear();
    var month = groundSchoolCalMonth.getMonth();
    var firstDay = new Date(year, month, 1).getDay();
    var daysInMonth = new Date(year, month + 1, 0).getDate();
    var monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    var today = new Date();

    function sessionsOnDay(day) {
      return groundSchoolSessions.filter(function (s) {
        var d = new Date(s.scheduled_at);
        return d.getDate() === day && d.getMonth() === month && d.getFullYear() === year;
      });
    }

    var html = '<div class="gs-cal-nav">' +
      '<button type="button" class="gs-cal-nav__btn" id="gsCalPrev">‹</button>' +
      '<span class="gs-cal-nav__label">' + monthNames[month] + ' ' + year + '</span>' +
      '<button type="button" class="gs-cal-nav__btn" id="gsCalNext">›</button>' +
      '</div><div class="gs-calendar"><div class="gs-calendar__header">';
    dayLabels.forEach(function (d) { html += '<div class="gs-calendar__day-label">' + d + '</div>'; });
    html += '</div><div class="gs-calendar__grid">';
    for (var e = 0; e < firstDay; e++) html += '<div class="gs-calendar__cell gs-calendar__cell--empty"></div>';
    for (var day = 1; day <= daysInMonth; day++) {
      var isToday = today.getDate() === day && today.getMonth() === month && today.getFullYear() === year;
      html += '<div class="gs-calendar__cell' + (isToday ? ' gs-calendar__cell--today' : '') + '">' +
        '<span class="gs-calendar__cell-num">' + day + '</span>';
      sessionsOnDay(day).forEach(function (s) {
        html += '<div class="gs-cal-event" data-gs-event="' + s.id + '">' +
          '<span>' + new Date(s.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + (s.alreadyRegistered ? ' · Registered' : '') + '</span>' +
          '<span>' + s.title + '</span></div>';
      });
      html += '</div>';
    }
    html += '</div></div>';
    calEl.innerHTML = html;

    document.getElementById('gsCalPrev').addEventListener('click', function () {
      groundSchoolCalMonth = new Date(year, month - 1, 1);
      renderGroundSchoolCalendar();
    });
    document.getElementById('gsCalNext').addEventListener('click', function () {
      groundSchoolCalMonth = new Date(year, month + 1, 1);
      renderGroundSchoolCalendar();
    });
    calEl.querySelectorAll('[data-gs-event]').forEach(function (el) {
      el.addEventListener('click', function () {
        var session = groundSchoolSessions.filter(function (s) { return String(s.id) === el.dataset.gsEvent; })[0];
        if (session) openGroundSchoolModal(session);
      });
    });
  }

  function renderGroundSchoolWeek() {
    var weekEl = document.getElementById('groundSchoolWeek');
    var start = groundSchoolWeekStart;
    var end = new Date(start.getTime() + 6 * 86400000);
    var html = '<div class="gs-cal-nav">' +
      '<button type="button" class="gs-cal-nav__btn" id="gsWeekPrev">‹</button>' +
      '<span class="gs-cal-nav__label">' + start.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ' – ' + end.toLocaleDateString([], { month: 'short', day: 'numeric' }) + '</span>' +
      '<button type="button" class="gs-cal-nav__btn" id="gsWeekNext">›</button>' +
      '</div><div class="portal-card">';

    for (var i = 0; i < 7; i++) {
      var day = new Date(start.getTime() + i * 86400000);
      var daySessions = groundSchoolSessions.filter(function (s) {
        return new Date(s.scheduled_at).toDateString() === day.toDateString();
      });
      html += '<div class="gs-week-day"><div class="gs-week-day__label">' +
        day.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' }) + '</div>';
      if (!daySessions.length) {
        html += '<p class="gs-week-day__empty">No sessions</p>';
      } else {
        daySessions.forEach(function (s) {
          html += '<div class="gs-week-row">' +
            '<div><span class="gs-week-row__title">' + s.title + '</span>' +
            '<span class="gs-week-row__time">' + new Date(s.scheduled_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '</span></div>' +
            '<button type="button" class="btn btn--ghost" data-gs-event="' + s.id + '" style="padding:6px 14px;font-size:12px"' + (s.alreadyRegistered ? ' disabled' : '') + '>' +
            (s.alreadyRegistered ? 'Registered' : (s.spotsLeft <= 0 ? 'Waitlist' : 'Sign Up')) + '</button></div>';
        });
      }
      html += '</div>';
    }
    html += '</div>';
    weekEl.innerHTML = html;

    document.getElementById('gsWeekPrev').addEventListener('click', function () {
      groundSchoolWeekStart = new Date(groundSchoolWeekStart.getTime() - 7 * 86400000);
      renderGroundSchoolWeek();
    });
    document.getElementById('gsWeekNext').addEventListener('click', function () {
      groundSchoolWeekStart = new Date(groundSchoolWeekStart.getTime() + 7 * 86400000);
      renderGroundSchoolWeek();
    });
    weekEl.querySelectorAll('[data-gs-event]').forEach(function (el) {
      el.addEventListener('click', function () {
        var session = groundSchoolSessions.filter(function (s) { return String(s.id) === el.dataset.gsEvent; })[0];
        if (session) openGroundSchoolModal(session);
      });
    });
  }

  var groundSchoolModalOverlay = document.getElementById('groundSchoolModalOverlay');
  var groundSchoolModalTitle = document.getElementById('groundSchoolModalTitle');
  var groundSchoolModalWhen = document.getElementById('groundSchoolModalWhen');
  var groundSchoolModalCta = document.getElementById('groundSchoolModalCta');
  var groundSchoolModalRedeemBtn = document.getElementById('groundSchoolModalRedeemBtn');
  var groundSchoolModalPackBtn = document.getElementById('groundSchoolModalPackBtn');
  var groundSchoolModalError = document.getElementById('groundSchoolModalError');

  function openGroundSchoolModal(s) {
    activeGroundSession = s;
    logEventOnce('ground_school_class_viewed', { class_id: s.id });
    if (window.apexTrack) apexTrack('product_preview_viewed', { product: 'ground_school_class', class_id: s.id });
    groundSchoolModalTitle.textContent = s.title;
    groundSchoolModalWhen.textContent = fmtSessionDate(s.scheduled_at);
    groundSchoolModalError.classList.remove('show');
    // Single defense-in-depth check for "already registered," covering
    // Calendar/Week's click-to-open paths too -- those don't check
    // alreadyRegistered before calling this (unlike Cards, which never
    // attaches the click handler in the first place), so without this a
    // member could still reach the paid-checkout CTA from those views.
    if (s.alreadyRegistered) {
      groundSchoolModalRedeemBtn.style.display = 'none';
      groundSchoolModalPackBtn.style.display = 'none';
      groundSchoolModalCta.style.display = 'none';
      groundSchoolModalError.textContent = 'You\'re already registered for this class.';
      groundSchoolModalError.classList.add('show');
      groundSchoolModalOverlay.classList.add('show');
      return;
    }
    // redeem_referral_reward() (v24) only spends against the legacy
    // ground_sessions/ground_registrations path -- not wired to
    // scheduled_ground_classes, so the option isn't offered there.
    groundSchoolModalRedeemBtn.style.display = (s.kind === 'legacy' && availableReferralRewards > 0) ? 'block' : 'none';
    // A member with the $400 full-course pack never needs the $25 CTA
    // for a Private Pilot class -- swap it for the pack-covered button
    // instead of offering both.
    groundSchoolModalPackBtn.style.display = s.packCovers ? 'block' : 'none';
    groundSchoolModalCta.style.display = s.packCovers ? 'none' : 'block';
    groundSchoolModalOverlay.classList.add('show');
  }
  function closeGroundSchoolModal() { groundSchoolModalOverlay.classList.remove('show'); }

  document.getElementById('groundSchoolModalClose').addEventListener('click', closeGroundSchoolModal);
  groundSchoolModalOverlay.addEventListener('click', function (e) { if (e.target === groundSchoolModalOverlay) closeGroundSchoolModal(); });

  groundSchoolModalCta.addEventListener('click', function () {
    if (!activeGroundSession || !member) return;
    groundSchoolModalError.classList.remove('show');
    groundSchoolModalCta.disabled = true;
    groundSchoolModalCta.textContent = 'Redirecting to secure checkout…';

    apexSupabase.functions.invoke('create-checkout-session', {
      body: {
        purpose: 'ground-school-registration',
        sessionId: activeGroundSession.kind === 'legacy' ? activeGroundSession.id : undefined,
        scheduledClassId: activeGroundSession.kind === 'scheduled_class' ? activeGroundSession.id : undefined,
        name: member.name,
        email: member.email,
        origin: window.location.origin,
        utm: window.apexGetUtm ? apexGetUtm() : undefined
      }
    }).then(function (res) {
      if (res.error || !res.data || !res.data.url) {
        return extractInvokeError(res).then(function (msg) {
          groundSchoolModalCta.disabled = false;
          groundSchoolModalCta.textContent = 'Pay & Register';
          groundSchoolModalError.textContent = msg;
          groundSchoolModalError.classList.add('show');
        });
      }
      if (window.apexTrackStandard) apexTrackStandard('InitiateCheckout', { content_name: 'Ground School — ' + activeGroundSession.title, value: 25, currency: 'USD' });
      window.location.href = res.data.url;
    }).catch(function () {
      groundSchoolModalCta.disabled = false;
      groundSchoolModalCta.textContent = 'Pay & Register';
      groundSchoolModalError.textContent = 'Could not start checkout. Please try again.';
      groundSchoolModalError.classList.add('show');
    });
  });

  // Spends one earned-but-unredeemed referral reward on the selected
  // session. redeem_referral_reward() (supabase-portal-schema-v24.sql)
  // is the real boundary here -- it picks the caller's own oldest
  // unredeemed 'rewarded' referral server-side and raises an exception
  // if there isn't one, rather than trusting availableReferralRewards
  // (which only controls whether this button is shown, same as every
  // other gated-UI/server-boundary split in this file).
  groundSchoolModalRedeemBtn.addEventListener('click', function () {
    if (!activeGroundSession || !member) return;
    groundSchoolModalError.classList.remove('show');
    groundSchoolModalRedeemBtn.disabled = true;
    groundSchoolModalRedeemBtn.textContent = 'Redeeming…';

    apexSupabase.rpc('redeem_referral_reward', { p_session_id: activeGroundSession.id }).then(function (res) {
      groundSchoolModalRedeemBtn.disabled = false;
      groundSchoolModalRedeemBtn.textContent = '🎁 Use a Free Referral Reward';
      if (res.error) {
        groundSchoolModalError.textContent = res.error.message || 'Could not redeem your reward. Please try again.';
        groundSchoolModalError.classList.add('show');
        return;
      }
      var row = res.data && res.data[0];
      closeGroundSchoolModal();
      toast(row && row.is_waitlisted ? 'Added to the waitlist with your free session credit.' : 'Registered! Your free session credit has been used.');

      // Reflect the spent credit locally (oldest unredeemed row, matching
      // the RPC's own ordering) so the banner/list update immediately
      // without waiting on a full refetch.
      var spent = referrals.filter(function (r) { return r.status === 'rewarded' && !r.redeemed_at; })[0];
      if (spent) spent.redeemed_at = new Date().toISOString();
      renderReferralProgram();

      groundSchoolLoaded = false;
      loadGroundSchool();
      renderMySessions();
    });
  });

  // Registers via the $400 full-course pack -- enroll_in_ground_school_via_pack()
  // (v57) is the real boundary here: it re-checks
  // private_pilot_ground_school_pack_unlocked and the class's course_id
  // server-side rather than trusting this button having been shown.
  // Returns a single row (scheduled_ground_class_enrollments), not a
  // set, so res.data is the row itself -- not res.data[0].
  groundSchoolModalPackBtn.addEventListener('click', function () {
    if (!activeGroundSession || !member) return;
    groundSchoolModalError.classList.remove('show');
    groundSchoolModalPackBtn.disabled = true;
    groundSchoolModalPackBtn.textContent = 'Registering…';

    apexSupabase.rpc('enroll_in_ground_school_via_pack', { p_scheduled_ground_class_id: activeGroundSession.id }).then(function (res) {
      groundSchoolModalPackBtn.disabled = false;
      groundSchoolModalPackBtn.textContent = 'Register — Included in Your Pack';
      if (res.error) {
        groundSchoolModalError.textContent = res.error.message || 'Could not register. Please try again.';
        groundSchoolModalError.classList.add('show');
        return;
      }
      closeGroundSchoolModal();
      toast(res.data && res.data.is_waitlisted ? 'Added to the waitlist for this class.' : 'Registered! No charge — included in your Ground School pack.');
      groundSchoolLoaded = false;
      loadGroundSchool();
      renderMySessions();
    });
  });

  // Hides the $400 unlock card once purchased -- mirrors the other
  // unlock-status renders (renderMembership(), renderMembershipSubscription())
  // in that it's purely a display concern; the real gate is server-side
  // in enroll_in_ground_school_via_pack() and create-checkout-session's
  // duplicate-purchase check.
  function renderGroundSchoolPackCard() {
    var card = document.getElementById('groundSchoolPackCard');
    if (!card || !member) return;
    card.style.display = member.groundSchoolPackUnlocked ? 'none' : 'flex';
  }

  var groundSchoolPackUnlockBtn = document.getElementById('groundSchoolPackUnlockBtn');
  if (groundSchoolPackUnlockBtn) {
    groundSchoolPackUnlockBtn.addEventListener('click', function () {
      var errorEl = document.getElementById('groundSchoolPackError');
      errorEl.classList.remove('show');
      groundSchoolPackUnlockBtn.disabled = true;
      groundSchoolPackUnlockBtn.textContent = 'Redirecting to secure checkout…';

      apexSupabase.functions.invoke('create-checkout-session', {
        body: { purpose: 'unlock-ground-school-pack', origin: window.location.origin, utm: window.apexGetUtm ? apexGetUtm() : undefined },
        headers: { Authorization: 'Bearer ' + accessToken }
      }).then(function (res) {
        if (res.error || !res.data || !res.data.url) {
          return extractInvokeError(res).then(function (msg) {
            groundSchoolPackUnlockBtn.disabled = false;
            groundSchoolPackUnlockBtn.textContent = 'Unlock for $400';
            errorEl.textContent = msg;
            errorEl.classList.add('show');
          });
        }
        if (window.apexTrackStandard) apexTrackStandard('InitiateCheckout', { content_name: 'Private Pilot Ground School — Full Course', value: 400, currency: 'USD' });
        window.location.href = res.data.url;
      }).catch(function () {
        groundSchoolPackUnlockBtn.disabled = false;
        groundSchoolPackUnlockBtn.textContent = 'Unlock for $400';
        errorEl.textContent = 'Could not start checkout. Please try again.';
        errorEl.classList.add('show');
      });
    });
  }

  /* ── Post-Stripe-redirect toasts ────────────────────────────── */
  // GA4 ecommerce purchase de-dup: every gtag('event','purchase',...) call
  // below now carries transaction_id (the real Stripe Checkout Session
  // id, stable for a given sale) AND its own localStorage guard keyed on
  // that same id -- previously only the adjacent Meta Pixel/apexTrack
  // calls were deduped this way, so a refresh or bfcache restore of a
  // ?unlocked=1/?registered=1/?mockoral=1/?groundschoolpack=1 URL could
  // log the same sale's revenue to GA4 a second (or Nth) time. GA4 also
  // de-dupes ecommerce events sharing a transaction_id server-side, so
  // this is a belt-and-suspenders fix, not just the localStorage guard.
  var urlParams = new URLSearchParams(window.location.search);
  function fireGa4Purchase(sessionId, dedupeKeyPrefix, payload) {
    var dedupeKey = sessionId ? dedupeKeyPrefix + sessionId : null;
    if (!window.gtag || (dedupeKey && localStorage.getItem(dedupeKey))) return;
    payload.transaction_id = sessionId || undefined;
    gtag('event', 'purchase', payload);
    if (dedupeKey) localStorage.setItem(dedupeKey, '1');
  }

  // A redirect can be replayed or precede Stripe's webhook. Match a paid
  // record to the signed-in member, product and session before tracking.
  function onPaidReturn(flag, product, track) {
    var pendingKey = 'apex_pending_' + product;
    function verify(sessionId, pending) {
      if (!sessionId) return;
      authReady.then(async function () {
        var uid = member.id;
        for (var attempt = 0; attempt < 4; attempt++) {
          if (attempt) await new Promise(function (resolve) { setTimeout(resolve, 2000); });
          var query = product === 'ground_school_class'
            ? apexSupabase.from('ground_registrations').select('amount_cents').eq('profile_id', uid).eq('payment_status', 'paid')
            : apexSupabase.from('invoices').select('amount_cents').eq('student_id', uid).eq('product', product).eq('status', 'paid');
          var result = await query.eq('stripe_session_id', sessionId).maybeSingle();
          if (!member || member.id !== uid || result.error) return;
          if (!result.data) continue;
          var cents = result.data.amount_cents;
          if (!Number.isSafeInteger(cents) || cents < 0) return;
          // Older guest returns used the generic session keys.
          if (pending && localStorage.getItem('apex_funnel_purchase_' + sessionId)) return;
          track(sessionId, cents, !!pending);
          if (pending && localStorage.getItem(pendingKey) === pending) localStorage.removeItem(pendingKey);
          return;
        }
      }).catch(function () { /* Never fall back to a URL amount. */ });
    }
    if (urlParams.get(flag) === '1') verify(urlParams.get('session_id'));
    try {
      var pending = localStorage.getItem(pendingKey);
      if (!pending) return;
      var receipt = JSON.parse(pending);
      if (Date.now() - receipt.time < 86400000) verify(receipt.session, pending);
      else localStorage.removeItem(pendingKey);
    } catch (e) { /* Storage may be disabled. */ }
  }

  onPaidReturn('unlocked', 'checkride_prep', function (sessionId, amountCents) {
    var value = amountCents / 100;
    var dedupeKey = sessionId ? 'apex_fbq_purchase_' + sessionId : null;
    if (window.fbq && (!dedupeKey || !localStorage.getItem(dedupeKey))) {
      fbq('track', 'Purchase', { value: value, currency: 'USD', content_name: 'Checkride Prep Pack' });
      if (dedupeKey) localStorage.setItem(dedupeKey, '1');
    }
    // purchase_completed funnel event -- same dedupe guard as the fbq
    // call above (a page refresh on ?unlocked=1 must not double-log).
    var funnelDedupeKey = sessionId ? 'apex_funnel_purchase_' + sessionId : null;
    if (window.apexTrack && (!funnelDedupeKey || !localStorage.getItem(funnelDedupeKey))) {
      // Dedupe is claimed synchronously, before the best-effort, async
      // Checkride Prep Personalized Pitch A/B test lookup below -- a
      // slow or failed lookup must never risk a double-fire.
      if (funnelDedupeKey) localStorage.setItem(funnelDedupeKey, '1');
      resolveCheckridePrepPitchExperimentTag().then(function (expTag) {
        apexTrack('purchase_completed', Object.assign({ product: 'checkride_prep', price: value, session_id: sessionId || undefined }, expTag || {}));
      });
    }
    fireGa4Purchase(sessionId, 'apex_ga4_purchase_', {
      currency: 'USD', value: value,
      items: [{ item_name: 'Checkride Prep Unlock', price: value, quantity: 1 }]
    });
  });
  // Membership purchases are recorded in the database when the subscription
  // turns active (v201), so this only reports that confirmed purchase to the
  // ad pixels, once. Nothing from the return URL is treated as proof.
  (function reportMembershipPurchase() {
    var returned = urlParams.get('checkout') === 'return';
    var started = 0;
    try { started = Number(localStorage.getItem('apex_pending_membership')) || 0; } catch (e) { /* Storage may be disabled. */ }
    if (!returned && !(Date.now() - started < 86400000)) return;
    authReady.then(async function () {
      // The redirect can arrive before Stripe's webhook does.
      for (var attempt = 0; attempt < (returned ? 6 : 1); attempt++) {
        if (attempt) await new Promise(function (resolve) { setTimeout(resolve, 2000); });
        var result = await apexSupabase.rpc('membership_purchase_confirmation');
        if (result.error) return;
        var purchase = result.data;
        if (!purchase) continue;
        var key = 'apex_fbq_' + purchase.id;
        if (window.fbq && !localStorage.getItem(key)) {
          fbq('track', 'Purchase', {
            value: purchase.price,
            currency: 'USD',
            content_name: 'Apex Advantage Membership (' + purchase.tier + ')',
          }, { eventID: purchase.id });
          localStorage.setItem(key, '1');
        }
        fireGa4Purchase(purchase.id, 'apex_ga4_purchase_', {
          currency: 'USD', value: purchase.price,
          items: [{ item_name: 'Apex Advantage Membership', price: purchase.price, quantity: 1 }]
        });
        localStorage.removeItem('apex_pending_membership');
        return;
      }
    }).catch(function () { /* Tracking must never break the portal. */ });
  })();
  onPaidReturn('groundschoolpack', 'ground_school_pack', function (sessionId, amountCents) {
    var value = amountCents / 100;
    var dedupeKey = sessionId ? 'apex_fbq_groundschoolpack_' + sessionId : null;
    if (window.fbq && (!dedupeKey || !localStorage.getItem(dedupeKey))) {
      fbq('track', 'Purchase', { value: value, currency: 'USD', content_name: 'Private Pilot Ground School — Full Course' });
      if (dedupeKey) localStorage.setItem(dedupeKey, '1');
    }
    var funnelDedupeKey = sessionId ? 'apex_funnel_groundschoolpack_' + sessionId : null;
    if (window.apexTrack && (!funnelDedupeKey || !localStorage.getItem(funnelDedupeKey))) {
      apexTrack('purchase_completed', { product: 'ground_school_pack', price: value, session_id: sessionId || undefined });
      if (funnelDedupeKey) localStorage.setItem(funnelDedupeKey, '1');
    }
    fireGa4Purchase(sessionId, 'apex_ga4_purchase_gsp_', {
      currency: 'USD', value: value,
      items: [{ item_name: 'Private Pilot Ground School — Full Course', price: value, quantity: 1 }]
    });
  });
  onPaidReturn('studypackunlocked', 'study_pack', function (sessionId, amountCents) {
    var packId = urlParams.get('pack') || 'unknown_pack';
    var value = amountCents / 100;
    var dedupeKey = sessionId ? 'apex_fbq_studypack_' + sessionId : null;
    if (window.fbq && (!dedupeKey || !localStorage.getItem(dedupeKey))) {
      fbq('track', 'Purchase', { value: value, currency: 'USD', content_name: 'Apex Advantage Study Pack: ' + packId });
      if (dedupeKey) localStorage.setItem(dedupeKey, '1');
    }
    var funnelDedupeKey = sessionId ? 'apex_funnel_studypack_' + sessionId : null;
    if (window.apexTrack && (!funnelDedupeKey || !localStorage.getItem(funnelDedupeKey))) {
      apexTrack('purchase_completed', { product: 'study_pack', pack_id: packId, price: value, session_id: sessionId || undefined });
      apexTrack('study_pack_purchase_completed', { pack_id: packId, price: value, session_id: sessionId || undefined });
      if (funnelDedupeKey) localStorage.setItem(funnelDedupeKey, '1');
    }
  });
  onPaidReturn('registered', 'ground_school_class', function (gsSessionId, cents, pending) {
    var value = cents / 100;
    if (!pending) toast('You\'re registered for ground school!');
    fireGa4Purchase(gsSessionId, 'apex_ga4_purchase_gs_', {
      currency: 'USD', value: value,
      items: [{ item_name: 'Ground School Session', price: value, quantity: 1 }]
    });
    var gsDedupeKey = gsSessionId ? 'apex_fbq_purchase_gs_' + gsSessionId : null;
    if (window.fbq && (!gsDedupeKey || !localStorage.getItem(gsDedupeKey))) {
      fbq('track', 'Purchase', { value: value, currency: 'USD', content_name: 'Ground School Session' });
      if (gsDedupeKey) localStorage.setItem(gsDedupeKey, '1');
    }
    var gsFunnelDedupeKey = gsSessionId ? 'apex_funnel_purchase_gs_' + gsSessionId : null;
    if (window.apexTrack && (!gsFunnelDedupeKey || !localStorage.getItem(gsFunnelDedupeKey))) {
      apexTrack('purchase_completed', { product: 'ground_school_class', price: value, session_id: gsSessionId || undefined });
      apexTrack('ground_school_class_purchased', { price: value });
      if (gsFunnelDedupeKey) localStorage.setItem(gsFunnelDedupeKey, '1');
    }
  });
  onPaidReturn('mockoral', 'mock_oral', function (moSessionId, cents, pending) {
    var value = cents / 100;
    if (!pending) toast('Payment received! Andrew will email you to schedule your Mock Oral.');
    fireGa4Purchase(moSessionId, 'apex_ga4_purchase_mo_', {
      currency: 'USD', value: value,
      items: [{ item_name: '60-Minute Mock Oral', price: value, quantity: 1 }]
    });
    var moFbqDedupeKey = moSessionId ? 'apex_fbq_purchase_mo_' + moSessionId : null;
    if (window.fbq && (!moFbqDedupeKey || !localStorage.getItem(moFbqDedupeKey))) {
      fbq('track', 'Purchase', { value: value, currency: 'USD', content_name: '60-Minute Mock Oral' });
      if (moFbqDedupeKey) localStorage.setItem(moFbqDedupeKey, '1');
    }
    var moFunnelDedupeKey = moSessionId ? 'apex_funnel_purchase_mo_' + moSessionId : null;
    if (window.apexTrack && (!moFunnelDedupeKey || !localStorage.getItem(moFunnelDedupeKey))) {
      apexTrack('purchase_completed', { product: 'mock_oral', price: value, session_id: moSessionId || undefined });
      if (moFunnelDedupeKey) localStorage.setItem(moFunnelDedupeKey, '1');
    }
  });
  onPaidReturn('mockoralv2', 'mock_oral_v2', function (mo2SessionId, cents, pending) {
    var value = cents / 100;
    if (!pending) toast('Payment received! Your Mock Oral is booked.');
    fireGa4Purchase(mo2SessionId, 'apex_ga4_purchase_mo2_', {
      currency: 'USD', value: value,
      items: [{ item_name: 'Private Pilot Mock Oral', price: value, quantity: 1 }]
    });
    var mo2FbqDedupeKey = mo2SessionId ? 'apex_fbq_purchase_mo2_' + mo2SessionId : null;
    if (window.fbq && (!mo2FbqDedupeKey || !localStorage.getItem(mo2FbqDedupeKey))) {
      fbq('track', 'Purchase', { value: value, currency: 'USD', content_name: 'Private Pilot Mock Oral' });
      if (mo2FbqDedupeKey) localStorage.setItem(mo2FbqDedupeKey, '1');
    }
    var mo2FunnelDedupeKey = mo2SessionId ? 'apex_funnel_purchase_mo2_' + mo2SessionId : null;
    if (window.apexTrack && (!mo2FunnelDedupeKey || !localStorage.getItem(mo2FunnelDedupeKey))) {
      apexTrack('purchase_completed', { product: 'mock_oral_v2', checkout_step: pending ? 'instant_access' : 'portal', price: value, session_id: mo2SessionId || undefined });
      apexTrack('mock_oral_purchase_completed', { price: value, session_id: mo2SessionId || undefined });
      apexTrack('mock_oral_booking_completed', { certificate_type: 'private_pilot' });
      if (mo2FunnelDedupeKey) localStorage.setItem(mo2FunnelDedupeKey, '1');
    }
  });
  onPaidReturn('privateinstruction', 'private_instruction', function (piSessionId, cents, pending) {
    var value = cents / 100;
    if (!pending) toast('Payment received! Your Private Instruction session is booked.');
    fireGa4Purchase(piSessionId, 'apex_ga4_purchase_pi_', {
      currency: 'USD', value: value,
      items: [{ item_name: 'Apex Advantage Private Instruction', price: value, quantity: 1 }]
    });
    var piFbqDedupeKey = piSessionId ? 'apex_fbq_purchase_pi_' + piSessionId : null;
    if (window.fbq && (!piFbqDedupeKey || !localStorage.getItem(piFbqDedupeKey))) {
      fbq('track', 'Purchase', { value: value, currency: 'USD', content_name: 'Apex Advantage Private Instruction' });
      if (piFbqDedupeKey) localStorage.setItem(piFbqDedupeKey, '1');
    }
    var piFunnelDedupeKey = piSessionId ? 'apex_funnel_purchase_pi_' + piSessionId : null;
    if (window.apexTrack && (!piFunnelDedupeKey || !localStorage.getItem(piFunnelDedupeKey))) {
      apexTrack('purchase_completed', { product: 'private_instruction', checkout_step: pending ? 'instant_access' : 'portal', price: value, session_id: piSessionId || undefined });
      apexTrack('private_instruction_booking_purchased', { price: value, session_id: piSessionId || undefined });
      if (piFunnelDedupeKey) localStorage.setItem(piFunnelDedupeKey, '1');
    }
  });
  if (urlParams.get('unlocked') === '1') {
    authReady.then(function () {
      apexSupabase.from('profiles').select('checkride_prep_unlocked').eq('id', member.id).single().then(function (res) {
        if (res.data && res.data.checkride_prep_unlocked) {
          member.checkridePrepUnlocked = true;
          applyUnlockState();
          toast('Unlocked! Welcome to the Checkride Prep System.');
          // Second, delayed toast (after the first auto-clears) pointing new
          // purchasers at the Refer-a-Friend reward while they're at their
          // most engaged moment -- the Dashboard banner above covers
          // everyone else, but a purchase is the single best-timed nudge.
          setTimeout(function () { toast('Tip: refer a friend for a free Ground School class — see your Dashboard.'); }, 3200);
        }
      });
    });
  }
  if (urlParams.get('groundschoolpack') === '1') {
    authReady.then(function () {
      apexSupabase.from('profiles').select('private_pilot_ground_school_pack_unlocked').eq('id', member.id).single().then(function (res) {
        if (res.data && res.data.private_pilot_ground_school_pack_unlocked) {
          member.groundSchoolPackUnlocked = true;
          toast('Unlocked! Every Private Pilot ground school class is now included.');
          groundSchoolLoaded = false;
          loadGroundSchool();
        }
      });
    });
  }

  /* ── Account form ───────────────────────────────────────────── */
  document.getElementById('accountForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var btn = e.target.querySelector('[type="submit"]');
    var newName = document.getElementById('accFullName').value.trim() || member.name;
    var newCert = document.getElementById('accCertGoal').value;
    btn.disabled = true;
    btn.textContent = 'Saving…';
    apexSupabase.from('profiles').update({ full_name: newName, certificate_status: newCert }).eq('id', member.id).then(function (res) {
      btn.disabled = false;
      btn.textContent = 'Save Changes';
      if (res.error) { toast('Could not save: ' + res.error.message); return; }
      member.name = newName;
      member.certificateStatus = newCert;
      populateMember();
      toast('Profile updated.');
    });
  });

  /* ══════════════════════════════════════════════════════════════
     PERSISTED STATE — studied / favorites / last-viewed / lesson completion
     Now backed by Supabase (portal_question_progress, portal_scenario_progress,
     portal_lesson_progress, portal_study_activity, portal_achievements).
     See supabase-portal-schema.sql for the table definitions + RLS.
     Source content: Apex Advantage — Private Pilot Checkride Prep Pack (PDF)
     ══════════════════════════════════════════════════════════════ */
  var studied = {};
  var favorites = {};
  var lastViewed = {};
  var lessonComplete = {};
  var viewCounts = {};
  var answeredCounts = {};
  var firstViewed = {};
  var studyDays = {};          // 'YYYY-MM-DD' -> seconds studied that day
  var earnedAchievements = {};
  var checkrideModeDone = false;

  function progressTableFor(id) {
    if (id.indexOf('scenario-') === 0) return { table: 'portal_scenario_progress', idField: 'scenario_id' };
    if (id.indexOf('lesson-') === 0) return { table: 'portal_lesson_progress', idField: 'lesson_id' };
    return { table: 'portal_question_progress', idField: 'question_id' };
  }

  function upsertRow(table, idField, id, patch) {
    if (!member) return Promise.resolve();
    var row = { profile_id: member.id, updated_at: new Date().toISOString() };
    row[idField] = id;
    Object.keys(patch).forEach(function (k) { row[k] = patch[k]; });
    return apexSupabase.from(table).upsert(row, { onConflict: 'profile_id,' + idField });
  }

  function getTodayStr() {
    var d = new Date();
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function bumpStudyDay(extraSeconds) {
    if (!member) return;
    var today = getTodayStr();
    var isNewDay = !(today in studyDays);
    var newTotal = (studyDays[today] || 0) + (extraSeconds || 0);
    studyDays[today] = newTotal;
    apexSupabase.from('portal_study_activity')
      .upsert({ profile_id: member.id, activity_date: today, seconds: newTotal }, { onConflict: 'profile_id,activity_date' })
      .then(function (res) {
        // v143 (2026-09-20) briefly revoked this exact write's table grant
        // for 9 days, believing it had no direct client caller -- a
        // silent failure here (supabase-js resolves with {error}, it
        // never rejects on a DB error) is precisely what let that go
        // unnoticed: the UI kept re-rendering from the in-memory
        // studyDays value below as if nothing was wrong while every row
        // silently failed to persist server-side. Logging here doesn't
        // fix a broken grant, but it means the next one shows up in the
        // console immediately instead of nine days later in a retention
        // chart. Rendering still proceeds either way -- unchanged from
        // before -- since this is a today-only in-memory reflection, not
        // a signal that the write actually succeeded.
        if (res && res.error) console.error('bumpStudyDay: portal_study_activity upsert failed', res.error);
        renderStreak();
        renderReadiness();
        if (isNewDay) checkAchievements();
      });
  }

  function toggleStudied(id) {
    studied[id] = !studied[id];
    var conf = progressTableFor(id);
    upsertRow(conf.table, conf.idField, id, { completed: studied[id] });
    bumpStudyDay(0);
    checkAchievements();
  }

  function toggleFavorite(id) {
    favorites[id] = !favorites[id];
    var conf = progressTableFor(id);
    upsertRow(conf.table, conf.idField, id, { favorited: favorites[id] });
  }

  function touchLastViewed(id) {
    var now = Date.now();
    lastViewed[id] = now;
    var conf = progressTableFor(id);
    var patch = { last_viewed_at: new Date(now).toISOString() };
    if (conf.table !== 'portal_lesson_progress') {
      viewCounts[id] = (viewCounts[id] || 0) + 1;
      patch.viewed_count = viewCounts[id];
      // Only portal_question_progress has first_viewed_at. portal_scenario_progress does not (checked
      // against the production schema 2026-12-01); sending it made PostgREST reject the whole write, so
      // scenario reveals were not being saved.
      if (conf.table === 'portal_question_progress' && !firstViewed[id]) { firstViewed[id] = now; patch.first_viewed_at = new Date(now).toISOString(); }
    }
    upsertRow(conf.table, conf.idField, id, patch);
    bumpStudyDay(0);
  }

  function timeAgo(ts) {
    if (!ts) return '';
    var diff = Math.round((Date.now() - ts) / 60000);
    if (diff < 1) return 'just now';
    if (diff < 60) return diff + 'm ago';
    var hrs = Math.round(diff / 60);
    if (hrs < 24) return hrs + 'h ago';
    return Math.round(hrs / 24) + 'd ago';
  }

  /* ── Load all progress from Supabase, then render everything ──── */
  var loggedEventTypes = {};
  var emailedTypes = {};          // email_type -> most recent sent_at (ms), for throttling
  var askAndrewData = {};         // question_id -> array of {message, answer, status, mine}
  var referralCode = null;
  var referrals = [];
  var availableReferralRewards = 0; // rewarded referrals not yet spent on a free session — see renderReferralProgram
  var checkrideDate = null;
  var testimonialSubmitted = false;
  var checkrideResult = null;
  var myPurchase = null;
  var myInvoices = [];
  var myGroundRegistrations = [];
  var myScheduledEnrollments = []; // scheduled_ground_classes-based registrations (v58 get_my_ground_school_enrollments), separate from the legacy myGroundRegistrations above
  var groundSchoolModuleCount = 0; // total published PPL modules -- denominator for Ground School Progress
  var myAiDpeSessions = []; // most-recent-first, from get_my_recent_ai_dpe_sessions (v64) -- feeds Training Plan + future AI DPE History view
  var myGroundSchoolRecordings = []; // get_my_ground_school_recordings (v96) -- full-course members get every past class here, $25 buyers only the ones they paid for; server-side entitlement, not filtered client-side

  // Sprint 2 -- My Review Queue. Active, currently-due (next_review_at <=
  // now), entitlement-filtered rows from portal_review_items. Source data
  // (portal_practice_attempt_responses/module_quiz_attempts.results/
  // guided_notes ratings) stays authoritative -- sync_review_queue() just
  // re-derives this table's scheduling state from it. Entitlement is
  // re-checked here (render time) even though sync_review_queue() itself
  // can only read entitled activity, per the "never trust a stale
  // reference" principle: a module row can outlive the access that
  // created it (see renderRecentTraining()'s identical fix, Sprint 1).
  var myReviewQueue = [];
  function loadReviewQueue() {
    return apexSupabase.rpc('sync_review_queue', { p_profile_id: member.id }).then(function () {
      return apexSupabase.from('portal_review_items').select('*')
        .eq('profile_id', member.id).eq('status', 'active')
        .lte('next_review_at', new Date().toISOString())
        .order('priority', { ascending: false });
    }).then(function (res) {
      var rows = (res && res.data) || [];
      myReviewQueue = rows.filter(function (r) {
        return r.source_type === 'dpe_question'
          ? !!(member && member.checkridePrepUnlocked)
          : hasModuleAccess(r.module_id);
      });
    }).catch(function (e) { console.error('Failed to sync review queue', e); myReviewQueue = []; });
  }

  // myReviewQueue is already filtered to active/due/entitled rows at load
  // time (see loadReviewQueue() above) -- this accessor exists so callers
  // (computeTrainingPlan(), the dashboard widget) read through one named
  // function rather than the raw module-scope array.
  function dueReviewItems() { return myReviewQueue; }

  var reviewQueueViewedFiredThisSession = false;
  function renderReviewQueueWidget() {
    var widget = document.getElementById('reviewQueueWidget');
    if (!widget) return;
    var due = dueReviewItems();
    if (!due.length) { widget.hidden = true; return; }
    widget.hidden = false;
    var categories = {};
    due.forEach(function (it) {
      var key = it.source_type === 'dpe_question' && it.acs_category && CATEGORY_META[it.acs_category]
        ? CATEGORY_META[it.acs_category].label
        : (moduleDefFor(it.module_id) ? moduleDefFor(it.module_id).moduleLabel.split(' · ')[1] : 'Ground School');
      categories[key] = (categories[key] || 0) + 1;
    });
    var summary = Object.keys(categories).map(function (k) { return k + ' · ' + categories[k]; }).join('  ·  ');
    document.getElementById('reviewQueueSummary').textContent = due.length + ' item' + (due.length === 1 ? '' : 's') + ' ready — ' + summary;

    // review_queue_viewed is a product-engagement signal, not a render
    // counter -- fires at most once per page session, the first time this
    // (non-empty) widget is actually shown, not on every re-render.
    if (!reviewQueueViewedFiredThisSession && window.apexTrack) {
      reviewQueueViewedFiredThisSession = true;
      apexTrack('review_queue_viewed', { item_count: due.length });
    }
  }
  var reviewQueueStartBtn = document.getElementById('reviewQueueStartBtn');
  if (reviewQueueStartBtn) reviewQueueStartBtn.addEventListener('click', function () { openReviewSession(dueReviewItems()); });

  function loadProgress() {
    return Promise.all([
      apexSupabase.from('portal_question_progress').select('*').eq('profile_id', member.id),
      apexSupabase.from('portal_scenario_progress').select('*').eq('profile_id', member.id),
      apexSupabase.from('portal_lesson_progress').select('*').eq('profile_id', member.id),
      apexSupabase.from('portal_study_activity').select('*').eq('profile_id', member.id),
      apexSupabase.from('portal_achievements').select('*').eq('profile_id', member.id),
      apexSupabase.from('portal_practice_attempts').select('mode,completed_at').eq('profile_id', member.id).eq('mode', 'checkride').not('completed_at', 'is', null).limit(1),
      apexSupabase.from('portal_events').select('event_type').eq('profile_id', member.id),
      apexSupabase.from('portal_email_log').select('email_type,sent_at').eq('profile_id', member.id),
      apexSupabase.from('portal_question_discussions').select('*').or('status.eq.answered,profile_id.eq.' + member.id),
      apexSupabase.from('portal_referral_codes').select('*').eq('profile_id', member.id).maybeSingle(),
      apexSupabase.from('portal_referrals').select('*').eq('referrer_id', member.id).order('created_at', { ascending: false }),
      apexSupabase.from('portal_checkride_date').select('*').eq('profile_id', member.id).maybeSingle(),
      apexSupabase.from('portal_testimonials').select('id').eq('profile_id', member.id).limit(1),
      apexSupabase.from('portal_checkride_results').select('*').eq('profile_id', member.id).maybeSingle(),
      apexSupabase.from('portal_access_purchases').select('*').eq('profile_id', member.id).maybeSingle(),
      apexSupabase.from('invoices').select('*').eq('student_id', member.id).order('issued_at', { ascending: false }),
      apexSupabase.from('ground_registrations').select('*, session:ground_sessions(*)').eq('profile_id', member.id),
      apexSupabase.rpc('get_my_ground_school_enrollments'),
      apexSupabase.rpc('get_ground_school_module_count', { p_course_id: 'PPL' }),
      apexSupabase.rpc('get_my_recent_ai_dpe_sessions', { p_limit: 10 }),
      apexSupabase.rpc('get_my_ground_school_recordings')
    ]).then(function (results) {
      (results[0].data || []).forEach(function (r) {
        studied[r.question_id] = r.completed;
        favorites[r.question_id] = r.favorited;
        if (r.last_viewed_at) lastViewed[r.question_id] = new Date(r.last_viewed_at).getTime();
        viewCounts[r.question_id] = r.viewed_count || 0;
        answeredCounts[r.question_id] = r.answered_count || 0;
        if (r.first_viewed_at) firstViewed[r.question_id] = new Date(r.first_viewed_at).getTime();
      });
      (results[1].data || []).forEach(function (r) {
        studied[r.scenario_id] = r.completed;
        favorites[r.scenario_id] = r.favorited;
        if (r.last_viewed_at) lastViewed[r.scenario_id] = new Date(r.last_viewed_at).getTime();
        viewCounts[r.scenario_id] = r.viewed_count || 0;
      });
      (results[2].data || []).forEach(function (r) {
        lessonComplete[r.lesson_id] = r.completed;
        if (r.last_viewed_at) lastViewed[r.lesson_id] = new Date(r.last_viewed_at).getTime();
      });
      (results[3].data || []).forEach(function (r) { studyDays[r.activity_date] = r.seconds || 0; });
      (results[4].data || []).forEach(function (r) { earnedAchievements[r.achievement_key] = true; });
      checkrideModeDone = (results[5].data || []).length > 0;
      (results[6].data || []).forEach(function (r) { loggedEventTypes[r.event_type] = true; });
      (results[7].data || []).forEach(function (r) {
        var t = new Date(r.sent_at).getTime();
        if (!emailedTypes[r.email_type] || t > emailedTypes[r.email_type]) emailedTypes[r.email_type] = t;
      });
      (results[8].data || []).forEach(function (r) {
        if (!askAndrewData[r.question_id]) askAndrewData[r.question_id] = [];
        askAndrewData[r.question_id].push(r);
      });
      referralCode = results[9].data ? results[9].data.code : null;
      referrals = results[10].data || [];
      checkrideDate = results[11].data ? results[11].data.checkride_date : null;
      testimonialSubmitted = (results[12].data || []).length > 0;
      checkrideResult = results[13].data || null;
      myPurchase = results[14].data || null;
      myInvoices = results[15].data || [];
      myGroundRegistrations = results[16].data || [];
      myScheduledEnrollments = results[17].data || [];
      groundSchoolModuleCount = typeof results[18].data === 'number' ? results[18].data : 0;
      myAiDpeSessions = results[19].data || [];
      myGroundSchoolRecordings = results[20].data || [];
    }).catch(function (e) { console.error('Failed to load portal progress', e); });
  }

  /* ── Study time tracking (feeds Readiness Score + Admin Analytics) */
  var activeSeconds = 0;
  setInterval(function () {
    if (document.visibilityState === 'visible') activeSeconds += 1;
  }, 1000);
  function flushStudyTime() {
    if (activeSeconds < 5 || !member) return;
    var toFlush = activeSeconds;
    activeSeconds = 0;
    bumpStudyDay(toFlush);
  }
  setInterval(flushStudyTime, 30000);
  window.addEventListener('beforeunload', flushStudyTime);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flushStudyTime();
  });

  /* ══════════════════════════════════════════════════════════════
     SECTION 1 — CHECKRIDE SUCCESS FRAMEWORK
     ══════════════════════════════════════════════════════════════ */
  var FRAMEWORK_LESSON = { id: 'lesson-framework', title: '', meta: '', parts: [] };

  /* ══════════════════════════════════════════════════════════════
     SECTION 11 — CHECKRIDE DAY PREPARATION
     ══════════════════════════════════════════════════════════════ */
  var CHECKRIDE_DAY_LESSON = { id: 'lesson-checkride-day', title: '', meta: '', parts: [] };

  /* ══════════════════════════════════════════════════════════════
     SECTION 12 — QUICK REFERENCE APPENDIX (7 mnemonic sheets)
     ══════════════════════════════════════════════════════════════ */
  var QUICK_REF = [];

  /* ══════════════════════════════════════════════════════════════
     SECTIONS 2–10 — DPE QUESTIONS LIBRARY (72 questions, verbatim)
     ══════════════════════════════════════════════════════════════ */
  var CATEGORY_META = {};

  var DPE_DATA = [];

  /* ══════════════════════════════════════════════════════════════
     SCENARIO TRAINING CENTER — sourced from Section 10 (Emergency
     Operations, all 8) plus Section 9's diversion & lost-procedure
     questions (2). Same verbatim fields as the DPE library.
     ══════════════════════════════════════════════════════════════ */
  var SCENARIO_IDS = [];
  var SCENARIOS = [];

  /* ══════════════════════════════════════════════════════════════
     RENDER — Prep Pack tabs (product + lessons/quickref)
     ══════════════════════════════════════════════════════════════ */
  var prepTabs = document.getElementById('prepTabs');
  prepTabs.querySelectorAll('.portal-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      prepTabs.querySelectorAll('.portal-tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      ['private', 'instrument', 'commercial'].forEach(function (key) {
        document.getElementById('prep' + key.charAt(0).toUpperCase() + key.slice(1)).style.display = (key === tab.dataset.prep) ? '' : 'none';
      });
    });
  });
  var prepSubtabs = document.getElementById('prepPrivateSubtabs');
  prepSubtabs.querySelectorAll('.portal-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      prepSubtabs.querySelectorAll('.portal-tab').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      document.getElementById('prepLessons').style.display = (tab.dataset.sub === 'lessons') ? '' : 'none';
      document.getElementById('prepQuickRef').style.display = (tab.dataset.sub === 'quickref') ? '' : 'none';
    });
  });

  /* ══════════════════════════════════════════════════════════════
     RENDER — Lessons (Framework, 9 content sections, Checkride Day)
     ══════════════════════════════════════════════════════════════ */
  function lessonPartHtml(part) {
    var html = '';
    if (part.h) html += '<h4>' + part.h + '</h4>';
    if (part.body) part.body.forEach(function (p) { html += '<p>' + p + '</p>'; });
    if (part.list) html += '<ul>' + part.list.map(function (li) { return '<li>' + li + '</li>'; }).join('') + '</ul>';
    if (part.table) {
      html += '<table class="portal-lesson__table"><thead><tr>' +
        part.table.headers.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr></thead><tbody>' +
        part.table.rows.map(function (row) { return '<tr>' + row.map(function (c) { return '<td>' + c + '</td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table>';
    }
    if (part.tip) html += '<div class="portal-lesson__tip"><strong>' + part.tip.label + '</strong><p>' + part.tip.body + '</p></div>';
    return html;
  }

  function buildLessonEl(lessonId, num, title, meta, bodyHtml, extraFooterHtml) {
    var el = document.createElement('div');
    el.className = 'portal-card portal-lesson';
    var done = !!lessonComplete[lessonId];
    el.id = lessonId;
    el.innerHTML =
      '<button class="portal-lesson__head" type="button">' +
        '<div class="portal-lesson__head-left">' +
          '<div class="portal-lesson__num">' + num + '</div>' +
          '<div><div class="portal-lesson__title">' + title + '</div><div class="portal-lesson__meta">' + meta + (lastViewed[lessonId] ? ' · Last viewed ' + timeAgo(lastViewed[lessonId]) : '') + '</div></div>' +
        '</div>' +
        '<div class="portal-lesson__head-left">' +
          '<label class="portal-lesson__complete" onclick="event.stopPropagation()"><input type="checkbox" ' + (done ? 'checked' : '') + ' /> Complete</label>' +
          '<svg class="chev" width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</div>' +
      '</button>' +
      '<div class="portal-lesson__body"><div class="portal-lesson__body-inner">' + bodyHtml + (extraFooterHtml || '') + '</div></div>';

    el.querySelector('.portal-lesson__head').addEventListener('click', function () {
      var wasOpen = el.classList.contains('open');
      el.classList.toggle('open');
      if (!wasOpen) {
        touchLastViewed(lessonId);
        el.querySelector('.portal-lesson__meta').textContent = meta + ' · Last viewed just now';
      }
    });
    el.querySelector('.portal-lesson__complete input').addEventListener('change', function (e) {
      lessonComplete[lessonId] = e.target.checked;
      upsertRow('portal_lesson_progress', 'lesson_id', lessonId, { completed: e.target.checked });
      bumpStudyDay(0);
      checkAchievements();
      renderProgress();
      renderDashboardStats();
      renderReadiness();
    });
    return el;
  }

  function renderLessons() {
    var container = document.getElementById('prepLessons');
    container.innerHTML = '';
    if (!Object.keys(CATEGORY_META).length) return; // not unlocked yet — nothing fetched to render

    // Lesson 1: Framework
    var frameworkBody = FRAMEWORK_LESSON.parts.map(lessonPartHtml).join('');
    container.appendChild(buildLessonEl(FRAMEWORK_LESSON.id, 1, FRAMEWORK_LESSON.title, FRAMEWORK_LESSON.meta, frameworkBody));

    // Lessons 2-10: the 9 content sections, each intro + link to filtered DPE library
    var order = ['eligibility', 'airworthiness', 'privileges', 'airspace', 'weather', 'performance', 'aeromedical', 'crosscountry', 'emergency'];
    order.forEach(function (cat, i) {
      var meta = CATEGORY_META[cat];
      if (!meta) return;
      var count = DPE_DATA.filter(function (d) { return d.section === cat; }).length;
      var studiedCount = DPE_DATA.filter(function (d) { return d.section === cat && studied[d.id]; }).length;
      var body = '<p>' + meta.intro + '</p>' +
        '<div class="portal-lesson__study-link"><button class="btn btn--primary" data-study-cat="' + cat + '">Study these ' + count + ' questions (' + studiedCount + '/' + count + ' studied)</button></div>';
      var lessonId = 'lesson-' + cat;
      container.appendChild(buildLessonEl(lessonId, i + 2, meta.section + ': ' + meta.label, meta.section + ' · ' + count + ' questions', body));
    });

    // Lesson 11: Checkride Day Prep
    var dayBody = CHECKRIDE_DAY_LESSON.parts.map(lessonPartHtml).join('');
    container.appendChild(buildLessonEl(CHECKRIDE_DAY_LESSON.id, 11, CHECKRIDE_DAY_LESSON.title, CHECKRIDE_DAY_LESSON.meta, dayBody));

    container.querySelectorAll('[data-study-cat]').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        showSection('dpe-library');
        setDpeCategory(btn.dataset.studyCat);
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     RENDER — Quick Reference Appendix
     ══════════════════════════════════════════════════════════════ */
  function renderQuickRef() {
    var container = document.getElementById('prepQuickRef');
    container.innerHTML = '';
    var searchWrap = document.createElement('div');
    searchWrap.className = 'portal-search';
    searchWrap.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><circle cx="11" cy="11" r="7" stroke="currentColor" stroke-width="2"/><path d="M21 21l-4.35-4.35" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><input type="text" id="qrefSearch" placeholder="Search ARROW, IMSAFE, PAVE, and 4 more…" />';
    container.appendChild(searchWrap);

    var cardsWrap = document.createElement('div');
    cardsWrap.id = 'qrefCards';
    container.appendChild(cardsWrap);

    QUICK_REF.forEach(function (card) {
      var el = document.createElement('div');
      el.className = 'portal-card portal-qref-card';
      el.dataset.qrefId = card.id;
      var rowsHtml = card.rows.map(function (r) {
        return '<tr><td>' + r[0] + '</td><td>' + r[1] + '</td><td>' + (r[2] || '') + '</td></tr>';
      }).join('');
      el.innerHTML =
        '<div class="portal-qref-card__title">' + card.title + '</div>' +
        '<div class="portal-qref-card__subtitle">' + card.subtitle + '</div>' +
        '<table class="portal-qref-table"><tbody>' + rowsHtml + '</tbody></table>';
      cardsWrap.appendChild(el);
    });

    document.getElementById('qrefSearch').addEventListener('input', function (e) {
      var term = e.target.value.trim().toLowerCase();
      cardsWrap.querySelectorAll('.portal-qref-card').forEach(function (card, i) {
        var ref = QUICK_REF[i];
        var haystack = (ref.title + ' ' + ref.subtitle + ' ' + ref.rows.map(function (r) { return r.join(' '); }).join(' ')).toLowerCase();
        card.hidden = term.length > 0 && haystack.indexOf(term) === -1;
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     WEIGHT & BALANCE CALCULATOR — free resource, PA-28-181 example.
     Mirrors the "Apex Weight & Balance Worksheet" xlsx formula for
     formula: Moment = Weight x Arm, CG = Total Moment / Total Weight,
     Pressure Altitude = 1000*(29.92-Altimeter)+FieldElevation,
     Density Altitude = 120*(OAT-15)+PressureAltitude,
     Va at Weight = Va at Max Gross x sqrt(Weight/Max Gross Weight).
     Pure client-side math, no session/data dependency, so it's wired
     up unconditionally at script load rather than inside initPortalData.
     ══════════════════════════════════════════════════════════════ */
  function initWeightBalanceCalculator() {
    var wbForm = document.getElementById('wb-bew-weight');
    if (!wbForm) return; // section not present on this page

    function num(id) {
      var el = document.getElementById(id);
      var v = parseFloat(el.value);
      return isNaN(v) ? 0 : v;
    }
    function setText(id, val) {
      var el = document.getElementById(id);
      if (el) el.textContent = val;
    }
    function fmt1(n) { return n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
    function fmt0(n) { return Math.round(n).toLocaleString(); }

    function recalc() {
      var bewW = num('wb-bew-weight'), bewM = num('wb-bew-moment');
      var bewA = WBCalcCore.arm(bewM, bewW);

      var frontW = num('wb-front-weight'), frontA = num('wb-front-arm'), frontM = WBCalcCore.moment(frontW, frontA);
      var rearW = num('wb-rear-weight'), rearA = num('wb-rear-arm'), rearM = WBCalcCore.moment(rearW, rearA);
      var bagW = num('wb-bag-weight'), bagA = num('wb-bag-arm'), bagM = WBCalcCore.moment(bagW, bagA);

      var zfwW = bewW + frontW + rearW + bagW;
      var zfwM = bewM + frontM + rearM + bagM;
      var zfwA = WBCalcCore.arm(zfwM, zfwW);

      var fuelW = num('wb-fuel-weight'), fuelA = num('wb-fuel-arm'), fuelM = WBCalcCore.moment(fuelW, fuelA);

      var rampW = zfwW + fuelW;
      var rampM = zfwM + fuelM;
      var rampA = WBCalcCore.arm(rampM, rampW);

      var taxiW = num('wb-taxi-weight'), taxiA = num('wb-taxi-arm'), taxiM = WBCalcCore.moment(taxiW, taxiA);

      var toW = rampW - taxiW;
      var toM = rampM - taxiM;
      var toA = WBCalcCore.arm(toM, toW);

      var burnW = num('wb-burn-weight'), burnA = num('wb-burn-arm'), burnM = WBCalcCore.moment(burnW, burnA);

      var ldgW = toW - burnW;
      var ldgM = toM - burnM;
      var ldgA = WBCalcCore.arm(ldgM, ldgW);

      var mgw = num('wb-mgw');

      setText('wb-bew-arm', bewW ? fmt1(bewA) : '');
      setText('wb-front-moment', fmt0(frontM));
      setText('wb-rear-moment', fmt0(rearM));
      setText('wb-bag-moment', fmt0(bagM));
      setText('wb-zfw-weight', fmt1(zfwW));
      setText('wb-zfw-arm', zfwW ? fmt1(zfwA) : '');
      setText('wb-zfw-moment', fmt0(zfwM));
      setText('wb-fuel-moment', fmt0(fuelM));
      setText('wb-ramp-weight', fmt1(rampW));
      setText('wb-ramp-arm', rampW ? fmt1(rampA) : '');
      setText('wb-ramp-moment', fmt0(rampM));
      setText('wb-taxi-moment', fmt0(taxiM));
      setText('wb-to-weight', fmt1(toW));
      setText('wb-to-arm', toW ? fmt1(toA) : '');
      setText('wb-to-moment', fmt0(toM));
      setText('wb-burn-moment', fmt0(burnM));
      setText('wb-ldg-weight', fmt1(ldgW));
      setText('wb-ldg-arm', ldgW ? fmt1(ldgA) : '');
      setText('wb-ldg-moment', fmt0(ldgM));

      var toFwd = num('wb-cg-to-fwd'), toAft = num('wb-cg-to-aft');
      var ldgFwd = num('wb-cg-ldg-fwd'), ldgAft = num('wb-cg-ldg-aft');
      setText('wb-cg-to-actual', fmt1(toA));
      setText('wb-cg-ldg-actual', fmt1(ldgA));
      var toStatusEl = document.getElementById('wb-cg-to-status');
      var toPass = toA >= toFwd && toA <= toAft;
      toStatusEl.textContent = toPass ? 'PASS' : 'CHECK';
      toStatusEl.className = toPass ? 'wb-status-pass' : 'wb-status-check';
      var ldgStatusEl = document.getElementById('wb-cg-ldg-status');
      var ldgPass = ldgA >= ldgFwd && ldgA <= ldgAft;
      ldgStatusEl.textContent = ldgPass ? 'PASS' : 'CHECK';
      ldgStatusEl.className = ldgPass ? 'wb-status-pass' : 'wb-status-check';

      var altimeter = num('wb-altimeter'), fieldElev = num('wb-field-elev'), oat = num('wb-oat');
      var pa = WBCalcCore.pressureAltitude(altimeter, fieldElev);
      var isaTemp = WBCalcCore.isaTempAtPressureAltitude(pa);
      var da = WBCalcCore.densityAltitude(pa, oat);
      setText('wb-pa', fmt0(pa));
      setText('wb-isa-temp', fmt1(isaTemp));
      setText('wb-da', fmt0(da));

      var vaMax = num('wb-va-max');
      setText('wb-va-to-weight', fmt0(toW));
      setText('wb-va-ldg-weight', fmt0(ldgW));
      setText('wb-va-mgw', fmt0(mgw));
      var vaTo = WBCalcCore.vaAtWeight(vaMax, toW, mgw);
      var vaLdg = WBCalcCore.vaAtWeight(vaMax, ldgW, mgw);
      setText('wb-va-to', fmt1(vaTo));
      setText('wb-va-ldg', fmt1(vaLdg));
    }

    document.querySelectorAll('#section-weight-balance .wb-input').forEach(function (input) {
      input.addEventListener('input', recalc);
    });
    recalc();
  }
  initWeightBalanceCalculator();

  /* ══════════════════════════════════════════════════════════════
     RENDER — DPE Questions Library (72 real questions)
     ══════════════════════════════════════════════════════════════ */
  var dpeLibraryEl = document.getElementById('dpeLibrary');
  var dpeSearch = document.getElementById('dpeSearch');
  var dpeTabs = document.getElementById('dpeTabs');
  var dpeEmpty = document.getElementById('dpeEmpty');
  var dpeActiveCat = 'all';

  function setDpeCategory(cat) {
    dpeActiveCat = cat;
    dpeTabs.querySelectorAll('.portal-tab').forEach(function (t) { t.classList.toggle('active', t.dataset.cat === cat); });
    renderDpeLibrary();
  }

  function fieldBlock(label, text) {
    if (!text) return '';
    return '<div class="portal-qitem__field"><div class="portal-qitem__field-label">' + label + '</div><p>' + text + '</p></div>';
  }

  /* ══════════════════════════════════════════════════════════════
     ASK ANDREW — question discussions (under every DPE question)
     ══════════════════════════════════════════════════════════════ */
  function renderAskAndrewFaq(container, questionId) {
    var entries = askAndrewData[questionId] || [];
    if (!entries.length) { container.innerHTML = ''; return; }
    container.innerHTML = entries.map(function (e) {
      var mine = e.profile_id === member.id;
      if (e.status === 'answered') {
        return '<div class="portal-ask-andrew__faq-item"><div class="q">' + (mine ? 'You asked: ' : 'A student asked: ') + escapeHtmlSafe(e.message) + '</div><div class="a">Andrew: ' + escapeHtmlSafe(e.answer) + '</div></div>';
      }
      if (mine) {
        return '<div class="portal-ask-andrew__faq-item"><div class="q">You asked: ' + escapeHtmlSafe(e.message) + '</div><div class="a">Waiting on Andrew\'s reply (within 24 hours)…</div></div>';
      }
      return '';
    }).join('');
  }

  function wireAskAndrew(qitem, questionId) {
    var toggle = qitem.querySelector('[data-ask-toggle]');
    var form = qitem.querySelector('[data-ask-form]');
    var input = qitem.querySelector('[data-ask-input]');
    var submitBtn = qitem.querySelector('[data-ask-submit]');
    var faqEl = qitem.querySelector('[data-ask-faq]');

    renderAskAndrewFaq(faqEl, questionId);

    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      form.classList.toggle('open');
    });
    submitBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var message = input.value.trim();
      if (!message || !member) return;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending…';
      apexSupabase.from('portal_question_discussions').insert({
        profile_id: member.id, question_id: questionId, message: message, status: 'open'
      }).then(function (res) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Send to Andrew';
        if (res.error) { toast('Could not send: ' + res.error.message); return; }
        if (!askAndrewData[questionId]) askAndrewData[questionId] = [];
        askAndrewData[questionId].push({ profile_id: member.id, question_id: questionId, message: message, status: 'open' });
        input.value = '';
        form.classList.remove('open');
        renderAskAndrewFaq(faqEl, questionId);
        toast('Sent to Andrew — his reply will appear here within 24 hours.');
      });
    });
  }

  function updateDpeTabBadges() {
    dpeTabs.querySelectorAll('.portal-tab[data-cat]').forEach(function (tab) {
      var cat = tab.dataset.cat;
      if (cat === 'all' || cat === 'favorites') return;
      if (!tab.dataset.label) tab.dataset.label = tab.textContent.trim();
      var items = DPE_DATA.filter(function (d) { return d.section === cat; });
      if (!items.length) { tab.textContent = tab.dataset.label; return; }
      var done = items.filter(function (d) { return studied[d.id]; }).length;
      tab.innerHTML = tab.dataset.label + ' <span class="portal-tab__badge">(' + done + '/' + items.length + ')</span>';
    });
  }

  function renderDpeSuggestedStrip() {
    var el = document.getElementById('dpeSuggestedStrip');
    if (!el) return;
    var evidenceWeakest = snapshotWeakestCategory();
    var weakest = evidenceWeakest || weakestCategory();
    if (!weakest) { el.hidden = true; return; }
    el.hidden = false;
    var why = evidenceWeakest
      ? ' has the least evidence of readiness so far — practicing it moves your readiness score most.'
      : ' is ' + Math.round(weakest.pct * 100) + '% complete — the fastest way to move your readiness score.';
    el.innerHTML =
      '<span class="portal-suggested-strip__text">Suggested for you: <strong>' + weakest.label + '</strong>' + why + '</span>' +
      '<span class="portal-suggested-strip__cta">Jump In →</span>';
    el.onclick = function () { goToCategory(weakest.cat); };
  }

  function renderDpeLibrary() {
    updateDpeTabBadges();
    renderDpeSuggestedStrip();

    var term = dpeSearch.value.trim().toLowerCase();
    var byCat = {};
    var totalShown = 0;

    DPE_DATA.forEach(function (item) {
      if (dpeActiveCat === 'favorites' && !favorites[item.id]) return;
      if (dpeActiveCat !== 'all' && dpeActiveCat !== 'favorites' && item.section !== dpeActiveCat) return;
      var haystack = (item.q + ' ' + item.model + ' ' + item.mistakes + ' ' + item.evaluating + ' ' + item.acs + ' ' + item.application).toLowerCase();
      if (term && haystack.indexOf(term) === -1) return;
      if (!byCat[item.section]) byCat[item.section] = [];
      byCat[item.section].push(item);
      totalShown++;
    });

    dpeLibraryEl.innerHTML = '';
    Object.keys(CATEGORY_META).forEach(function (cat) {
      if (!byCat[cat]) return;
      var meta = CATEGORY_META[cat];
      var group = document.createElement('div');
      group.className = 'portal-qgroup';
      var title = document.createElement('div');
      title.className = 'portal-qgroup__title';
      title.innerHTML = meta.label + ' <span class="count">' + byCat[cat].length + '</span>';
      group.appendChild(title);

      var list = document.createElement('div');
      list.className = 'portal-qlist';
      byCat[cat].forEach(function (item) {
        var qitem = document.createElement('div');
        qitem.className = 'portal-qitem';
        var isFav = !!favorites[item.id];
        var isStudied = !!studied[item.id];
        qitem.innerHTML =
          '<button class="portal-qitem__q" type="button">' +
            '<span class="portal-qitem__head">' +
              '<button class="portal-star-btn' + (isFav ? ' active' : '') + '" type="button" data-star="' + item.id + '" title="Star for review">' +
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="' + (isFav ? 'currentColor' : 'none') + '"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14l-5-4.87 6.91-1.01L12 2z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>' +
              '</button>' +
              (isStudied ? '<span class="portal-qitem__studied-dot" title="Studied">✓</span>' : '') +
              '<span>' + item.q + '</span>' +
            '</span>' +
            '<svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          '</button>' +
          '<div class="portal-qitem__a"><div class="portal-qitem__a-inner">' +
            fieldBlock('Model Answer', item.model) +
            fieldBlock('Common Student Mistakes', item.mistakes) +
            fieldBlock('What the DPE Is Evaluating', item.evaluating) +
            fieldBlock('Real-World Application', item.application) +
            '<div class="portal-qitem__field"><div class="portal-qitem__field-label">ACS Connection</div><span class="portal-qitem__acs">' + item.acs + '</span></div>' +
            '<div class="portal-ask-andrew">' +
              '<button class="portal-ask-andrew__toggle" type="button" data-ask-toggle>Ask Andrew about this question</button>' +
              '<div class="portal-ask-andrew__form" data-ask-form>' +
                '<textarea rows="2" placeholder="What\'s still unclear about this one?" data-ask-input></textarea>' +
                '<button class="btn btn--ghost" type="button" data-ask-submit>Send to Andrew</button>' +
              '</div>' +
              '<div class="portal-ask-andrew__faq" data-ask-faq></div>' +
            '</div>' +
          '</div></div>' +
          '<div class="portal-qitem__meta">' +
            '<div class="portal-qitem__meta-left">' +
              '<label class="portal-studied-label"><input type="checkbox" data-studied="' + item.id + '" ' + (isStudied ? 'checked' : '') + ' /> Mark as studied</label>' +
            '</div>' +
            '<span class="portal-qitem__lastviewed">' + (lastViewed[item.id] ? 'Viewed ' + timeAgo(lastViewed[item.id]) : '') + '</span>' +
          '</div>';

        // Whole card opens/closes the answer -- not just the question-text
        // row -- so the "Mark as studied" footer is also part of the click
        // target. Excludes the star (favorite-only), the studied checkbox/
        // label (studied-only), Ask Andrew, and the answer body itself (so
        // selecting/reading the open answer never accidentally re-closes it).
        qitem.addEventListener('click', function (e) {
          if (
            e.target.closest('[data-star]') ||
            e.target.closest('.portal-ask-andrew') ||
            e.target.closest('.portal-studied-label') ||
            e.target.closest('.portal-qitem__a')
          ) return;
          var wasOpen = qitem.classList.contains('open');
          qitem.classList.toggle('open');
          if (!wasOpen) {
            touchLastViewed(item.id);
            qitem.querySelector('.portal-qitem__lastviewed').textContent = 'Viewed just now';
          }
        });
        qitem.querySelector('[data-star]').addEventListener('click', function (e) {
          e.stopPropagation();
          toggleFavorite(item.id);
          renderDpeLibrary();
        });
        wireAskAndrew(qitem, item.id);
        qitem.querySelector('[data-studied]').addEventListener('change', function () {
          toggleStudied(item.id);
          renderProgress();
          renderDashboardStats();
        });
        list.appendChild(qitem);
      });
      group.appendChild(list);
      dpeLibraryEl.appendChild(group);
    });

    dpeEmpty.style.display = totalShown === 0 ? 'block' : 'none';
  }

  dpeSearch.addEventListener('input', renderDpeLibrary);
  dpeTabs.querySelectorAll('.portal-tab').forEach(function (tab) {
    tab.addEventListener('click', function () { setDpeCategory(tab.dataset.cat); });
  });

  /* ══════════════════════════════════════════════════════════════
     RENDER — Scenario Training Center (real emergency/XC content),
     presented as dispatch cards: ACS area + estimated review time up
     top, a "your decision" beat before the reveal, and a direct link
     to the related ACS lesson.
     ══════════════════════════════════════════════════════════════ */
  var scenarioGrid = document.getElementById('scenarioGrid');

  function goToLesson(lessonId) {
    showSection('checkride-prep');
    var lessonsTab = document.querySelector('#prepPrivateSubtabs [data-sub="lessons"]');
    if (lessonsTab && !lessonsTab.classList.contains('active')) lessonsTab.click();
    setTimeout(function () {
      var el = document.getElementById(lessonId);
      if (!el) return;
      el.classList.add('open');
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  // Real, derived estimate (word count / 200wpm reading speed) -- not a
  // fabricated difficulty/time value, just the same math a "3 min read"
  // label on any article uses.
  function estimatedReviewMinutes(s) {
    var words = (s.title + ' ' + s.brief + ' ' + s.model + ' ' + s.mistakes + ' ' + s.evaluating).trim().split(/\s+/).length;
    return Math.max(2, Math.round(words / 200));
  }

  // A scenario's model answer has been revealed at least once. For scenarios, viewed_count is written
  // ONLY by the "Reveal model answer" toggle (touchLastViewed(s.id) in renderScenarios() below; no other
  // web, mobile or server code writes portal_scenario_progress.viewed_count), so viewed_count > 0 means
  // "revealed". Keep it that way: anything else that wants to count scenario views needs its own column.
  function scenarioRevealed(id) {
    return (viewCounts[id] || 0) > 0;
  }

  function renderScenarios() {
    scenarioGrid.innerHTML = '';
    SCENARIOS.forEach(function (s) {
      var isFav = !!favorites[s.id];
      var isStudied = !!studied[s.id];
      var revealed = scenarioRevealed(s.id);
      var canMark = isStudied || revealed;
      var mins = estimatedReviewMinutes(s);
      var lessonId = 'lesson-' + s.category;
      var lessonLabel = CATEGORY_META[s.category] ? CATEGORY_META[s.category].label : s.tag;
      var card = document.createElement('div');
      card.className = 'portal-card portal-scenario-card';
      card.dataset.scenarioCat = s.category;
      card.innerHTML =
        '<div class="portal-scenario-card__header">' +
          '<div class="portal-scenario-card__header-left">' +
            '<span class="portal-scenario-card__tag">' + s.tag + '</span>' +
            '<span class="portal-scenario-card__time">⏱ ' + mins + ' min review</span>' +
            '<span class="portal-scenario-card__status' + (isStudied ? ' portal-scenario-card__status--done' : '') + '">' + (isStudied ? '✓ Reviewed' : 'Not Reviewed') + '</span>' +
          '</div>' +
          '<button class="portal-star-btn' + (isFav ? ' active' : '') + '" type="button" data-star="' + s.id + '" title="Star for review">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="' + (isFav ? 'currentColor' : 'none') + '"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14l-5-4.87 6.91-1.01L12 2z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>' +
          '</button>' +
        '</div>' +
        '<div class="portal-scenario-card__body">' +
          '<p class="portal-scenario-card__label">The Scenario</p>' +
          '<h3>' + s.title + '</h3>' +
          '<p>' + s.brief + '</p>' +
          '<p class="portal-scenario-card__prompt">Think through your decision out loud before revealing the model answer — that\'s what actually builds checkride-ready recall.</p>' +
          '<button class="portal-scenario-card__toggle" type="button">Reveal model answer ' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M6 9l6 6 6-6" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
          '</button>' +
          '<div class="portal-scenario-detail">' +
            '<h4>Model Answer</h4><p>' + s.model + '</p>' +
            '<h4>Common Student Mistakes</h4><p>' + s.mistakes + '</p>' +
            '<h4>What the DPE Is Evaluating</h4><p>' + s.evaluating + '</p>' +
            '<h4>ACS Connection</h4><p>' + s.acs + '</p>' +
            '<div class="portal-scenario-detail__related" data-related-lesson>Review the related lesson: ' + lessonLabel + ' →</div>' +
          '</div>' +
          '<label class="portal-studied-label' + (canMark ? '' : ' portal-studied-label--locked') + '"><input type="checkbox" data-studied="' + s.id + '" ' + (isStudied ? 'checked' : '') + (canMark ? '' : ' disabled') + ' /> Mark as reviewed</label>' +
          '<p class="portal-scenario-card__reveal-hint" data-reveal-hint' + (canMark ? ' hidden' : '') + '>Reveal and compare with the model answer first.</p>' +
        '</div>';
      card.querySelector('.portal-scenario-card__toggle').addEventListener('click', function (e) {
        var expanded = card.classList.toggle('expanded');
        e.currentTarget.firstChild.textContent = expanded ? 'Hide model answer ' : 'Reveal model answer ';
        if (expanded) {
          touchLastViewed(s.id);
          var box = card.querySelector('[data-studied]');
          box.disabled = false;
          box.parentNode.classList.remove('portal-studied-label--locked');
          card.querySelector('[data-reveal-hint]').hidden = true;
        }
      });
      card.querySelector('[data-star]').addEventListener('click', function () {
        toggleFavorite(s.id);
        renderScenarios();
      });
      card.querySelector('[data-studied]').addEventListener('change', function () {
        toggleStudied(s.id);
        renderProgress();
        renderDashboardStats();
      });
      card.querySelector('[data-related-lesson]').addEventListener('click', function (e) {
        e.stopPropagation();
        goToLesson(lessonId);
      });
      scenarioGrid.appendChild(card);
    });
  }

  /* ══════════════════════════════════════════════════════════════
     PROGRESS TRACKING
     ══════════════════════════════════════════════════════════════ */
  // Systems Labs (docs/SYSTEMS_LAB.md). Server-authoritative entitlement gating controls access;
  // `listed` labs appear only after the access check succeeds.
  // the Progress page; an unlisted (candidate) lab appears only once the member has used it. Results are
  // browser-scored SELF-CHECKS (systems_lab_attempts, v168): shown here, never fed to readiness.
  var SYSTEMS_LABS = [
    { id: 'pitot-static', title: 'Pitot-Static System', href: '/systems-lab/pitot-static', category: 'aircraft-systems', listed: true },
    { id: 'o360-four-stroke', title: 'Inside the Engine (prototype)', href: '/systems-lab/o360-engine', category: 'aircraft-systems', listed: false }
  ];
  var labAttempts = [];   // rows from systems_lab_attempts, newest first

  // Pure: one display row per lab from the registry, attempts (newest first) and last-viewed times.
  function summarizeSystemsLabs(labs, attempts, viewedAt) {
    return labs.map(function (lab) {
      var mine = attempts.filter(function (a) { return a.lab_id === lab.id; });
      var latest = mine[0] || null;
      return {
        id: lab.id, title: lab.title, href: lab.href, listed: lab.listed,
        viewedAt: viewedAt['lab-' + lab.id] || null,
        attempts: mine.length,
        everPassed: mine.some(function (a) { return a.passed; }),
        latest: latest ? { score: latest.score, total: latest.total, passed: latest.passed, at: new Date(latest.completed_at).getTime() } : null
      };
    }).filter(function (row) { return row.listed || row.viewedAt || row.attempts; });
  }

  // Separate from loadProgress() on purpose: a missing table or failed read only hides lab results.
  function loadSystemsLabAttempts() {
    if (!member) return Promise.resolve();
    return apexSupabase.from('systems_lab_attempts')
      .select('lab_id, lab_version, score, total, passed, completed_at')
      .eq('profile_id', member.id)
      .order('completed_at', { ascending: false })
      .limit(100)
      .then(function (res) {
        if (res.error) { console.warn('Systems Lab results not loaded', res.error.message); return; }
        labAttempts = res.data || [];
        renderCommandCenter();
      }, function () { /* offline: keep whatever we had */ });
  }

  var LESSON_LIST = [FRAMEWORK_LESSON.id]
    .concat(['eligibility', 'airworthiness', 'privileges', 'airspace', 'weather', 'performance', 'aeromedical', 'crosscountry', 'emergency'].map(function (c) { return 'lesson-' + c; }))
    .concat([CHECKRIDE_DAY_LESSON.id]);

  var progressTracksEl = document.getElementById('progressTracks');

  // Learning states (docs/PROGRESS_INTEGRATION_PLAN.md section 2). Studied / Reviewed / Complete are
  // self-marked; only answers recorded as task_evidence are "demonstrated" and feed readiness.
  var LEARNING_STATE_COPY = {
    marked: 'Marked by you: Studied, Reviewed and Complete show what you have checked off.',
    demonstrated: 'Shown by your answers: practice answers are the evidence behind your readiness score.'
  };

  function demonstratedLine() {
    var s = latestReadinessSnapshot;
    if (!s || s.strong_task_count == null || !s.assessable_task_count) return '';
    return 'Demonstrated so far: strong evidence on ' + s.strong_task_count + ' of ' + s.assessable_task_count + ' ACS tasks.';
  }

  function renderProgress() {
    progressTracksEl.innerHTML = '';
    var legend = document.createElement('div');
    legend.className = 'portal-card portal-progress-legend';
    var demo = demonstratedLine();
    legend.innerHTML =
      '<h3>How progress is counted</h3>' +
      '<p>' + LEARNING_STATE_COPY.marked + '</p>' +
      '<p>' + LEARNING_STATE_COPY.demonstrated + '</p>' +
      (demo ? '<p class="portal-progress-legend__demo">' + demo + '</p>' : '');
    progressTracksEl.appendChild(legend);

    var lessonsDone = LESSON_LIST.filter(function (id) { return lessonComplete[id]; }).length;
    var lessonPct = Math.round((lessonsDone / LESSON_LIST.length) * 100);
    var lessonLabels = { };
    lessonLabels[FRAMEWORK_LESSON.id] = FRAMEWORK_LESSON.title;
    lessonLabels[CHECKRIDE_DAY_LESSON.id] = CHECKRIDE_DAY_LESSON.title;
    Object.keys(CATEGORY_META).forEach(function (cat) { lessonLabels['lesson-' + cat] = CATEGORY_META[cat].section + ': ' + CATEGORY_META[cat].label; });

    var lessonCard = document.createElement('div');
    lessonCard.className = 'portal-card portal-track';
    lessonCard.innerHTML =
      '<div class="portal-track__head"><h3>Private Pilot Checkride Prep — Lessons</h3><span class="portal-track__pct">' + lessonPct + '% marked complete</span></div>' +
      '<div class="portal-progress-bar"><div class="portal-progress-bar__fill" style="width:' + lessonPct + '%"></div></div>' +
      '<div class="portal-checklist">' + LESSON_LIST.map(function (id) {
        var checked = !!lessonComplete[id];
        return '<label class="portal-checkitem"><input type="checkbox" data-lesson="' + id + '" ' + (checked ? 'checked' : '') + ' /><span>' + lessonLabels[id] + '</span></label>';
      }).join('') + '</div>';
    lessonCard.querySelectorAll('[data-lesson]').forEach(function (cb) {
      cb.addEventListener('change', function (e) {
        var lessonId = e.target.dataset.lesson;
        lessonComplete[lessonId] = e.target.checked;
        upsertRow('portal_lesson_progress', 'lesson_id', lessonId, { completed: e.target.checked });
        bumpStudyDay(0);
        checkAchievements();
        renderProgress();
        renderDashboardStats();
        renderReadiness();
      });
    });
    progressTracksEl.appendChild(lessonCard);

    var qStudied = DPE_DATA.filter(function (d) { return studied[d.id]; }).length;
    var qPct = Math.round((qStudied / DPE_DATA.length) * 100);
    var qCard = document.createElement('div');
    qCard.className = 'portal-card portal-track';
    qCard.innerHTML =
      '<div class="portal-track__head"><h3>DPE Question Bank</h3><span class="portal-track__pct">' + qStudied + ' / ' + DPE_DATA.length + ' marked studied</span></div>' +
      '<div class="portal-progress-bar"><div class="portal-progress-bar__fill" style="width:' + qPct + '%"></div></div>';
    progressTracksEl.appendChild(qCard);

    var sReviewed = SCENARIOS.filter(function (s) { return studied[s.id]; }).length;
    var sPct = Math.round((sReviewed / SCENARIOS.length) * 100);
    var sCard = document.createElement('div');
    sCard.className = 'portal-card portal-track';
    sCard.innerHTML =
      '<div class="portal-track__head"><h3>Scenario Training Center</h3><span class="portal-track__pct">' + sReviewed + ' / ' + SCENARIOS.length + ' marked reviewed</span></div>' +
      '<div class="portal-progress-bar"><div class="portal-progress-bar__fill" style="width:' + sPct + '%"></div></div>';
    progressTracksEl.appendChild(sCard);

    var labRows = summarizeSystemsLabs(SYSTEMS_LABS, labAttempts, lastViewed);
    if (labRows.length) {
      var labCard = document.createElement('div');
      labCard.className = 'portal-card portal-track portal-labs';
      labCard.innerHTML =
        '<div class="portal-track__head"><h3>Systems Labs</h3><span class="portal-track__pct">Self-checks</span></div>' +
        '<p class="portal-labs__note">Lab knowledge checks are self-checks for your own review. They are not counted toward your readiness score.</p>' +
        labRows.map(function (row) {
          var status = row.latest
            ? 'Last self-check: ' + row.latest.score + ' / ' + row.latest.total + (row.latest.passed ? ' (passed)' : '') + ' · ' + timeAgo(row.latest.at) +
              (row.attempts > 1 ? ' · ' + row.attempts + ' attempts' : '') + (!row.latest.passed && row.everPassed ? ' · passed before' : '')
            : (row.viewedAt ? 'Opened ' + timeAgo(row.viewedAt) + ' · no self-check yet' : 'Not opened yet');
          return '<a class="portal-labs__row" href="' + row.href + '"><span class="portal-labs__title">' + row.title + '</span>' +
            '<span class="portal-labs__status' + (row.latest && row.latest.passed ? ' portal-labs__status--passed' : '') + '">' + status + '</span>' +
            '<span class="portal-labs__go" aria-hidden="true">Open →</span></a>';
        }).join('');
      progressTracksEl.appendChild(labCard);
    }

    var futureCard = document.createElement('div');
    futureCard.className = 'portal-card';
    futureCard.innerHTML = '<h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:6px">Instrument Rating &amp; Commercial Pilot</h3><p style="color:rgba(255,255,255,0.5);font-size:13.5px;line-height:1.6">Progress tracking for these tracks will appear here once their Checkride Prep Packs launch.</p>';
    progressTracksEl.appendChild(futureCard);
  }

  /* ══════════════════════════════════════════════════════════════
     DASHBOARD STATS + CONTINUE WHERE YOU LEFT OFF
     ══════════════════════════════════════════════════════════════ */

  /* ══════════════════════════════════════════════════════════════
     STUDY STREAKS
     ══════════════════════════════════════════════════════════════ */
  function computeStreaks() {
    var dates = Object.keys(studyDays).sort();
    var daysStudied = dates.length;
    if (!daysStudied) return { current: 0, longest: 0, daysStudied: 0 };

    var dateSet = {};
    dates.forEach(function (d) { dateSet[d] = true; });

    var longest = 1, run = 1;
    for (var i = 1; i < dates.length; i++) {
      var prev = new Date(dates[i - 1] + 'T00:00:00');
      var cur = new Date(dates[i] + 'T00:00:00');
      var diffDays = Math.round((cur - prev) / 86400000);
      run = (diffDays === 1) ? run + 1 : 1;
      if (run > longest) longest = run;
    }

    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    var current = 0;
    var cursor = new Date();
    cursor.setHours(0, 0, 0, 0);
    if (!dateSet[getTodayStr()]) cursor.setDate(cursor.getDate() - 1);
    while (true) {
      var cStr = cursor.getFullYear() + '-' + pad(cursor.getMonth() + 1) + '-' + pad(cursor.getDate());
      if (dateSet[cStr]) { current++; cursor.setDate(cursor.getDate() - 1); } else break;
    }

    return { current: current, longest: longest, daysStudied: daysStudied };
  }

  function renderStreak() {
    var s = computeStreaks();
    document.getElementById('streakCurrent').textContent = s.current;
    document.getElementById('streakLongest').textContent = s.longest;
    document.getElementById('streakDaysStudied').textContent = s.daysStudied;
    document.getElementById('streakFlame').classList.toggle('active', s.current > 0);

    var freezeMeta = document.getElementById('streakFreezeMeta');
    var freezeCount = member ? (member.streakFreezesBanked || 0) : 0;
    if (freezeMeta) {
      document.getElementById('streakFreezeCount').textContent = freezeCount;
      freezeMeta.hidden = freezeCount === 0;
    }
    renderRecoverySortieBanner();
  }

  // A pending Recovery Sortie is offered server-side (run_streak_maintenance(),
  // supabase-portal-schema-v48.sql) when a streak breaks with no freeze
  // banked. This just surfaces it -- completing 3 questions today closes
  // it out automatically via a DB trigger, no client action needed here
  // beyond studying normally.
  function renderRecoverySortieBanner() {
    var banner = document.getElementById('recoverySortieBanner');
    if (!banner || !member) return;
    apexSupabase
      .from('recovery_sorties')
      .select('id')
      .eq('profile_id', member.id)
      .is('used_at', null)
      .gt('expires_at', new Date().toISOString())
      .limit(1)
      .then(function (res) {
        banner.style.display = (res.data && res.data.length) ? 'block' : 'none';
      });
  }

  /* ══════════════════════════════════════════════════════════════
     PILOT RANK + XP
     Keep PILOT_RANKS in sync with the pilot_ranks seed data in
     supabase-portal-schema-v47.sql -- duplicated here so rank progress
     renders without an extra round trip, same reasoning as the
     ACHIEVEMENT_DEFS/CATEGORY_META constants elsewhere in this file.
     Ranks are display-only and never imply a real FAA certificate or
     rating -- see the disclaimer text below, shown for any rank that
     could otherwise be misread that way.
     ══════════════════════════════════════════════════════════════ */
  var PILOT_RANKS = [
    { key: 'student_pilot', label: 'Student Pilot', minXp: 0 },
    { key: 'pre_solo', label: 'Pre-Solo', minXp: 250 },
    { key: 'cross_country_pilot', label: 'Cross-Country Pilot', minXp: 750 },
    { key: 'night_rated', label: 'Night Rated', minXp: 1500, disclaimer: 'Portal rank only — not FAA night currency or an endorsement.' },
    { key: 'instrument_ready', label: 'Instrument Ready', minXp: 2750, disclaimer: 'Portal rank only — not an FAA Instrument Rating.' },
    { key: 'commercial_candidate', label: 'Commercial Candidate', minXp: 4500, disclaimer: 'Portal rank only — not a Commercial Pilot Certificate.' },
    { key: 'checkride_ace', label: 'Checkride Ace', minXp: 7000 },
    { key: 'apex_captain', label: 'Apex Captain', minXp: 10000, disclaimer: 'Portal rank only — not a Private Pilot Certificate.' },
    { key: 'legend', label: 'Legend', minXp: 15000, disclaimer: 'Portal rank only — not any FAA certificate or rating.' }
  ];

  function renderXpRank() {
    var xpEl = document.getElementById('xpTotal');
    if (!xpEl || !member) return;
    var xp = member.totalXp || 0;
    var idx = 0;
    for (var i = 0; i < PILOT_RANKS.length; i++) { if (xp >= PILOT_RANKS[i].minXp) idx = i; }
    var current = PILOT_RANKS[idx];
    var next = PILOT_RANKS[idx + 1];

    xpEl.textContent = xp;
    document.getElementById('xpRankLabel').textContent = current.label;
    var disclaimerEl = document.getElementById('xpRankDisclaimer');
    if (disclaimerEl) disclaimerEl.textContent = current.disclaimer || '';
    var barEl = document.getElementById('xpRankBar');
    var nextEl = document.getElementById('xpRankNext');
    if (next) {
      var pct = Math.min(100, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100));
      if (barEl) barEl.style.width = pct + '%';
      if (nextEl) nextEl.textContent = (next.minXp - xp) + ' XP to ' + next.label;
    } else {
      if (barEl) barEl.style.width = '100%';
      if (nextEl) nextEl.textContent = 'Top rank reached';
    }
  }

  /* ══════════════════════════════════════════════════════════════
     APEX CHECKRIDE READINESS SCORE
     ══════════════════════════════════════════════════════════════ */
  function categoryPct(cat) {
    var items = DPE_DATA.filter(function (d) { return d.section === cat; });
    if (!items.length) return 0;
    var done = items.filter(function (d) { return studied[d.id]; }).length;
    return done / items.length;
  }

  // DEPRECATED as the authoritative readiness number (Sprint 3, Part H --
  // web/mobile convergence): this is a client-side, coverage-only
  // formula ("% marked studied," never correctness) with no counterpart
  // in the real evidence-based engine (task_evidence/
  // compute_readiness_snapshot()/readiness_snapshots) mobile has used
  // since Sprint 0. It is kept, unmodified, ONLY as the offline/no-
  // snapshot-yet fallback: refreshDashboardReadinessGauge() overwrites
  // the dashboard gauge with the real v2 snapshot score whenever one is
  // available, and snapshotWeakestCategory() (near weakestCategory(),
  // below) does the same for computeTrainingPlan()'s weakest-category
  // pick. Every OTHER caller of computeReadiness() -- Achievements,
  // Training Report, the Readiness Plan routing card -- is untouched
  // this sprint (Part G defers Training Report's own migration; the
  // others are out of scope) and still reads this exact formula. Do not
  // add new callers here -- point new work at the snapshot instead.
  function computeReadiness() {
    var qPct = DPE_DATA.filter(function (d) { return studied[d.id]; }).length / DPE_DATA.length;
    var sPct = SCENARIOS.filter(function (s) { return studied[s.id]; }).length / SCENARIOS.length;
    var cats = Object.keys(CATEGORY_META);
    var acsCoverage = cats.reduce(function (sum, c) { return sum + categoryPct(c); }, 0) / cats.length;
    var streaks = computeStreaks();
    var consistency = Math.min(streaks.current / 14, 1);
    var totalSeconds = Object.keys(studyDays).reduce(function (sum, d) { return sum + (studyDays[d] || 0); }, 0);
    var timePct = Math.min(totalSeconds / (5 * 3600), 1);
    var score = Math.round(100 * (0.30 * qPct + 0.20 * sPct + 0.25 * acsCoverage + 0.15 * consistency + 0.10 * timePct));
    return Math.max(0, Math.min(100, score));
  }

  function renderReadiness() {
    var score = computeReadiness();
    document.getElementById('readinessPct').textContent = score;
    var circumference = 352;
    document.getElementById('readinessRing').style.strokeDashoffset = circumference - (circumference * score / 100);
    var label = score >= 90 ? 'Checkride ready' : score >= 70 ? 'Almost there' : score >= 40 ? 'Building momentum' : 'Just getting started';
    document.getElementById('readinessLabel').textContent = label;
    if (member) {
      checkLifecycleMilestones();
      renderTestimonialPrompt();
    }
  }

  /* ══════════════════════════════════════════════════════════════
     SPRINT 3 — UNIFIED ACS EVIDENCE + ACTIONABLE READINESS
     ══════════════════════════════════════════════════════════════
     The dashboard gauge above (computeReadiness()) is a client-side,
     coverage-only formula -- it never reads whether a student actually
     got questions right, only whether they've been marked "studied."
     Mobile has had a real, evidence-based readiness engine
     (compute_readiness_snapshot(), task_evidence, readiness_snapshots)
     live in production since Sprint 0; this section makes that the
     SAME authoritative number web shows, via the SAME mobile-readiness
     Edge Function mobile already calls -- not a second, web-only
     formula. computeReadiness() is demoted to a fallback (Part F/H):
     it stays exactly as-is for the rare case no snapshot exists yet or
     the RPC call fails, but is no longer the number of record once a
     real snapshot is available. */
  var latestReadinessSnapshot = null;
  // 'idle' (locked/not requested) | 'loading' | 'ready' | 'unavailable' --
  // lets the dashboard tell "still loading" from "failed" instead of
  // showing a misleading 0 for either.
  var readinessSnapshotStatus = 'idle';
  var EVIDENCE_SUFFICIENCY_LABELS = { none: 'Insufficient Evidence', limited: 'Limited Evidence', developing: 'Developing', strong: 'Strong Evidence' };
  var GAUGE_EVIDENCE_LABELS = { low: 'Building Evidence', moderate: 'Developing Evidence', high: 'Strong Evidence' };

  // Sprint 4.1 -- the one authoritative readiness algorithm version.
  // compute_readiness_snapshot() now always produces this version;
  // historical v1/v2 rows stay in readiness_snapshots untouched, but
  // are never treated as current. Bumping this string is the ONLY
  // change needed when a future algorithm version ships -- every
  // surface below reads it from here, never a local copy.
  var CURRENT_READINESS_ALGORITHM_VERSION = 'v3';

  function fetchReadinessSnapshot(action) {
    if (!member || !member.checkridePrepUnlocked) return Promise.resolve(null);
    return apexSupabase.functions.invoke('mobile-readiness', {
      body: { action: action },
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (res.error || !res.data) return null;
      return res.data.snapshot || null;
    }).catch(function () { return null; });
  }

  // Sprint 4.1 -- the shared snapshot loader every readiness-consuming
  // surface (dashboard gauge, Readiness Detail, Training Report;
  // mobile resolves the same way through its own call to the
  // mobile-readiness Edge Function) now goes through, so there is
  // exactly one place that decides "is this snapshot current" and
  // "what to do if it isn't" -- never a surface-specific formula.
  // Prefers an already-cached current-version snapshot, else the
  // stored 'latest' row IF it's already the current version, else
  // forces a real 'refresh' recompute. Never returns a stale prior-
  // version snapshot silently -- a surface either gets a genuine
  // current-version snapshot or null.
  function fetchCurrentReadinessSnapshot() {
    if (latestReadinessSnapshot && latestReadinessSnapshot.algorithm_version === CURRENT_READINESS_ALGORITHM_VERSION) {
      return Promise.resolve(latestReadinessSnapshot);
    }
    return fetchReadinessSnapshot('latest').then(function (s) {
      return (s && s.algorithm_version === CURRENT_READINESS_ALGORITHM_VERSION) ? s : fetchReadinessSnapshot('refresh');
    });
  }

  // Sprint 4 Part 6 -- factored out of the original refreshDashboardReadinessGauge()
  // so both the dashboard's own initial-load fetch and every triggered
  // mid-session refresh (Practice/module quiz/Review Session/AI DPE
  // completion) share one cache+DOM-update code path rather than two
  // slightly-different copies of it.
  function applyReadinessSnapshot(snapshot) {
    if (!snapshot) return;
    latestReadinessSnapshot = snapshot;
    readinessSnapshotStatus = 'ready';
    var score = Math.round(snapshot.overall_score);
    var pctEl = document.getElementById('readinessPct');
    if (pctEl) pctEl.textContent = score;
    var ringEl = document.getElementById('readinessRing');
    if (ringEl) {
      var circumference = 352;
      ringEl.style.strokeDashoffset = circumference - (circumference * score / 100);
    }
    var caption = document.getElementById('readinessCaption');
    if (caption) caption.textContent = 'Based on the training evidence Apex Advantage can currently evaluate -- oral-exam knowledge, Ground School, and review performance.';
    var evidenceEl = document.getElementById('readinessEvidenceBadge');
    if (evidenceEl) {
      evidenceEl.hidden = false;
      evidenceEl.textContent = GAUGE_EVIDENCE_LABELS[snapshot.evidence_level] || '';
    }
    // Weak-area surfaces switch from the coverage fallback to evidence as
    // soon as the authoritative snapshot is known.
    renderWeakAreas();
    renderDpeSuggestedStrip();
    renderWeeklyProgress();
    if (progressTracksEl) renderProgress();
    renderCommandCenter();
  }

  // Called once per dashboard load (initPortalData()) for unlocked
  // members only -- swaps the gauge's NUMBER onto the real evidence-
  // based v2 score without changing the gauge's visual design. If no
  // snapshot has ever been computed for this member yet, requests one
  // (mobile has already been doing this on its own schedule since
  // Sprint 0 -- this is simply the first time web asks for it too).
  // On any failure, the gauge silently keeps computeReadiness()'s
  // value -- never a broken or blank gauge.
  function refreshDashboardReadinessGauge() {
    if (!member || !member.checkridePrepUnlocked) return;
    if (!latestReadinessSnapshot) readinessSnapshotStatus = 'loading';
    fetchCurrentReadinessSnapshot().then(function (snapshot) {
      if (snapshot) { applyReadinessSnapshot(snapshot); return; }
      if (!latestReadinessSnapshot) { readinessSnapshotStatus = 'unavailable'; renderCommandCenter(); }
    });
  }

  // Sprint 4 Part 6 -- a coalescing refresh coordinator, not a lossy
  // throttle. Meaningful new evidence (Practice, module quiz, Review
  // Session, AI DPE completion) should update the dashboard's readiness
  // number without spamming compute_readiness_snapshot() on every rapid
  // action. A naive throttle can silently DROP the final state change
  // (e.g. a module quiz finishes, then a review session finishes 6s
  // later, inside the cooldown window -- a plain throttle would suppress
  // the second trigger and never refresh again). Instead: at most one
  // request in flight at a time, plus a `dirty` flag that guarantees
  // exactly one trailing refresh runs afterward whenever a trigger
  // arrived while busy (in flight OR in the cooldown window) -- a burst
  // of rapid completions always collapses to "initial refresh + at most
  // one trailing refresh with the latest state," never one-per-action
  // and never zero.
  var readinessRefreshState = { inFlight: false, dirty: false, lastCompletedAt: 0, cooldownTimer: null };
  var READINESS_REFRESH_COOLDOWN_MS = 10000;

  function runReadinessRefresh() {
    readinessRefreshState.inFlight = true;
    fetchReadinessSnapshot('refresh').then(applyReadinessSnapshot).finally(function () {
      readinessRefreshState.inFlight = false;
      readinessRefreshState.lastCompletedAt = Date.now();
      if (readinessRefreshState.dirty) {
        readinessRefreshState.dirty = false;
        triggerReadinessRefresh();
      }
    });
  }

  function triggerReadinessRefresh() {
    if (!member || !member.checkridePrepUnlocked) return;
    if (readinessRefreshState.inFlight) { readinessRefreshState.dirty = true; return; }
    var sinceLast = Date.now() - readinessRefreshState.lastCompletedAt;
    if (sinceLast < READINESS_REFRESH_COOLDOWN_MS) {
      readinessRefreshState.dirty = true;
      if (!readinessRefreshState.cooldownTimer) {
        readinessRefreshState.cooldownTimer = setTimeout(function () {
          readinessRefreshState.cooldownTimer = null;
          if (readinessRefreshState.dirty) { readinessRefreshState.dirty = false; runReadinessRefresh(); }
        }, READINESS_REFRESH_COOLDOWN_MS - sinceLast);
      }
      return;
    }
    runReadinessRefresh();
  }

  // ── Actionable Readiness detail view (Part D) ──────────────────
  // Reuses #practiceOverlay -- the same generic full-screen overlay
  // Review Session/Checkride Mode already use -- rather than a new
  // section, matching this codebase's own established pattern for
  // focused, modal-style flows.
  // Sprint 4.1 Issue 8 -- which Ground School modules actually carry
  // content mapped (via content_acs_mappings) to each readiness
  // category. This is content ROUTING, not a recommendation engine:
  // picking among a category's candidates is still just "accessible,
  // and not yet shown activity where that's known, else the earliest
  // one" (readinessCategoryModuleId() below) -- never a scored ranking.
  // Table order is earliest-module-first, the deterministic fallback
  // when no activity signal is available. Kept in sync with the
  // mapping-gap report; a category absent here has no mapped Ground
  // School content and falls through to the DPE Library instead.
  var READINESS_CATEGORY_MODULES = {
    eligibility: ['PPL-M01', 'PPL-M04'],
    'aircraft-systems': ['PPL-M03'],
    airworthiness: ['PPL-M04'],
    airspace: ['PPL-M04', 'PPL-M07'],
    crosscountry: ['PPL-M04', 'PPL-M07', 'PPL-M08', 'PPL-M09', 'PPL-M15'],
    weather: ['PPL-M10', 'PPL-M11', 'PPL-M12'],
    performance: ['PPL-M13', 'PPL-M14'],
    aeromedical: ['PPL-M04', 'PPL-M17']
  };

  // activeModuleIds is optional: callers that already have it loaded
  // (Training Report's computeTrainingReportAggregates()) get an
  // incomplete-module-aware pick; callers that don't (Readiness Detail,
  // which renders synchronously) fall back to the earliest accessible
  // candidate -- a real fallback, not a mistake, per "otherwise the
  // earliest sensible module."
  function readinessCategoryModuleId(category, activeModuleIds) {
    var candidates = (READINESS_CATEGORY_MODULES[category] || []).filter(hasModuleAccess);
    if (!candidates.length) return null;
    if (activeModuleIds) {
      var incomplete = candidates.filter(function (id) { return !activeModuleIds[id]; });
      if (incomplete.length) return incomplete[0];
    }
    return candidates[0];
  }

  // Sprint 4.1 Issue 5 -- Ground School-sourced review items
  // (module_quiz_question/checkride_corner/scenario) now resolve a real
  // acs_category through content_acs_mappings (sync_review_queue(),
  // v137), the same taxonomy dpe_question items already used. Due
  // evidence from ANY source type counts toward "this category already
  // has specific due evidence" -- Review Queue must stay higher
  // priority than generic Ground School routing regardless of which
  // source type produced the due item.
  function dueReviewItemsForCategory(category) {
    return myReviewQueue.filter(function (it) { return it.acs_category === category; });
  }

  function readinessCategoryActionLabel(cat, activeModuleIds) {
    var due = dueReviewItemsForCategory(cat.category);
    if (due.length) return { type: 'review_queue', label: 'Continue Review (' + due.length + ')' };
    var moduleId = readinessCategoryModuleId(cat.category, activeModuleIds);
    if (moduleId) return { type: 'ground_school', label: 'Open Ground School Module', moduleId: moduleId };
    if (qotdQuestion && qotdQuestion.section === cat.category && !answeredCounts[qotdQuestion.id]) return { type: 'qotd', label: "Answer Today's Question" };
    return { type: 'dpe_library', label: 'Study ' + cat.label };
  }

  function routeReadinessCategoryAction(cat, actionType, moduleId) {
    closeReadinessDetail();
    if (window.apexTrack) apexTrack('readiness_action_clicked', { category: cat.category, action_type: actionType });
    if (actionType === 'review_queue') {
      openReviewSession(dueReviewItemsForCategory(cat.category));
    } else if (actionType === 'ground_school') {
      openGuidedNotesModule(moduleId || readinessCategoryModuleId(cat.category));
    } else if (actionType === 'qotd') {
      showSection('dashboard');
      var qotdEl = document.getElementById('qotdRevealBtn');
      if (qotdEl) setTimeout(function () { qotdEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 150);
    } else {
      goToCategory(cat.category);
    }
  }

  function readinessCategoryMetaText(cat) {
    if (cat.evidence_level === 'none') return 'Not yet assessed.';
    var parts = [cat.attempt_volume + ' training ' + (cat.attempt_volume === 1 ? 'attempt' : 'attempts')];
    parts.push(Math.round(cat.task_breadth_pct) + '% of this area’s assessable tasks demonstrated');
    if (cat.last_demonstrated_at) {
      parts.push('Last demonstrated ' + new Date(cat.last_demonstrated_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    }
    return parts.join(' · ');
  }

  function renderReadinessDetailContent(snapshot, deltaText) {
    var overlay = document.getElementById('practiceOverlay');
    var evidenceLabel = GAUGE_EVIDENCE_LABELS[snapshot.evidence_level] || snapshot.evidence_level;
    var categories = snapshot.category_breakdown || [];

    var categoriesHtml = categories.map(function (cat) {
      var statusLabel = EVIDENCE_SUFFICIENCY_LABELS[cat.evidence_level] || cat.evidence_level;
      var action = readinessCategoryActionLabel(cat);
      var scoreDisplay = cat.score === null ? '—' : Math.round(cat.score) + '%';
      var aiNote = cat.ai_dpe_reason_code === 'recent_ai_dpe_weak'
        ? '<p class="portal-readiness-category__meta">Recent AI oral practice identified this area as needing reinforcement.</p>' : '';
      return (
        '<div class="portal-readiness-category">' +
          '<button type="button" class="portal-readiness-category__toggle" data-cat="' + escapeHtmlSafe(cat.category) + '" aria-expanded="false">' +
            '<span class="portal-readiness-category__name">' + escapeHtmlSafe(cat.label) + '</span>' +
            '<span class="portal-readiness-category__score">' + scoreDisplay + '</span>' +
          '</button>' +
          '<div class="portal-readiness-category__detail" hidden>' +
            '<span class="portal-readiness-category__status">' + escapeHtmlSafe(statusLabel) + '</span>' +
            '<p class="portal-readiness-category__meta">' + escapeHtmlSafe(readinessCategoryMetaText(cat)) + '</p>' +
            aiNote +
            '<button type="button" class="btn btn--ghost portal-readiness-category__action" data-cat-action="' + escapeHtmlSafe(cat.category) + '" data-action-type="' + action.type + '">' + escapeHtmlSafe(action.label) + '</button>' +
          '</div>' +
        '</div>'
      );
    }).join('');

    overlay.innerHTML =
      '<div class="portal-practice-panel portal-readiness-detail">' +
        '<button class="portal-practice-panel__close" id="readinessDetailCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<div class="portal-readiness-detail__overview">' +
          '<div class="portal-header__eyebrow">Knowledge &amp; Oral Readiness</div>' +
          '<div class="portal-readiness-detail__score">' + Math.round(snapshot.overall_score) + '%</div>' +
          '<span class="portal-readiness-detail__badge">' + escapeHtmlSafe(evidenceLabel) + '</span>' +
          (deltaText ? '<div class="portal-readiness-detail__delta">' + escapeHtmlSafe(deltaText) + '</div>' : '') +
          '<p class="portal-readiness-detail__caption">Based on the training evidence Apex Advantage can currently evaluate -- oral-exam knowledge, Ground School, and review performance. Apex does not yet assess hands-on flight maneuvers (takeoffs, landings, stalls, and similar Areas of Operation).</p>' +
        '</div>' +
        '<div class="portal-readiness-detail__categories">' + (categoriesHtml || '<p class="portal-report__empty">No category evidence yet.</p>') + '</div>' +
      '</div>';

    document.getElementById('readinessDetailCloseBtn').addEventListener('click', closeReadinessDetail);
    overlay.querySelectorAll('.portal-readiness-category__toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var detail = btn.parentElement.querySelector('.portal-readiness-category__detail');
        var expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!expanded));
        detail.hidden = expanded;
        if (!expanded) {
          var cat = categories.filter(function (c) { return c.category === btn.dataset.cat; })[0];
          if (window.apexTrack && cat) apexTrack('readiness_category_opened', { category: cat.category, evidence_level: cat.evidence_level });
        }
      });
    });
    overlay.querySelectorAll('[data-cat-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var cat = categories.filter(function (c) { return c.category === btn.dataset.catAction; })[0];
        if (cat) routeReadinessCategoryAction(cat, btn.dataset.actionType);
      });
    });
  }

  function closeReadinessDetail() {
    document.getElementById('practiceOverlay').hidden = true;
  }

  var readinessDetailBtnEl = document.getElementById('readinessDetailBtn');
  if (readinessDetailBtnEl) readinessDetailBtnEl.addEventListener('click', function (e) {
    e.stopPropagation();
    openReadinessDetail();
  });

  // Delta ("+6 this week") is only ever computed from two REAL stored
  // snapshots sharing the same algorithm_version within the trailing 7
  // days -- never a fabricated or estimated change. readiness_snapshots
  // is append-only and RLS already permits a member to select their own
  // rows directly (no new RPC needed for this read).
  function readinessDeltaText(current) {
    return apexSupabase.from('readiness_snapshots')
      .select('overall_score, algorithm_version, created_at')
      .eq('profile_id', member.id)
      .order('created_at', { ascending: false })
      .limit(2)
      .then(function (res) {
        var rows = (res && res.data) || [];
        var prior = rows[1];
        if (!prior || prior.algorithm_version !== current.algorithm_version) return null;
        var ageMs = Date.now() - new Date(prior.created_at).getTime();
        if (ageMs > 7 * 24 * 3600 * 1000) return null;
        var delta = Math.round(current.overall_score - prior.overall_score);
        if (delta === 0) return null;
        return (delta > 0 ? '+' : '') + delta + ' since last week';
      }).catch(function () { return null; });
  }

  function openReadinessDetail() {
    if (!member || !member.checkridePrepUnlocked) return;
    document.getElementById('practiceOverlay').hidden = false;
    document.getElementById('practiceOverlay').innerHTML =
      '<div class="portal-practice-panel portal-readiness-detail"><p style="color:rgba(255,255,255,0.5);font-size:14px;text-align:center;padding:30px 0">Loading readiness detail…</p></div>';
    if (window.apexTrack) apexTrack('readiness_detail_viewed', {});

    fetchCurrentReadinessSnapshot()
      .then(function (snapshot) {
        if (!snapshot) {
          document.getElementById('practiceOverlay').innerHTML =
            '<div class="portal-practice-panel portal-readiness-detail">' +
              '<button class="portal-practice-panel__close" id="readinessDetailCloseBtn" type="button">' +
                '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
              '</button>' +
              '<p style="color:rgba(255,255,255,0.5);font-size:14px;text-align:center;padding:30px 0">Readiness detail isn’t available right now. Try again in a moment.</p>' +
            '</div>';
          document.getElementById('readinessDetailCloseBtn').addEventListener('click', closeReadinessDetail);
          return;
        }
        latestReadinessSnapshot = snapshot;
        readinessDeltaText(snapshot).then(function (deltaText) {
          renderReadinessDetailContent(snapshot, deltaText);
        });
      });
  }

  /* ══════════════════════════════════════════════════════════════
     WEAK AREA DETECTION + ACS COVERAGE MAP
     ══════════════════════════════════════════════════════════════ */
  function goToCategory(cat) {
    showSection('dpe-library');
    setDpeCategory(cat);
  }

  function goToScenarios(cat) {
    showSection('scenarios');
    setTimeout(function () {
      var card = document.querySelector('.portal-scenario-card[data-scenario-cat="' + cat + '"]');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }

  function renderWeakAreas() {
    var el = document.getElementById('weakAreasList');
    if (!el) return;
    var ranking = rankWeakAreas(latestReadinessSnapshot, coverageWeakAreaRows(), 3);
    var byEvidence = ranking.basis === 'evidence';

    if (!ranking.areas.length) {
      el.innerHTML = '<p style="color:rgba(255,255,255,0.5);font-size:13px">' +
        (byEvidence ? 'Strong evidence in every assessed ACS area. Keep it fresh with review.' : 'All ACS areas complete. Outstanding work.') + '</p>';
      return;
    }
    var muted = 'color:rgba(255,255,255,0.45);font-size:11px';
    el.innerHTML =
      '<p style="' + muted + ';margin:0 0 8px">' + (byEvidence
        ? 'Ranked by your answers — the same evidence as your readiness score.'
        : 'Ranked by questions marked studied. Answer practice questions to rank by evidence.') + '</p>' +
      ranking.areas.map(function (c) {
        var value = byEvidence
          ? (c.pct === null ? 'No evidence yet' : Math.round(c.pct * 100) + '%')
          : Math.round(c.pct * 100) + '% studied';
        var detail = byEvidence ? [c.pct === null ? '' : (EVIDENCE_SUFFICIENCY_LABELS[c.evidence] || ''), c.aiFlagged ? 'flagged in your last AI DPE session' : ''].filter(Boolean).join(' · ') : '';
        var scenarioCount = SCENARIOS.filter(function (s) { return s.category === c.cat; }).length;
        var links = [];
        if (LESSON_LIST.indexOf('lesson-' + c.cat) !== -1) links.push('<button type="button" class="portal-weakarea-link" data-weak-lesson="' + c.cat + '">Lesson</button>');
        if (scenarioCount) links.push('<button type="button" class="portal-weakarea-link" data-weak-scenarios="' + c.cat + '">Scenarios (' + scenarioCount + ')</button>');
        SYSTEMS_LABS.filter(function (lab) { return lab.listed && lab.category === c.cat; }).forEach(function (lab) {
          links.push('<a class="portal-weakarea-link" href="' + lab.href + '">Systems Lab</a>');
        });
        links.push('<button type="button" class="portal-weakarea-link" data-weak-questions="' + c.cat + '">Questions</button>');
        return '<div class="portal-weakarea-item portal-weakarea-item--linked" data-cat="' + c.cat + '"><span class="name">' + c.label + '</span><span class="pct">' + value + '</span>' +
          (detail ? '<span class="portal-weakarea-detail">' + detail + '</span>' : '') +
          '<span class="portal-weakarea-links">' + links.join('') + '</span></div>';
      }).join('');
    el.querySelectorAll('[data-cat]').forEach(function (row) {
      row.addEventListener('click', function () { goToCategory(row.dataset.cat); });
    });
    el.querySelectorAll('[data-weak-lesson]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); goToLesson('lesson-' + b.dataset.weakLesson); });
    });
    el.querySelectorAll('[data-weak-scenarios]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); goToScenarios(b.dataset.weakScenarios); });
    });
    el.querySelectorAll('a.portal-weakarea-link').forEach(function (a) {
      a.addEventListener('click', function (e) { e.stopPropagation(); });
    });
    el.querySelectorAll('[data-weak-questions]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.stopPropagation(); goToCategory(b.dataset.weakQuestions); });
    });

    // Supplementary, not blended: the ACS categories above are 100%
    // coverage-based ("% marked studied"), the only weak-area signal that
    // currently exists. ai_dpe_sessions.debrief.perDomain does carry a
    // real accuracy-based "weak" verdict per domain (dpe-chat/index.ts),
    // but its domain names are free text the AI generates per session
    // ("ACS areas you actually asked about") -- not guaranteed to match
    // CATEGORY_META's fixed category ids/casing, so folding it into the
    // scoring above risks a wrong or missed match with no way to verify
    // against real AI-generated output from this sandbox. Shown here as
    // its own distinct, clearly-labeled line instead.
    var aiDpeNote = document.getElementById('weakAreasAiDpeNote');
    if (aiDpeNote) {
      var latestDebrief = myAiDpeSessions.filter(function (s) { return s.status === 'completed' && s.debrief; })[0];
      var weakDomains = latestDebrief ? (latestDebrief.debrief.perDomain || []).filter(function (d) { return d.verdict === 'weak'; }).map(function (d) { return d.domain; }) : [];
      if (weakDomains.length) {
        aiDpeNote.textContent = 'Your last AI DPE session also flagged: ' + weakDomains.join(', ');
        aiDpeNote.hidden = false;
      } else {
        aiDpeNote.hidden = true;
      }
    }
  }

  /* Maps our 11 topic categories onto the REAL FAA Private Pilot ACS
     (FAA-S-ACS-6C, Nov 2023) Areas of Operation and Tasks -- verified
     directly against the ACS document, not the app's own acs_reference
     text (which mislabels ~7 of these 11 categories with the wrong Area
     number; e.g. "emergency" cites Area X, which is actually Multiengine
     Operations, not Emergency Operations -- that's really Area IX).
     Only areas/tasks this oral-exam question bank actually has content
     for are listed -- flight-maneuver areas (Takeoffs/Landings, Slow
     Flight, Instrument Maneuvers, etc.) are demonstrated in the airplane,
     not asked about here, so they're deliberately left off rather than
     shown as a permanent, misleading 0%.
     "crosscountry" and "emergency" each genuinely span multiple real ACS
     tasks (Cross-Country Planning + all of Navigation; all four
     Emergency Operations tasks) without per-question tagging to tell
     which specific task each one belongs to -- rather than guess a false
     per-task split, those two are shown as a single honest rollup. */
  var ACS_TRACKER = [
    { id: 'area-i', label: 'Area I — Preflight Preparation', tasks: [
      { code: 'I.A', title: 'Pilot Qualifications', categories: ['eligibility', 'privileges'] },
      { code: 'I.B', title: 'Airworthiness Requirements', categories: ['airworthiness'] },
      { code: 'I.C', title: 'Weather Information', categories: ['weather'] },
      { code: 'I.E', title: 'National Airspace System', categories: ['airspace'] },
      { code: 'I.F', title: 'Performance and Limitations', categories: ['performance'] },
      { code: 'I.G', title: 'Operation of Systems', categories: ['aircraft-systems'] },
      { code: 'I.H', title: 'Human Factors', categories: ['aeromedical'] }
    ] },
    { id: 'xc-nav', label: 'Area I.D &amp; VI — Cross-Country Planning &amp; Navigation', tasks: [
      { code: null, title: null, categories: ['crosscountry'] }
    ] },
    { id: 'emergency-ops', label: 'Area IX — Emergency Operations', tasks: [
      { code: null, title: null, categories: ['emergency'] }
    ] },
    { id: 'adm', label: 'Special Emphasis — Aeronautical Decision-Making &amp; Risk Management', tasks: [
      { code: null, title: null, categories: ['adm'] }
    ] }
  ];

  /* Maps each of the 20 Private Pilot Ground School modules (real IDs/
     titles from portal/src/data/privatePilotCurriculum.js, mirrored into
     scheduled_ground_classes.module_id) onto the 11 DPE/scenario topic
     categories above, plus a related free resource page where one exists.
     No module<->category mapping existed anywhere in the codebase before
     this -- built by matching module topic to category topic, same
     judgment call ACS_TRACKER already makes for "Human Factors" ->
     'aeromedical' (I.H above). Where a module doesn't map cleanly onto
     any one category (Aerodynamics, FARs Simplified) the closest fit is
     used and noted below; two modules (Airplane... wait) -- ACS Mastery
     and Mock Oral Exam are cumulative review, not tied to one category,
     so `categories` is empty and `cumulative: true` instead.
     See docs/training-plan-architecture.md for the full writeup. */
  var GS_MODULE_CONTENT_MAP = {
    'PPL-M01': { title: 'Becoming a Pilot', categories: ['eligibility'], freeResource: null },
    'PPL-M02': { title: 'Aerodynamics', categories: ['performance'], freeResource: null, approximate: true },
    'PPL-M03': { title: 'Aircraft Systems', categories: ['aircraft-systems'], freeResource: null },
    'PPL-M04': { title: 'FARs Simplified', categories: ['privileges', 'eligibility'], freeResource: null, approximate: true },
    'PPL-M05': { title: 'Airspace Mastery', categories: ['airspace'], freeResource: null },
    'PPL-M06': { title: 'Airport Operations', categories: ['airspace'], freeResource: 'radio-calls' },
    'PPL-M07': { title: 'Sectional Charts', categories: ['crosscountry'], freeResource: null },
    'PPL-M08': { title: 'Pilotage & Dead Reckoning', categories: ['crosscountry'], freeResource: null },
    'PPL-M09': { title: 'Navigation Systems', categories: ['crosscountry'], freeResource: null },
    'PPL-M10': { title: 'Weather Theory', categories: ['weather'], freeResource: null },
    'PPL-M11': { title: 'Weather Products', categories: ['weather'], freeResource: null },
    'PPL-M12': { title: 'Weather Decision Making', categories: ['weather', 'adm'], freeResource: null },
    'PPL-M13': { title: 'Weight & Balance', categories: ['performance'], freeResource: 'weight-balance' },
    'PPL-M14': { title: 'Aircraft Performance', categories: ['performance'], freeResource: null },
    'PPL-M15': { title: 'Cross-Country Planning', categories: ['crosscountry'], freeResource: null },
    'PPL-M16': { title: 'Aeronautical Decision Making', categories: ['adm'], freeResource: null },
    'PPL-M17': { title: 'Human Factors', categories: ['aeromedical'], freeResource: null },
    'PPL-M18': { title: 'Emergency Procedures', categories: ['emergency'], freeResource: 'spin-awareness' },
    'PPL-M19': { title: 'ACS Mastery', categories: [], freeResource: null, cumulative: true },
    'PPL-M20': { title: 'Mock Oral Exam', categories: [], freeResource: null, cumulative: true }
  };

  function getModuleContent(moduleId) {
    return GS_MODULE_CONTENT_MAP[moduleId] || null;
  }

  // Ground School companion/Guided Notes entitlement: the $400 pack
  // unlocks every module (profiles.private_pilot_ground_school_pack_
  // unlocked, same flag enroll_in_ground_school_via_pack checks
  // server-side, v57.sql); a $25 single-class purchase only entitles the
  // one module actually bought -- that fact lives as a row in
  // scheduled_ground_class_enrollments (surfaced to the client as
  // myScheduledEnrollments via get_my_ground_school_enrollments, v63.sql),
  // keyed by lesson_id, not a flag on profiles. This mirrors the exact
  // per-row entitlement pattern already used for "already registered"
  // checks in loadGroundSchool() -- see zonedWallClockToUtc's neighbors
  // above. Client-side gate only; the real boundary is still RLS on
  // guided_notes once that table's policy is opened past admin-only
  // (see docs/training-plan-architecture.md).
  function hasModuleAccess(moduleId) {
    if (!member || !member.serverAccessKnown || !member.serverAccess || !member.serverAccess.groundSchool) return false;
    if (member.serverAccess.groundSchool.packUnlocked === true) return true;
    return member.serverAccess.groundSchool.moduleIds.indexOf(moduleId) !== -1;
  }

  // Whether the member has real access to ANY Ground School module --
  // the gate for the Module Workbook nav item existing at all, as
  // opposed to hasModuleAccess(moduleId) which gates one specific
  // module's content once inside.
  function hasAnyModuleAccess() {
    if (!member || !member.serverAccessKnown || !member.serverAccess || !member.serverAccess.groundSchool) return false;
    return member.serverAccess.groundSchool.packUnlocked === true || member.serverAccess.groundSchool.moduleIds.length > 0;
  }

  function taskCoverage(categories) {
    var done = 0, total = 0;
    categories.forEach(function (cat) {
      var items = DPE_DATA.filter(function (d) { return d.section === cat; });
      total += items.length;
      done += items.filter(function (d) { return studied[d.id]; }).length;
    });
    return { done: done, total: total, pct: total ? done / total : 0 };
  }

  function renderAcsCoverage() {
    var el = document.getElementById('acsCoverageList');
    el.innerHTML = ACS_TRACKER.map(function (group) {
      var groupCats = [];
      group.tasks.forEach(function (t) { groupCats = groupCats.concat(t.categories); });
      var overallPct = Math.round(taskCoverage(groupCats).pct * 100);
      var hasSubtasks = group.tasks.length > 1;
      var subtasksHtml = hasSubtasks ? group.tasks.map(function (t) {
        var pct = Math.round(taskCoverage(t.categories).pct * 100);
        return '<div class="portal-acs-subtask" data-cats="' + t.categories.join(',') + '">' +
          '<div class="portal-acs-subtask__head"><span class="code">' + t.code + '</span><span class="name">' + t.title + '</span><span class="pct">' + pct + '%</span></div>' +
          '<div class="portal-progress-bar"><div class="portal-progress-bar__fill" style="width:' + pct + '%"></div></div>' +
        '</div>';
      }).join('') : '';
      return '<div class="portal-acs-group" data-group="' + group.id + '">' +
        '<div class="portal-acs-row" data-cats="' + groupCats.join(',') + '">' +
          '<div class="portal-acs-row__head"><span class="name">' + group.label + '</span><span class="pct">' + overallPct + '%</span></div>' +
          '<div class="portal-progress-bar"><div class="portal-progress-bar__fill" style="width:' + overallPct + '%"></div></div>' +
        '</div>' +
        (hasSubtasks ? '<div class="portal-acs-subtasks" hidden>' + subtasksHtml + '</div>' : '') +
      '</div>';
    }).join('');

    el.querySelectorAll('.portal-acs-group').forEach(function (groupEl) {
      var headRow = groupEl.querySelector('.portal-acs-row');
      var subtasks = groupEl.querySelector('.portal-acs-subtasks');
      headRow.addEventListener('click', function () {
        if (subtasks) subtasks.hidden = !subtasks.hidden;
        else goToCategory(headRow.dataset.cats.split(',')[0]);
      });
    });
    el.querySelectorAll('.portal-acs-subtask').forEach(function (row) {
      row.addEventListener('click', function (e) {
        e.stopPropagation();
        goToCategory(row.dataset.cats.split(',')[0]);
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     QUESTION OF THE DAY
     ══════════════════════════════════════════════════════════════ */
  function dayOfYear() {
    var now = new Date();
    var start = new Date(now.getFullYear(), 0, 0);
    return Math.floor((now - start) / 86400000);
  }
  var qotdQuestion = null;
  // Question of the Day is deliberately free for every member (Retention
  // Sprint Tier 1) -- but DPE_DATA only ever gets populated for unlocked
  // members (loadPremiumContent() is a premium-only fetch, see get-
  // premium-content), so an unlocked member's question comes from the
  // already-loaded full bank client-side (no extra request), while a
  // locked member's comes from get_daily_question() (v68.sql), a
  // security-definer RPC that returns just today's single question
  // server-side without ever exposing the rest of the gated bank. Both
  // paths pick the exact same question for the exact same calendar day
  // (dayOfYear() % count here, extract(doy)::int % count server-side).
  function computeQotdQuestion() {
    if (DPE_DATA.length) {
      qotdQuestion = DPE_DATA[dayOfYear() % DPE_DATA.length];
      return Promise.resolve();
    }
    return apexSupabase.rpc('get_daily_question', { p_exam_type: 'private_pilot' }).then(function (res) {
      var row = res.data && res.data[0];
      qotdQuestion = row ? {
        id: row.id, sectionLabel: row.category_label,
        q: row.question, model: row.model_answer,
        evaluating: row.dpe_evaluating, application: row.real_world_application
      } : null;
    }).catch(function (err) { console.error('get_daily_question failed', err); qotdQuestion = null; });
  }

  function updateQotdButtons() {
    if (!qotdQuestion) return;
    var studiedBtn = document.getElementById('qotdStudiedBtn');
    var favBtn = document.getElementById('qotdFavBtn');
    var isStudied = !!studied[qotdQuestion.id];
    studiedBtn.textContent = isStudied ? '✓ Studied' : 'Mark as Studied';
    studiedBtn.classList.toggle('active', isStudied);
    favBtn.textContent = favorites[qotdQuestion.id] ? '★ Starred' : '☆ Star for review';
    favBtn.classList.toggle('active', !!favorites[qotdQuestion.id]);
    renderQotdCompletionState(isStudied);
  }

  // Sprint 1 -- the actual "done for today" state, driven by the same
  // real completion signal (portal_question_progress.completed via
  // toggleStudied()) as everything else on this card, not a separate
  // invented flag. Shown/hidden on every updateQotdButtons() call so it
  // stays correct across a toggle-back-off, not just the moment it's set.
  function renderQotdCompletionState(isStudied) {
    var el = document.getElementById('qotdCompletionState');
    if (!el) return;
    el.hidden = !isStudied;
    if (!isStudied) return;
    var s = computeStreaks();
    var lineEl = document.getElementById('qotdCompletionStreakLine');
    if (lineEl) lineEl.textContent = s.current >= 2 ? s.current + '-day training consistency.' : 'First step of your training consistency — keep it going tomorrow.';
  }

  // Hours until the next UTC calendar day -- matches get_daily_question()'s
  // own extract(doy from now()) rotation (supabase-portal-schema-v68.sql)
  // and the client-side dayOfYear() fallback above, so "new question in
  // X hours" is never off from when the question actually changes.
  // Informational only, no countdown-timer urgency styling -- brief
  // explicitly says not to manufacture urgency here.
  function hoursUntilNextQotd() {
    var now = new Date();
    var nextUtcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
    return Math.max(1, Math.round((nextUtcMidnight - now.getTime()) / 3600000));
  }

  function renderQotdStreakNote() {
    var el = document.getElementById('qotdStreakNote');
    if (!el) return;
    var s = computeStreaks();
    var streakLine = s.current >= 2
      ? "You're on a " + s.current + "-day streak. "
      : (s.current === 1 ? "Streak started today. " : '');
    el.innerHTML = escapeHtmlSafe(streakLine + 'New DPE question every day — come back tomorrow (unlocks in about ' + hoursUntilNextQotd() + 'h).') +
      // Growth Sprint section 6 -- a single, dismissable-by-ignoring nudge
      // toward the 7-Day Challenge, only shown before it's been started
      // (never after, so this doesn't compete with the challenge's own
      // dashboard card once a member is already using it).
      (loggedEventTypes['challenge_started'] ? '' :
        '<div style="margin-top:10px"><button type="button" id="qotdChallengeNudge" style="background:none;border:none;padding:0;color:var(--gold-light);font-size:13px;font-weight:600;cursor:pointer;text-decoration:underline">Want a structured plan? Start the 7-Day Checkride Challenge →</button></div>');
    var nudgeBtn = document.getElementById('qotdChallengeNudge');
    if (nudgeBtn) nudgeBtn.addEventListener('click', function () {
      var card = document.getElementById('challengeCard');
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function renderQotd() {
    if (!qotdQuestion) return;
    document.getElementById('qotdCategory').textContent = qotdQuestion.sectionLabel;
    document.getElementById('qotdQuestion').textContent = qotdQuestion.q;
    document.getElementById('qotdModel').textContent = qotdQuestion.model;
    document.getElementById('qotdEvaluating').textContent = qotdQuestion.evaluating;
    document.getElementById('qotdApplication').textContent = qotdQuestion.application;

    var alreadyRevealed = !!answeredCounts[qotdQuestion.id];
    document.getElementById('qotdPrompt').style.display = alreadyRevealed ? 'none' : '';
    document.getElementById('qotdAnswer').style.display = alreadyRevealed ? 'block' : 'none';
    updateQotdButtons();
    if (alreadyRevealed) renderQotdStreakNote();
  }

  document.getElementById('qotdRevealBtn').addEventListener('click', function () {
    if (!qotdQuestion) return;
    document.getElementById('qotdPrompt').style.display = 'none';
    document.getElementById('qotdAnswer').style.display = 'block';
    touchLastViewed(qotdQuestion.id);
    answeredCounts[qotdQuestion.id] = (answeredCounts[qotdQuestion.id] || 0) + 1;
    upsertRow('portal_question_progress', 'question_id', qotdQuestion.id, { answered_count: answeredCounts[qotdQuestion.id] });
    // touchLastViewed() above already bumped today's study day, so the
    // streak count here already reflects this reveal.
    renderQotdStreakNote();
  });
  document.getElementById('qotdStudiedBtn').addEventListener('click', function () {
    if (!qotdQuestion) return;
    toggleStudied(qotdQuestion.id);
    updateQotdButtons();
    renderProgress(); renderDashboardStats(); renderReadiness(); renderAcsCoverage(); renderWeakAreas(); renderDpeLibrary();
    // Sprint 1 canonical event -- fires only on the actual completion
    // transition (not on every render/reload of an already-studied
    // question, and not on the toggle-back-off), at the real DB write.
    if (studied[qotdQuestion.id] && window.apexTrack) {
      apexTrack('qotd_completed', { profile_id: member ? member.id : null, source: 'dashboard_qotd' });
    }
  });
  document.getElementById('qotdFavBtn').addEventListener('click', function () {
    if (!qotdQuestion) return;
    toggleFavorite(qotdQuestion.id);
    updateQotdButtons();
    renderDpeLibrary();
  });
  var qotdAnotherRoundBtn = document.getElementById('qotdAnotherRoundBtn');
  if (qotdAnotherRoundBtn) {
    // Optional continuation only -- reuses the existing Rapid Fire
    // launcher (startPractice('rapidfire'), defined below) rather than
    // building a second practice flow. Never forced, never auto-launched.
    qotdAnotherRoundBtn.addEventListener('click', function () { startPractice('rapidfire'); });
  }

  /* ══════════════════════════════════════════════════════════════
     CHECKRIDE MODE + DPE RAPID FIRE
     ══════════════════════════════════════════════════════════════ */
  var practiceState = null;

  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function formatTimer(ms) {
    var totalSec = Math.max(0, Math.ceil(ms / 1000));
    var m = Math.floor(totalSec / 60), s = totalSec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function startPractice(mode) {
    if (window.apexTrack) apexTrack('practice_started', { profile_id: member ? member.id : null, practice_mode: mode });
    var queue = shuffle(DPE_DATA);
    practiceState = {
      mode: mode,
      queue: mode === 'checkride' ? queue.slice(0, 20) : queue,
      index: 0,
      score: 0,
      answered: 0,
      seenIds: [],
      // Keyed by question_id, last self-rating wins -- a Rapid Fire session
      // can wrap around DPE_DATA and re-show a question, and
      // complete_mobile_practice_session() requires exactly one response
      // per distinct question_id, so this collapses re-shown questions to a
      // single response the same way question_ids below is deduped.
      responses: {},
      endTime: mode === 'rapidfire' ? Date.now() + 5 * 60 * 1000 : null,
      timerInterval: null
    };
    document.getElementById('practiceOverlay').hidden = false;
    renderPractice();
    if (mode === 'rapidfire') {
      practiceState.timerInterval = setInterval(function () {
        var remaining = practiceState.endTime - Date.now();
        var timerEl = document.getElementById('practiceTimer');
        if (timerEl) timerEl.textContent = formatTimer(remaining);
        if (remaining <= 0) { clearInterval(practiceState.timerInterval); endPractice(); }
      }, 1000);
    }
  }

  function currentPracticeQuestion() {
    if (practiceState.mode === 'rapidfire' && practiceState.index >= practiceState.queue.length) {
      practiceState.queue = practiceState.queue.concat(shuffle(DPE_DATA));
    }
    return practiceState.queue[practiceState.index];
  }

  function renderPractice() {
    var overlay = document.getElementById('practiceOverlay');
    var q = currentPracticeQuestion();
    var isCheckride = practiceState.mode === 'checkride';
    var totalLabel = isCheckride ? (practiceState.index + 1) + ' / 20' : practiceState.answered + ' answered';
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<button class="portal-practice-panel__close" id="practiceCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<div class="portal-practice-meta">' +
          '<span>' + (isCheckride ? 'Checkride Mode' : 'DPE Rapid Fire') + ' · ' + totalLabel + '</span>' +
          (practiceState.mode === 'rapidfire'
            ? '<span class="portal-practice-meta__timer" id="practiceTimer">' + formatTimer(practiceState.endTime - Date.now()) + '</span>'
            : '<span>Score: ' + practiceState.score + '</span>') +
        '</div>' +
        '<div class="portal-practice-question">' + q.q + '</div>' +
        '<div class="portal-practice-answer" id="practiceAnswerBox"><p>' + q.model + '</p></div>' +
        '<div class="portal-practice-actions" id="practiceActions">' +
          '<button class="btn btn--primary" id="practiceRevealBtn">Reveal Answer</button>' +
        '</div>' +
      '</div>';

    document.getElementById('practiceCloseBtn').addEventListener('click', closePractice);
    document.getElementById('practiceRevealBtn').addEventListener('click', revealPracticeAnswer);
    practiceState.seenIds.push(q.id);
  }

  function revealPracticeAnswer() {
    document.getElementById('practiceAnswerBox').classList.add('show');
    document.getElementById('practiceActions').innerHTML =
      '<button class="btn btn--correct" id="practiceCorrectBtn">✓ I got it</button>' +
      '<button class="btn btn--missed" id="practiceMissedBtn">✗ Missed it</button>';
    document.getElementById('practiceCorrectBtn').addEventListener('click', function () { advancePractice(true); });
    document.getElementById('practiceMissedBtn').addEventListener('click', function () { advancePractice(false); });
  }

  function advancePractice(correct) {
    var q = currentPracticeQuestion();
    practiceState.answered++;
    if (correct) practiceState.score++;
    practiceState.responses[q.id] = correct ? 'correct' : 'incorrect';
    practiceState.index++;
    if (practiceState.mode === 'checkride' && practiceState.index >= practiceState.queue.length) { endPractice(); return; }
    renderPractice();
  }

  // Rewired onto complete_mobile_practice_session() (Sprint 2) -- the same
  // RPC mobile-practice already uses, already granted to `authenticated`.
  // Insert now omits completed_at (the RPC's own final UPDATE sets it,
  // which is what fires the existing award_xp_on_practice_attempt trigger
  // -- verified to fire exactly once either way, see Sprint 2 report) and
  // collects per-question self_rating the RPC needs -- previously computed
  // in advancePractice() and discarded. bumpStudyDay(0) is intentionally
  // removed: it always added 0 seconds anyway, and the RPC's own
  // portal_study_activity upsert (attempt_size*45s via member_local_date())
  // is strictly more correct. checkrideModeDone/checkAchievements() stay
  // entirely client-side, run after the RPC returns.
  function endPractice() {
    if (practiceState.timerInterval) clearInterval(practiceState.timerInterval);
    var overlay = document.getElementById('practiceOverlay');
    var mode = practiceState.mode;
    var questionIds = Object.keys(practiceState.responses);
    var responsesArr = questionIds.map(function (qid) { return { question_id: qid, self_rating: practiceState.responses[qid] }; });
    var total = questionIds.length;
    var score = practiceState.score;

    function renderSummary(finalScore, finalTotal) {
      overlay.innerHTML =
        '<div class="portal-practice-panel"><div class="portal-practice-summary">' +
          '<div class="portal-practice-summary__score">' + finalScore + ' / ' + finalTotal + '</div>' +
          '<p>' + (mode === 'checkride' ? 'Checkride Mode complete.' : 'Rapid Fire session complete.') + ' Nice work.</p>' +
          '<div class="portal-practice-summary__actions">' +
            '<button class="btn btn--primary" id="practiceAgainBtn">Play Again</button>' +
            '<button class="btn btn--ghost" id="practiceExitBtn">Close</button>' +
          '</div>' +
        '</div></div>';
      document.getElementById('practiceAgainBtn').addEventListener('click', function () { startPractice(mode); });
      document.getElementById('practiceExitBtn').addEventListener('click', closePractice);
    }

    if (member && total > 0) {
      overlay.innerHTML = '<div class="portal-practice-panel"><div class="portal-practice-summary">' +
        '<p style="color:rgba(255,255,255,0.6);font-size:14px">Saving your results…</p>' +
      '</div></div>';
      apexSupabase.from('portal_practice_attempts').insert({
        profile_id: member.id, mode: mode, question_ids: questionIds, total: total
      }).select('id').single().then(function (insertRes) {
        if (insertRes.error || !insertRes.data) { renderSummary(score, total); return; }
        apexSupabase.rpc('complete_mobile_practice_session', {
          p_attempt_id: insertRes.data.id, p_responses: responsesArr
        }).then(function (rpcRes) {
          var row = rpcRes.data && rpcRes.data[0];
          var finalScore = row ? row.score : score;
          var finalTotal = row ? row.total : total;
          if (mode === 'checkride') { checkrideModeDone = true; checkAchievements(); }
          if (!rpcRes.error && window.apexTrack) {
            apexTrack('practice_completed', { profile_id: member.id, practice_mode: mode, score: finalScore, total: finalTotal });
          }
          // Sprint 4 Part 6 -- only after complete_mobile_practice_session()
          // (the evidence writer) has actually succeeded, never while it's
          // still in flight or on a failed attempt.
          if (!rpcRes.error) triggerReadinessRefresh();
          renderSummary(finalScore, finalTotal);
        });
      });
    } else {
      renderSummary(score, total);
    }
  }

  function closePractice() {
    if (practiceState && practiceState.timerInterval) clearInterval(practiceState.timerInterval);
    document.getElementById('practiceOverlay').hidden = true;
    practiceState = null;
  }

  document.getElementById('launchCheckrideMode').addEventListener('click', function () { startPractice('checkride'); });
  document.getElementById('launchRapidFire').addEventListener('click', function () { startPractice('rapidfire'); });

  /* ══════════════════════════════════════════════════════════════
     MY REVIEW QUEUE — REVIEW SESSION (Sprint 2)

     Retrieval-first, same overlay/self-rate shape as Practice above
     (reuses #practiceOverlay -- the two are mutually exclusive full-
     screen flows, never open at once). Reason/scheduling state lives in
     portal_review_items; the actual question/prompt content is never
     duplicated there -- it's re-read here from the same sources the rest
     of the portal already trusts (DPE_DATA for dpe_question,
     module_companion_content for the three Ground School source types).
     ══════════════════════════════════════════════════════════════ */
  var reviewSessionState = null;

  function moduleDefFor(moduleId) {
    return GUIDED_NOTES_MODULES.filter(function (m) { return m.moduleId === moduleId; })[0] || null;
  }

  // Never trust a stale reference (same principle as Recent Training,
  // Sprint 1): re-checks entitlement against CURRENT member state right
  // now, not whatever was true when the item was synced into
  // myReviewQueue. Backfills from other eligible due items so a launch
  // still gets a full session when some candidates fell out, and exits
  // to a clean caught-up state (never substitutes unrelated content) if
  // nothing eligible remains at all.
  function openReviewSession(candidateItems) {
    function isEntitled(it) {
      return it.source_type === 'dpe_question'
        ? !!(member && member.checkridePrepUnlocked)
        : hasModuleAccess(it.module_id);
    }

    var eligible = candidateItems.filter(isEntitled);
    if (eligible.length < 3) {
      var usedIds = {};
      eligible.forEach(function (it) { usedIds[it.id] = true; });
      myReviewQueue.filter(isEntitled).forEach(function (it) {
        if (!usedIds[it.id] && eligible.length < 7) { eligible.push(it); usedIds[it.id] = true; }
      });
    }
    if (!eligible.length) {
      toast("You're all caught up on reviews right now.");
      return;
    }
    eligible = eligible.slice(0, 7);

    var moduleIds = eligible.filter(function (it) { return it.source_type !== 'dpe_question'; })
      .map(function (it) { return it.module_id; })
      .filter(function (v, i, arr) { return v && arr.indexOf(v) === i; });

    Promise.all(moduleIds.map(function (mid) {
      var def = moduleDefFor(mid);
      return def ? fetchModuleCompanionContent(def.courseId, mid) : Promise.resolve(null);
    })).then(function (companions) {
      var contentByModule = {};
      moduleIds.forEach(function (mid, i) { contentByModule[mid] = companions[i]; });

      var items = eligible.map(function (it) { return reviewItemDisplayContent(it, contentByModule); })
        .filter(function (x) { return !!x; });

      if (!items.length) {
        toast("You're all caught up on reviews right now.");
        return;
      }

      reviewSessionState = { items: items, index: 0, reinforced: 0, needsPass: 0 };
      if (window.apexTrack) apexTrack('review_session_started', { item_count: items.length });
      document.getElementById('practiceOverlay').hidden = false;
      renderReviewSessionItem();
    });
  }

  // Resolves one portal_review_items row into displayable retrieval-first
  // content: {reviewItemId, sourceType, title, prompt, revealHtml}.
  // Returns null (skipped, not substituted) if the underlying content is
  // no longer reachable -- e.g. a module's authored content changed --
  // rather than showing a broken/empty card.
  function reviewItemDisplayContent(item, contentByModule) {
    if (item.source_type === 'dpe_question') {
      var q = DPE_DATA.filter(function (d) { return d.id === item.source_id; })[0];
      if (!q) return null;
      var catLabel = item.acs_category && CATEGORY_META[item.acs_category] ? CATEGORY_META[item.acs_category].label : 'DPE Question';
      return { reviewItemId: item.id, sourceType: item.source_type, title: catLabel, prompt: q.q, revealHtml: '<p>' + q.model + '</p>' };
    }

    var companion = contentByModule[item.module_id];
    var moduleDef = moduleDefFor(item.module_id);
    var moduleLabel = moduleDef ? moduleDef.moduleLabel.split(' · ')[1] : item.module_id;
    if (!companion || !companion.content) return null;

    if (item.source_type === 'module_quiz_question') {
      var quizQ = (companion.quiz || []).filter(function (qq) { return qq.id === item.source_id; })[0];
      if (!quizQ) return null;
      return { reviewItemId: item.id, sourceType: item.source_type, title: 'Module Quiz — ' + moduleLabel, prompt: quizQ.prompt, revealHtml: '<p>' + quizQ.model_answer + '</p>' };
    }

    if (item.source_type === 'checkride_corner') {
      var cc = (companion.content.checkrideCorner || []).filter(function (c) { return c.id === item.source_id; })[0];
      if (!cc) return null;
      return { reviewItemId: item.id, sourceType: item.source_type, title: 'Checkride Corner — ' + moduleLabel, prompt: cc.question,
        revealHtml: '<p>Talk through your answer out loud, then rate yourself below. Want to see your saved notes first? <a href="#ground-school" data-review-view-notes data-module-id="' + item.module_id + '" style="color:var(--gold)">Open ' + moduleLabel + '</a>.</p>' };
    }

    if (item.source_type === 'scenario' && companion.content.scenario) {
      return { reviewItemId: item.id, sourceType: item.source_type, title: 'Scenario Workshop — ' + moduleLabel, prompt: companion.content.scenario.narrative,
        revealHtml: '<p>Walk through how you\'d respond, then rate yourself below. Full worksheet: <a href="#ground-school" data-review-view-notes data-module-id="' + item.module_id + '" style="color:var(--gold)">Open ' + moduleLabel + '</a>.</p>' };
    }

    return null;
  }

  // Sprint 4 Part 5 -- a proper canonical UUID v4, not the non-UUID-
  // shaped fallback analytics-events.js uses for its own anon id (that
  // fallback wouldn't cast to the RPC's `uuid` parameter type). Prefers
  // crypto.randomUUID(); falls back to crypto.getRandomValues(), then
  // Math.random() only as a last resort, but always emits valid
  // RFC 4122 v4 formatting either way.
  function generateUuidV4() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var bytes = new Array(16);
    if (window.crypto && crypto.getRandomValues) {
      var arr = new Uint8Array(16);
      crypto.getRandomValues(arr);
      for (var i = 0; i < 16; i++) bytes[i] = arr[i];
    } else {
      for (var i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = bytes.map(function (b) { return ('0' + b.toString(16)).slice(-2); });
    return hex.slice(0, 4).join('') + '-' + hex.slice(4, 6).join('') + '-' + hex.slice(6, 8).join('') + '-' + hex.slice(8, 10).join('') + '-' + hex.slice(10, 16).join('');
  }

  function renderReviewSessionItem() {
    var overlay = document.getElementById('practiceOverlay');
    var s = reviewSessionState;
    var item = s.items[s.index];
    // The idempotency key belongs to this logical review attempt, not to
    // the DOM -- generated once, the first time this index is rendered,
    // and cached on the item object itself so any later re-render of the
    // SAME index (e.g. a retry after an ambiguous network failure) reuses
    // it rather than minting a new one. A genuinely new scheduled review
    // of the same source question later gets a fresh item object from
    // openReviewSession()'s own fresh query, so it naturally gets a fresh
    // key with no special-casing needed here.
    if (!item.submissionKey) item.submissionKey = generateUuidV4();
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<button class="portal-practice-panel__close" id="reviewCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<div class="portal-practice-meta"><span>' + escapeHtmlSafe(item.title) + ' · Review ' + (s.index + 1) + ' / ' + s.items.length + '</span></div>' +
        '<div class="portal-practice-question">' + item.prompt + '</div>' +
        '<div class="portal-practice-answer" id="reviewAnswerBox">' + item.revealHtml + '</div>' +
        '<div class="portal-practice-actions" id="reviewActions">' +
          '<button class="btn btn--primary" id="reviewRevealBtn">Reveal</button>' +
        '</div>' +
      '</div>';
    document.getElementById('reviewCloseBtn').addEventListener('click', closeReviewSession);
    document.getElementById('reviewRevealBtn').addEventListener('click', function () {
      document.getElementById('reviewAnswerBox').classList.add('show');
      renderReviewActions();
    });
  }

  function renderReviewActions() {
    document.getElementById('reviewActions').innerHTML =
      '<button class="btn btn--correct" id="reviewReinforcedBtn">✓ Reinforced</button>' +
      '<button class="btn btn--missed" id="reviewNeedsPassBtn">Needs Another Pass</button>';
    document.getElementById('reviewReinforcedBtn').addEventListener('click', function () { advanceReviewSession('reinforced'); });
    document.getElementById('reviewNeedsPassBtn').addEventListener('click', function () { advanceReviewSession('needs_another_pass'); });
  }

  // Network-ambiguous failure: the request may or may not have actually
  // committed server-side before the response was lost. Never advance,
  // never regenerate item.submissionKey -- a Retry reuses the exact same
  // logical submission, so if the first attempt DID commit, the server's
  // idempotency ledger replays that stored result with zero side effects
  // repeated; if it didn't commit, Retry performs the real write once.
  function showReviewRetryState(outcome) {
    var actionsEl = document.getElementById('reviewActions');
    if (!actionsEl) return;
    actionsEl.innerHTML =
      '<p style="color:rgba(255,255,255,0.55);font-size:13px;margin:0 0 10px;flex-basis:100%">Connection issue -- your answer wasn\'t confirmed. Tap to try again.</p>' +
      '<button class="btn btn--primary" id="reviewRetryBtn">Retry</button>';
    document.getElementById('reviewRetryBtn').addEventListener('click', function () { advanceReviewSession(outcome); });
  }

  function advanceReviewSession(outcome) {
    var s = reviewSessionState;
    var item = s.items[s.index];
    var reinforcedBtn = document.getElementById('reviewReinforcedBtn');
    var needsPassBtn = document.getElementById('reviewNeedsPassBtn');
    var retryBtn = document.getElementById('reviewRetryBtn');
    if (reinforcedBtn) reinforcedBtn.disabled = true;
    if (needsPassBtn) needsPassBtn.disabled = true;
    if (retryBtn) retryBtn.disabled = true;

    apexSupabase.rpc('record_review_outcome', {
      p_review_item_id: item.reviewItemId, p_outcome: outcome, p_idempotency_key: item.submissionKey
    }).then(function (res) {
      if (res.error || !res.data) { showReviewRetryState(outcome); return; }
      // A single flag gates every side effect so a late-arriving
      // duplicate response (a genuinely concurrent retry, or the
      // original request finally resolving after a Retry already
      // succeeded) can never double-apply the session tally, analytics,
      // or the readiness refresh trigger -- checked in addition to the
      // server's own was_replay flag, which only tells us the SERVER
      // side-effects were deduped, not whether THIS client has already
      // reacted to them once.
      if (!item.processed) {
        item.processed = true;
        if (outcome === 'reinforced') s.reinforced++; else s.needsPass++;
        if (window.apexTrack) apexTrack('review_item_completed', { source_type: item.sourceType, result: outcome });
        triggerReadinessRefresh();
      }
      s.index++;
      if (s.index >= s.items.length) { endReviewSession(); return; }
      renderReviewSessionItem();
    }).catch(function () { showReviewRetryState(outcome); });
  }

  function endReviewSession() {
    var s = reviewSessionState;
    var overlay = document.getElementById('practiceOverlay');
    overlay.innerHTML =
      '<div class="portal-practice-panel"><div class="portal-practice-summary">' +
        '<div class="portal-practice-summary__score">' + s.reinforced + ' / ' + s.items.length + '</div>' +
        '<p>Review session complete. ' + s.reinforced + ' reinforced' + (s.needsPass ? ', ' + s.needsPass + ' flagged for another pass soon' : '') + '.</p>' +
        '<div class="portal-practice-summary__actions">' +
          '<button class="btn btn--ghost" id="reviewExitBtn">Close</button>' +
        '</div>' +
      '</div></div>';
    if (window.apexTrack) apexTrack('review_session_completed', { reviewed_count: s.items.length, reinforced_count: s.reinforced });
    document.getElementById('reviewExitBtn').addEventListener('click', closeReviewSession);
    loadReviewQueue().then(function () { renderMyTraining(); renderReviewQueueWidget(); });
  }

  function closeReviewSession() {
    document.getElementById('practiceOverlay').hidden = true;
    reviewSessionState = null;
  }

  /* ══════════════════════════════════════════════════════════════
     ACHIEVEMENTS
     ══════════════════════════════════════════════════════════════ */
  // Base achievements, tagged with a category for the grouped Logbook
  // view (renderAchievements below). Categories loosely follow the
  // product's "Collections" taxonomy (milestone / consistency / acs /
  // scenarios) -- only what's derivable from real, already-loaded data;
  // no fabricated per-topic badges (a "METAR Decoder" badge, say) that
  // don't map to an actual verified piece of content.
  var ACHIEVEMENT_DEFS = [
    { key: 'first_question', icon: '🥇', label: 'First Question Completed', category: 'milestone', test: function () { return DPE_DATA.some(function (d) { return studied[d.id]; }); } },
    { key: 'fifty_questions', icon: '5️⃣0️⃣', label: '50 Questions Completed', category: 'milestone', test: function () { return DPE_DATA.filter(function (d) { return studied[d.id]; }).length >= 50; } },
    { key: 'hundred_questions', icon: '💯', label: '100 Questions Completed', category: 'milestone', test: function () { return DPE_DATA.filter(function (d) { return studied[d.id]; }).length >= 100; } },
    { key: 'seven_day_streak', icon: '🔥', label: '7 Day Streak', category: 'consistency', test: function () { return computeStreaks().longest >= 7; } },
    { key: 'checkride_mode_completed', icon: '🎯', label: 'Checkride Mode Completed', category: 'milestone', test: function () { return checkrideModeDone; } },
    { key: 'all_scenarios_complete', icon: '🧭', label: 'All Scenarios Complete', category: 'scenarios', test: function () { return SCENARIOS.length > 0 && SCENARIOS.every(function (s) { return studied[s.id]; }); } }
  ];

  var ACHIEVEMENT_CATEGORY_LABELS = { milestone: 'Milestones', consistency: 'Consistency', acs: 'ACS Areas', scenarios: 'Scenarios' };

  // One achievement per real ACS category (CATEGORY_META, loaded from
  // dpe_categories server-side) rather than hand-picking a subset --
  // this is a direct generalization of the achievement this replaced
  // (all_weather_complete, which only ever covered one category) to
  // every category the question bank actually has, so every real Area
  // of Operation gets its own "collection" to complete.
  function acsAchievementDefs() {
    return Object.keys(CATEGORY_META).map(function (cat) {
      return {
        key: 'acs_complete_' + cat,
        icon: '📘',
        label: 'All ' + CATEGORY_META[cat].label + ' Questions Complete',
        category: 'acs',
        test: function () { return categoryPct(cat) >= 1; }
      };
    });
  }

  function allAchievementDefs() {
    return ACHIEVEMENT_DEFS.concat(acsAchievementDefs());
  }

  /* ══════════════════════════════════════════════════════════════
     STUDY ANALYTICS — heatmap + weekly bar chart, both derived
     entirely from studyDays (date -> seconds), already loaded via
     portal_study_activity. No new tables, no new tracking.
     ══════════════════════════════════════════════════════════════ */
  function dateStr(d) {
    function pad(n) { return n < 10 ? '0' + n : '' + n; }
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function renderStudyHeatmap() {
    var el = document.getElementById('studyHeatmap');
    if (!el) return;
    var WEEKS = 12;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    // Start on the Sunday on/before (today - 11 weeks) so the grid lines up
    // into full weekly columns, GitHub-contribution-graph style.
    var start = new Date(today);
    start.setDate(start.getDate() - (WEEKS - 1) * 7 - today.getDay());

    var cols = [];
    for (var w = 0; w < WEEKS; w++) {
      var col = [];
      for (var d = 0; d < 7; d++) {
        var day = new Date(start);
        day.setDate(day.getDate() + w * 7 + d);
        var key = dateStr(day);
        var seconds = studyDays[key] || 0;
        var level = seconds <= 0 ? 0 : seconds < 600 ? 1 : seconds < 1800 ? 2 : 3;
        col.push({ date: day, key: key, seconds: seconds, level: level, future: day > today });
      }
      cols.push(col);
    }

    el.innerHTML = '<div class="portal-heatmap">' + cols.map(function (col) {
      return '<div class="portal-heatmap__col">' + col.map(function (cell) {
        if (cell.future) return '<div class="portal-heatmap__cell portal-heatmap__cell--future"></div>';
        var mins = Math.round(cell.seconds / 60);
        var title = cell.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ': ' + (mins > 0 ? mins + ' min studied' : 'no activity');
        return '<div class="portal-heatmap__cell portal-heatmap__cell--' + cell.level + '" title="' + title + '"></div>';
      }).join('') + '</div>';
    }).join('') + '</div>' +
    '<div class="portal-heatmap__legend"><span>Less</span>' +
      '<span class="portal-heatmap__cell portal-heatmap__cell--0"></span>' +
      '<span class="portal-heatmap__cell portal-heatmap__cell--1"></span>' +
      '<span class="portal-heatmap__cell portal-heatmap__cell--2"></span>' +
      '<span class="portal-heatmap__cell portal-heatmap__cell--3"></span>' +
    '<span>More</span></div>';
  }

  function renderWeeklyActivityChart() {
    var el = document.getElementById('weeklyActivityChart');
    if (!el) return;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var days = [];
    for (var i = 6; i >= 0; i--) {
      var day = new Date(today);
      day.setDate(day.getDate() - i);
      var seconds = studyDays[dateStr(day)] || 0;
      days.push({ label: day.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 1), minutes: Math.round(seconds / 60) });
    }
    var maxMin = Math.max.apply(null, days.map(function (d) { return d.minutes; }).concat([1]));
    var totalMin = days.reduce(function (sum, d) { return sum + d.minutes; }, 0);

    el.innerHTML = '<div class="portal-weekchart">' + days.map(function (d) {
      var pct = Math.max(4, Math.round((d.minutes / maxMin) * 100));
      return '<div class="portal-weekchart__bar-wrap" title="' + d.minutes + ' min">' +
        '<div class="portal-weekchart__bar" style="height:' + pct + '%"></div>' +
        '<span class="portal-weekchart__label">' + d.label + '</span>' +
      '</div>';
    }).join('') + '</div>' +
    '<p class="portal-weekchart__total">' + totalMin + ' minutes studied this week</p>';
  }

  var achievementRarity = {}; // achievement_key -> pct_earned (0-1), fetched once

  function renderAchievements() {
    var defs = allAchievementDefs();
    var byCategory = {};
    defs.forEach(function (def) {
      (byCategory[def.category] = byCategory[def.category] || []).push(def);
    });

    var html = Object.keys(byCategory).map(function (cat) {
      var defsInCat = byCategory[cat];
      var earnedCount = defsInCat.filter(function (d) { return !!earnedAchievements[d.key]; }).length;
      var cards = defsInCat.map(function (def) {
        var earned = !!earnedAchievements[def.key];
        var rarity = achievementRarity[def.key];
        var rarityLabel = (typeof rarity === 'number') ? Math.round(rarity * 100) + '% of pilots' : '';
        return '<div class="portal-achievement' + (earned ? ' earned' : '') + '" title="' + (rarityLabel || def.label) + '">' +
          '<div class="portal-achievement__icon">' + def.icon + '</div>' +
          '<div class="portal-achievement__label">' + def.label + '</div>' +
          (rarityLabel ? '<div class="portal-achievement__rarity">' + rarityLabel + '</div>' : '') +
        '</div>';
      }).join('');
      return '<div class="portal-achievements-category">' +
        '<div class="portal-achievements-category__head">' + (ACHIEVEMENT_CATEGORY_LABELS[cat] || cat) + ' <span>' + earnedCount + '/' + defsInCat.length + '</span></div>' +
        '<div class="portal-achievements">' + cards + '</div>' +
      '</div>';
    }).join('');

    // Rendered in two places: Account Management (original location) and
    // Readiness & Analytics (Progress page) -- same data, same markup,
    // just surfaced somewhere students actually look instead of buried
    // only in account settings.
    ['achievementsGrid', 'achievementsGridProgress'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = html;
    });
  }

  var CADENCE_LABELS = { weekly: 'This Week', monthly: 'This Month', seasonal: 'Seasonal Event' };

  // Missions and progress are both server-computed (missions/
  // member_mission_progress, refreshed by refresh_mission_progress() on
  // the lifecycle cron -- supabase-portal-schema-v50.sql) -- this just
  // reads and renders, same trust boundary as everything else fetched
  // from these RLS-protected tables.
  function renderMissions() {
    var el = document.getElementById('missionsList');
    if (!el || !member) return;
    var today = getTodayStr();
    apexSupabase.from('missions').select('*').lte('starts_on', today).gte('ends_on', today).order('cadence').then(function (missionsRes) {
      // Apex Advantage Membership isn't public yet (admin-only preview,
      // see renderAdminIfApplicable/enforceAskAndrewAccess) -- showing a
      // "Requires Membership" mission to a regular member would advertise
      // an unreleased product before it's ready. Admin still sees these
      // so Andrew can test the mission before launch.
      var missions = (missionsRes.data || []).filter(function (m) {
        return !m.is_premium_only || (member && member.role === 'admin');
      });
      if (!missions.length) {
        el.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">No missions are active right now — check back soon.</p>';
        return;
      }
      apexSupabase.from('member_mission_progress').select('mission_id, progress, target, completed_at').eq('profile_id', member.id).then(function (progressRes) {
        var progressByMission = {};
        (progressRes.data || []).forEach(function (p) { progressByMission[p.mission_id] = p; });

        el.innerHTML = missions.map(function (m) {
          var p = progressByMission[m.id];
          // Premium-only missions are skipped entirely by refresh_mission_
          // progress() (v51) for a profile with no active Membership --
          // no progress row means "not eligible", not "0% done".
          var membershipLocked = m.is_premium_only && !p;
          var progress = p ? p.progress : 0;
          var target = p ? p.target : 1;
          var pct = Math.min(100, Math.round((progress / Math.max(target, 1)) * 100));
          var done = !!(p && p.completed_at);
          return '<div class="portal-card portal-mission' + (done ? ' portal-mission--done' : '') + '" style="margin-bottom:16px">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:8px">' +
              '<div>' +
                '<span class="portal-header__eyebrow">' + (CADENCE_LABELS[m.cadence] || m.cadence) + (m.is_premium_only ? ' · Membership' : '') + '</span>' +
                '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-top:6px">' + m.title + '</h3>' +
              '</div>' +
              '<span style="color:#F4B400;font-size:13px;font-weight:700;white-space:nowrap">' + (done ? '✓ Complete' : '+' + m.xp_reward + ' XP') + '</span>' +
            '</div>' +
            (m.description ? '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:12px">' + m.description + '</p>' : '') +
            (membershipLocked
              ? '<p style="color:rgba(244,180,0,0.7);font-size:12.5px">🔒 Requires Apex Advantage Membership — <a href="#membership" onclick="window.apexShowSection(\'membership\');return false" style="color:#F4B400">see All-Access enrollment</a></p>'
              : '<div class="portal-progress-bar"><div class="portal-progress-bar__fill" style="width:' + pct + '%"></div></div>' +
                '<p style="color:rgba(255,255,255,0.4);font-size:12px;margin-top:6px">' + Math.min(progress, target) + ' / ' + target + '</p>') +
            (m.premium_reward ? '<p style="color:rgba(244,180,0,0.7);font-size:12px;margin-top:6px">🏆 ' + m.premium_reward + '</p>' : '') +
          '</div>';
        }).join('');
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     PILOT JOURNEY — real aviation progress, separate from XP.
     journey_milestone_types is a reference table (v52), not a
     hardcoded list here, so a future certificate/rating just needs a
     new row server-side, never a client code change. Verification
     (self-reported vs instructor/Apex verified) is decided entirely
     server-side (trg_protect_milestone_verification) -- this code
     never has a path to mark its own entry verified.
     ══════════════════════════════════════════════════════════════ */
  var VERIFICATION_BADGES = {
    self_reported: '<span style="color:rgba(255,255,255,0.4);font-size:11px">Self-reported</span>',
    instructor_verified: '<span style="color:#4ade80;font-size:11px">✓ Instructor Verified</span>',
    apex_verified: '<span style="color:#F4B400;font-size:11px">✓ Apex Verified</span>',
  };

  function openMilestoneForm(milestoneType, existing) {
    var overlay = document.getElementById('passedOverlay');
    overlay.hidden = false;
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<button class="portal-practice-panel__close" id="journeyFormCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<h3 style="color:#fff;font-size:18px;font-weight:700;margin-bottom:18px">' + milestoneType.label + '</h3>' +
        '<div class="form-group" style="margin-bottom:14px"><label style="font-size:13px;font-weight:600;color:rgba(255,255,255,0.6);display:block;margin-bottom:6px">Date</label>' +
          '<input type="date" id="journeyFormDate" value="' + (existing ? existing.achieved_on : getTodayStr()) + '" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none" /></div>' +
        '<div class="form-group" style="margin-bottom:14px"><label style="font-size:13px;font-weight:600;color:rgba(255,255,255,0.6);display:block;margin-bottom:6px">Notes (optional)</label>' +
          '<textarea id="journeyFormNotes" rows="2" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none;resize:vertical">' + (existing && existing.notes ? escapeHtmlSafe(existing.notes) : '') + '</textarea></div>' +
        '<div class="form-group" style="margin-bottom:20px"><label style="font-size:13px;font-weight:600;color:rgba(255,255,255,0.6);display:block;margin-bottom:6px">Reflection (optional) — how did it feel?</label>' +
          '<textarea id="journeyFormReflection" rows="3" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none;resize:vertical">' + (existing && existing.reflection ? escapeHtmlSafe(existing.reflection) : '') + '</textarea></div>' +
        '<button class="btn btn--primary btn--full" id="journeyFormSaveBtn">Save Milestone</button>' +
      '</div>';
    document.getElementById('journeyFormCloseBtn').addEventListener('click', function () { overlay.hidden = true; });
    document.getElementById('journeyFormSaveBtn').addEventListener('click', function () {
      var achievedOn = document.getElementById('journeyFormDate').value || getTodayStr();
      var notes = document.getElementById('journeyFormNotes').value.trim();
      var reflection = document.getElementById('journeyFormReflection').value.trim();
      apexSupabase.from('member_milestones').upsert({
        profile_id: member.id,
        milestone_key: milestoneType.milestone_key,
        achieved_on: achievedOn,
        notes: notes || null,
        reflection: reflection || null,
      }, { onConflict: 'profile_id,milestone_key' }).then(function (res) {
        if (res.error) { toast('Could not save: ' + res.error.message); return; }
        overlay.hidden = true;
        toast('🎉 Milestone logged: ' + milestoneType.label);
        renderPilotJourney();
      });
    });
  }

  function renderPilotJourney() {
    var el = document.getElementById('pilotJourneyList');
    if (!el || !member) return;
    Promise.all([
      apexSupabase.from('journey_milestone_types').select('*').order('sort_order'),
      apexSupabase.from('member_milestones').select('*').eq('profile_id', member.id),
    ]).then(function (results) {
      var types = results[0].data || [];
      var logged = {};
      (results[1].data || []).forEach(function (m) { logged[m.milestone_key] = m; });

      el.innerHTML = types.map(function (t) {
        var m = logged[t.milestone_key];
        if (m) {
          var dateLabel = new Date(m.achieved_on + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
          return '<div class="portal-card" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:flex-start;gap:12px">' +
            '<div>' +
              '<h3 style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:3px">✓ ' + t.label + '</h3>' +
              '<p style="color:rgba(255,255,255,0.45);font-size:12.5px;margin-bottom:4px">' + dateLabel + '</p>' +
              (m.notes ? '<p style="color:rgba(255,255,255,0.5);font-size:12.5px;margin-bottom:4px">' + escapeHtmlSafe(m.notes) + '</p>' : '') +
              (VERIFICATION_BADGES[m.verification_status] || '') +
            '</div>' +
            '<button class="btn-link-journey" data-edit-milestone="' + t.milestone_key + '" style="background:none;border:none;color:#F4B400;font-size:12.5px;cursor:pointer;white-space:nowrap">Edit</button>' +
          '</div>';
        }
        return '<div class="portal-card" style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:12px;opacity:0.55">' +
          '<h3 style="color:#fff;font-size:14.5px;font-weight:600">' + t.label + '</h3>' +
          '<button class="btn btn--ghost" data-log-milestone="' + t.milestone_key + '" style="white-space:nowrap;padding:8px 14px;font-size:12.5px">Log This Milestone</button>' +
        '</div>';
      }).join('');

      el.querySelectorAll('[data-log-milestone]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var t = types.find(function (x) { return x.milestone_key === btn.dataset.logMilestone; });
          if (t) openMilestoneForm(t, null);
        });
      });
      el.querySelectorAll('[data-edit-milestone]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var key = btn.dataset.editMilestone;
          var t = types.find(function (x) { return x.milestone_key === key; });
          if (t) openMilestoneForm(t, logged[key]);
        });
      });
    });
  }

  function loadAchievementRarity() {
    apexSupabase.rpc('get_achievement_rarity').then(function (res) {
      (res.data || []).forEach(function (r) { achievementRarity[r.achievement_key] = r.pct_earned; });
      renderAchievements();
    });
  }

  function checkAchievements() {
    if (!DPE_DATA.length) return; // not unlocked yet — nothing meaningful to check (avoids vacuous-true achievement tests like .every() on an empty array)
    var newlyEarned = [];
    allAchievementDefs().forEach(function (def) {
      if (earnedAchievements[def.key] || !def.test()) return;
      earnedAchievements[def.key] = true;
      newlyEarned.push(def);
      if (member) apexSupabase.from('portal_achievements').upsert({ profile_id: member.id, achievement_key: def.key }, { onConflict: 'profile_id,achievement_key' });
    });
    if (newlyEarned.length) {
      renderAchievements();
      toast('🏅 Achievement unlocked: ' + newlyEarned[0].label);
    }
  }

  /* ══════════════════════════════════════════════════════════════
     ADMIN ANALYTICS (role = admin only)
     ══════════════════════════════════════════════════════════════ */
  function metricCard(label, value) {
    return '<div class="portal-card portal-stat"><div class="portal-stat__value">' + value + '</div><div class="portal-stat__label">' + label + '</div></div>';
  }
  function adminTable(rows, keyField, valField) {
    if (!rows.length) return '<p style="color:rgba(255,255,255,0.4);font-size:13px">No data yet.</p>';
    return '<table class="portal-admin-table"><tbody>' + rows.map(function (r) {
      return '<tr><td>' + r[keyField] + '</td><td>' + r[valField] + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  // DPE content CMS state (Phase 4) — held in memory and patched locally
  // after each save/delete rather than re-fetched from Supabase every
  // time, same lightweight-update pattern already used for the Ask
  // Andrew/testimonial/referral inboxes above.
  var cmsCategories = [];
  var cmsQuestions = [];
  var cmsActiveCategory = null;

  function loadAdminDashboard() {
    var el = document.getElementById('adminDashboard');
    Promise.all([
      apexSupabase.from('profiles').select('id', { count: 'exact', head: true }),
      apexSupabase.from('invoices').select('amount_cents,status'),
      apexSupabase.from('portal_question_progress').select('question_id,completed,favorited'),
      apexSupabase.from('portal_scenario_progress').select('scenario_id,viewed_count'),
      apexSupabase.from('portal_study_activity').select('profile_id,activity_date,seconds'),
      apexSupabase.from('portal_question_discussions').select('*').eq('status', 'open').order('created_at', { ascending: false }),
      apexSupabase.from('portal_testimonials').select('*').eq('status', 'pending').order('created_at', { ascending: false }),
      apexSupabase.from('portal_referrals').select('*').order('created_at', { ascending: false }).limit(20),
      apexSupabase.from('profiles').select('id,full_name,email,created_at,checkride_prep_unlocked'),
      apexSupabase.from('dpe_categories').select('*').order('sort_order'),
      apexSupabase.from('dpe_questions').select('*').order('sort_order'),
      apexSupabase.from('portal_access_purchases').select('tier,amount_cents,created_at'),
      apexSupabase.from('ground_registrations').select('payment_status,amount_cents,profile_id,registered_at')
    ]).then(function (results) {
      var totalUsers = results[0].count || 0;
      var invoices = results[1].data || [];
      var paidInvoices = invoices.filter(function (i) { return i.status === 'paid'; });
      var totalRevenueCents = paidInvoices.reduce(function (sum, i) { return sum + (i.amount_cents || 0); }, 0);

      var qRows = results[2].data || [];
      var questionsCompleted = qRows.filter(function (r) { return r.completed; }).length;
      var favByQuestion = {};
      qRows.forEach(function (r) { if (r.favorited) favByQuestion[r.question_id] = (favByQuestion[r.question_id] || 0) + 1; });
      var mostDifficult = Object.keys(favByQuestion).map(function (id) {
        var q = DPE_DATA.filter(function (d) { return d.id === id; })[0];
        return { q: q ? q.q : id, count: favByQuestion[id] };
      }).sort(function (a, b) { return b.count - a.count; }).slice(0, 5);

      var sRows = results[3].data || [];
      var viewsByScenario = {};
      sRows.forEach(function (r) { viewsByScenario[r.scenario_id] = (viewsByScenario[r.scenario_id] || 0) + (r.viewed_count || 0); });
      var mostViewedScenarios = Object.keys(viewsByScenario).map(function (id) {
        var s = SCENARIOS.filter(function (x) { return x.id === id; })[0];
        return { title: s ? s.title : id, views: viewsByScenario[id] };
      }).sort(function (a, b) { return b.views - a.views; }).slice(0, 5);

      var actRows = results[4].data || [];
      var totalSeconds = actRows.reduce(function (sum, r) { return sum + (r.seconds || 0); }, 0);
      var activeUsers30d = {};
      var cutoff = Date.now() - 30 * 24 * 3600 * 1000;
      actRows.forEach(function (r) { if (new Date(r.activity_date).getTime() >= cutoff) activeUsers30d[r.profile_id] = true; });

      var openDiscussions = results[5].data || [];
      var pendingTestimonials = results[6].data || [];
      var recentReferrals = results[7].data || [];
      var profileMap = {};
      (results[8].data || []).forEach(function (p) { profileMap[p.id] = p; });
      cmsCategories = results[9].data || [];
      cmsQuestions = results[10].data || [];
      if (!cmsActiveCategory || !cmsCategories.some(function (c) { return c.id === cmsActiveCategory; })) {
        cmsActiveCategory = cmsCategories.length ? cmsCategories[0].id : null;
      }

      /* ── Phase 5: Funnel & Revenue ──────────────────────────────
         Revenue/funnel counts are read directly from
         portal_access_purchases/ground_registrations/invoices rather
         than portal_events -- ANALYTICS_EVENT_MAP.md's own
         recommendation, since portal_events undercounts anything that
         only ever fired client-side (see Phase 3). Ground school
         revenue lives in ground_registrations, not invoices -- adding
         it here fixes what would otherwise be a silently incomplete
         "total revenue" figure (invoices alone only ever contained
         Checkride Prep purchases + manual tuition, never ground school). */
      var purchases = results[11].data || [];
      var foundingUnlocks = purchases.filter(function (p) { return p.tier === 'founding'; }).length;
      var standardUnlocks = purchases.filter(function (p) { return p.tier === 'standard'; }).length;
      var premiumRevenueCents = purchases.reduce(function (sum, p) { return sum + (p.amount_cents || 0); }, 0);
      var conversionRate = totalUsers ? Math.round((purchases.length / totalUsers) * 100) : 0;

      var groundRegs = results[12].data || [];
      var paidGroundRegs = groundRegs.filter(function (r) { return r.payment_status === 'paid'; });
      var groundRevenueCents = paidGroundRegs.reduce(function (sum, r) { return sum + (r.amount_cents || 0); }, 0);

      // totalRevenueCents (paid invoices) already includes every premium
      // unlock's mirrored invoice row -- add ground school revenue
      // alongside it, not premiumRevenueCents too, or unlocks would be
      // double-counted.
      var combinedRevenueCents = totalRevenueCents + groundRevenueCents;

      /* ── Phase 5: Retention (Day 1/7/30) + streak distribution ───
         Cohort-based, derived straight from profiles.created_at +
         portal_study_activity -- no new instrumentation needed, per
         ANALYTICS_EVENT_MAP.md. Uses UTC "today" throughout (both for
         the cohort math and the streak walk-back) purely for internal
         consistency across profiles in different browser timezones;
         activity_date itself was written using each member's own
         browser-local date client-side, so this is the same
         one-day-fuzziness approximation already documented in
         RETENTION_SYSTEM.md for the lifecycle email job -- a coarse
         aggregate metric, not a per-member-exact one. */
      var allProfiles = results[8].data || [];
      var actByProfile = {};
      actRows.forEach(function (r) {
        if (!actByProfile[r.profile_id]) actByProfile[r.profile_id] = {};
        actByProfile[r.profile_id][r.activity_date] = true;
      });
      function utcDateKey(d) { return d.toISOString().slice(0, 10); }
      function retentionRate(days) {
        var eligible = 0, retained = 0;
        var now = new Date();
        allProfiles.forEach(function (p) {
          if (!p.created_at) return;
          var cohortDay = new Date(p.created_at);
          cohortDay.setUTCHours(0, 0, 0, 0);
          var targetDay = new Date(cohortDay);
          targetDay.setUTCDate(targetDay.getUTCDate() + days);
          if (targetDay > now) return; // cohort hasn't reached day N yet
          eligible++;
          var dates = actByProfile[p.id];
          if (dates && dates[utcDateKey(targetDay)]) retained++;
        });
        return eligible ? Math.round((retained / eligible) * 100) : null;
      }
      function currentStreakFromDates(dates) {
        if (!dates) return 0;
        var current = 0;
        var cursor = new Date();
        cursor.setUTCHours(0, 0, 0, 0);
        if (!dates[utcDateKey(cursor)]) cursor.setUTCDate(cursor.getUTCDate() - 1);
        while (dates[utcDateKey(cursor)]) {
          current++;
          cursor.setUTCDate(cursor.getUTCDate() - 1);
        }
        return current;
      }
      var day1Retention = retentionRate(1);
      var day7Retention = retentionRate(7);
      var day30Retention = retentionRate(30);
      var streakBuckets = { '0 days': 0, '1–2 days': 0, '3–6 days': 0, '7–13 days': 0, '14+ days': 0 };
      allProfiles.forEach(function (p) {
        var streak = currentStreakFromDates(actByProfile[p.id]);
        if (streak === 0) streakBuckets['0 days']++;
        else if (streak <= 2) streakBuckets['1–2 days']++;
        else if (streak <= 6) streakBuckets['3–6 days']++;
        else if (streak <= 13) streakBuckets['7–13 days']++;
        else streakBuckets['14+ days']++;
      });

      el.innerHTML =
        '<div class="portal-admin-metrics">' +
          metricCard('Total Users', totalUsers) +
          metricCard('Paid Invoices', paidInvoices.length + ' ($' + (totalRevenueCents / 100).toLocaleString() + ')') +
          metricCard('Questions Completed', questionsCompleted) +
          metricCard('Active Students (30d)', Object.keys(activeUsers30d).length) +
        '</div>' +
        '<div class="portal-grid portal-grid--2" style="margin-top:20px">' +
          '<div class="portal-card">' +
            '<h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:14px">Funnel &amp; Revenue</h3>' +
            '<div class="portal-membership-row"><strong>Signup → Unlock Conversion</strong><span>' + conversionRate + '% (' + purchases.length + ' of ' + totalUsers + ')</span></div>' +
            '<div class="portal-membership-row"><strong>Premium Unlocks</strong><span>' + purchases.length + ' — ' + foundingUnlocks + ' founding, ' + standardUnlocks + ' standard ($' + (premiumRevenueCents / 100).toLocaleString() + ')</span></div>' +
            '<div class="portal-membership-row"><strong>Ground School (paid)</strong><span>' + paidGroundRegs.length + ' registrations ($' + (groundRevenueCents / 100).toLocaleString() + ')</span></div>' +
            '<div class="portal-membership-row"><strong>Total Platform Revenue</strong><span style="color:var(--gold);font-weight:700">$' + (combinedRevenueCents / 100).toLocaleString() + '</span></div>' +
          '</div>' +
          '<div class="portal-card">' +
            '<h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:14px">Retention</h3>' +
            '<div class="portal-membership-row"><strong>Day 1</strong><span>' + (day1Retention === null ? '—' : day1Retention + '%') + '</span></div>' +
            '<div class="portal-membership-row"><strong>Day 7</strong><span>' + (day7Retention === null ? '—' : day7Retention + '%') + '</span></div>' +
            '<div class="portal-membership-row"><strong>Day 30</strong><span>' + (day30Retention === null ? '—' : day30Retention + '%') + '</span></div>' +
            Object.keys(streakBuckets).map(function (k) {
              return '<div class="portal-membership-row"><strong>Streak: ' + k + '</strong><span>' + streakBuckets[k] + '</span></div>';
            }).join('') +
          '</div>' +
        '</div>' +
        '<div class="portal-grid portal-grid--2" style="margin-top:20px">' +
          '<div class="portal-card"><h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:14px">Most Difficult Questions (most starred)</h3>' + adminTable(mostDifficult, 'q', 'count') + '</div>' +
          '<div class="portal-card"><h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:14px">Most Viewed Scenarios</h3>' + adminTable(mostViewedScenarios, 'title', 'views') + '</div>' +
        '</div>' +
        '<div class="portal-card" style="margin-top:20px"><h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:6px">Total Study Time (all students)</h3><p style="color:var(--gold);font-size:24px;font-weight:800">' + Math.round(totalSeconds / 3600) + ' hours</p></div>' +
        '<div class="portal-card" style="margin-top:20px"><h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:6px">Ask Andrew — Open Questions (' + openDiscussions.length + ')</h3><p style="color:rgba(255,255,255,0.4);font-size:12.5px;margin-bottom:14px">These are exactly the topics your students want content on — FAQs, reels, ground school material.</p><div id="adminAskInbox"></div></div>' +
        '<div class="portal-card" style="margin-top:20px"><h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:14px">Testimonials Awaiting Approval (' + pendingTestimonials.length + ')</h3><div id="adminTestimonialInbox"></div></div>' +
        '<div class="portal-card" style="margin-top:20px"><h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:14px">Recent Referrals</h3><div id="adminReferralList"></div></div>' +
        '<div class="portal-card" style="margin-top:20px">' +
          '<h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:6px">Study Packs</h3>' +
          '<p style="color:rgba(255,255,255,0.4);font-size:12.5px;margin-bottom:14px">Toggle availability, look up who owns a pack, and manually grant or revoke access (e.g. refunds, support cases, bundles).</p>' +
          '<div id="adminStudyPacksPanel"><p style="color:rgba(255,255,255,0.4);font-size:13px">Loading…</p></div>' +
        '</div>' +
        '<div class="portal-card" style="margin-top:20px">' +
          '<h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:6px">DPE Question Library (Content Management)</h3>' +
          '<p style="color:rgba(255,255,255,0.4);font-size:12.5px;margin-bottom:14px">Add, edit, or remove questions from the Checkride Prep question bank. Changes appear for members next time they load the portal.</p>' +
          '<div id="cmsCategoryBar" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px;align-items:center"></div>' +
          '<div id="cmsCategoryInfo" style="margin-bottom:16px"></div>' +
          '<div id="cmsQuestionList"></div>' +
        '</div>';

      renderAdminAskInbox(openDiscussions, profileMap);
      renderAdminTestimonialInbox(pendingTestimonials, profileMap);
      renderAdminReferralList(recentReferrals, profileMap);
      renderCmsCategoryBar();
      renderCmsCategoryInfo();
      renderCmsQuestionList();
      loadAdminStudyPacksPanel();
    }).catch(function (e) {
      el.innerHTML = '<p style="color:#ff8b8b;font-size:14px">Could not load admin data: ' + e.message + '</p>';
    });
  }

  function renderAdminAskInbox(rows, profileMap) {
    var el = document.getElementById('adminAskInbox');
    if (!rows.length) { el.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">No open questions right now.</p>'; return; }
    el.innerHTML = rows.map(function (r) {
      var q = DPE_DATA.filter(function (d) { return d.id === r.question_id; })[0];
      var studentName = (profileMap[r.profile_id] && profileMap[r.profile_id].full_name) || 'A student';
      var topic = r.question_id === CFI_CHAT_QUESTION_ID ? 'Ask Andrew chat' : (q ? q.q : r.question_id);
      return '<div class="portal-admin-inbox-item" data-discussion="' + r.id + '">' +
        '<div class="meta">' + escapeHtmlSafe(studentName) + ' · on: "' + escapeHtmlSafe(topic) + '"</div>' +
        '<div class="msg">' + escapeHtmlSafe(r.message) + '</div>' +
        '<textarea rows="2" placeholder="Type your answer…" data-answer-input></textarea>' +
        '<button class="btn btn--primary" data-answer-submit>Send Answer</button>' +
      '</div>';
    }).join('');
    el.querySelectorAll('[data-discussion]').forEach(function (item) {
      item.querySelector('[data-answer-submit]').addEventListener('click', function () {
        var id = item.dataset.discussion;
        var answer = item.querySelector('[data-answer-input]').value.trim();
        if (!answer) return;
        apexSupabase.from('portal_question_discussions').update({
          status: 'answered', answer: answer, answered_at: new Date().toISOString()
        }).eq('id', id).then(function (res) {
          if (res.error) { toast('Could not save answer: ' + res.error.message); return; }
          item.remove();
          toast('Answer sent.');
        });
      });
    });
  }

  function renderAdminTestimonialInbox(rows, profileMap) {
    var el = document.getElementById('adminTestimonialInbox');
    if (!rows.length) { el.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">Nothing pending.</p>'; return; }
    el.innerHTML = rows.map(function (r) {
      return '<div class="portal-admin-inbox-item" data-testimonial="' + r.id + '">' +
        '<div class="meta">' + escapeHtmlSafe(r.display_name || 'Student') + ' · readiness ' + (r.readiness_score_at_submission || '—') + '%</div>' +
        '<div class="msg">"' + escapeHtmlSafe(r.content) + '"</div>' +
        '<button class="btn btn--correct" data-approve>Approve</button> ' +
        '<button class="btn btn--missed" data-reject>Reject</button>' +
      '</div>';
    }).join('');
    el.querySelectorAll('[data-testimonial]').forEach(function (item) {
      var id = item.dataset.testimonial;
      item.querySelector('[data-approve]').addEventListener('click', function () {
        apexSupabase.from('portal_testimonials').update({ status: 'approved' }).eq('id', id).then(function () { item.remove(); toast('Approved.'); });
      });
      item.querySelector('[data-reject]').addEventListener('click', function () {
        apexSupabase.from('portal_testimonials').update({ status: 'rejected' }).eq('id', id).then(function () { item.remove(); toast('Rejected.'); });
      });
    });
  }

  // Referral status transitions, admin-only. Previously portal_referrals
  // had no admin write path at all -- "Users manage their own referrals"
  // only ever let the referrer touch their own row, and the existing
  // lock_referral_status trigger correctly stops them from self-approving
  // it, but nothing granted an admin write access to a row that isn't
  // theirs either. Fixed via the "Admins can manage all referrals" policy
  // in supabase-portal-schema-v9.sql.
  var REFERRAL_NEXT_STATUS = { pending: 'signed_up', signed_up: 'rewarded' };
  var REFERRAL_NEXT_LABEL = { pending: 'Mark Signed Up', signed_up: 'Mark Rewarded' };

  function renderAdminReferralList(rows, profileMap) {
    var el = document.getElementById('adminReferralList');
    if (!rows.length) { el.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">No referrals yet.</p>'; return; }
    el.innerHTML = rows.map(function (r) {
      var referrerName = (profileMap[r.referrer_id] && profileMap[r.referrer_id].full_name) || 'A student';
      var next = REFERRAL_NEXT_STATUS[r.status];
      var actionBtn = next ? '<button class="btn btn--ghost" style="margin-left:10px;padding:4px 12px;font-size:11.5px" data-referral-advance="' + r.id + '" data-next-status="' + next + '">' + REFERRAL_NEXT_LABEL[r.status] + '</button>' : '';
      var statusText = r.status === 'rewarded' && r.redeemed_at ? 'rewarded (redeemed)' : r.status;
      return '<div class="portal-referral-row" data-referral-row="' + r.id + '"><span class="email">' + escapeHtmlSafe(referrerName) + ' → ' + escapeHtmlSafe(r.referred_email) + '</span><span style="display:flex;align-items:center"><span class="status">' + statusText + '</span>' + actionBtn + '</span></div>';
    }).join('');
    el.querySelectorAll('[data-referral-advance]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.dataset.referralAdvance;
        var nextStatus = btn.dataset.nextStatus;
        btn.disabled = true;
        apexSupabase.from('portal_referrals').update({ status: nextStatus }).eq('id', id).then(function (res) {
          if (res.error) { toast('Could not update referral: ' + res.error.message); btn.disabled = false; return; }
          var row = el.querySelector('[data-referral-row="' + id + '"]');
          if (row) {
            row.querySelector('.status').textContent = nextStatus;
            var nextNext = REFERRAL_NEXT_STATUS[nextStatus];
            var oldBtn = row.querySelector('[data-referral-advance]');
            if (nextNext) {
              oldBtn.dataset.nextStatus = nextNext;
              oldBtn.textContent = REFERRAL_NEXT_LABEL[nextStatus];
              oldBtn.disabled = false;
            } else if (oldBtn) {
              oldBtn.remove();
            }
          }
          toast('Referral updated.');
        });
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     STUDY PACKS ADMIN PANEL -- list packs, toggle active/inactive,
     look up who owns a pack, and manually grant/revoke access.
     admin_grant_study_pack_entitlement()/admin_revoke_study_pack_
     entitlement() are the real enforcement (both check is_admin()
     server-side, supabase-portal-schema-v99.sql) -- this UI is
     convenience, not the security boundary. Every grant/revoke is
     already audit-trailed by the entitlements table itself (source,
     granted_by/revoked_by, granted_at/revoked_at) with no extra log
     needed here.
     ══════════════════════════════════════════════════════════════ */
  var adminStudyPacksExpanded = null;

  // Mirrors create-checkout-session's own escapeIlike() -- an
  // unescaped % or _ typed into the grant-by-email box would otherwise
  // turn this into a wildcard search instead of an exact-email lookup.
  function spAdminEscapeIlike(value) {
    return value.replace(/[\\%_]/g, function (c) { return '\\' + c; });
  }

  function loadAdminStudyPacksPanel() {
    var el = document.getElementById('adminStudyPacksPanel');
    Promise.all([
      apexSupabase.from('study_packs').select('id, name, subtitle, price_cents, active, published_version, sort_order').order('sort_order'),
      apexSupabase.from('study_pack_entitlements').select('pack_id, amount_cents, revoked_at')
    ]).then(function (results) {
      var packs = results[0].data || [];
      var entitlements = results[1].data || [];
      var statsByPack = {};
      entitlements.forEach(function (e) {
        if (!statsByPack[e.pack_id]) statsByPack[e.pack_id] = { active: 0, revenueCents: 0 };
        if (!e.revoked_at) {
          statsByPack[e.pack_id].active++;
          statsByPack[e.pack_id].revenueCents += e.amount_cents || 0;
        }
      });
      renderAdminStudyPacksPanel(packs, statsByPack);
    }).catch(function (e) {
      el.innerHTML = '<p style="color:#ff8b8b;font-size:13px">Could not load Study Packs: ' + e.message + '</p>';
    });
  }

  function renderAdminStudyPacksPanel(packs, statsByPack) {
    var el = document.getElementById('adminStudyPacksPanel');
    if (!packs.length) { el.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">No Study Packs yet.</p>'; return; }

    el.innerHTML = packs.map(function (p) {
      var stats = statsByPack[p.id] || { active: 0, revenueCents: 0 };
      var expanded = adminStudyPacksExpanded === p.id;
      return '<div class="portal-card" style="margin-bottom:12px;background:rgba(255,255,255,0.02)">' +
        '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
          '<div>' +
            '<h4 style="color:#fff;font-size:14.5px;font-weight:800;margin-bottom:2px">' + escapeHtmlSafe(p.name) + ' <span style="color:rgba(255,255,255,0.35);font-weight:400;font-size:12px">(' + escapeHtmlSafe(p.id) + ')</span></h4>' +
            '<p style="color:rgba(255,255,255,0.45);font-size:12.5px;margin-bottom:6px">' + escapeHtmlSafe(p.subtitle || '') + '</p>' +
            '<p style="color:rgba(255,255,255,0.5);font-size:12px;margin:0">$' + (p.price_cents / 100).toFixed(0) + ' · v' + escapeHtmlSafe(p.published_version || '—') + ' · ' + stats.active + ' active owner' + (stats.active === 1 ? '' : 's') + ' ($' + (stats.revenueCents / 100).toLocaleString() + ')</p>' +
          '</div>' +
          '<div style="display:flex;gap:8px;align-items:center">' +
            '<span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;padding:3px 9px;border-radius:100px;' + (p.active ? 'background:rgba(74,222,128,0.15);color:#4ade80' : 'background:rgba(255,255,255,0.08);color:rgba(255,255,255,0.4)') + '">' + (p.active ? 'Active' : 'Inactive') + '</span>' +
            '<button type="button" class="btn btn--ghost" style="padding:6px 12px;font-size:12px" data-sp-admin-toggle="' + p.id + '" data-next="' + (!p.active) + '">' + (p.active ? 'Deactivate' : 'Activate') + '</button>' +
            '<button type="button" class="btn btn--ghost" style="padding:6px 12px;font-size:12px" data-sp-admin-expand="' + p.id + '">' + (expanded ? 'Hide Entitlements' : 'Manage Entitlements') + '</button>' +
          '</div>' +
        '</div>' +
        (expanded ? '<div style="margin-top:14px;border-top:1px solid rgba(255,255,255,0.08);padding-top:14px" id="spAdminEntitlements-' + p.id + '"><p style="color:rgba(255,255,255,0.4);font-size:12.5px">Loading…</p></div>' : '') +
      '</div>';
    }).join('');

    el.querySelectorAll('[data-sp-admin-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var packId = btn.dataset.spAdminToggle;
        var next = btn.dataset.next === 'true';
        btn.disabled = true;
        apexSupabase.from('study_packs').update({ active: next }).eq('id', packId).then(function (res) {
          if (res.error) { toast('Could not update: ' + res.error.message); btn.disabled = false; return; }
          toast(next ? 'Study Pack activated.' : 'Study Pack deactivated.');
          loadAdminStudyPacksPanel();
        });
      });
    });
    el.querySelectorAll('[data-sp-admin-expand]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var packId = btn.dataset.spAdminExpand;
        adminStudyPacksExpanded = adminStudyPacksExpanded === packId ? null : packId;
        renderAdminStudyPacksPanel(packs, statsByPack);
        if (adminStudyPacksExpanded === packId) loadAdminStudyPackEntitlements(packId);
      });
    });
  }

  function loadAdminStudyPackEntitlements(packId) {
    apexSupabase.rpc('admin_list_study_pack_entitlements', { p_pack_id: packId }).then(function (res) {
      var el = document.getElementById('spAdminEntitlements-' + packId);
      if (!el) return;
      if (res.error) { el.innerHTML = '<p style="color:#ff8b8b;font-size:12.5px">Could not load entitlements: ' + res.error.message + '</p>'; return; }
      renderAdminStudyPackEntitlements(packId, res.data || []);
    });
  }

  function renderAdminStudyPackEntitlements(packId, rows) {
    var el = document.getElementById('spAdminEntitlements-' + packId);
    if (!el) return;
    var rowsHtml = rows.length ? rows.map(function (r) {
      var isActive = !r.revoked_at;
      return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.06)">' +
        '<div>' +
          '<p style="color:#fff;font-size:13px;margin:0">' + escapeHtmlSafe(r.full_name || r.email) + ' <span style="color:rgba(255,255,255,0.4);font-size:11.5px">' + escapeHtmlSafe(r.email) + '</span></p>' +
          '<p style="color:rgba(255,255,255,0.4);font-size:11.5px;margin:0">' + escapeHtmlSafe(r.source) + (r.amount_cents ? ' · $' + (r.amount_cents / 100).toFixed(0) : '') + ' · granted ' + new Date(r.granted_at).toLocaleDateString() + (isActive ? '' : ' · revoked ' + new Date(r.revoked_at).toLocaleDateString()) + '</p>' +
        '</div>' +
        (isActive ? '<button type="button" class="btn btn--ghost" style="padding:5px 12px;font-size:11.5px;color:#f87171" data-sp-admin-revoke="' + r.entitlement_id + '">Revoke</button>' : '<span style="color:rgba(255,255,255,0.3);font-size:11.5px;font-weight:700;text-transform:uppercase">Revoked</span>') +
      '</div>';
    }).join('') : '<p style="color:rgba(255,255,255,0.4);font-size:12.5px">No entitlements yet.</p>';

    el.innerHTML =
      '<div style="display:flex;gap:8px;margin-bottom:14px">' +
        '<input type="email" id="spAdminGrantEmail-' + packId + '" placeholder="student@email.com" style="flex:1;background:#0d1e35;border:1px solid rgba(255,255,255,0.12);border-radius:8px;color:#fff;padding:8px 12px;font-size:13px" />' +
        '<button type="button" class="btn btn--primary" style="padding:8px 16px;font-size:12.5px;white-space:nowrap" data-sp-admin-grant="' + packId + '">Grant Access</button>' +
      '</div>' +
      '<p id="spAdminGrantError-' + packId + '" class="portal-modal__error"></p>' +
      rowsHtml;

    var grantBtn = el.querySelector('[data-sp-admin-grant]');
    grantBtn.addEventListener('click', function () {
      var input = document.getElementById('spAdminGrantEmail-' + packId);
      var errorEl = document.getElementById('spAdminGrantError-' + packId);
      var email = input.value.trim();
      errorEl.textContent = '';
      errorEl.classList.remove('show');
      if (!email) { errorEl.textContent = 'Enter a student email.'; errorEl.classList.add('show'); return; }
      grantBtn.disabled = true;
      grantBtn.textContent = 'Granting…';
      apexSupabase.from('profiles').select('id, full_name, email').ilike('email', spAdminEscapeIlike(email)).maybeSingle().then(function (profRes) {
        if (profRes.error || !profRes.data) {
          grantBtn.disabled = false;
          grantBtn.textContent = 'Grant Access';
          errorEl.textContent = 'No account found with that email.';
          errorEl.classList.add('show');
          return;
        }
        apexSupabase.rpc('admin_grant_study_pack_entitlement', { p_profile_id: profRes.data.id, p_pack_id: packId }).then(function (res) {
          grantBtn.disabled = false;
          grantBtn.textContent = 'Grant Access';
          if (res.error) { errorEl.textContent = res.error.message; errorEl.classList.add('show'); return; }
          input.value = '';
          toast('Access granted to ' + (profRes.data.full_name || profRes.data.email) + '.');
          loadAdminStudyPackEntitlements(packId);
          loadAdminStudyPacksPanel();
        });
      });
    });

    el.querySelectorAll('[data-sp-admin-revoke]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (!window.confirm('Revoke this student\'s access to this Study Pack?')) return;
        btn.disabled = true;
        apexSupabase.rpc('admin_revoke_study_pack_entitlement', { p_entitlement_id: btn.dataset.spAdminRevoke }).then(function (res) {
          if (res.error) { toast('Could not revoke: ' + res.error.message); btn.disabled = false; return; }
          toast('Access revoked.');
          loadAdminStudyPackEntitlements(packId);
          loadAdminStudyPacksPanel();
        });
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     DPE CONTENT MANAGEMENT (Phase 4) — create/edit/delete questions
     within a category, and edit each category's own label/section
     label/intro. dpe_questions/dpe_categories were view-only for
     admins before supabase-portal-schema-v9.sql added write access;
     this is that CMS. Creating brand-new categories is out of scope —
     the 9 categories map to fixed ACS knowledge areas — only their
     text fields are editable here.
     ══════════════════════════════════════════════════════════════ */
  function escapeAttr(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  }

  function renderCmsCategoryBar() {
    var el = document.getElementById('cmsCategoryBar');
    if (!el) return;
    el.innerHTML = cmsCategories.map(function (c) {
      var active = c.id === cmsActiveCategory;
      return '<button type="button" class="btn ' + (active ? 'btn--primary' : 'btn--ghost') + '" style="padding:6px 14px;font-size:12.5px" data-cms-category="' + c.id + '">' + c.label + '</button>';
    }).join('');
    el.querySelectorAll('[data-cms-category]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        cmsActiveCategory = btn.dataset.cmsCategory;
        renderCmsCategoryBar();
        renderCmsCategoryInfo();
        renderCmsQuestionList();
      });
    });
  }

  function renderCmsCategoryInfo() {
    var el = document.getElementById('cmsCategoryInfo');
    if (!el) return;
    var cat = cmsCategories.filter(function (c) { return c.id === cmsActiveCategory; })[0];
    if (!cat) { el.innerHTML = ''; return; }
    el.innerHTML =
      '<div class="portal-admin-inbox-item">' +
        '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">Label</label><input type="text" data-cms-cat-field="label" value="' + escapeAttr(cat.label) + '" /></div>' +
        '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">Section Label</label><input type="text" data-cms-cat-field="section_label" value="' + escapeAttr(cat.section_label) + '" /></div>' +
        '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">Intro</label><textarea rows="2" data-cms-cat-field="intro">' + escapeAttr(cat.intro) + '</textarea></div>' +
        '<button type="button" class="btn btn--ghost" style="padding:6px 14px;font-size:12.5px" data-cms-cat-save>Save Category Info</button>' +
      '</div>';
    el.querySelector('[data-cms-cat-save]').addEventListener('click', function () {
      var btn = el.querySelector('[data-cms-cat-save]');
      var patch = {
        label: el.querySelector('[data-cms-cat-field="label"]').value.trim(),
        section_label: el.querySelector('[data-cms-cat-field="section_label"]').value.trim(),
        intro: el.querySelector('[data-cms-cat-field="intro"]').value.trim()
      };
      btn.disabled = true;
      apexSupabase.from('dpe_categories').update(patch).eq('id', cat.id).then(function (res) {
        btn.disabled = false;
        if (res.error) { toast('Could not save category: ' + res.error.message); return; }
        Object.assign(cat, patch);
        renderCmsCategoryBar();
        toast('Category updated.');
      });
    });
  }

  function cmsQuestionFormHtml(q) {
    return (
      '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">Question</label><textarea rows="2" data-cms-q-field="question">' + escapeAttr(q.question) + '</textarea></div>' +
      '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">Model Answer</label><textarea rows="3" data-cms-q-field="model_answer">' + escapeAttr(q.model_answer) + '</textarea></div>' +
      '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">Common Mistakes</label><textarea rows="2" data-cms-q-field="common_mistakes">' + escapeAttr(q.common_mistakes) + '</textarea></div>' +
      '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">What the DPE Is Evaluating</label><textarea rows="2" data-cms-q-field="dpe_evaluating">' + escapeAttr(q.dpe_evaluating) + '</textarea></div>' +
      '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">ACS Reference</label><input type="text" data-cms-q-field="acs_reference" value="' + escapeAttr(q.acs_reference) + '" /></div>' +
      '<div class="form-group" style="margin-bottom:8px"><label style="font-size:12px;color:rgba(255,255,255,0.5)">Real-World Application</label><textarea rows="2" data-cms-q-field="real_world_application">' + escapeAttr(q.real_world_application) + '</textarea></div>' +
      '<div class="form-group" style="margin-bottom:8px;display:flex;gap:16px;align-items:center">' +
        '<label style="font-size:12px;color:rgba(255,255,255,0.6);display:flex;align-items:center;gap:6px"><input type="checkbox" data-cms-q-field="is_scenario"' + (q.is_scenario ? ' checked' : '') + ' /> Include in Scenario Training</label>' +
        '<label style="font-size:12px;color:rgba(255,255,255,0.5)">Sort Order <input type="number" data-cms-q-field="sort_order" value="' + (q.sort_order || 0) + '" style="width:64px;margin-left:6px" /></label>' +
      '</div>'
    );
  }

  function readCmsQuestionForm(container) {
    return {
      question: container.querySelector('[data-cms-q-field="question"]').value.trim(),
      model_answer: container.querySelector('[data-cms-q-field="model_answer"]').value.trim(),
      common_mistakes: container.querySelector('[data-cms-q-field="common_mistakes"]').value.trim() || null,
      dpe_evaluating: container.querySelector('[data-cms-q-field="dpe_evaluating"]').value.trim() || null,
      acs_reference: container.querySelector('[data-cms-q-field="acs_reference"]').value.trim() || null,
      real_world_application: container.querySelector('[data-cms-q-field="real_world_application"]').value.trim() || null,
      is_scenario: container.querySelector('[data-cms-q-field="is_scenario"]').checked,
      sort_order: parseInt(container.querySelector('[data-cms-q-field="sort_order"]').value, 10) || 0
    };
  }

  function renderCmsQuestionList() {
    var el = document.getElementById('cmsQuestionList');
    if (!el) return;
    var rows = cmsQuestions.filter(function (q) { return q.category === cmsActiveCategory; })
      .sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); });

    el.innerHTML =
      '<button type="button" class="btn btn--ghost" style="padding:6px 14px;font-size:12.5px;margin-bottom:12px" id="cmsAddQuestionBtn">+ Add Question</button>' +
      '<div id="cmsQuestionRows"></div>';

    var rowsEl = document.getElementById('cmsQuestionRows');
    if (!rows.length) rowsEl.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">No questions in this category yet.</p>';
    else rowsEl.innerHTML = rows.map(function (q) {
      return '<div class="portal-admin-inbox-item" data-cms-question="' + q.id + '">' +
        '<div class="meta">' + (q.is_scenario ? '🎬 Scenario · ' : '') + 'Sort ' + (q.sort_order || 0) + '</div>' +
        '<div class="msg">' + escapeAttr(q.question) + '</div>' +
        '<button type="button" class="btn btn--ghost" style="padding:4px 12px;font-size:11.5px" data-cms-q-edit>Edit</button> ' +
        '<button type="button" class="btn btn--missed" style="padding:4px 12px;font-size:11.5px" data-cms-q-delete>Delete</button>' +
      '</div>';
    }).join('');

    rowsEl.querySelectorAll('[data-cms-question]').forEach(function (item) {
      var id = item.dataset.cmsQuestion;
      item.querySelector('[data-cms-q-edit]').addEventListener('click', function () {
        var q = cmsQuestions.filter(function (x) { return x.id === id; })[0];
        if (!q) return;
        item.innerHTML = cmsQuestionFormHtml(q) +
          '<button type="button" class="btn btn--primary" style="padding:6px 14px;font-size:12.5px" data-cms-q-save>Save</button> ' +
          '<button type="button" class="btn btn--ghost" style="padding:6px 14px;font-size:12.5px" data-cms-q-cancel>Cancel</button>';
        item.querySelector('[data-cms-q-cancel]').addEventListener('click', renderCmsQuestionList);
        item.querySelector('[data-cms-q-save]').addEventListener('click', function () {
          var saveBtn = item.querySelector('[data-cms-q-save]');
          var patch = readCmsQuestionForm(item);
          saveBtn.disabled = true;
          apexSupabase.from('dpe_questions').update(patch).eq('id', id).then(function (res) {
            saveBtn.disabled = false;
            if (res.error) { toast('Could not save question: ' + res.error.message); return; }
            Object.assign(q, patch);
            renderCmsQuestionList();
            toast('Question saved.');
          });
        });
      });
      item.querySelector('[data-cms-q-delete]').addEventListener('click', function () {
        if (!window.confirm('Delete this question? This cannot be undone.')) return;
        apexSupabase.from('dpe_questions').delete().eq('id', id).then(function (res) {
          if (res.error) { toast('Could not delete question: ' + res.error.message); return; }
          cmsQuestions = cmsQuestions.filter(function (x) { return x.id !== id; });
          renderCmsQuestionList();
          toast('Question deleted.');
        });
      });
    });

    var addBtn = document.getElementById('cmsAddQuestionBtn');
    addBtn.addEventListener('click', function () {
      if (document.getElementById('cmsNewQuestionForm')) return;
      var blank = { question: '', model_answer: '', common_mistakes: '', dpe_evaluating: '', acs_reference: '', real_world_application: '', is_scenario: false, sort_order: rows.length };
      var form = document.createElement('div');
      form.className = 'portal-admin-inbox-item';
      form.id = 'cmsNewQuestionForm';
      form.innerHTML = cmsQuestionFormHtml(blank) +
        '<button type="button" class="btn btn--primary" style="padding:6px 14px;font-size:12.5px" data-cms-q-create>Add Question</button> ' +
        '<button type="button" class="btn btn--ghost" style="padding:6px 14px;font-size:12.5px" data-cms-q-cancel>Cancel</button>';
      rowsEl.insertBefore(form, rowsEl.firstChild);
      form.querySelector('[data-cms-q-cancel]').addEventListener('click', function () { form.remove(); });
      form.querySelector('[data-cms-q-create]').addEventListener('click', function () {
        var createBtn = form.querySelector('[data-cms-q-create]');
        var fields = readCmsQuestionForm(form);
        if (!fields.question || !fields.model_answer) { toast('Question and model answer are required.'); return; }
        var newRow = Object.assign({ id: cmsActiveCategory + '-custom-' + Date.now(), category: cmsActiveCategory }, fields);
        createBtn.disabled = true;
        apexSupabase.from('dpe_questions').insert(newRow).then(function (res) {
          createBtn.disabled = false;
          if (res.error) { toast('Could not add question: ' + res.error.message); return; }
          cmsQuestions.push(newRow);
          renderCmsQuestionList();
          toast('Question added.');
        });
      });
    });
  }

  function renderAdminIfApplicable() {
    if (!member || member.role !== 'admin') return;
    // Just unhides the nav item -- showSection('admin') is what actually
    // loads the dashboard (same lazy-load-on-visit pattern loadGroundSchool()
    // uses). This used to also call loadAdminDashboard() here directly,
    // meaning every admin session fired the same ~11-query Promise.all
    // twice on login (once here, again the moment they clicked into the
    // section) -- wasteful on its own, and a real correctness risk now
    // that Phase 4 added live writes (CMS edits, referral status changes)
    // to this dashboard: a stale second load resolving after a write was
    // already in flight could silently clobber it or duplicate rows in
    // the rendered list. Found via testing the new CMS, not by inspection.
    document.getElementById('adminNavItem').hidden = false;
    document.getElementById('askAndrewNavItem').hidden = false;
  }

  // Module Workbook nav item unhides for ANY member with real access to
  // at least one Ground School module (full pack, or a paid enrollment) --
  // not admin-gated like renderAdminIfApplicable() above. Separate
  // function since this needs myScheduledEnrollments/groundSchoolPackUnlocked,
  // both loaded by loadProgress(), not just member.role.
  function renderModuleWorkbookNavIfApplicable() {
    if (!hasAnyModuleAccess()) return;
    document.getElementById('guidedNotesNavItem').hidden = false;
  }

  // Catches a member with no Ground School access who bookmarked or typed
  // #guided-notes directly. The very first showSection() call (script
  // init, before the Supabase session/profile resolves) can't check
  // entitlement yet -- this runs once loadProgress() has. Real enforcement
  // is still server-side: requireModuleAccess() and guided_notes'/
  // module_companion_content's RLS policies reject the query regardless
  // of what the UI shows.
  function enforceGuidedNotesAccess() {
    var activeId = (window.location.hash || '#dashboard').replace('#', '');
    if (activeId === 'guided-notes' && !hasAnyModuleAccess()) showSection('dashboard');
  }

  // Group Ground School is fully discontinued -- no new registration is
  // offered anywhere (see section-ground-school in portal.html). This is
  // broader than hasAnyModuleAccess() (paid/pack scheduled enrollments
  // only): a member with just a legacy registration or just a paid
  // recording, and nothing else, still has real existing access to show.
  function hasGroundSchoolHistory() {
    if (!member) return false;
    if (member.groundSchoolPackUnlocked) return true;
    if (myScheduledEnrollments.length > 0) return true;
    if (myGroundRegistrations.length > 0) return true;
    if (myGroundSchoolRecordings.length > 0) return true;
    return false;
  }

  // Same unhide-only-if-applicable pattern as renderModuleWorkbookNavIfApplicable()
  // above, inverted: the nav item starts hidden and only ever unhides, for
  // a member with real existing ground-school history to manage -- never
  // for a brand-new member, who has nothing left to register for.
  function renderGroundSchoolNavIfApplicable() {
    if (!hasGroundSchoolHistory()) return;
    document.getElementById('groundSchoolNavItem').hidden = false;
  }

  // Same bookmarked-direct-hash guard as enforceGuidedNotesAccess() above.
  function enforceGroundSchoolAccess() {
    var activeId = (window.location.hash || '#dashboard').replace('#', '');
    if (activeId === 'ground-school' && !hasGroundSchoolHistory()) showSection('dashboard');
  }

  // Same admin-only-preview boundary as enforceGuidedNotesAccess() above,
  // for Ask Andrew -- Apex Advantage Membership isn't public yet. Real
  // enforcement is still server-side: ai-cfi-chat's requireCapability()
  // check rejects any non-Member/non-admin regardless of what the UI shows.
  function enforceAskAndrewAccess() {
    var activeId = (window.location.hash || '#dashboard').replace('#', '');
    if (activeId === 'ask-andrew' && (!member || member.role !== 'admin')) showSection('dashboard');
  }

  /* ── Checkride Prep member-upgrade deep link (?upgrade=checkride-prep) ──
     For the email/retargeting conversion flow -- lets a link skip
     straight to the existing unlock modal instead of a member having to
     find a locked feature to tap first. The query param NEVER grants
     access on its own; it only decides whether to call the same
     openUnlockModal()/showSection() this page already uses everywhere
     else. Real entitlement is still exactly what applyUnlockState() and
     get-premium-content's server-side check already enforce.

     Runs once, from initPortalData() (member state is guaranteed
     populated by then), and strips the param via replaceState right
     after acting on it -- refresh, back-button, or closing the modal
     must not repeatedly reopen it, only a fresh click on the email link
     should. UTM params are left in the URL (useful for anything reading
     them from the address bar later, e.g. a support screenshot); they're
     already captured into localStorage by analytics-events.js
     regardless of when/whether this URL gets cleaned. ─────────────── */
  // Growth Sprint section 18 -- content deep links. Reuses the exact
  // normalize+word-subset matcher already built for the Ground School
  // weak-area cross-sell (findGsClassForWeakArea/normalizeGsMatchWords)
  // to resolve a real ?topic= param (e.g. a Weather video's link) to a
  // real dpe_categories row, then hands off to the existing
  // goToCategory()/showSection() routing -- no new navigation mechanism.
  // No-ops for locked members rather than forcing an unlock pitch:
  // CATEGORY_META is empty until checkridePrepUnlocked anyway, and
  // enforceUpgradeDeepLink() below already owns the "sell the unlock"
  // deep-link path via ?upgrade=checkride-prep.
  function enforceTopicDeepLink() {
    var params = new URLSearchParams(window.location.search);
    var topic = params.get('topic');
    if (!topic || !member || !member.checkridePrepUnlocked) return;
    var topicWords = normalizeGsMatchWords(topic);
    if (!topicWords.length) return;
    var cat = Object.keys(CATEGORY_META).filter(function (c) {
      var haystack = normalizeGsMatchWords(CATEGORY_META[c].label);
      return topicWords.every(function (w) { return haystack.indexOf(w) !== -1; });
    })[0];
    if (!cat) return;
    goToCategory(cat);
    params.delete('topic');
    var cleanedSearch = params.toString();
    if (history.replaceState) history.replaceState(null, '', window.location.pathname + (cleanedSearch ? '?' + cleanedSearch : '') + window.location.hash);
    if (window.apexTrack) apexTrack('content_deeplink_topic_matched', { topic: topic, category: cat });
  }

  function enforceUpgradeDeepLink() {
    var params = new URLSearchParams(window.location.search);
    if (params.get('upgrade') !== 'checkride-prep') return;

    params.delete('upgrade');
    var cleanedSearch = params.toString();
    var cleanedUrl = window.location.pathname + (cleanedSearch ? '?' + cleanedSearch : '') + window.location.hash;

    if (member && member.checkridePrepUnlocked) {
      // Already owns it -- take them to the section itself rather than
      // showing an "unlock" pitch for something they already have.
      showSection('checkride-prep');
      if (history.replaceState) history.replaceState(null, '', cleanedUrl);
      return;
    }

    if (window.apexTrack) {
      apexTrack('checkride_prep_upgrade_deeplink_viewed', {
        profile_id: member ? member.id : null,
        source: params.get('utm_source') || null,
        campaign: params.get('utm_campaign') || null,
        content: params.get('utm_content') || null,
        member_state: member ? (member.role || 'student') : 'unknown'
      });
    }
    // This deep link is how a brand-new Readiness Assessment signup
    // reaches the portal for the first time (readiness-assessment.html's
    // dest: 'checkride-prep', threaded through create-free-account and
    // portal-reset-password.html's enforceUpgradeDeepLink() special
    // case). loadMemberReadinessContext() looks up that visitor's own
    // most recent readiness result and caches it for the rest of the
    // session; openUnlockModal() (called with no argument here) already
    // falls back to that cache automatically, so this no longer needs its
    // own separate fetch/argument-passing -- it just has to make sure the
    // cache is loaded before opening.
    loadMemberReadinessContext().then(function () {
      openUnlockModal();
      if (window.apexTrack) apexTrack('checkride_prep_upgrade_modal_opened', { profile_id: member ? member.id : null, trigger: 'deeplink' });
    });
    if (history.replaceState) history.replaceState(null, '', cleanedUrl);
  }

  /* ══════════════════════════════════════════════════════════════
     MODULE WORKBOOK (guided notes + Checkride Corner + scored quiz) --
     real, student-facing Ground School companion content.

     The nav item unhides for any member with real access to at least one
     module (renderModuleWorkbookNavIfApplicable(), full pack or a paid
     enrollment), and showSection()/enforceGuidedNotesAccess() bounce
     anyone without any module access who reaches #guided-notes straight
     back to the dashboard. None of that is the real security boundary,
     though -- it's UI convenience on top of the actual one: guided_notes'
     RLS policy (supabase-portal-schema-v88.sql) scopes every row to its
     own profile_id, and the richer read-only workbook content (objectives,
     key concepts, scenario worksheet, Checkride Corner questions, Apex
     Challenge, quiz) is locked admin-only at rest -- a signed-in student
     only ever sees it through get-module-companion-content, which
     verifies real per-module entitlement server-side via
     requireModuleAccess() before returning anything.

     Course/module IDs match the real PPL-M01..PPL-M20 convention used by
     privatePilotCurriculum.js/GS_MODULE_CONTENT_MAP/hasModuleAccess()
     everywhere else. Each module is one more entry in GUIDED_NOTES_MODULES
     below; only PPL-M01 has the full authored companion content
     (module_companion_content + module_quiz_questions) as of this pass --
     every other module falls back to the lighter GUIDED_NOTES_MODULES
     prompt list until its own full content is authored (see
     renderGuidedNotes()'s content ? richPath : fallbackPath branch). The
     tab row only shows modules the member actually has access to. ── */
  var GUIDED_NOTES_MODULES = [
    {
      courseId: 'PPL',
      moduleId: 'PPL-M01',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 01 · Becoming a Pilot',
      prompts: [
        { id: 'eligibility-certificates', section: 'Eligibility & Certificates', prompt: 'What are the eligibility requirements to apply for a Private Pilot Certificate, and how do the student pilot certificate and medical certificate differ from each other?' },
        { id: 'part-61-vs-141', section: 'Part 61 vs. Part 141', prompt: 'What is the difference between Part 61 and Part 141 flight training, and why does Apex operate under Part 61?' },
        { id: 'aeronautical-experience', section: 'Required Aeronautical Experience', prompt: 'What is the regulatory minimum flight time for a Private Pilot Certificate, and how does that compare to the realistic national average?' },
        { id: 'roles', section: 'Roles', prompt: 'What are the distinct roles of the FAA, the DPE, and your CFI in the certification process?' },
        { id: 'the-acs', section: 'The ACS', prompt: 'How is the ACS organized, and what three elements does every Task contain?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M02',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 02 · Aerodynamics',
      prompts: [
        { id: 'four-forces', section: 'The Four Forces', prompt: 'What are the four forces of flight, and what does it mean for them to be in balance during steady, unaccelerated flight?' },
        { id: 'lift-generation', section: 'How Lift Is Generated', prompt: 'How do Bernoulli’s Principle and Newton’s Third Law each explain lift, and why are both considered valid rather than competing explanations?' },
        { id: 'angle-of-attack', section: 'Angle of Attack & Critical AoA', prompt: 'What is angle of attack, how does it differ from pitch attitude, and what happens at the critical angle of attack?' },
        { id: 'load-factor', section: 'Load Factor & Accelerated Stalls', prompt: 'How does load factor relate to angle of attack in a turn, and why does stall speed increase as bank angle increases?' },
        { id: 'drag', section: 'Drag', prompt: 'What is the difference between parasite drag and induced drag, and what does the point of minimum total drag (L/D-max) correspond to?' },
        { id: 'stability-control', section: 'Stability & Control', prompt: 'What is the difference between stability and controllability, and what are the three axes of stability?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M03',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 03 · Aircraft Systems',
      prompts: [
        { id: 'engine-responsibilities', section: 'Engine', prompt: 'What are the main responsibilities of the engine system?' },
        { id: 'fuel-components', section: 'Fuel System', prompt: 'What are the main components of the fuel system?' },
        { id: 'alternator-failure', section: 'Electrical System', prompt: 'What indications might suggest an alternator failure?' },
        { id: 'vacuum-failure', section: 'Vacuum System', prompt: 'What instruments are affected by a vacuum system failure?' },
        { id: 'pitot-blocked', section: 'Pitot-Static System', prompt: 'What happens when the pitot tube becomes blocked?' },
        { id: 'review-topic', section: 'Self-Assessment', prompt: 'What is one aircraft systems topic you need to review before your checkride?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M04',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 04 · FARs Simplified',
      prompts: [
        { id: 'part-authority', section: 'Foundations', prompt: 'What is the difference between what Part 61, Part 91, and Part 43 each govern, and why is emergency authority under § 91.3(b) not a “blank check”?' },
        { id: 'currency-vs-proficiency', section: 'Currency & Medical', prompt: 'What is the difference between currency and proficiency, and what are the day and night passenger-currency requirements under § 61.57?' },
        { id: 'arrow-aviates', section: 'Documents & Inspections', prompt: 'What do the five ARROW documents and the AV1ATES inspections cover, and how does a Service Bulletin differ from an Airworthiness Directive?' },
        { id: 'inoperative-equipment', section: 'Required & Inoperative Equipment', prompt: 'When a piece of equipment is inoperative, how does the decision differ depending on whether the aircraft has an approved Minimum Equipment List (MEL)?' },
        { id: 'right-of-way-altitudes-fuel', section: 'Right-of-Way, Altitudes & Fuel', prompt: 'What are the right-of-way rules for head-on, converging, and overtaking traffic, and what are the minimum fuel reserves for day and night VFR?' },
        { id: 'imsafe-6hits', section: 'Personal Fitness & Airspace Equipment', prompt: 'What does 6-HITS check that IMSAFE alone does not, and in which classes of airspace — and above what altitude — is ADS-B Out required?' },
        { id: 'legal-vs-safe', section: 'Putting It Together', prompt: 'Why doesn’t meeting every regulatory minimum automatically mean a flight is a good idea — what’s the difference between legal and safe?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M05',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 05 · Airspace Mastery',
      prompts: [
        { id: 'controlled-vs-uncontrolled', section: 'Foundations', prompt: 'What is the difference between controlled and uncontrolled airspace, and what are the six classes from most to least structured?' },
        { id: 'class-g-class-e', section: 'Class G & Class E', prompt: 'What determines where Class G ends and Class E begins, and why doesn’t the absence of a control tower mean the airspace is uncontrolled?' },
        { id: 'class-d', section: 'Class D', prompt: 'What does it mean for two-way communication to be “established” before entering Class D airspace, and what equipment does Class D require?' },
        { id: 'class-c', section: 'Class C', prompt: 'How does Class C’s core-and-shelf structure work, and what equipment does Class C require beyond Class D?' },
        { id: 'class-b', section: 'Class B', prompt: 'How does the clearance required to enter Class B differ from the communication-established standard in Class C/D, and what training do student pilots need before flying into Class B airspace?' },
        { id: 'class-a-special-use', section: 'Class A & Special Use Airspace', prompt: 'Why is VFR never permitted in Class A airspace, and how do Restricted Areas, Warning Areas, and MOAs differ in what they require of a VFR pilot?' },
        { id: 'sectional-chart-mastery', section: 'Other Airspace & Sectional Chart Mastery', prompt: 'What do solid vs. dashed blue and magenta lines represent on a sectional chart, and why can a TFR never be confirmed from a printed chart alone?' },
        { id: 'airspace-decision-framework', section: 'Putting It Together', prompt: 'What are the five steps of the airspace decision framework, and why does the same sequence work for every class of airspace, not just one?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M06',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 06 · Airport Operations',
      prompts: [
        { id: 'runway-markings-signs', section: 'Runway Markings & Signage', prompt: 'What do hold-short lines, the ILS critical area marking, and a displaced threshold each tell you, and what’s your required action at each?' },
        { id: 'traffic-pattern', section: 'Traffic Pattern', prompt: 'What is a standard traffic pattern entry at a non-towered airport, and what determines pattern altitude and direction of turns?' },
        { id: 'communication-procedures', section: 'Communication Procedures', prompt: 'What is the ground/tower communication sequence at a towered airport, and how does that compare to the CTAF self-announce sequence at a non-towered field?' },
        { id: 'runway-incursion', section: 'Runway Incursion Avoidance', prompt: 'What is a runway incursion hot spot, and why does read-back discipline matter when you’re instructed to hold short?' },
        { id: 'lighting-systems', section: 'Lighting Systems', prompt: 'How do you interpret a PAPI or VASI on approach, and how does pilot-controlled lighting (PCL) work at an airport without a tower?' },
        { id: 'wake-turbulence', section: 'Wake Turbulence', prompt: 'What is wake turbulence, and how do you adjust your flightpath to avoid it when following a larger aircraft?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M07',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 07 · Sectional Charts',
      prompts: [
        { id: 'airport-symbology', section: 'Airport Symbols', prompt: 'What does an airport symbol tell you about whether it’s towered, what services are available, and runway length?' },
        { id: 'airspace-boundary-lines', section: 'Airspace Boundaries', prompt: 'What’s the difference between the solid blue, dashed blue, and magenta lines used to depict airspace boundaries on a sectional?' },
        { id: 'terrain-obstacles', section: 'Terrain & Obstacles', prompt: 'How do contour colors and Maximum Elevation Figures (MEFs) help you judge terrain and obstacle clearance along a route?' },
        { id: 'special-use-airspace-depiction', section: 'Special Use Airspace', prompt: 'How is special use airspace depicted and labeled on a sectional, and how would you check whether it’s currently active?' },
        { id: 'navaid-symbology', section: 'Navaid Symbology', prompt: 'What information does a VOR compass rose and frequency box give you, and how do you confirm you’re tuned to the correct station?' },
        { id: 'measuring-tools', section: 'Measuring Tools', prompt: 'How do you use a plotter to measure true course and distance on a sectional?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M08',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 08 · Pilotage & Dead Reckoning',
      prompts: [
        { id: 'course-heading-conversion', section: 'Course to Heading', prompt: 'What is the conversion chain from true course to magnetic course to compass heading, and what gets applied at each step?' },
        { id: 'wind-correction', section: 'Wind Triangle & Correction Angle', prompt: 'What is a wind correction angle, and how do you find it using an E6B — manual or electronic?' },
        { id: 'groundspeed-ete', section: 'Groundspeed & ETE', prompt: 'How do you calculate groundspeed and estimated time en route for a planned leg?' },
        { id: 'fuel-planning-pilotage', section: 'Fuel Planning', prompt: 'What goes into total fuel required for a flight, including the required reserve?' },
        { id: 'variation-deviation', section: 'Variation & Deviation', prompt: 'What is the difference between magnetic variation and compass deviation, and where does each correction come from?' },
        { id: 'lost-procedures', section: 'Lost Procedures', prompt: 'What is the “4 C’s” lost procedure, and how would you use pilotage to re-fix your position if your GPS failed?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M09',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 09 · Navigation Systems',
      prompts: [
        { id: 'apex-navigation-pyramid', section: 'The Apex Navigation Pyramid', prompt: 'What are the four levels of the Apex Navigation Pyramid, from base to apex, and why does the order matter — what\'s the real goal of understanding it?' },
        { id: 'vor-fundamentals', section: 'VOR Fundamentals', prompt: 'What is a radial, how is it measured, and what\'s the difference between what TO and FROM actually tell you about your position relative to the station?' },
        { id: 'obs-cdi-tracking', section: 'Using the OBS and Tracking a Course', prompt: 'What does the OBS actually do (and not do), and how do you track a VOR course using small, continuous corrections?' },
        { id: 'vor-limitations', section: 'VOR Limitations & Service Volumes', prompt: 'Why can a fully functional VOR station still be unreceivable, and what does a published service volume actually guarantee?' },
        { id: 'dme-fundamentals', section: 'DME Fundamentals', prompt: 'What does DME actually measure, and when is slant-range error the largest?' },
        { id: 'gps-waas', section: 'GPS & WAAS', prompt: 'How does GPS determine your position conceptually, and what does WAAS specifically improve?' },
        { id: 'gps-limitations-raim', section: 'GPS Limitations & RAIM', prompt: 'What is RAIM, what should you do if you get a RAIM warning, and what\'s the single most common cause of GPS-related navigation errors?' },
        { id: 'adsb-redundancy', section: 'ADS-B & Navigation Redundancy', prompt: 'Why is ADS-B not considered a primary navigation source, and what should a complete navigation redundancy plan include before departure?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M10',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 10 · Weather Theory',
      prompts: [
        { id: 'apex-weather-chain', section: 'The Apex Weather Chain', prompt: 'What are the six sequential steps of the Apex Weather Chain, from Energy through Weather, and how do you use it to reason through what part of the chain is driving the weather you’re seeing?' },
        { id: 'atmosphere-heating', section: 'Atmosphere & Heating', prompt: 'What is the atmosphere’s basic composition, and why is the surface — not sunlight passing directly through the air — what actually heats the atmosphere?' },
        { id: 'pressure-wind-coriolis', section: 'Pressure & Wind', prompt: 'How do pressure gradients drive wind speed, and how do the Coriolis effect and surface friction together explain why wind spirals around a pressure system instead of flowing straight from high to low pressure?' },
        { id: 'stability-clouds', section: 'Moisture, Stability & Clouds', prompt: 'What does a small, shrinking temperature/dew point spread predict, and how does knowing only whether the air is stable or unstable let you predict cloud type, ride quality, and precipitation pattern?' },
        { id: 'lifting-mechanisms-fronts', section: 'Lifting Mechanisms & Fronts', prompt: 'What are the four lifting mechanisms that force air upward, and how do cold, warm, stationary, and occluded fronts differ in speed of movement and associated weather?' },
        { id: 'thunderstorms-turbulence-icing', section: 'Thunderstorms, Turbulence & Icing', prompt: 'What are the three stages of thunderstorm development and which stage holds the greatest hazard concentration, what are the four causes of turbulence, and what two conditions must occur together for structural icing to form?' },
        { id: 'apex-weather-decision-model', section: 'The Apex Weather Decision Model', prompt: 'What are the four questions of the Apex Weather Decision Model, and why does deciding your exit strategy before departure matter as much as the first three questions?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M11',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 11 · Weather Products',
      prompts: [
        { id: 'apex-weather-briefing-flow', section: 'The Apex Weather Briefing Flow', prompt: 'What are the four steps of the Apex Weather Briefing Flow, and why must a complete briefing work through all four in order?' },
        { id: 'metar-speci', section: 'METARs & SPECI Reports', prompt: 'What does a full METAR report, field by field, and what triggers a SPECI between routine hourly reports?' },
        { id: 'taf-decode', section: 'TAFs', prompt: 'What is the difference between a TAF’s FM, TEMPO, PROB30/PROB40, and BECMG groups, and how should forecast confidence change with how far into the period a segment falls?' },
        { id: 'pireps', section: 'PIREPs', prompt: 'What is the difference between a UA and a UUA PIREP, and why doesn’t a lack of PIREPs confirm safe conditions?' },
        { id: 'airmets-sigmets', section: 'AIRMETs & SIGMETs', prompt: 'What does each of AIRMET Sierra, Tango, and Zulu cover, and how does a SIGMET (or Convective SIGMET specifically) differ in severity and required response?' },
        { id: 'charts-imagery', section: 'Charts & Imagery', prompt: 'What does a surface analysis chart show, what does radar actually measure (and what does it NOT show), and when does satellite imagery — visible, infrared, or water vapor — beat radar?' },
        { id: 'winds-aloft-briefing-tools', section: 'Winds Aloft & AviationWeather.gov', prompt: 'How do you decode a winds aloft report, and how should wind direction relative to your course — not just raw wind speed — drive your cruise altitude selection?' },
        { id: 'apex-weather-decision-matrix', section: 'The Apex Weather Decision Matrix', prompt: 'What do Green, Yellow, Orange, and Red mean on the Apex Weather Decision Matrix, and why is the more conservative color the right call when you’re genuinely torn between two?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M12',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 12 · Weather Decision Making',
      prompts: [
        { id: 'apex-weather-decision-loop', section: 'The Apex Weather Decision Loop', prompt: 'What are the five steps of the Apex Weather Decision Loop, from What Exists to What Is the Safest Decision, and why should every real weather decision work through all five in order?' },
        { id: 'legal-vs-safe-minimums', section: 'Legal vs. Safe & Personal Minimums', prompt: 'What is the difference between legal weather minimums and personal minimums, and what factors belong on a written personal minimums worksheet?' },
        { id: 'hazardous-trends', section: 'Recognizing Hazardous Trends', prompt: 'Why does a consistent trend across successive reports matter more than any single data point, and what specific signs indicate a real hazardous trend developing?' },
        { id: 'human-factors-weather', section: 'Human Factors and Weather', prompt: 'What are get-there-itis, confirmation bias, plan continuation bias, and optimism bias, and why do they operate below conscious awareness in a real weather decision?' },
        { id: 'risk-management-models', section: 'Risk Management Models', prompt: 'How do PAVE, 5P, DECIDE, and CARE each apply specifically to a weather decision, and when would you reach for the fast CARE gut-check instead of a more detailed model?' },
        { id: 'five-questions-go-no-go', section: 'Go/No-Go: The Five Questions', prompt: 'What are the five go/no-go questions in order, and why do the last two — would you recommend this flight to a student, would you defend it to a DPE — matter as much as the legal and safety questions?' },
        { id: 'in-flight-decisions-xc-planning', section: 'In-Flight Decisions & Cross-Country Planning', prompt: 'Why is turning around early never a failure, and what weather-specific decision points, fuel reserves, and alternate airports should be identified during planning rather than improvised in flight?' },
        { id: 'learning-from-accidents', section: 'Learning from Weather Accidents', prompt: 'What are the five recurring weather accident patterns, and why is the earliest point in an accident chain almost always the easiest one to break?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M13',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 13 · Weight & Balance',
      prompts: [
        { id: 'apex-loading-framework', section: 'The Apex Loading Framework', prompt: 'What are the five questions of the Apex Loading Framework, in order, and why does the last question — would you put your own family in this airplane — matter as much as the legal question?' },
        { id: 'fundamental-terms', section: 'Fundamental Terms', prompt: 'What is the difference between datum, station, arm, moment, and moment index, and how do empty weight, useful load, payload, and the several defined weight categories relate to each other?' },
        { id: 'understanding-cg', section: 'Understanding CG', prompt: 'Using the seesaw metaphor, what is CG conceptually, and why does adding weight anywhere other than the current CG shift the balance point?' },
        { id: 'cg-flight-effects', section: 'How CG Changes Flight Characteristics', prompt: 'What are the specific advantages and disadvantages of a forward CG versus an aft CG, and why do the aft CG disadvantages compound each other into a genuinely dangerous combination?' },
        { id: 'calculations-six-step', section: 'Weight & Balance Calculations', prompt: 'What are the six steps of the computation method, in order, and how does interpolating a loading table differ from reading a loading graph?' },
        { id: 'cg-envelope', section: 'CG Envelope Interpretation', prompt: 'What sets the forward CG limit versus the aft CG limit, and why must you check both takeoff and landing CG separately as fuel burns?' },
        { id: 'wb-risk-management', section: 'Weight & Balance and Risk Management', prompt: 'Why is being “inside the envelope” not automatically the same as being safe, and what specific factors build real margin beyond the legal minimum?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M14',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 14 · Aircraft Performance',
      prompts: [
        { id: 'apex-performance-pyramid', section: 'The Apex Performance Pyramid', prompt: 'What are the five levels of the Apex Performance Pyramid, bottom to top, and why is it evaluated in that order for every flight?' },
        { id: 'performance-fundamentals', section: 'Performance Fundamentals', prompt: 'How do power available and power required each change with altitude and airspeed, and why does the gap between them determine climb capability?' },
        { id: 'takeoff-landing-performance', section: 'Takeoff & Landing Performance', prompt: 'What is the difference between ground roll and total distance to clear a 50-ft obstacle, and what does landing distance depend on beyond the POH’s idealized figures?' },
        { id: 'density-altitude', section: 'Density Altitude', prompt: 'How do you calculate density altitude from pressure altitude and OAT, and why is it the connective tissue behind nearly every other performance calculation in this module?' },
        { id: 'performance-charts-interpolation', section: 'Aircraft Performance Charts', prompt: 'How do you correctly interpolate between two listed values on a takeoff, landing, or climb performance chart instead of rounding to the nearest one?' },
        { id: 'environmental-factors', section: 'Environmental Factors', prompt: 'How do headwind versus tailwind, runway slope, runway surface, and elevation each modify the POH’s idealized baseline distance and climb figures?' },
        { id: 'performance-planning-risk-management', section: 'Performance Planning & Risk Management', prompt: 'Why is a technically legal performance calculation not automatically a safe one, and what specifically builds real margin beyond the legal floor?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M15',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 15 · Cross-Country Planning',
      prompts: [
        { id: 'apex-flight-planning-cycle', section: 'The Apex Flight Planning Cycle', prompt: 'What are the eight steps of the Apex Flight Planning Cycle, in order, and why does a Delay or Cancel decision restart the cycle rather than end it?' },
        { id: 'planning-the-flight', section: 'Planning the Flight', prompt: 'What goes into mission analysis, aircraft capability review, and airport/route selection before any calculation begins?' },
        { id: 'navigation-planning', section: 'Navigation Planning', prompt: 'How do checkpoints, true course, magnetic variation, wind correction angle, groundspeed, and estimated time en route all build into a navigation log?' },
        { id: 'weather-planning-xc', section: 'Weather Planning', prompt: 'What products make up a complete weather briefing for a cross-country flight, and why must it be re-checked throughout planning and the flight itself?' },
        { id: 'fuel-planning-xc', section: 'Fuel Planning', prompt: 'What goes into your total fuel required for a complete cross-country route, and why should fuel status be recalculated at every checkpoint?' },
        { id: 'performance-integration', section: 'Performance Integration', prompt: 'Why must weight and balance and takeoff/landing performance be verified for the actual planned loading and conditions at every airport on the route, not assumed from a prior flight?' },
        { id: 'navigation-log', section: 'The Navigation Log', prompt: 'What columns make up a complete navigation log, and how are running totals updated leg by leg throughout the flight?' },
        { id: 'risk-management-xc', section: 'Risk Management', prompt: 'How do PAVE, personal minimums, passenger pressure, lost procedures, and backup plans combine into the Apex Cycle’s “Know Your Risks” and “Build Backup Plans” steps?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M16',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 16 · Aeronautical Decision Making',
      prompts: [
        { id: 'apex-decision-loop', section: 'The Apex Decision Loop', prompt: 'What are the six steps of the Apex Decision Loop, and why is it an Apex teaching tool built on FAA-standard frameworks rather than FAA terminology itself?' },
        { id: 'hazard-vs-risk-accident-chain', section: 'Hazard vs. Risk & the Accident Chain', prompt: 'What is the difference between a hazard and a risk, and how does the Apex Risk Stack show why individually manageable hazards can combine into real danger?' },
        { id: 'pave-imsafe', section: 'PAVE & IMSAFE', prompt: 'What are the four elements of PAVE and the six letters of IMSAFE, and how would you run both honestly before today’s flight?' },
        { id: 'personal-minimums-adm', section: 'Personal Minimums', prompt: 'What is the difference between a legal minimum and a personal minimum, and how should personal minimums be built and allowed to evolve over time?' },
        { id: 'five-p-decide-3p', section: '5P, DECIDE & 3P', prompt: 'How do the 5P model, the DECIDE model, and the 3P model (with CARE and TEAM) differ in when and how you’d actually use each one?' },
        { id: 'hazardous-attitudes', section: 'Hazardous Attitudes', prompt: 'What are the five hazardous attitudes, and what is the correct FAA-standard antidote for each?' },
        { id: 'external-pressure-continuation-bias', section: 'External Pressure & Continuation Bias', prompt: 'What is continuation bias, why does an earlier decision change the options still available later, and what is an “Apex Out”?' },
        { id: 'decision-triggers-outcome-bias', section: 'Decision Triggers & Outcome Bias', prompt: 'Why should a decision trigger be set as a specific, objective number before the flight, and why doesn’t a good outcome automatically prove a decision was good?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M17',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 17 · Human Factors',
      prompts: [
        { id: 'apex-silent-six', section: 'The Apex Silent Six', prompt: 'What are the six factors in the Apex Silent Six, and why is each one described as a threat that degrades performance quietly?' },
        { id: 'shell-swiss-cheese-models', section: 'SHELL & Swiss Cheese Models', prompt: 'What are the four components of the SHELL model, and how does the Swiss Cheese Model explain how minor gaps in separate layers can align into a real accident?' },
        { id: 'hypoxia', section: 'Hypoxia', prompt: 'What are the four types of hypoxia, what does Time of Useful Consciousness tell you, and why is early hypoxia often described as pleasant rather than alarming?' },
        { id: 'spatial-disorientation-iceflags', section: 'Spatial Disorientation (ICEFLAGS)', prompt: 'What are the eight ICEFLAGS illusions, and why do instruments beat your instincts when one of them is actively occurring?' },
        { id: 'fatigue', section: 'Fatigue', prompt: 'What is the difference between acute and chronic fatigue, and how do circadian effects degrade performance independent of raw hours slept?' },
        { id: 'alcohol-drugs-medications', section: 'Alcohol, Drugs & Medications', prompt: 'What are the three independent conditions of 14 CFR 91.17, and why can even a “non-drowsy” over-the-counter medication still be disqualifying?' },
        { id: 'stress-cognitive-tunneling', section: 'Stress & Cognitive Tunneling', prompt: 'What is cognitive tunneling, and how does acute versus chronic stress each affect a pilot’s cognitive performance and attention?' },
        { id: 'carbon-monoxide', section: 'Carbon Monoxide', prompt: 'How can carbon monoxide enter the cabin of a piston aircraft, why is skin discoloration an unreliable warning sign, and what’s the correct immediate response if you suspect it?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M18',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 18 · Emergency Procedures',
      prompts: [
        { id: 'engine-failure-takeoff', section: 'Engine Failure After Takeoff', prompt: 'What is the “impossible turn,” and what is the standard procedure if your engine fails immediately after takeoff?' },
        { id: 'engine-failure-flight', section: 'Engine Failure In Flight', prompt: 'What is best glide speed, and how do you go about selecting a field and setting up a forced landing pattern?' },
        { id: 'inflight-restart', section: 'In-Flight Restart', prompt: 'What’s the general procedure for attempting an in-flight engine restart?' },
        { id: 'fire-procedures', section: 'Fire Procedures', prompt: 'How does your response differ between an engine fire on the ground, an engine fire in flight, and an electrical or cabin fire?' },
        { id: 'memory-items', section: 'Memory Items vs. Checklist Items', prompt: 'What’s the difference between a memory item and a checklist-read item, and why does that distinction matter under stress?' },
        { id: 'post-emergency', section: 'Emergency Communication & Post-Landing', prompt: 'What are your priorities for emergency communication — like squawking 7700 — and for what happens immediately after a forced landing?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M19',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 19 · ACS Mastery',
      prompts: [
        { id: 'acs-structure', section: 'ACS Structure', prompt: 'What are the three elements — knowledge, risk management, skill — within an ACS Task, and how do they differ from each other?' },
        { id: 'special-emphasis-areas', section: 'Special Emphasis Areas', prompt: 'What is a special emphasis area, and can you name three that appear throughout the practical test?' },
        { id: 'maneuver-tolerances', section: 'Maneuver Tolerances', prompt: 'Where do you find the tolerances for a maneuver in the ACS, and what happens if you bust one momentarily?' },
        { id: 'examiner-plan', section: 'Examiner’s Plan of Action', prompt: 'What is an examiner’s Plan of Action, and how does it affect which Tasks get combined or tested?' },
        { id: 'aktr-crossref', section: 'Knowledge Test Report', prompt: 'How would you use your Knowledge Test report (AKTR) and its ACS codes to focus your checkride prep?' }
      ]
    },
    {
      courseId: 'PPL',
      moduleId: 'PPL-M20',
      courseLabel: 'Private Pilot',
      moduleLabel: 'Module 20 · Mock Oral Exam',
      prompts: [
        { id: 'reference-technique', section: 'Using References Live', prompt: 'What’s the difference between using your references well during an oral exam versus relying on pure memorization?' },
        { id: 'admitting-uncertainty', section: 'Composure Under Uncertainty', prompt: 'What’s the right way to handle a question you don’t immediately know the answer to during your oral exam?' },
        { id: 'dpe-follow-ups', section: 'DPE Follow-Up Patterns', prompt: 'What are common DPE follow-up question patterns — “why,” “what if,” “show me where” — and why do they matter more than the first answer?' },
        { id: 'weak-areas', section: 'Self-Assessment', prompt: 'Based on tonight’s mock oral, what are your two weakest topics, and what’s your plan to address them before your checkride?' }
      ]
    }
  ];

  var guidedNotesActiveModuleIndex = 0;
  var guidedNotesSaveTimers = {};
  var moduleCompanionCache = {}; // 'courseId:moduleId' -> {content, quiz} from get-module-companion-content

  // Session-scoped only (not persisted) -- decouples the workbook_response_saved
  // analytics event from the DB autosave cadence. The DB keeps saving on every
  // normal 1500ms-debounce-or-manual-save cycle inside wireGuidedNoteTextCards();
  // this Set caps the analytics event at most once per response per page load,
  // fired the first time that response becomes meaningfully populated. Keyed by
  // moduleId:sectionId:promptId so re-editing an already-tracked response never
  // fires a second event this session.
  var workbookResponseAnalyticsFired = {};

  // Textarea content is round-tripped back into innerHTML on every render,
  // so a literal "</textarea>" in a saved response would otherwise truncate
  // the field early. This one only guards that path -- see loadGuidedNotes.
  function escapeForTextarea(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  // Only modules the member is actually entitled to appear as tabs --
  // matches the real product (buy Module 1, or the full pack, and that's
  // what shows up), not the full 20-module catalog regardless of access.
  function accessibleGuidedNotesModules() {
    return GUIDED_NOTES_MODULES.filter(function (m) { return hasModuleAccess(m.moduleId); });
  }

  // Sprint 1 (post-review fix) -- jump straight to a specific module's
  // workbook (used by Recent Training). renderRecentTraining() already
  // filters its list against accessibleGuidedNotesModules() before
  // rendering, so this should always find the module -- but entitlement
  // can change between that render and the click (e.g. a pack access
  // change lands in another tab), so this still re-checks live rather
  // than trusting the caller. On a miss, this NEVER substitutes a
  // different module (index 0 or otherwise) -- it surfaces a toast and
  // routes to the Ground School overview instead, where the member's
  // real current access is shown.
  function openGuidedNotesModule(moduleId) {
    var modules = accessibleGuidedNotesModules();
    for (var i = 0; i < modules.length; i++) {
      if (modules[i].moduleId === moduleId) {
        guidedNotesActiveModuleIndex = i;
        showSection('guided-notes');
        return;
      }
    }
    toast("That module isn't available anymore -- check your Ground School access.");
    showSection('ground-school');
  }

  // The real, entitlement-gated companion content (objectives, key
  // concepts, scenario worksheet, Checkride Corner questions, Apex
  // Challenge, quiz) only exists for modules authored so far (PPL-M01
  // today) -- fetched from get-module-companion-content, which verifies
  // access server-side via requireModuleAccess() before returning
  // anything. Modules without authored content yet (companion.data.content
  // is null) fall back to the lighter GUIDED_NOTES_MODULES prompt list
  // below, same as before this pass.
  function fetchModuleCompanionContent(courseId, moduleId) {
    var cacheKey = courseId + ':' + moduleId;
    if (moduleCompanionCache[cacheKey]) return Promise.resolve(moduleCompanionCache[cacheKey]);
    return apexSupabase.functions.invoke('get-module-companion-content', {
      body: { course_id: courseId, module_id: moduleId },
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (res.error || !res.data) return null;
      moduleCompanionCache[cacheKey] = res.data;
      return res.data;
    }).catch(function () { return null; });
  }

  function loadGuidedNotes() {
    if (!member) return;
    var modules = accessibleGuidedNotesModules();
    var root = document.getElementById('guidedNotesRoot');
    if (!modules.length) {
      root.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:14px">No Ground School modules unlocked yet.</p>';
      return;
    }
    if (guidedNotesActiveModuleIndex >= modules.length) guidedNotesActiveModuleIndex = 0;
    var moduleDef = modules[guidedNotesActiveModuleIndex];

    Promise.all([
      apexSupabase.from('guided_notes').select('*').eq('profile_id', member.id).eq('course_id', moduleDef.courseId).eq('module_id', moduleDef.moduleId),
      apexSupabase.from('module_quiz_attempts').select('*').eq('profile_id', member.id).eq('course_id', moduleDef.courseId).eq('module_id', moduleDef.moduleId).order('completed_at', { ascending: false }).limit(1),
      fetchModuleCompanionContent(moduleDef.courseId, moduleDef.moduleId)
    ]).then(function (results) {
      var notesRes = results[0], attemptRes = results[1], companion = results[2];
      if (notesRes.error) {
        root.innerHTML = '<p style="color:#ff8b8b;font-size:14px">Could not load guided notes: ' + notesRes.error.message + '</p>';
        return;
      }
      var existingByPrompt = {};
      (notesRes.data || []).forEach(function (row) { existingByPrompt[row.prompt_id] = row; });
      var latestAttempt = (attemptRes.data && attemptRes.data[0]) || null;
      renderGuidedNotes(root, modules, existingByPrompt, moduleDef, companion, latestAttempt);
    });
  }

  function renderGuidedNotes(root, modules, existingByPrompt, moduleDef, companion, latestAttempt) {
    var tabsHtml = '<div style="display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap">' +
      modules.map(function (m, i) {
        var isActive = i === guidedNotesActiveModuleIndex;
        return '<button class="btn ' + (isActive ? 'btn--primary' : 'btn--ghost') + '" data-guided-module-tab data-module-index="' + i + '" style="padding:9px 16px;font-size:13px">' + m.moduleLabel + '</button>';
      }).join('') +
      '</div>';

    var content = companion && companion.content;
    // Derived, not stored: module_quiz_attempts rows are only ever written
    // on completed quiz submission (score/total computed client-side before
    // the insert -- see wireModuleQuizSection()), so a row existing for this
    // module is a semantically honest completion signal. No status column,
    // no draft state, no new table.
    var moduleComplete = !!latestAttempt;
    var headerHtml = '<div class="portal-card" style="margin-bottom:20px">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">' +
        '<div class="portal-header__eyebrow" style="margin-bottom:6px">' + moduleDef.courseLabel + ' · ' + moduleDef.moduleLabel.split(' · ')[0] + '</div>' +
        (moduleComplete ? '<span style="background:rgba(126,231,135,0.14);color:#7ee787;border-radius:20px;padding:4px 12px;font-size:12px;font-weight:700;white-space:nowrap">Module Complete</span>' : '') +
      '</div>' +
      '<h3 style="color:#fff;font-size:18px;font-weight:700;margin:0 0 8px">' + moduleDef.moduleLabel.split(' · ')[1] + '</h3>' +
      (content && content.modulePurpose ? '<p style="color:rgba(255,255,255,0.55);font-size:14px;line-height:1.6;margin:0">' + content.modulePurpose + '</p>' : '') +
      '</div>';

    root.innerHTML = tabsHtml + headerHtml + '<div id="guidedNotesBody"></div>';
    var body = document.getElementById('guidedNotesBody');

    if (content) {
      body.innerHTML = renderModuleCompanionRich(content, existingByPrompt, moduleDef) +
        renderModuleQuizSection(companion.quiz || [], moduleDef, latestAttempt);
      wireModuleCompanionRich(body, content, moduleDef);
      wireModuleQuizSection(body, companion.quiz || [], moduleDef);
    } else {
      body.innerHTML = moduleDef.prompts.map(function (p) {
        var row = existingByPrompt[p.id];
        var savedValue = row ? escapeForTextarea(row.response_text) : '';
        var statusText = row && row.response_text ? 'Saved ' + timeAgo(new Date(row.updated_at).getTime()) : 'Not started';
        return '<div class="portal-card" style="margin-bottom:16px" data-guided-note-card data-prompt-id="' + p.id + '" data-section-id="' + p.section + '">' +
          '<div class="portal-header__eyebrow" style="margin-bottom:6px">' + p.section + '</div>' +
          '<h3 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:12px">' + p.prompt + '</h3>' +
          '<textarea data-guided-note-input rows="4" placeholder="Type your response…" style="width:100%;padding:12px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none;resize:vertical;margin-bottom:10px">' + savedValue + '</textarea>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">' +
            '<span data-guided-note-status style="font-size:12.5px;color:rgba(255,255,255,0.4)">' + statusText + '</span>' +
            '<button class="btn btn--ghost" data-guided-note-save style="padding:8px 16px;font-size:13px">Save</button>' +
          '</div>' +
        '</div>';
      }).join('');
      wireGuidedNoteTextCards(body, moduleDef);
    }

    root.querySelectorAll('[data-guided-module-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        guidedNotesActiveModuleIndex = parseInt(btn.dataset.moduleIndex, 10);
        loadGuidedNotes();
      });
    });
  }

  // Generic free-text card, shared by every rich-content section below
  // (guided notes, key concepts, scenario worksheet, Checkride Corner
  // answers, Knowledge Check reflection prompts, reflection questions,
  // Apex Challenge fields) -- same markup/save contract as the plain
  // fallback cards above, just parameterized instead of reading from
  // moduleDef.prompts.
  function textFieldCard(promptId, sectionId, sectionLabel, promptHtml, existingByPrompt, opts) {
    opts = opts || {};
    var row = existingByPrompt[promptId];
    var savedValue = row ? escapeForTextarea(row.response_text) : '';
    var statusText = row && row.response_text ? 'Saved ' + timeAgo(new Date(row.updated_at).getTime()) : 'Not started';
    var inputHtml = opts.singleLine
      ? '<input type="' + (opts.inputType || 'text') + '" data-guided-note-input placeholder="' + (opts.placeholder || 'Type your response…') + '" value="' + savedValue + '" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none;margin-bottom:10px">'
      : '<textarea data-guided-note-input rows="' + (opts.rows || 3) + '" placeholder="' + (opts.placeholder || 'Type your response…') + '" style="width:100%;padding:12px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none;resize:vertical;margin-bottom:10px">' + savedValue + '</textarea>';
    return '<div class="portal-card" style="margin-bottom:14px" data-guided-note-card data-prompt-id="' + promptId + '" data-section-id="' + sectionId + '">' +
      (sectionLabel ? '<div class="portal-header__eyebrow" style="margin-bottom:6px">' + sectionLabel + '</div>' : '') +
      '<div style="color:#fff;font-size:14.5px;font-weight:600;margin-bottom:10px;line-height:1.5">' + promptHtml + '</div>' +
      inputHtml +
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">' +
        '<span data-guided-note-status style="font-size:12.5px;color:rgba(255,255,255,0.4)">' + statusText + '</span>' +
        '<button class="btn btn--ghost" data-guided-note-save style="padding:8px 16px;font-size:13px">Save</button>' +
      '</div>' +
    '</div>';
  }

  // Shared 3-value confidence rating control -- Checkride Corner (per
  // question) and Scenario Workshop (whole scenario) both render this same
  // markup/value contract so wireModuleCompanionRich() only needs one click
  // handler for every rating surface in the workbook.
  function confidenceRatingGroupHtml(ratingId, sectionId, rating) {
    return '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap" data-rating-group data-rating-id="' + ratingId + '" data-section-id="' + sectionId + '">' +
      '<button type="button" class="btn ' + (rating === 'confident' ? 'btn--primary' : 'btn--ghost') + '" data-rating-value="confident" style="padding:7px 14px;font-size:12.5px">Confident</button>' +
      '<button type="button" class="btn ' + (rating === 'needs_review' ? 'btn--primary' : 'btn--ghost') + '" data-rating-value="needs_review" style="padding:7px 14px;font-size:12.5px">Needs Review</button>' +
      '<button type="button" class="btn ' + (rating === 'not_yet' ? 'btn--primary' : 'btn--ghost') + '" data-rating-value="not_yet" style="padding:7px 14px;font-size:12.5px">Not Yet</button>' +
    '</div>';
  }

  function renderModuleCompanionRich(content, existingByPrompt, moduleDef) {
    var html = '';

    if (content.objectives && content.objectives.length) {
      html += '<div class="portal-card" style="margin-bottom:20px">' +
        '<div class="portal-header__eyebrow" style="margin-bottom:10px">Learning Objectives</div>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin:0 0 14px">Check each box as you build confidence in that objective.</p>' +
        content.objectives.map(function (o) {
          var row = existingByPrompt[o.id];
          var checked = row && row.response_text === 'checked';
          return '<label style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px;cursor:pointer;font-size:14px;color:' + (checked ? '#fff' : 'rgba(255,255,255,0.7)') + '">' +
            '<input type="checkbox" data-objective-checkbox data-objective-id="' + o.id + '" ' + (checked ? 'checked' : '') + ' style="margin-top:3px;accent-color:var(--gold)">' +
            '<span>' + o.label + '</span>' +
          '</label>';
        }).join('') +
      '</div>';
    }

    if (content.guidedNotes && content.guidedNotes.length) {
      html += '<div style="margin-bottom:6px"><div class="portal-header__eyebrow" style="margin:20px 0 10px">Guided Notes</div></div>';
      html += content.guidedNotes.map(function (gn) {
        return textFieldCard(gn.id, gn.section, gn.section, gn.prompt, existingByPrompt, { rows: 3 });
      }).join('');
    }

    if (content.keyConcepts && content.keyConcepts.length) {
      html += '<div class="portal-card" style="margin-bottom:20px;margin-top:20px">' +
        '<div class="portal-header__eyebrow" style="margin-bottom:12px">Key Concepts &amp; Definitions</div>' +
        content.keyConcepts.map(function (kc) {
          var promptId = 'keyconcept-' + kc.id;
          var row = existingByPrompt[promptId];
          var savedValue = row ? escapeForTextarea(row.response_text) : '';
          return '<div style="margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid rgba(255,255,255,0.06)" data-guided-note-card data-prompt-id="' + promptId + '" data-section-id="key-concepts">' +
            '<div style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:4px">' + kc.term + '</div>' +
            '<div style="color:rgba(255,255,255,0.55);font-size:13.5px;line-height:1.6;margin-bottom:8px">' + kc.definition + '</div>' +
            '<input type="text" data-guided-note-input placeholder="In my own words…" value="' + savedValue + '" style="width:100%;padding:9px 12px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:13.5px;color:#fff;background:rgba(11,31,58,0.6);outline:none;margin-bottom:6px">' +
            '<div style="display:flex;justify-content:flex-end;align-items:center;gap:10px">' +
              '<span data-guided-note-status style="font-size:12px;color:rgba(255,255,255,0.4)">' + (row && row.response_text ? 'Saved ' + timeAgo(new Date(row.updated_at).getTime()) : 'Not started') + '</span>' +
              '<button class="btn btn--ghost" data-guided-note-save style="padding:6px 14px;font-size:12.5px">Save</button>' +
            '</div>' +
          '</div>';
        }).join('') +
      '</div>';
    }

    if (content.scenario) {
      var scenarioRatingId = 'scenario-workshop-rating';
      var scenarioRatingRow = existingByPrompt[scenarioRatingId];
      var scenarioRating = scenarioRatingRow ? scenarioRatingRow.response_text : '';
      html += '<div class="portal-card" style="margin-bottom:20px">' +
        '<div class="portal-header__eyebrow" style="margin-bottom:10px">Scenario Workshop Worksheet</div>' +
        '<p style="color:rgba(255,255,255,0.6);font-size:14px;line-height:1.7;font-style:italic;margin:0 0 16px">' + content.scenario.narrative + '</p>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin:0 0 10px">How confident are you handling this scenario overall?</p>' +
        confidenceRatingGroupHtml(scenarioRatingId, 'scenario-workshop', scenarioRating) +
      '</div>';
      html += content.scenario.prompts.map(function (sp) {
        return textFieldCard(sp.id, 'scenario-workshop', null, sp.prompt, existingByPrompt, { rows: 3 });
      }).join('');
    }

    if (content.checkrideCorner && content.checkrideCorner.length) {
      html += '<div style="margin:20px 0 10px"><div class="portal-header__eyebrow">Checkride Corner Notes</div>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin:6px 0 0">Fill this in live during or right after class, then self-rate.</p></div>';
      html += content.checkrideCorner.map(function (cc, i) {
        var answerId = cc.id + '-answer';
        var ratingId = cc.id + '-rating';
        var answerRow = existingByPrompt[answerId];
        var ratingRow = existingByPrompt[ratingId];
        var savedAnswer = answerRow ? escapeForTextarea(answerRow.response_text) : '';
        var rating = ratingRow ? ratingRow.response_text : '';
        return '<div class="portal-card" style="margin-bottom:14px" data-guided-note-card data-prompt-id="' + answerId + '" data-section-id="checkride-corner">' +
          '<div style="color:#fff;font-size:14.5px;font-weight:600;margin-bottom:10px">' + (i + 1) + '. ' + cc.question + '</div>' +
          '<textarea data-guided-note-input rows="3" placeholder="Your answer…" style="width:100%;padding:12px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none;resize:vertical;margin-bottom:10px">' + savedAnswer + '</textarea>' +
          '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">' +
            '<span data-guided-note-status style="font-size:12.5px;color:rgba(255,255,255,0.4)">' + (answerRow && answerRow.response_text ? 'Saved ' + timeAgo(new Date(answerRow.updated_at).getTime()) : 'Not started') + '</span>' +
            '<button class="btn btn--ghost" data-guided-note-save style="padding:8px 16px;font-size:13px">Save</button>' +
          '</div>' +
          confidenceRatingGroupHtml(ratingId, 'checkride-corner', rating) +
        '</div>';
      }).join('');
    }

    if (content.knowledgeCheckQuestions && content.knowledgeCheckQuestions.length) {
      html += '<div class="portal-header__eyebrow" style="margin:20px 0 10px">Knowledge Check Questions</div>';
      html += content.knowledgeCheckQuestions.map(function (kcq) {
        return textFieldCard(kcq.id, 'knowledge-check', null, kcq.prompt, existingByPrompt, { rows: 2 });
      }).join('');
    }

    if (content.reflectionQuestions && content.reflectionQuestions.length) {
      html += '<div class="portal-header__eyebrow" style="margin:20px 0 10px">Reflection Questions</div>';
      html += content.reflectionQuestions.map(function (r) {
        return textFieldCard(r.id, 'reflection', null, r.prompt, existingByPrompt, { rows: 2 });
      }).join('');
    }

    if (content.apexChallenge) {
      html += '<div class="portal-card" style="margin-bottom:20px;margin-top:20px">' +
        '<div class="portal-header__eyebrow" style="margin-bottom:10px">Apex Challenge</div>' +
        '<p style="color:rgba(255,255,255,0.6);font-size:14px;line-height:1.7;margin:0">' + content.apexChallenge.instructions + '</p>' +
      '</div>';
      html += content.apexChallenge.fields.map(function (f) {
        return textFieldCard(f.id, 'apex-challenge', null, f.label, existingByPrompt, {
          singleLine: f.type !== 'textarea',
          inputType: f.type === 'date' ? 'date' : 'text',
          rows: 3
        });
      }).join('');
    }

    return html;
  }

  function wireModuleCompanionRich(root, content, moduleDef) {
    wireGuidedNoteTextCards(root, moduleDef);

    root.querySelectorAll('[data-objective-checkbox]').forEach(function (checkbox) {
      checkbox.addEventListener('change', function () {
        var objectiveId = checkbox.dataset.objectiveId;
        apexSupabase.from('guided_notes').upsert({
          profile_id: member.id,
          course_id: moduleDef.courseId,
          module_id: moduleDef.moduleId,
          section_id: 'objectives',
          prompt_id: objectiveId,
          response_text: checkbox.checked ? 'checked' : '',
          updated_at: new Date().toISOString()
        }, { onConflict: 'profile_id,course_id,module_id,section_id,prompt_id' });
      });
    });

    root.querySelectorAll('[data-rating-group]').forEach(function (group) {
      var ratingId = group.dataset.ratingId;
      var ratingSectionId = group.dataset.sectionId || 'checkride-corner';
      group.querySelectorAll('[data-rating-value]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var value = btn.dataset.ratingValue;
          group.querySelectorAll('[data-rating-value]').forEach(function (b) {
            b.classList.toggle('btn--primary', b === btn);
            b.classList.toggle('btn--ghost', b !== btn);
          });
          apexSupabase.from('guided_notes').upsert({
            profile_id: member.id,
            course_id: moduleDef.courseId,
            module_id: moduleDef.moduleId,
            section_id: ratingSectionId,
            prompt_id: ratingId,
            response_text: value,
            updated_at: new Date().toISOString()
          }, { onConflict: 'profile_id,course_id,module_id,section_id,prompt_id' });
          // One click is already one intentional action -- no debounce, no
          // volume concern, unlike the free-text autosave events above.
          if (window.apexTrack) apexTrack('confidence_rating_set', { module_id: moduleDef.moduleId, source_type: ratingSectionId, rating: value });

          // Sprint 3 -- unified ACS evidence. content_id matches exactly
          // how v126's content_acs_mappings rows are keyed: checkride_corner
          // is module-namespaced ("PPL-M01:cc-1", stripping the "-rating"
          // suffix ratingId carries); scenario_workshop is the module id
          // alone (one scenario per module). A no-op for any question/
          // module with no mapping row (everything but PPL-M01 today).
          var confidenceValue = value === 'confident' ? 1.0 : value === 'needs_review' ? 0.5 : 0.0;
          var evidenceContentId = ratingSectionId === 'scenario-workshop'
            ? moduleDef.moduleId
            : moduleDef.moduleId + ':' + ratingId.replace(/-rating$/, '');
          apexSupabase.rpc('record_ground_school_evidence', {
            p_profile_id: member.id,
            p_content_type: ratingSectionId === 'scenario-workshop' ? 'scenario_workshop' : 'checkride_corner',
            p_content_id: evidenceContentId,
            p_source_id: moduleDef.moduleId + ':' + ratingSectionId + ':' + ratingId,
            p_is_correct: null,
            p_self_confidence: confidenceValue
          });
        });
      });
    });
  }

  // Shared save/autosave wiring for every [data-guided-note-card] in a
  // root element -- both the plain fallback prompt list and every
  // free-text card rendered by renderModuleCompanionRich() use this same
  // contract (a data-prompt-id/data-section-id card containing one
  // data-guided-note-input and a data-guided-note-save button).
  function wireGuidedNoteTextCards(root, moduleDef) {
    root.querySelectorAll('[data-guided-note-card]').forEach(function (card) {
      var promptId = card.dataset.promptId;
      var sectionId = card.dataset.sectionId || promptId;
      var input = card.querySelector('[data-guided-note-input]');
      var status = card.querySelector('[data-guided-note-status]');
      var saveBtn = card.querySelector('[data-guided-note-save]');
      var timerKey = moduleDef.moduleId + ':' + promptId;

      function save() {
        saveBtn.disabled = true;
        status.style.color = 'rgba(255,255,255,0.4)';
        status.textContent = 'Saving…';
        apexSupabase.from('guided_notes').upsert({
          profile_id: member.id,
          course_id: moduleDef.courseId,
          module_id: moduleDef.moduleId,
          section_id: sectionId,
          prompt_id: promptId,
          response_text: input.value,
          updated_at: new Date().toISOString()
        }, { onConflict: 'profile_id,course_id,module_id,section_id,prompt_id' }).then(function (res) {
          saveBtn.disabled = false;
          if (res.error) {
            status.style.color = '#ff8b8b';
            status.textContent = 'Could not save — try again';
            return;
          }
          status.style.color = 'rgba(255,255,255,0.4)';
          status.textContent = 'Saved just now';

          // Analytics is decoupled from the DB's autosave cadence -- the DB
          // above just saved (as it does on every debounce/manual-save
          // cycle), but the event below fires at most once per response per
          // page load, the first time it becomes meaningfully populated.
          // No response text is ever included, only metadata.
          if (window.apexTrack && input.value.trim() && !workbookResponseAnalyticsFired[timerKey]) {
            workbookResponseAnalyticsFired[timerKey] = true;
            apexTrack('workbook_response_saved', { module_id: moduleDef.moduleId, section_type: sectionId });
          }
        });
      }

      saveBtn.addEventListener('click', save);

      // Autosave 1.5s after the member stops typing, in addition to the
      // manual Save button -- matches the "autosave or manual save"
      // requirement without making the button feel redundant.
      input.addEventListener('input', function () {
        status.style.color = 'rgba(255,255,255,0.4)';
        status.textContent = 'Unsaved changes…';
        clearTimeout(guidedNotesSaveTimers[timerKey]);
        guidedNotesSaveTimers[timerKey] = setTimeout(save, 1500);
      });
    });
  }

  /* ── Scored Knowledge Check quiz ──────────────────────────────────
     Self-study, not a proctored exam -- correct answers and
     explanations arrive with the questions (same trust model as
     DPE_DATA's model_answer), and the score is computed client-side
     against that same payload, then recorded to module_quiz_attempts
     for progress tracking. */
  function renderModuleQuizSection(quiz, moduleDef, latestAttempt) {
    if (!quiz.length) return '';
    var summaryHtml = latestAttempt
      ? '<p style="color:rgba(255,255,255,0.55);font-size:13.5px;margin:6px 0 0">Last attempt: ' + latestAttempt.score + ' / ' + latestAttempt.total + ' — ' + timeAgo(new Date(latestAttempt.completed_at).getTime()) + '</p>'
      : '<p style="color:rgba(255,255,255,0.55);font-size:13.5px;margin:6px 0 0">Not attempted yet.</p>';

    var questionsHtml = quiz.map(function (q, i) {
      var choicesHtml = '';
      if (q.question_type === 'multiple_choice' && q.choices) {
        choicesHtml = q.choices.map(function (c) {
          return '<label style="display:flex;align-items:center;gap:9px;margin-bottom:8px;cursor:pointer;font-size:14px;color:rgba(255,255,255,0.8)">' +
            '<input type="radio" name="quiz-' + q.id + '" value="' + c.key + '" data-quiz-choice style="accent-color:var(--gold)">' +
            '<span>' + c.key + ') ' + c.label + '</span>' +
          '</label>';
        }).join('');
      } else {
        choicesHtml = '<textarea data-quiz-freetext rows="2" placeholder="Your answer (self-graded — the explanation shows once you submit)…" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none;resize:vertical"></textarea>';
      }
      return '<div class="portal-card" style="margin-bottom:14px" data-quiz-question data-question-id="' + q.id + '" data-question-type="' + q.question_type + '">' +
        '<div style="color:#fff;font-size:14.5px;font-weight:600;margin-bottom:10px">' + (i + 1) + '. ' + q.prompt + '</div>' +
        choicesHtml +
        '<div data-quiz-result hidden style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(255,255,255,0.08);font-size:13.5px;line-height:1.6;color:rgba(255,255,255,0.6)"></div>' +
      '</div>';
    }).join('');

    return '<div style="margin-top:28px">' +
      '<div class="portal-card" style="margin-bottom:16px">' +
        '<div class="portal-header__eyebrow" style="margin-bottom:6px">Knowledge Check</div>' +
        '<h3 style="color:#fff;font-size:16px;font-weight:700;margin:0">Scored self-assessment quiz</h3>' +
        summaryHtml +
      '</div>' +
      '<div id="moduleQuizQuestions">' + questionsHtml + '</div>' +
      '<button class="btn btn--primary" id="moduleQuizSubmit" style="padding:12px 24px;font-size:14px;margin-top:8px">Submit Quiz</button>' +
      '<div id="moduleQuizScoreSummary" style="margin-top:14px"></div>' +
    '</div>';
  }

  function wireModuleQuizSection(root, quiz, moduleDef) {
    var submitBtn = root.querySelector('#moduleQuizSubmit');
    if (!submitBtn || !quiz.length) return;

    submitBtn.addEventListener('click', function () {
      var answers = {};
      var results = {};
      var score = 0;

      root.querySelectorAll('[data-quiz-question]').forEach(function (card) {
        var qid = card.dataset.questionId;
        var qtype = card.dataset.questionType;
        var q = quiz.filter(function (item) { return item.id === qid; })[0];
        var resultEl = card.querySelector('[data-quiz-result]');
        var isCorrect = null;

        if (qtype === 'multiple_choice') {
          var checked = card.querySelector('[data-quiz-choice]:checked');
          var chosen = checked ? checked.value : null;
          answers[qid] = chosen;
          isCorrect = chosen === q.correct_choice;
          results[qid] = isCorrect;
          if (isCorrect) score++;
        } else {
          var freetext = card.querySelector('[data-quiz-freetext]');
          answers[qid] = freetext ? freetext.value : '';
        }

        resultEl.hidden = false;
        var resultLabel = isCorrect === true ? '<span style="color:#7ee787;font-weight:700">Correct.</span> '
          : isCorrect === false ? '<span style="color:#ff8b8b;font-weight:700">Not quite.</span> '
          : '<span style="color:var(--gold);font-weight:700">Model answer:</span> ';
        resultEl.innerHTML = resultLabel + q.model_answer;
      });

      var total = quiz.filter(function (q) { return q.question_type === 'multiple_choice'; }).length;
      submitBtn.disabled = true;
      apexSupabase.from('module_quiz_attempts').insert({
        profile_id: member.id,
        course_id: moduleDef.courseId,
        module_id: moduleDef.moduleId,
        answers: answers,
        results: results,
        score: score,
        total: total
      }).select('id').single().then(function (res) {
        submitBtn.disabled = false;
        var summary = document.getElementById('moduleQuizScoreSummary');
        if (res.error) {
          summary.innerHTML = '<p style="color:#ff8b8b;font-size:13.5px">Could not save this attempt — your answers above are still shown.</p>';
          return;
        }
        summary.innerHTML = '<p style="color:#fff;font-size:15px;font-weight:700">Scored ' + score + ' / ' + total + ' on the multiple-choice questions.</p>';
        if (window.apexTrack) apexTrack('module_quiz_completed', { module_id: moduleDef.moduleId, score: score, total: total });

        // Sprint 3 -- unified ACS evidence. Only questions with a real
        // content_acs_mappings row (verified content-by-content against
        // an actual ACS task, see v126) ever produce evidence; the RPC
        // itself is a no-op for any unmapped question_id, so this is
        // safe to call unconditionally for every scored question.
        //
        // Sprint 4 Part 6 -- these previously fired as bare unawaited
        // .forEach() calls; readiness refresh needs to happen only after
        // the whole evidence batch has actually settled, not while the
        // per-question RPCs are still racing. Promise.allSettled() (not
        // Promise.all()) so one failed evidence call never blocks the
        // trigger or throws into quiz-completion UX, which is already
        // shown above and must never wait on this.
        var attemptId = res.data && res.data.id;
        if (attemptId) {
          var evidencePromises = Object.keys(results).map(function (qid) {
            return apexSupabase.rpc('record_ground_school_evidence', {
              p_profile_id: member.id,
              p_content_type: 'module_quiz_question',
              p_content_id: qid,
              p_source_id: attemptId + ':' + qid,
              p_is_correct: results[qid],
              p_self_confidence: null
            });
          });
          Promise.allSettled(evidencePromises).then(function () { triggerReadinessRefresh(); });
        }
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     EMAIL ENGINE — reuses the `send-email` Edge Function (Resend).
     Milestone/recommendation emails fire directly from the client
     since they're tied to real-time user actions, so a member sees the
     payoff immediately. They're also recomputed server-side on a daily
     schedule by send-lifecycle-emails (Phase 3 — see
     portal/supabase/functions/send-lifecycle-emails and
     RETENTION_SYSTEM.md), which catches whatever this client-side path
     misses (tab never reopened at the right moment) and is the only
     path for the two email types with no client-side equivalent at
     all: the 7-day inactivity nudge and the checkride countdown.
     ══════════════════════════════════════════════════════════════ */
  // Kept in sync manually with portal/supabase/functions/_shared/emailTemplate.ts
  // (no shared module between client JS and Deno edge functions) — match that
  // file's markup exactly whenever this one changes, and vice versa.
  function emailTemplate(contentHtml) {
    return '<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
      '<body style="margin:0;padding:0;background:#E5E7EB;font-family:Arial,Helvetica,sans-serif;color:#1F2937;">' +
      '<div style="max-width:560px;margin:0 auto;background:#FFFFFF;">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0B1F3A;">' +
      '<tr><td align="center" style="padding:28px 16px;">' +
      '<img src="https://apexaviationtx.com/apexwhite.png" alt="Apex Advantage" width="160" style="display:block;margin:0 auto 10px;height:auto;max-width:160px;">' +
      '<div style="font-size:14px;font-weight:700;letter-spacing:2px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;">APEX ADVANTAGE</div>' +
      '</td></tr></table>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:32px 24px 8px;">' +
      contentHtml +
      '</td></tr></table>' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="padding:20px 24px 28px;border-top:1px solid #E5E7EB;">' +
      '<p style="font-size:12px;color:#4B5563;margin:16px 0 4px;text-align:center;font-family:Arial,Helvetica,sans-serif;">Apex Aviation &middot; Austin, TX</p>' +
      '<p style="font-size:11px;margin:0;text-align:center;font-family:Arial,Helvetica,sans-serif;">' +
      '<a href="https://apexaviationtx.com" style="color:#4B5563;text-decoration:underline;">apexaviationtx.com</a>' +
      '</p>' +
      '</td></tr></table>' +
      '</div></body></html>';
  }

  function sendPortalEmail(to, subject, contentHtml) {
    if (!to) return Promise.resolve();
    return apexSupabase.functions.invoke('send-email', {
      body: { to: to, subject: subject, html: emailTemplate(contentHtml) }
    }).catch(function (e) { console.warn('Email send failed', e); });
  }

  // Same UTM convention as send-lifecycle-emails/index.ts's own
  // lifecycleCtaUrl() -- kept in sync by hand like the shell above, since
  // this client-triggered path fires the same emails as that server-side
  // cron. Query string before the hash so the member still lands on the
  // right section (email-system audit, "audit every link/CTA/UTM").
  function lifecycleCtaUrl(campaign, content, hash) {
    return 'https://apexaviationtx.com/portal.html?utm_source=email&utm_medium=email&utm_campaign=' + campaign + '&utm_content=' + content + (hash || '');
  }

  function logEventOnce(type, metadata) {
    if (!member || loggedEventTypes[type]) return;
    loggedEventTypes[type] = true;
    apexSupabase.from('portal_events').insert({ profile_id: member.id, event_type: type, metadata: metadata || {} });
  }

  function daysSinceEmail(emailType) {
    if (!emailedTypes[emailType]) return Infinity;
    return (Date.now() - emailedTypes[emailType]) / (24 * 3600 * 1000);
  }

  function sendThrottledEmail(emailType, to, subject, contentHtml, minDays) {
    if (!member || daysSinceEmail(emailType) < minDays) return;
    emailedTypes[emailType] = Date.now();
    // Log-before-send, mirroring send-lifecycle-emails' processWeakArea:
    // only actually send once the log row is confirmed written, so a
    // reload that re-hydrates emailedTypes from a not-yet-committed (or
    // never-committed, e.g. this insert racing the daily cron's own
    // log-then-send for the same member+category) row can't slip past
    // the daysSinceEmail() check above and re-send the same email.
    // Sending first and logging as an unchecked fire-and-forget (the
    // previous behavior here) meant a failed or merely-slow insert left
    // no record to block the next page load from sending again.
    apexSupabase.from('portal_email_log').insert({ profile_id: member.id, email_type: emailType }).then(function (res) {
      if (res.error) return;
      sendPortalEmail(to, subject, contentHtml);
    });
  }

  // One-time milestone emails dedupe via portal_events (loggedEventTypes,
  // above) rather than portal_email_log, but also log to
  // portal_email_log here so the two stay consistent with each other and
  // with what send-lifecycle-emails (the server-side reconciliation job,
  // Phase 3) writes when it's the one that ends up sending instead.
  function logEmailSent(emailType) {
    if (!member) return;
    apexSupabase.from('portal_email_log').insert({ profile_id: member.id, email_type: emailType });
  }

  /* ── Lifecycle milestone emails ───────────────────────────────── */
  // portal_first_login used to be gated on loggedEventTypes['first_login']
  // -- an in-memory flag seeded once per page load from a SELECT against
  // portal_events, then set true client-side BEFORE the matching INSERT
  // was even confirmed. Nothing about that was atomic: two tabs/devices
  // for the same profile loading the portal within the same window both
  // ran that SELECT before either INSERT landed, both saw "no first_login
  // row yet," and both fired -- this is what produced GA4's ~11.5
  // events-per-user reading for this event. claimFirstPortalLoginOnce()
  // replaces it with a single conditional UPDATE (claim_first_portal_
  // login(), supabase-portal-schema-v83.sql) that Postgres guarantees at
  // most one caller can ever win, across every tab/device/browser for
  // that profile, forever -- not just within one page session.
  var firstLoginClaimPromise = null;
  function claimFirstPortalLoginOnce() {
    if (!member) return Promise.resolve(false);
    if (!firstLoginClaimPromise) {
      // The actual tracking/onboarding side effects live INSIDE this
      // promise chain, not in a .then() attached by each caller -- that's
      // what keeps them firing at most once per page load even though
      // checkLifecycleMilestones() (and therefore this function) gets
      // called many times per session via renderReadiness().
      //
      // Readiness Bridge Phase 1 fix: a live production audit found
      // first_portal_login_at unset for every profile in the database
      // (157/157) despite the paired portal_first_login analytics event
      // firing for real accounts -- proof the RPC call was failing
      // somewhere between "analytics believed it won the claim" and "the
      // column actually persisted," but the previous `.catch(function ()
      // { return false })` discarded the real error, so the failure was
      // completely invisible and never diagnosed. Two changes: (1) log
      // the real error instead of swallowing it, so this class of failure
      // is finally observable; (2) clear the memoized promise on failure
      // so the very next checkLifecycleMilestones() call (renderReadiness()
      // calls it repeatedly per session, not just once) retries
      // immediately, instead of only on the next full page reload.
      var claimingProfileId = member.id;
      firstLoginClaimPromise = apexSupabase.rpc('claim_first_portal_login', { p_profile_id: claimingProfileId })
        .then(function (res) {
          if (res.error) {
            console.error('claim_first_portal_login failed', res.error);
            firstLoginClaimPromise = null;
            return false;
          }
          return res.data === true;
        })
        .catch(function (err) {
          console.error('claim_first_portal_login threw', err);
          firstLoginClaimPromise = null;
          return false;
        })
        .then(function (won) {
          if (!won) return false;
          if (window.apexTrack) apexTrack('portal_first_login', { profile_id: claimingProfileId });
          // CompleteRegistration -- fires once, at the member's actual
          // first login (password set + portal opened for real), not at
          // account creation (that's Lead, fired in portal-login.html's
          // signup handler). This is the "portal signup completion"
          // moment.
          if (window.apexTrackStandard) apexTrackStandard('CompleteRegistration', { content_name: 'Apex Advantage Portal' });
          return true;
        });
    }
    return firstLoginClaimPromise;
  }

  // Funnel-coherence pass -- identity stitching. anonId() (analytics-
  // events.js) now persists via a cookie shared across apexaviationtx.com
  // and advantage.apexaviationtx.com, so the SAME anon_id a visitor
  // picked up on the marketing site (readiness assessment, checkride-
  // prep.html, etc.) is still readable here once they reach the real
  // portal -- but only going forward from whenever that cookie was first
  // set. link_analytics_identity() (supabase-portal-schema-v85.sql)
  // durably records (anon_id -> profile_id) the first time each profile
  // is ever seen with a given anon_id, so the funnel RPCs can resolve
  // every earlier anonymous event from that same browser to this profile
  // even after the anon_id itself later disappears from analytics_events
  // rows (once fully authenticated, most future events carry profile_id
  // directly and don't need the map at all -- this exists specifically
  // to bridge the anonymous-to-authenticated moment).
  var identityLinkPromise = null;
  function linkAnalyticsIdentityOnce() {
    if (!member || !window.apexGetAnonId) return Promise.resolve(false);
    if (!identityLinkPromise) {
      var anon = window.apexGetAnonId();
      identityLinkPromise = anon
        ? apexSupabase.rpc('link_analytics_identity', { p_anon_id: anon }).then(function () {}, function () { /* best-effort */ })
        : Promise.resolve();
    }
    return identityLinkPromise;
  }

  // Activation-optimization pass -- root cause of training_stage/
  // primary_focus_area showing "not_set" for most of the current signup
  // cohort: showWelcomeOnboarding() used to be shown ONLY inside
  // claimFirstPortalLoginOnce()'s "won" branch above, i.e. gated behind
  // the exact same one-shot-per-profile-ever claim as the
  // portal_first_login analytics event. That's the right gate for an
  // event that must fire exactly once, but the wrong gate for a UI
  // prompt that's supposed to keep asking until it actually gets an
  // answer -- a member who dismissed the card, or closed the tab before
  // clicking through their very first session, permanently lost any
  // future chance to set these fields, even on every later login.
  // Decoupled here: onboarding visibility now depends only on whether
  // training_stage is still unset, re-checked on every call (guarded by
  // onboardingShownThisLoad so it doesn't re-run/re-attach listeners on
  // every one of checkLifecycleMilestones()'s many calls per session).
  var onboardingShownThisLoad = false;
  function maybeShowWelcomeOnboarding() {
    if (!member || onboardingShownThisLoad || ApexCommandCenter.onboardingState(member) === 'complete') return;
    onboardingShownThisLoad = true;
    showWelcomeOnboarding();
    // Sprint 1 -- the UI re-prompt above is intentionally unchanged (still
    // shows on every qualifying load/tab, exactly as the comment above
    // this function explains). Only the analytics EVENT is capped, at
    // most once per profile per calendar day, via claim_daily_view()
    // (v123) -- a small dedicated primitive, not the email-specific
    // claim_milestone_email(). This is what stops onboarding_viewed from
    // looking "noisy" (many rows/day for a member who reloads or has
    // several tabs open) without touching the deliberate cross-session
    // re-prompt behavior at all.
    if (window.apexTrack) {
      apexSupabase.rpc('claim_daily_view', { p_profile_id: member.id, p_claim_key: 'onboarding_viewed' }).then(function (res) {
        if (res && !res.error && res.data === true) apexTrack('onboarding_viewed', { profile_id: member.id });
        else if (res && res.error) console.error('claim_daily_view(onboarding_viewed) failed', res.error);
      }, function (err) { console.error('claim_daily_view(onboarding_viewed) threw', err); });
    }
  }

  // Same atomic-claim pattern as claim_first_portal_login() (v83), for
  // the same reason: the OLD "has this member done anything yet" check
  // below was `DPE_DATA.some(d => studied[d.id])`, and DPE_DATA is only
  // ever populated for checkride_prep_unlocked members (loadPremiumContent()
  // returns immediately otherwise -- get-premium-content's 403 is the
  // real paywall enforcement, DPE_DATA empty client-side is just the
  // visible symptom). A FREE member answering the free daily question
  // writes a real row to portal_question_progress -- and the SERVER-side
  // get_retention_kpis()/get_activation_email_kpis() correctly count it
  // -- but every client-side check keyed on DPE_DATA silently saw an
  // empty array and never fired, so free members (exactly who this pass
  // is trying to activate) got no in-app confirmation of their own first
  // real activity, ever. hasMeaningfulActivity() below reads the
  // `studied` map directly (shared between questions and scenarios --
  // see progressTableFor()) plus AI DPE sessions, none of which require
  // DPE_DATA to be populated.
  // Same 8 values as the onboarding focus-area buttons (portal.html,
  // [data-onboarding-focus]) -- display labels only, not a second source
  // of truth for the option set itself.
  var FOCUS_AREA_LABELS = {
    airspace: 'Airspace', weather: 'Weather', aircraft_systems: 'Aircraft Systems',
    regulations: 'Regulations', performance: 'Performance', weight_balance: 'Weight & Balance',
    navigation: 'Navigation', adm: 'Aeronautical Decision-Making', not_sure: 'Not sure yet'
  };
  function hasMeaningfulActivity() {
    return Object.keys(studied).some(function (id) { return studied[id]; }) || myAiDpeSessions.length > 0;
  }
  var activationClaimPromise = null;
  function claimActivationCompletedOnce() {
    if (!member || !hasMeaningfulActivity()) return Promise.resolve(false);
    if (!activationClaimPromise) {
      // Readiness Bridge Phase 1 fix -- same class of bug, same fix, as
      // claimFirstPortalLoginOnce() above: log the real error instead of
      // swallowing it, and clear the memoized promise on failure so this
      // retries on the very next checkLifecycleMilestones() call rather
      // than silently never persisting activated_at.
      activationClaimPromise = apexSupabase.rpc('claim_activation_completed', { p_profile_id: member.id })
        .then(function (res) {
          if (res.error) {
            console.error('claim_activation_completed failed', res.error);
            activationClaimPromise = null;
            return false;
          }
          return res.data === true;
        })
        .catch(function (err) {
          console.error('claim_activation_completed threw', err);
          activationClaimPromise = null;
          return false;
        })
        .then(function (won) {
          if (!won) return false;
          if (window.apexTrack) {
            apexTrack('first_action_completed', { profile_id: member.id, training_stage: member.trainingStage || null });
            apexTrack('activation_completed', { profile_id: member.id, training_stage: member.trainingStage || null });
          }
          showFirstActivationCelebration();
          return true;
        });
    }
    return activationClaimPromise;
  }

  // One-time milestone emails (first_question_completed, readiness_25/
  // 50/75/90, checkride_mode_completed_email, checkride_passed) used to
  // gate on loggedEventTypes -- the same non-atomic "SELECT to hydrate a
  // flag, then fire-and-forget INSERT to claim it" pattern documented
  // above claimFirstPortalLoginOnce, and never given the same atomic fix.
  // If that INSERT doesn't survive (dropped connection, tab/app
  // backgrounded mid-request), the next page load's SELECT finds nothing
  // and re-sends the same congratulatory email. claim_milestone_email()
  // (supabase-portal-schema-v87.sql) replaces the read with a single
  // atomic INSERT ... ON CONFLICT that Postgres guarantees at most one
  // caller can ever win, across every tab/device/page load, forever --
  // matching claim_first_portal_login/claim_activation_completed above.
  // sendFn (the actual email + any tracking) lives inside the memoized
  // promise chain, not in a .then() attached by each caller, so it runs
  // at most once per page session even though checkLifecycleMilestones()
  // calls this many times per session via renderReadiness().
  var milestoneEmailClaimPromises = {};
  function claimMilestoneEmailOnce(key, sendFn) {
    if (!member) return Promise.resolve(false);
    if (!milestoneEmailClaimPromises[key]) {
      milestoneEmailClaimPromises[key] = apexSupabase.rpc('claim_milestone_email', { p_profile_id: member.id, p_milestone_key: key })
        .then(function (res) { return !res.error && res.data === true; })
        .catch(function () { return false; })
        .then(function (won) {
          if (!won) return false;
          logEventOnce(key);
          sendFn();
          logEmailSent(key);
          return true;
        });
    }
    return milestoneEmailClaimPromises[key];
  }

  // Plain, professional confirmation -- per the brief, explicitly not a
  // gamified reward animation. Readiness % is only shown for unlocked
  // members: computeReadiness() is entirely a function of DPE_DATA (the
  // full paywalled question bank), which is empty for free members, so
  // it would always read 0% regardless of real activity -- showing that
  // to someone who just did real work would read as broken, not
  // encouraging. Questions Completed (from `studied` directly) and
  // Primary Focus (from onboarding) are accurate for every member.
  function showFirstActivationCelebration() {
    var card = document.getElementById('firstActivationCard');
    if (!card) return;
    var statsEl = document.getElementById('firstActivationStats');
    var completedCount = Object.keys(studied).filter(function (id) { return studied[id]; }).length;
    var stats = [];
    if (member.checkridePrepUnlocked) {
      stats.push({ label: 'Readiness', value: computeReadiness() + '%' });
    }
    stats.push({ label: 'Questions Completed', value: completedCount });
    if (member.primaryFocusArea) {
      stats.push({ label: 'Primary Focus', value: FOCUS_AREA_LABELS[member.primaryFocusArea] || member.primaryFocusArea });
    }
    if (statsEl) {
      statsEl.innerHTML = stats.map(function (s) {
        return '<div class="portal-card portal-stat"><div class="portal-stat__value">' + s.value + '</div><div class="portal-stat__label">' + s.label + '</div></div>';
      }).join('');
    }
    card.hidden = false;
    var dismissBtn = document.getElementById('firstActivationDismiss');
    var continueBtn = document.getElementById('firstActivationContinueBtn');
    if (dismissBtn) dismissBtn.onclick = function () { card.hidden = true; };
    if (continueBtn) continueBtn.onclick = function () {
      card.hidden = true;
      var plan = computeTrainingPlan();
      var nextTask = plan.tasks.filter(function (t) { return !t.done; })[0];
      if (nextTask) nextTask.go(); else showSection('dashboard');
    };
  }

  function checkLifecycleMilestones() {
    if (!member) return;

    // checkLifecycleMilestones() runs synchronously inside renderReadiness(),
    // which itself runs partway through the single big .then() callback
    // that finishes with showSection(initial-hash) -- the call that
    // actually loads whatever section the URL landed on, including
    // loadAdminDashboard() for #admin. An uncaught exception ANYWHERE in
    // this function would silently abort every statement after it in
    // that same callback, which is a much bigger blast radius than one
    // missed milestone email. Everything below is wrapped so a bug in
    // one milestone check can never take out section loading (or any
    // other later init step) with it -- same "tracking must never break
    // the product" principle analytics-events.js's track() already
    // follows.
    try {
      // Kept as a passive historical log only -- nothing reads
      // loggedEventTypes['first_login'] for the tracking decision anymore
      // (see claimFirstPortalLoginOnce above), so a slow/failed insert here
      // can no longer cause a repeat fire.
      logEventOnce('first_login');
      claimFirstPortalLoginOnce();
      linkAnalyticsIdentityOnce();
      maybeShowWelcomeOnboarding();
      claimActivationCompletedOnce();
    } catch (e) { console.error('checkLifecycleMilestones: activation/onboarding step failed, continuing anyway', e); }

    try {
      if (hasMeaningfulActivity()) {
        claimMilestoneEmailOnce('first_question_completed', function () {
          sendPortalEmail(member.email, 'You completed your first question', emailTemplate1FirstQuestion());
          if (window.apexTrack) apexTrack('first_lesson_completed', { profile_id: member.id });
        });
      }
    } catch (e) { console.error('checkLifecycleMilestones: first-question milestone failed, continuing anyway', e); }

    try {
      var score = computeReadiness();
      [25, 50, 75, 90].forEach(function (threshold) {
        var key = 'readiness_' + threshold;
        if (score >= threshold) {
          claimMilestoneEmailOnce(key, function () {
            sendPortalEmail(member.email, score + '% Checkride Ready', emailTemplateMilestone(threshold));
          });
        }
      });

      if (checkrideModeDone) {
        claimMilestoneEmailOnce('checkride_mode_completed_email', function () {
          sendPortalEmail(member.email, 'Checkride Mode: complete', emailTemplateCheckrideModeDone());
        });
      }
    } catch (e) { console.error('checkLifecycleMilestones: readiness/checkride-mode milestone failed, continuing anyway', e); }
  }

  // Lightweight first-session welcome -- shown exactly once (gated on the
  // same isFirstLogin flag as the CompleteRegistration pixel event above,
  // so it can never reappear on a later login). Three low-commitment
  // actions, no purchase CTA -- a brand-new free member should get
  // oriented before any contextual conversion logic (getMemberConversionState
  // below) starts recommending paid products.
  // Two quick questions (training_stage, primary_focus_area --
  // supabase-portal-schema-v70.sql), then a real, completable first task
  // -- not the old 3 static buttons, which asked nothing and fed no
  // signal into any recommendation. Same isFirstLogin gate as before, so
  // this can never reappear on a later login; each step's answer is
  // saved to profiles the moment it's picked (not batched at the end),
  // so a member who dismisses mid-flow still keeps whatever they already
  // answered. No purchase CTA anywhere in this flow.
  function showWelcomeOnboarding() {
    var card = document.getElementById('welcomeOnboardingCard');
    if (!card) return;
    card.hidden = false;
    document.getElementById('welcomeOnboardingName').textContent = firstName(member.name) || 'Pilot';
    document.getElementById('welcomeOnboardingDismiss').addEventListener('click', function () {
      card.hidden = true;
      // The hero's "Finish Setup" action re-opens this card.
      renderMyTraining();
    });

    var step1 = document.getElementById('welcomeOnboardingStep1');
    var step2 = document.getElementById('welcomeOnboardingStep2');
    var step3 = document.getElementById('welcomeOnboardingStep3');
    var saveErrorEl = document.getElementById('welcomeOnboardingError');

    // A member who already answered the training-stage question (a partial
    // onboarding from an earlier session) resumes at the focus-area question.
    // Existing answers are never cleared or re-asked.
    if (member.trainingStage) {
      step1.hidden = true;
      step2.hidden = false;
      var savedStage = document.querySelector('[data-onboarding-stage] [data-value="' + member.trainingStage + '"]');
      if (savedStage) selectOnboardingOption(savedStage);
    }

    function selectOnboardingOption(btn) {
      var group = btn.parentNode;
      Array.prototype.forEach.call(group.querySelectorAll('.cc-option'), function (el) {
        var on = el === btn;
        el.setAttribute('aria-pressed', on ? 'true' : 'false');
        el.classList.toggle('is-selected', on);
      });
    }

    // Readiness Bridge Phase 1 fix: both handlers below used to fire the
    // profiles update as pure fire-and-forget (no .then()/.catch()) and
    // then IMMEDIATELY update member state + fire the "saved" analytics
    // event + advance the wizard step, all before the write even
    // resolved. A live production audit found this is exactly why
    // training_stage/primary_focus_area read unset for every profile in
    // the database despite these very events having fired for real
    // accounts -- the UI and analytics both optimistically believed the
    // write succeeded regardless of its actual outcome. Now the click
    // handler awaits the real result: member state, the analytics event,
    // and advancing to the next step only happen after a CONFIRMED
    // successful write; a failure keeps the current step visible, shows
    // an inline retry-safe message, and logs the real error instead of
    // silently discarding it.
    function saveOnboardingAnswer(column, value, btn) {
      selectOnboardingOption(btn);
      if (saveErrorEl) saveErrorEl.hidden = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.disabled = true;
      return apexSupabase.from('profiles').update((function () { var u = {}; u[column] = value; return u; })()).eq('id', member.id)
        .then(function (res) {
          if (res && res.error) {
            console.error('onboarding answer save failed (' + column + ')', res.error);
            return false;
          }
          return true;
        })
        .catch(function (err) {
          console.error('onboarding answer save threw (' + column + ')', err);
          return false;
        })
        .then(function (ok) {
          btn.disabled = false;
          btn.removeAttribute('aria-disabled');
          if (!ok) {
            btn.setAttribute('aria-pressed', 'false');
            btn.classList.remove('is-selected');
            btn.focus();
          }
          return ok;
        });
    }

    function showOnboardingSaveError() {
      if (saveErrorEl) saveErrorEl.hidden = false;
    }

    document.querySelectorAll('[data-onboarding-stage] [data-value]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var value = btn.dataset.value;
        saveOnboardingAnswer('training_stage', value, btn).then(function (ok) {
          if (!ok) { showOnboardingSaveError(); return; }
          // Was missing -- the focus-area handler just below updates
          // member.primaryFocusArea locally, but this handler never did
          // the same for trainingStage. onboarding_completed (fired from
          // that next step) read member.trainingStage for its event
          // property, so every real completion logged training_stage:
          // null even though the member had just picked one two clicks
          // earlier.
          member.trainingStage = value;
          if (window.apexTrack) apexTrack('onboarding_training_goal_saved', { profile_id: member.id, training_stage: value });
          step1.hidden = true;
          step2.hidden = false;
          renderWelcomeStage();
          renderMyTraining();
          var firstFocusOption = step2.querySelector('.cc-option');
          if (firstFocusOption) firstFocusOption.focus();
        });
      });
    });

    document.querySelectorAll('[data-onboarding-focus] [data-value]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var value = btn.dataset.value;
        saveOnboardingAnswer('primary_focus_area', value, btn).then(function (ok) {
          if (!ok) { showOnboardingSaveError(); return; }
          member.primaryFocusArea = value;
          if (window.apexTrack) apexTrack('onboarding_focus_area_saved', { profile_id: member.id, primary_focus_area: value });
          step2.hidden = true;
          step3.hidden = false;
          renderMyTraining();

          var plan = computeTrainingPlan();
          var firstTask = plan.tasks.filter(function (t) { return !t.done; })[0] || plan.tasks[0];
          var labelEl = document.getElementById('welcomeOnboardingFirstTaskLabel');
          if (labelEl) labelEl.textContent = firstTask ? firstTask.label : 'Explore your dashboard';
          var goFn = firstTask ? firstTask.go : function () { showSection('dashboard'); };

          // onboarding_completed fires here, not after the training-stage
          // step -- this is the point both answers actually exist. Distinct
          // from onboarding_first_training_started just below: completing
          // the two questions is a funnel step, not activation (Phase 10 --
          // activation is real training activity, never onboarding
          // completion or a click alone).
          if (window.apexTrack) apexTrack('onboarding_completed', { profile_id: member.id, training_stage: member.trainingStage || null, primary_focus_area: value });
          if (window.apexTrack) apexTrack('first_action_presented', { profile_id: member.id, recommended_action: firstTask ? firstTask.label : null, training_stage: member.trainingStage || null });

          var startFirstTask = function () {
            card.hidden = true;
            renderMyTraining();
            if (window.apexTrack) apexTrack('onboarding_first_training_started', { profile_id: member.id, task: firstTask ? firstTask.label : null });
            goFn();
          };
          var taskBtn = document.getElementById('welcomeOnboardingFirstTask');
          var startBtn = document.getElementById('welcomeOnboardingStartBtn');
          if (taskBtn) taskBtn.onclick = startFirstTask;
          if (startBtn) startBtn.onclick = startFirstTask;
        });
      });
    });
  }

  function emailTemplate1FirstQuestion() {
    return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">First question, done.</h2>' +
      '<p style="color:#1F2937;font-size:15px;line-height:1.7;">That\'s one down — and every one after this gets a little more familiar. Keep the momentum going.</p>' +
      '<a href="' + lifecycleCtaUrl('milestone', 'first_question', '#dpe-library') + '" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Keep Studying →</a>';
  }
  function emailTemplateMilestone(threshold) {
    var copy = {
      25: 'You\'re a quarter of the way to checkride-ready. The hardest part — starting — is behind you.',
      50: 'Halfway there. Your ACS coverage is filling in and it shows.',
      75: 'Three-quarters of the way to checkride-ready. Time to start tightening up your weakest areas.',
      90: 'You are checkride-ready in every way that matters. Book a mock oral and go show a DPE what you know.'
    }[threshold];
    return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">' + threshold + '% Checkride Ready</h2>' +
      '<p style="color:#1F2937;font-size:15px;line-height:1.7;">' + copy + '</p>' +
      '<a href="' + lifecycleCtaUrl('milestone', 'milestone_' + threshold, '') + '" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">View Your Dashboard →</a>';
  }
  function emailTemplateCheckrideModeDone() {
    return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">Checkride Mode: complete</h2>' +
      '<p style="color:#1F2937;font-size:15px;line-height:1.7;">You just simulated a real oral exam — 20 questions, no labels, no hints. That\'s exactly the kind of pressure practice that makes checkride day feel routine.</p>';
  }

  /* ── Weak-area recommendation emails ──────────────────────────── */
  // Kept in sync manually with portal/supabase/functions/send-lifecycle-
  // emails/index.ts's own WEAK_AREA_CONTENT -- see that file's comment
  // for why 4 categories (adm, aerodynamics, aircraft-systems,
  // airport-operations) were added (email-system audit, item 3) and why
  // the "Always"/"Every DPE"/"single most" absolute claims were softened
  // (item 7).
  var WEAK_AREA_CONTENT = {
    eligibility: { subject: "Don't Let Paperwork Delay Your Checkride", body: 'Missing documents or required endorsements can delay your checkride. A quick review of Eligibility &amp; Documents now can help you catch issues early.' },
    airworthiness: { subject: 'The ARROW Documents DPEs Check First', body: 'Examiners commonly ask you to physically produce ARROW documents in the aircraft — not just recite the acronym. A few minutes reviewing Airworthiness pays off fast.' },
    privileges: { subject: 'The Pro Rata Rule Worth a Second Look', body: 'Precision matters in Privileges &amp; Limitations — examiners probe the edges of what a private pilot can and can\'t do. Worth another pass.' },
    airspace: { subject: 'Class Bravo Scenarios That Trip Up Applicants', body: 'Confusing Class B\'s clearance requirement with Class C/D\'s communication requirement is one of the most common real deviations — and a common oral exam trap.' },
    weather: { subject: '5 Weather Questions Students Miss Most', body: 'METAR decoding, AIRMET vs. SIGMET, and icing conditions come up in most oral exams. A quick weather review goes a long way.' },
    performance: { subject: 'Why DPEs Ask About Aft CG', body: 'Weight and balance questions test more than arithmetic — examiners want to see you connect CG location to stall speed and control authority.' },
    aeromedical: { subject: 'The IMSAFE Check Worth Revisiting', body: 'Aeromedical Factors is one of the most personal, judgment-based sections of the exam. Worth revisiting before checkride day.' },
    crosscountry: { subject: "The Four C's That Save a Lost Pilot", body: 'Cross-Country Planning ties together everything else in the guide — and it\'s often where the oral exam\'s scenario-based structure becomes most obvious.' },
    emergency: { subject: "The 'Impossible Turn' Question DPEs Ask", body: 'Emergency Operations questions test whether calm, procedural thinking is already automatic for you. A quick review before checkride day is worth the time.' },
    adm: { subject: 'The ADM Framework Behind Every Go/No-Go Call', body: 'Aeronautical Decision-Making questions probe how you\'d actually apply a framework like PAVE or the 5 Hazardous Attitudes mid-flight, not just whether you can recite it. Worth reviewing before checkride day.' },
    aerodynamics: { subject: 'The Aerodynamics Questions Behind the Maneuvers', body: 'Load factor in a turn, angle of attack vs. airspeed at the stall, adverse yaw — Aerodynamics questions test the theory behind maneuvers you already fly. A quick review connects the two.' },
    'aircraft-systems': { subject: "Know Your Aircraft's Systems Cold", body: 'Aircraft Systems questions expect specifics about your training aircraft\'s electrical, fuel, and powerplant systems — not textbook generalities. Worth a targeted review.' },
    'airport-operations': { subject: 'Traffic Pattern and Right-of-Way Questions', body: 'Airport Operations covers traffic pattern procedures, runway markings and lighting, and right-of-way at non-towered fields — the kind of practical knowledge DPEs probe with real scenarios.' }
  };

  function checkWeakAreaEmail() {
    if (!member || member.emailMarketingOptOut) return;
    var weakest = Object.keys(CATEGORY_META).map(function (cat) {
      return { cat: cat, pct: categoryPct(cat) };
    }).sort(function (a, b) { return a.pct - b.pct; })[0];
    if (!weakest || weakest.pct >= 1) return;
    var content = WEAK_AREA_CONTENT[weakest.cat];
    if (!content) return;
    var html = '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">' + content.subject + '</h2>' +
      '<p style="color:#1F2937;font-size:15px;line-height:1.7;">' + content.body + '</p>' +
      '<a href="' + lifecycleCtaUrl('weak_area', 'weak_area_' + weakest.cat, '#dpe-library') + '" style="display:inline-block;margin-top:8px;background:#F4B400;color:#0B1F3A;border-radius:0;padding:12px 22px;text-decoration:none;font-weight:700;font-size:14px;">Review ' + CATEGORY_META[weakest.cat].label + ' →</a>';
    sendThrottledEmail('weak_area_' + weakest.cat, member.email, content.subject, html, 14);
  }

  /* ══════════════════════════════════════════════════════════════
     CHECKRIDE READINESS ASSESSMENT V1 -- baseline card + past-attempt review
     Reads the member's own readiness_assessment_leads rows (RLS: auth.uid()
     = profile_id, v78.sql). Baseline is the first-ever attempt (by
     created_at); if a later retake exists, its score and the delta from
     baseline are also shown. Full history is preserved in the table and
     reviewable (readinessAttempts below, openReadinessReportModal) -- no
     chart, per the brief's own "not unless trivial" guidance, just a
     plain list.
     ══════════════════════════════════════════════════════════════ */
  var readinessAttempts = [];
  // Same 9 real ACS categories as site/readiness-assessment.html's own
  // CATEGORIES map -- kept as a second small, stable copy rather than
  // fetched, same reasoning as that file: 9 rarely-changing labels is a
  // safe duplication, unlike the 20-question bank (checkride_readiness_
  // questions, v80.sql), which is genuinely fetched by both pages so it
  // can't drift.
  var READINESS_CATEGORY_LABELS = {
    eligibility: 'Eligibility & Documents', airworthiness: 'Airworthiness', privileges: 'Privileges & Limitations',
    airspace: 'Airspace', weather: 'Weather', performance: 'Performance & W&B',
    aeromedical: 'Aeromedical Factors', crosscountry: 'Cross-Country Planning', emergency: 'Emergency Operations',
  };

  function renderReadinessBaseline() {
    var wrapEl = document.getElementById('readinessBaselineWrap');
    if (!wrapEl || !member) return;
    apexSupabase.from('readiness_assessment_leads')
      .select('id, score, readiness_level, category_results, answers_json, created_at')
      .eq('profile_id', member.id)
      .order('created_at', { ascending: true })
      .then(function (res) {
        readinessAttempts = (res && res.data) || [];
        if (!readinessAttempts.length) { wrapEl.style.display = 'none'; return; }
        wrapEl.style.display = 'block';

        var baseline = readinessAttempts[0];
        var latest = readinessAttempts[readinessAttempts.length - 1];
        document.getElementById('readinessBaselineScore').textContent = baseline.score + '%';
        document.getElementById('readinessBaselineDate').textContent =
          'Completed ' + new Date(baseline.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + baseline.readiness_level;
        document.getElementById('readinessBaselineCard').onclick = function () { openReadinessReportModal(baseline); };

        var latestCard = document.getElementById('readinessLatestCard');
        if (readinessAttempts.length > 1 && latest !== baseline) {
          latestCard.style.display = 'block';
          document.getElementById('readinessLatestScore').textContent = latest.score + '%';
          var delta = latest.score - baseline.score;
          var deltaText = (delta > 0 ? '+' : '') + delta + ' point' + (Math.abs(delta) === 1 ? '' : 's') + ' vs. baseline';
          document.getElementById('readinessLatestDelta').textContent =
            new Date(latest.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' · ' + deltaText;
          latestCard.onclick = function () { openReadinessReportModal(latest); };
        } else {
          latestCard.style.display = 'none';
        }

        var viewAllBtn = document.getElementById('readinessViewAllBtn');
        if (readinessAttempts.length > 2) {
          viewAllBtn.style.display = 'block';
          viewAllBtn.onclick = renderReadinessAttemptsList;
        } else {
          viewAllBtn.style.display = 'none';
        }
      });
  }

  function renderReadinessAttemptsList() {
    var overlay = document.getElementById('passedOverlay');
    overlay.hidden = false;
    var rowsHtml = readinessAttempts.slice().reverse().map(function (a) {
      return '<button type="button" class="btn btn--ghost" data-readiness-attempt="' + a.id + '" style="width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding:12px 16px">' +
        '<span>' + new Date(a.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '</span>' +
        '<span style="color:#F4B400;font-weight:700">' + a.score + '% · ' + escapeHtmlSafe(a.readiness_level) + '</span>' +
      '</button>';
    }).join('');
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<button class="portal-practice-panel__close" id="readinessListCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<h3 style="color:#fff;font-size:18px;font-weight:700;margin-bottom:18px">All Readiness Attempts</h3>' +
        rowsHtml +
      '</div>';
    document.getElementById('readinessListCloseBtn').addEventListener('click', function () { overlay.hidden = true; });
    overlay.querySelectorAll('[data-readiness-attempt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var attempt = readinessAttempts.filter(function (a) { return a.id === btn.dataset.readinessAttempt; })[0];
        if (attempt) openReadinessReportModal(attempt);
      });
    });
  }

  function openReadinessReportModal(attempt) {
    var overlay = document.getElementById('passedOverlay');
    overlay.hidden = false;
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<button class="portal-practice-panel__close" id="readinessReportCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<div style="text-align:center;margin-bottom:20px">' +
          '<div style="font-size:42px;font-weight:800;color:#F4B400;line-height:1">' + attempt.score + '%</div>' +
          '<div style="color:#fff;font-size:15px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;margin-top:4px">' + escapeHtmlSafe(attempt.readiness_level) + '</div>' +
          '<div style="color:rgba(255,255,255,0.4);font-size:12.5px;margin-top:4px">' + new Date(attempt.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '</div>' +
        '</div>' +
        '<div id="readinessReportCategories" style="margin-bottom:20px"></div>' +
        '<h4 style="color:#fff;font-size:15px;font-weight:700;margin-bottom:12px">Question by Question</h4>' +
        '<div id="readinessReportQuestions"><p style="color:rgba(255,255,255,0.4);font-size:13px">Loading…</p></div>' +
      '</div>';
    document.getElementById('readinessReportCloseBtn').addEventListener('click', function () { overlay.hidden = true; });

    var categoryScores = attempt.category_results || {};
    document.getElementById('readinessReportCategories').innerHTML = Object.keys(READINESS_CATEGORY_LABELS).map(function (cat) {
      var score = categoryScores[cat];
      if (score === null || score === undefined) return '';
      return '<div style="margin-bottom:10px">' +
        '<div style="display:flex;justify-content:space-between;font-size:12.5px;margin-bottom:4px"><span style="color:rgba(255,255,255,0.7)">' + READINESS_CATEGORY_LABELS[cat] + '</span><span style="color:#F4B400;font-weight:700">' + score + '%</span></div>' +
        '<div style="height:6px;border-radius:100px;background:rgba(255,255,255,0.08);overflow:hidden"><div style="height:100%;border-radius:100px;background:#F4B400;width:' + score + '%"></div></div>' +
      '</div>';
    }).join('');

    var answerLog = attempt.answers_json || [];
    if (!answerLog.length) {
      document.getElementById('readinessReportQuestions').innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">No per-question detail saved for this attempt.</p>';
      return;
    }
    var displayOrders = answerLog.map(function (a) { return a.q; });
    apexSupabase.from('checkride_readiness_questions')
      .select('display_order, question_text, options, correct_answer, explanation')
      .in('display_order', displayOrders)
      .then(function (res) {
        var container = document.getElementById('readinessReportQuestions');
        if (!container) return; // modal closed before this resolved
        if (res.error || !res.data) {
          container.innerHTML = '<p style="color:rgba(255,255,255,0.4);font-size:13px">Could not load question detail for this attempt.</p>';
          return;
        }
        var byOrder = {};
        res.data.forEach(function (q) { byOrder[q.display_order] = q; });
        container.innerHTML = answerLog.map(function (a, i) {
          var q = byOrder[a.q];
          if (!q) return '';
          var yourAnswer = q.options[a.selected];
          var correctAnswer = q.options[q.correct_answer];
          var statusColor = a.correct ? '#4ade80' : '#f87171';
          var statusLabel = a.correct ? '✓ Correct' : '✗ Incorrect';
          return '<div style="background:#101f38;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:14px 16px;margin-bottom:10px">' +
            '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px">' +
              '<span style="color:rgba(255,255,255,0.4);font-size:11.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em">Question ' + (i + 1) + ' · ' + escapeHtmlSafe(READINESS_CATEGORY_LABELS[a.cat] || a.cat) + '</span>' +
              '<span style="color:' + statusColor + ';font-size:12px;font-weight:700">' + statusLabel + '</span>' +
            '</div>' +
            '<div style="color:#fff;font-size:14px;font-weight:600;margin-bottom:8px">' + escapeHtmlSafe(q.question_text) + '</div>' +
            (a.correct
              ? '<div style="color:rgba(255,255,255,0.6);font-size:13px">Your answer: ' + escapeHtmlSafe(yourAnswer) + '</div>'
              : '<div style="color:rgba(255,255,255,0.6);font-size:13px">Your answer: ' + escapeHtmlSafe(yourAnswer == null ? '(skipped)' : yourAnswer) + '</div>' +
                '<div style="color:#4ade80;font-size:13px;margin-top:2px">Correct answer: ' + escapeHtmlSafe(correctAnswer) + '</div>') +
            '<div style="color:rgba(255,255,255,0.4);font-size:12.5px;margin-top:8px">' + escapeHtmlSafe(q.explanation) + '</div>' +
          '</div>';
        }).join('');
      });
  }

  /* ══════════════════════════════════════════════════════════════
     CHECKRIDE DATE + COUNTDOWN
     ══════════════════════════════════════════════════════════════ */
  // Growth Sprint section 13 -- personalizes the unset-date prompt using
  // the checkride_timing bucket the member already picked at signup
  // (create-free-account), rather than inventing a new onboarding step.
  // Real signal, not fabricated urgency.
  var CHECKRIDE_TIMING_PROMPT_COPY = {
    within_14_days: 'You mentioned your checkride is within 14 days — add the exact date to unlock a live countdown and your pre-checkride plan.',
    within_30_days: 'You mentioned your checkride is within 30 days — add the exact date to unlock a live countdown and your pre-checkride plan.',
    within_60_days: 'You mentioned your checkride is within 60 days — add the exact date to unlock a live countdown and your pre-checkride plan.'
  };

  function renderCheckrideCountdown() {
    var setEl = document.getElementById('checkrideCountdownSet');
    var unsetEl = document.getElementById('checkrideCountdownUnset');
    var card = document.getElementById('checkrideCountdownCard');
    if (!checkrideDate) {
      setEl.style.display = 'none';
      unsetEl.style.display = 'block';
      card.className = 'portal-card portal-countdown';
      var copyEl = document.getElementById('checkrideCountdownUnsetCopy');
      if (copyEl) {
        copyEl.textContent = (member && CHECKRIDE_TIMING_PROMPT_COPY[member.checkrideTiming]) ||
          'Add your expected checkride date to see a live countdown and get more urgency-aware reminders.';
      }
      return;
    }
    unsetEl.style.display = 'none';
    setEl.style.display = 'block';
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var target = new Date(checkrideDate + 'T00:00:00');
    var days = Math.round((target - today) / 86400000);
    var valueEl = document.getElementById('checkrideCountdownValue');
    card.className = 'portal-card portal-countdown';
    if (days < 0) { valueEl.textContent = 'Checkride day has passed'; }
    else if (days === 0) { valueEl.textContent = 'Checkride is today!'; card.className += ' portal-countdown--urgent'; }
    else {
      valueEl.textContent = days + ' Day' + (days === 1 ? '' : 's') + ' Until Checkride';
      if (days <= 7) card.className += ' portal-countdown--urgent';
      else if (days <= 30) card.className += ' portal-countdown--soon';
    }
  }

  document.getElementById('checkrideDateSaveBtn').addEventListener('click', function () {
    var val = document.getElementById('checkrideDateInput').value;
    if (!val || !member) return;
    apexSupabase.from('portal_checkride_date').upsert({ profile_id: member.id, checkride_date: val, updated_at: new Date().toISOString() }, { onConflict: 'profile_id' }).then(function (res) {
      if (res.error) { toast('Could not save date: ' + res.error.message); return; }
      checkrideDate = val;
      renderCheckrideCountdown();
      renderMyTraining();
      toast('Checkride date saved.');
    });
  });
  document.getElementById('checkrideDateEditBtn').addEventListener('click', function () {
    document.getElementById('checkrideCountdownSet').style.display = 'none';
    document.getElementById('checkrideCountdownUnset').style.display = 'block';
    if (checkrideDate) document.getElementById('checkrideDateInput').value = checkrideDate;
  });

  /* ══════════════════════════════════════════════════════════════
     MEMBERSHIP + BILLING HISTORY (Account Management)
     ══════════════════════════════════════════════════════════════ */
  function formatCents(cents) {
    return '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function renderMembership() {
    var planEl = document.getElementById('membershipPlan');
    var unlockedRow = document.getElementById('membershipUnlockedRow');
    var unlockedDateEl = document.getElementById('membershipUnlockedDate');

    if (member.checkridePrepUnlocked && myPurchase) {
      var tierLabel = myPurchase.tier === 'founding' ? 'Unlocked (Founding Pricing)' : 'Unlocked';
      planEl.textContent = tierLabel + ' — ' + formatCents(myPurchase.amount_cents);
      unlockedRow.hidden = false;
      unlockedDateEl.textContent = new Date(myPurchase.created_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    } else if (member.checkridePrepUnlocked) {
      planEl.textContent = 'Unlocked';
      unlockedRow.hidden = true;
    } else {
      planEl.textContent = 'Not yet unlocked';
      unlockedRow.hidden = true;
    }
  }

  // All-Access membership uses the dedicated membership Edge Function.
  // Only a successful server overview reveals enrollment; no profile flags
  // or checkout return URLs grant membership access.
  function renderMembershipSubscription() {
    var card = document.getElementById('membershipCard');
    var block = document.getElementById('membershipStatusBlock');
    // The enrollment section (#membership) and the account card share one
    // server overview, so they can never disagree about membership state.
    var enroll = document.getElementById('membershipEnrollBlock');
    if (!card || !block || !member) return;
    function invoke(action) {
      return apexSupabase.functions.invoke('membership', {
        body: { action: action }, headers: { Authorization: 'Bearer ' + accessToken }
      });
    }
    function message(target, text, role) {
      var el = document.createElement('p');
      el.textContent = text;
      el.className = 'portal-card__desc';
      if (role) el.setAttribute('role', role);
      target.appendChild(el);
    }
    function button(target, label, primary) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (primary ? 'btn--primary' : 'btn--ghost');
      btn.textContent = label;
      btn.style.marginTop = '12px';
      btn.style.marginRight = '10px';
      target.appendChild(btn);
      return btn;
    }
    function action(target, label, name, primary) {
      var btn = button(target, label, primary);
      btn.addEventListener('click', function () {
        if (name === 'cancel' && !window.confirm('Cancel renewal? Your membership access continues until the end of the paid period. Separate purchases remain yours.')) return;
        btn.disabled = true;
        invoke(name).then(function (res) {
          if (res.error || !res.data) throw new Error('Membership request could not be completed. Please try again.');
          if (name === 'cancel') { render(res.data); return; }
          var url = new URL(res.data.url);
          var host = name === 'checkout' ? 'checkout.stripe.com' : 'billing.stripe.com';
          if (url.protocol !== 'https:' || url.hostname !== host || url.username || url.password || url.port) throw new Error('Invalid billing destination.');
          // Only a real Stripe Checkout session counts as a started checkout.
          if (name === 'checkout' && window.apexTrack) window.apexTrack('checkout_started', { product: 'membership', tier: 'monthly', price: 19.99, checkout_step: 'redirect_to_stripe', profile_id: member.id });
          if (name === 'checkout') try { localStorage.setItem('apex_pending_membership', String(Date.now())); } catch (e) { /* Storage may be disabled. */ }
          window.location.assign(url.href);
        }).catch(function (err) {
          btn.disabled = false;
          message(target, err.message || 'Membership request failed. Please try again.', 'alert');
        });
      });
    }
    function renderAccount(overview, state, period) {
      block.replaceChildren();
      card.hidden = false;
      if (state === 'active' || state === 'canceling' || state === 'grace') {
        message(block, stateMessage(state, period));
        action(block, 'Manage billing', 'portal', true);
        if (state !== 'canceling') action(block, 'Cancel renewal', 'cancel', false);
      } else if (state === 'revoked') {
        message(block, stateMessage(state, period));
      } else {
        message(block, 'Access to released, member-eligible digital training resources. $19.99/month, renews automatically until canceled.');
        action(block, 'Join All-Access — $19.99/month', 'checkout', true);
      }
    }
    function renderEnrollment(state, period) {
      if (!enroll) return;
      enroll.replaceChildren();
      if (state === 'active' || state === 'canceling' || state === 'grace') {
        message(enroll, 'You already have All-Access. ' + stateMessage(state, period));
        if (state === 'grace') action(enroll, 'Update payment method', 'portal', true);
        button(enroll, 'Go to your training', state !== 'grace').addEventListener('click', function () { window.apexShowSection('dashboard'); });
        button(enroll, 'Membership settings', false).addEventListener('click', function () { window.apexShowSection('account'); });
      } else if (state === 'revoked') {
        message(enroll, stateMessage(state, period));
      } else {
        if (state === 'expired') message(enroll, 'Your previous membership has ended. You can rejoin below.');
        action(enroll, 'Join All-Access — $19.99/month', 'checkout', true);
      }
    }
    function stateMessage(state, period) {
      if (state === 'active') return 'Membership active' + (period ? ' · Renews ' + period : '');
      if (state === 'canceling') return 'Membership ends' + (period ? ' ' + period : ' at period end');
      if (state === 'grace') return 'Payment past due. Update your payment method.';
      return 'Membership access was removed. Contact support for help. Your separate purchases are unaffected.';
    }
    function unavailable(text) {
      if (!enroll) return;
      enroll.replaceChildren();
      message(enroll, text, 'status');
    }
    function render(overview) {
      var state = overview && overview.membership && overview.membership.state;
      if (!['none', 'active', 'canceling', 'grace', 'expired', 'revoked'].includes(state)) {
        unavailable('Membership is temporarily unavailable. Refresh to try again.');
        return;
      }
      if (overview.standalone && !overview.standalone.checkridePrep && ['active', 'canceling', 'grace'].includes(state)) {
        var pack = document.getElementById('membershipPlan');
        if (pack) pack.textContent = 'Included with membership — not a separate purchase';
      }
      var date = overview.membership.currentPeriodEnd;
      var period = date && Number.isFinite(Date.parse(date)) ? new Date(date).toLocaleDateString('en-US') : '';
      renderAccount(overview, state, period);
      renderEnrollment(state, period);
    }
    function failed() {
      card.hidden = false; block.replaceChildren();
      message(block, 'Membership is temporarily unavailable. Refresh to try again.', 'status');
      unavailable('Membership is temporarily unavailable. Refresh to try again.');
    }
    invoke('overview').then(function (res) {
      if (!res.error && res.data) render(res.data);
      else if (res.error && res.error.context && res.error.context.status === 404) unavailable('Membership enrollment is not available right now.');
      else failed();
    }).catch(failed);
  }

  function renderBillingHistory() {
    var listEl = document.getElementById('billingHistoryList');
    var emptyEl = document.getElementById('billingHistoryEmpty');
    if (!myInvoices.length) {
      listEl.innerHTML = '';
      emptyEl.style.display = 'block';
      return;
    }
    emptyEl.style.display = 'none';
    listEl.innerHTML = myInvoices.map(function (inv) {
      var date = inv.issued_at ? new Date(inv.issued_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
      return '<div class="portal-billing-row">' +
        '<div><div class="portal-billing-row__desc">' + (inv.description || 'Charge') + '</div><div class="portal-billing-row__date">' + date + '</div></div>' +
        '<div><div class="portal-billing-row__amount">' + formatCents(inv.amount_cents) + '</div><span class="portal-billing-row__status portal-billing-row__status--' + inv.status + '">' + inv.status + '</span></div>' +
        '</div>';
    }).join('');
  }

  // Phase 6: student-facing "My Sessions" -- ground_registrations.profile_id
  // is populated by the Stripe webhook (or an admin's manual add), but
  // nothing surfaced it back to the member; "Students can view their own
  // registrations" (supabase-portal-schema-v6.sql) already made this
  // readable, it just had no UI. Sorted by session date descending so the
  // next upcoming session (or the most recent past one) shows first.
  var SESSION_STATUS_LABEL = { registered: 'Registered', checked_in: 'Checked In', completed: 'Attended', no_show: 'No Show' };
  function renderMySessions() {
    var listEl = document.getElementById('mySessionsList');
    var emptyEl = document.getElementById('mySessionsEmpty');
    var rows = myGroundRegistrations.filter(function (r) { return r.session; })
      .sort(function (a, b) { return new Date(b.session.scheduled_at) - new Date(a.session.scheduled_at); });
    if (!rows.length) {
      listEl.innerHTML = '';
      emptyEl.style.display = 'block';
      return;
    }
    emptyEl.style.display = 'none';
    listEl.innerHTML = rows.map(function (r) {
      var s = r.session;
      var date = new Date(s.scheduled_at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      var statusKey = r.is_waitlisted ? 'waitlisted' : (r.attendance_status || 'registered');
      var statusLabel = r.is_waitlisted ? 'Waitlisted' : (SESSION_STATUS_LABEL[r.attendance_status] || 'Registered');
      return '<div class="portal-session-row">' +
        '<div><div class="portal-session-row__title">' + s.title + '</div><div class="portal-session-row__meta">' + date + (s.location ? ' · ' + s.location : '') + '</div></div>' +
        '<span class="portal-session-row__status portal-session-row__status--' + statusKey + '">' + statusLabel + '</span>' +
      '</div>';
    }).join('');
  }

  /* ══════════════════════════════════════════════════════════════
     REFERRAL PROGRAM
     ══════════════════════════════════════════════════════════════ */
  function makeReferralCode() {
    var base = (member.name || 'PILOT').split(/\s+/)[0].toUpperCase().replace(/[^A-Z]/g, '').slice(0, 8) || 'PILOT';
    return base + Math.floor(1000 + Math.random() * 9000);
  }

  var REFERRAL_STATUS_LABEL = { pending: 'Pending', signed_up: 'Signed Up', rewarded: '🎁 Reward Ready' };

  function renderReferralProgram() {
    var codeEl = document.getElementById('referralCode');
    var link = referralCode ? ('https://apexaviationtx.com/contact.html?ref=' + referralCode) : '—';
    codeEl.textContent = link;

    availableReferralRewards = referrals.filter(function (r) { return r.status === 'rewarded' && !r.redeemed_at; }).length;

    // v164: self-serve redemption via redeem_referral_reward_checkride_
    // prep() (supabase-portal-schema-v164) -- repoints the reward at a
    // free Checkride Prep unlock now that Ground School registration
    // (what the old reward redeemed against) is closed. A member who
    // already has Checkride Prep unlocked has nothing to redeem into
    // (the RPC itself blocks it), so the button/banner stay hidden for
    // them rather than offering a redemption that would just error.
    var banner = document.getElementById('referralRewardBanner');
    var redeemBtn = document.getElementById('referralRewardRedeemBtn');
    var canRedeem = availableReferralRewards > 0 && !(member && member.checkridePrepUnlocked);
    if (canRedeem) {
      banner.style.display = 'block';
      banner.textContent = '🎁 You have ' + availableReferralRewards + ' earned referral reward' + (availableReferralRewards === 1 ? '' : 's') + ' — unlock the full Checkride Prep System free.';
      redeemBtn.style.display = 'block';
    } else {
      banner.style.display = 'none';
      redeemBtn.style.display = 'none';
    }

    var listEl = document.getElementById('referralList');
    if (!referrals.length) { listEl.innerHTML = ''; }
    else {
      listEl.innerHTML = referrals.map(function (r) {
        var statusText = r.status === 'rewarded' && r.redeemed_at ? '✓ Redeemed' : (REFERRAL_STATUS_LABEL[r.status] || r.status);
        return '<div class="portal-referral-row"><span class="email">' + r.referred_email + '</span><span class="status">' + statusText + '</span></div>';
      }).join('');
    }
    renderReferralPromoBanner();
  }

  // `source` distinguishes the Account page's own "Refer a Friend" card
  // from the Dashboard promo banner below -- both call this same
  // function, and without a source on the fired event there'd be no way
  // to tell which entry point actually drives shares.
  function copyReferralLink(source) {
    if (!referralCode) { toast('Generating your referral link — try again in a moment.'); return; }
    var link = 'https://apexaviationtx.com/contact.html?ref=' + referralCode;
    if (window.apexTrack) apexTrack('referral_link_copied', { profile_id: member.id, source: source });
    navigator.clipboard.writeText(link).then(function () { toast('Referral link copied.'); }).catch(function () { toast(link); });
  }
  document.getElementById('referralCopyBtn').addEventListener('click', function () { copyReferralLink('account_page'); });

  // Dashboard referral promo banner -- the Refer-a-Friend reward (a free
  // Ground School session per signed-up friend) previously lived only on
  // the Account page's "Refer a Friend" card, which almost nobody visits
  // unprompted: as of the growth-plan audit, 157 members had a referral
  // code auto-provisioned (ensureReferralCode() runs on every login) but
  // zero had ever made a referral. This surfaces the same real code/
  // reward on the Dashboard, the page every member actually lands on,
  // and only to members who haven't used it yet -- referrals.length is
  // already loaded by the time renderReferralProgram() runs, so no new
  // fetch is needed here.
  var referralPromoDismissKey = 'apex_referral_promo_dismissed';
  // Guards against firing referral_promo_banner_viewed once per
  // re-render (renderReferralProgram/this banner can re-run several
  // times in one page session as other data loads) -- same
  // once-per-session-not-per-render intent as testimonialDismissedThisSession
  // just below, so a member who sees the banner once this session isn't
  // double/triple-counted as three "views."
  var referralPromoViewTrackedThisSession = false;
  // v164: repointed at a free Checkride Prep unlock, redeemed via
  // redeem_referral_reward_checkride_prep() (supabase-portal-schema-
  // v164) -- restores this banner's original logic (07b249e), which was
  // hardcoded hidden when the old reward ("a free Ground School
  // session") became unredeemable after Group Ground School closed.
  // Hidden once dismissed, once the member has made any referral (the
  // "Refer a Friend" card below is the ongoing home for that), or once
  // the member already has Checkride Prep unlocked -- they could never
  // actually redeem this reward, so pitching it would be misleading.
  function renderReferralPromoBanner() {
    var banner = document.getElementById('referralPromoBanner');
    if (!banner) return;
    var dismissed = false;
    try { dismissed = localStorage.getItem(referralPromoDismissKey) === '1'; } catch (e) {}
    banner.hidden = dismissed || !referralCode || referrals.length > 0 || (member && member.checkridePrepUnlocked);
    if (!banner.hidden && !referralPromoViewTrackedThisSession) {
      referralPromoViewTrackedThisSession = true;
      if (window.apexTrack) apexTrack('referral_promo_banner_viewed', { profile_id: member.id });
    }
  }
  var referralPromoCopyBtn = document.getElementById('referralPromoCopyBtn');
  if (referralPromoCopyBtn) referralPromoCopyBtn.addEventListener('click', function () { copyReferralLink('dashboard_banner'); });
  var referralPromoDismissBtn = document.getElementById('referralPromoDismiss');
  if (referralPromoDismissBtn) referralPromoDismissBtn.addEventListener('click', function () {
    document.getElementById('referralPromoBanner').hidden = true;
    if (window.apexTrack) apexTrack('referral_promo_dismissed', { profile_id: member.id });
    try { localStorage.setItem(referralPromoDismissKey, '1'); } catch (e) {}
  });

  // v164: redeems against redeem_referral_reward_checkride_prep() --
  // reloads on success rather than hand-patching every gated section's
  // local state, the same "let a fresh load pick up the new entitlement"
  // approach a Stripe-checkout-driven unlock already gets via its own
  // redirect back into the dashboard.
  var referralRewardRedeemBtn = document.getElementById('referralRewardRedeemBtn');
  if (referralRewardRedeemBtn) referralRewardRedeemBtn.addEventListener('click', function () {
    referralRewardRedeemBtn.disabled = true;
    referralRewardRedeemBtn.textContent = 'Unlocking…';
    apexSupabase.rpc('redeem_referral_reward_checkride_prep').then(function (res) {
      if (res.error) {
        referralRewardRedeemBtn.disabled = false;
        referralRewardRedeemBtn.textContent = '🎁 Unlock Checkride Prep Free';
        toast(res.error.message || 'Could not redeem your reward. Please try again.');
        return;
      }
      if (window.apexTrack) apexTrack('referral_reward_redeemed', { profile_id: member.id });
      toast('Checkride Prep unlocked! Reloading…');
      window.location.reload();
    });
  });

  document.getElementById('referralForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = document.getElementById('referralEmail').value.trim();
    if (!email || !member) return;
    apexSupabase.from('portal_referrals').insert({ referrer_id: member.id, referred_email: email }).then(function (res) {
      if (res.error) { toast('Could not save referral: ' + res.error.message); return; }
      referrals.unshift({ referred_email: email, status: 'pending' });
      renderReferralProgram();
      document.getElementById('referralEmail').value = '';
      toast('Thanks! We\'ll follow up with your friend.');
    });
  });

  function ensureReferralCode() {
    if (referralCode || !member) { renderReferralProgram(); return; }
    var code = makeReferralCode();
    apexSupabase.from('portal_referral_codes').upsert({ profile_id: member.id, code: code }, { onConflict: 'profile_id' }).then(function (res) {
      referralCode = (res.data && res.data[0] && res.data[0].code) || code;
      renderReferralProgram();
    });
  }

  /* ══════════════════════════════════════════════════════════════
     TESTIMONIAL COLLECTION (prompted once readiness > 80%)
     ══════════════════════════════════════════════════════════════ */
  var testimonialDismissedThisSession = false;

  function renderTestimonialPrompt() {
    var card = document.getElementById('testimonialPromptCard');
    var score = computeReadiness();
    var shouldShow = score > 80 && !testimonialSubmitted && !testimonialDismissedThisSession;
    card.style.display = shouldShow ? 'block' : 'none';
  }

  document.getElementById('testimonialSubmitBtn').addEventListener('click', function () {
    var content = document.getElementById('testimonialText').value.trim();
    if (!content || !member) return;
    apexSupabase.from('portal_testimonials').insert({
      profile_id: member.id,
      display_name: firstName(member.name) + ' ' + (member.name.trim().split(/\s+/).slice(-1)[0] || '').charAt(0) + '.',
      content: content,
      readiness_score_at_submission: computeReadiness()
    }).then(function (res) {
      if (res.error) { toast('Could not submit: ' + res.error.message); return; }
      testimonialSubmitted = true;
      renderTestimonialPrompt();
      toast('Thank you! We may feature this on the Success Wall.');
    });
  });
  document.getElementById('testimonialDismissBtn').addEventListener('click', function () {
    testimonialDismissedThisSession = true;
    renderTestimonialPrompt();
  });

  /* ══════════════════════════════════════════════════════════════
     SUCCESS TRACKING — "I Passed My Checkride"
     ══════════════════════════════════════════════════════════════ */
  function renderPassedBanner() {
    var banner = document.getElementById('passedBanner');
    if (checkrideResult) banner.style.display = 'none';
    else banner.style.display = 'flex';
  }

  // ── Training Report ─────────────────────────────────────────────
  // Sprint 3 left this generated entirely from client-side coverage
  // counters (computeReadiness()/categoryPct()) -- print/PDF-only, no
  // RPC. Sprint 4 migrated it onto the unified, evidence-based readiness
  // snapshot the dashboard gauge and Readiness Detail view already use,
  // and rewrote it around what a CFI/instructor actually needs: a
  // concise record of demonstrated evidence, review history, and Ground
  // School progress -- never a second readiness formula, never a full
  // analytics dashboard.
  //
  // Version-gated: renderTrainingReport() always tries to obtain a
  // current (algorithm_version === CURRENT_READINESS_ALGORITHM_VERSION,
  // defined once near fetchReadinessSnapshot() -- there is exactly one
  // authoritative version constant, never a surface-local copy) snapshot
  // via the shared fetchCurrentReadinessSnapshot(). If it can't --
  // Checkride Prep isn't unlocked, or no current-version snapshot is
  // obtainable even after a refresh attempt -- the report renders the
  // ORIGINAL, pre-Sprint-4 presentation in full
  // (computeLegacyTrainingReportData()/renderLegacyTrainingReport(),
  // below, unchanged). The two are never mixed: a legacy coverage number
  // is never shown next to snapshot-based category/evidence sections.

  function trainingReportStatRow(stats) {
    return '<div class="portal-report__stat-row">' + stats.map(function (s) {
      return '<div class="portal-report__stat"><div class="portal-report__stat-value">' + escapeHtmlSafe(s.value) + '</div><div class="portal-report__stat-label">' + escapeHtmlSafe(s.label) + '</div></div>';
    }).join('') + '</div>';
  }

  // ---- Legacy fallback (pre-Sprint-4 presentation, unchanged) ------
  function computeLegacyTrainingReportData() {
    var unlocked = !!(member && member.checkridePrepUnlocked);
    var catList = Object.keys(CATEGORY_META).map(function (cat) {
      return { cat: cat, label: CATEGORY_META[cat].label, pct: categoryPct(cat) };
    });
    var weakest3 = catList.slice().sort(function (a, b) { return a.pct - b.pct; }).slice(0, 3);
    var strongest3 = catList.slice().sort(function (a, b) { return b.pct - a.pct; }).slice(0, 3);

    var attendedClasses = myScheduledEnrollments.filter(function (e) { return e.attendance_status === 'attended'; });
    var registeredUpcoming = upcomingRegisteredClass();

    var aiDpeCompleted = myAiDpeSessions.filter(function (s) { return s.status === 'completed'; });
    var latestDebrief = aiDpeCompleted[0] ? aiDpeCompleted[0].debrief : null;

    var studyDayKeys = Object.keys(studyDays).sort();

    return {
      unlocked: unlocked,
      name: member.name,
      certificateStatus: member.certificateStatus,
      checkrideDate: checkrideDate,
      readinessPct: unlocked ? computeReadiness() : null,
      questionsStudied: unlocked ? DPE_DATA.filter(function (d) { return studied[d.id]; }).length : 0,
      questionsTotal: unlocked ? DPE_DATA.length : 0,
      scenariosCompleted: unlocked ? SCENARIOS.filter(function (s) { return studied[s.id]; }).length : 0,
      scenariosTotal: unlocked ? SCENARIOS.length : 0,
      weakest3: unlocked ? weakest3.filter(function (c) { return c.pct < 1; }) : [],
      strongest3: unlocked ? strongest3.filter(function (c) { return c.pct > 0; }) : [],
      attendedClasses: attendedClasses,
      registeredUpcoming: registeredUpcoming,
      groundSchoolModuleCount: groundSchoolModuleCount,
      aiDpeCompletedCount: aiDpeCompleted.length,
      latestDebrief: latestDebrief,
      aiDpeTrend: unlocked ? computeAiDpeTrend() : [],
      lastActiveDate: studyDayKeys.length ? studyDayKeys[studyDayKeys.length - 1] : null,
      studyDaysTotal: studyDayKeys.length,
      generatedAt: new Date()
    };
  }

  function fmtReportDate(d) {
    if (!d) return null;
    var dt = typeof d === 'string' ? new Date(d + 'T00:00:00') : d;
    return dt.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }

  function renderLegacyTrainingReport() {
    var data = computeLegacyTrainingReportData();
    var el = document.getElementById('trainingReportContent');

    var catListHtml = function (cats) {
      return cats.length
        ? '<ul class="portal-report__list">' + cats.map(function (c) { return '<li>' + escapeHtmlSafe(c.label) + ' — ' + Math.round(c.pct * 100) + '% complete</li>'; }).join('') + '</ul>'
        : '<p class="portal-report__empty">Not enough data yet.</p>';
    };

    el.innerHTML =
      '<p class="portal-report__eyebrow">Apex Advantage</p>' +
      '<h1 class="portal-report__title">Training Report — ' + escapeHtmlSafe(data.name) + '</h1>' +
      '<p class="portal-report__meta">Certificate goal: ' + escapeHtmlSafe(data.certificateStatus || 'Not set') +
        (data.checkrideDate ? ' &nbsp;·&nbsp; Checkride: ' + fmtReportDate(data.checkrideDate) : '') +
        ' &nbsp;·&nbsp; Generated ' + fmtReportDate(data.generatedAt) + '</p>' +

      '<div class="portal-report__section"><h4>Readiness</h4>' +
      (data.unlocked
        ? trainingReportStatRow([{ value: data.readinessPct + '%', label: 'Apex Checkride Readiness' }, { value: data.questionsStudied + '/' + data.questionsTotal, label: 'DPE questions studied' }, { value: data.scenariosCompleted + '/' + data.scenariosTotal, label: 'Scenarios completed' }])
        : '<p class="portal-report__empty">Checkride Prep is not unlocked on this account, so readiness data isn\'t available yet.</p>') +
      '</div>' +

      (data.unlocked ? '<div class="portal-report__section"><h4>Strongest Areas</h4>' + catListHtml(data.strongest3) + '</div>' : '') +
      (data.unlocked ? '<div class="portal-report__section"><h4>Areas Needing Work</h4>' + catListHtml(data.weakest3) + '</div>' : '') +

      '<div class="portal-report__section"><h4>Ground School</h4>' +
      trainingReportStatRow([{ value: data.attendedClasses.length + '/' + (data.groundSchoolModuleCount || 20), label: 'Modules attended' }]) +
      (data.attendedClasses.length ? '<ul class="portal-report__list" style="margin-top:12px">' + data.attendedClasses.map(function (e) { return '<li>' + escapeHtmlSafe(e.class_title || e.lesson_title) + '</li>'; }).join('') + '</ul>' : '') +
      (data.registeredUpcoming ? '<p style="font-size:13px;color:#5a6b84;margin-top:10px">Next registered class: ' + escapeHtmlSafe(data.registeredUpcoming.title) + ' — ' + fmtReportDate(data.registeredUpcoming.when) + '</p>' : '') +
      '</div>' +

      '<div class="portal-report__section"><h4>AI DPE Practice</h4>' +
      (data.aiDpeCompletedCount
        ? trainingReportStatRow([{ value: String(data.aiDpeCompletedCount), label: 'Sessions completed' }]) +
          (data.latestDebrief ? '<p style="font-size:13px;color:#33445e;margin-top:12px"><strong>Most recent verdict:</strong> ' + escapeHtmlSafe(data.latestDebrief.overallReadiness === 'ready' ? 'Ready for Checkride' : data.latestDebrief.overallReadiness === 'not_yet' ? 'Not Yet — Keep Practicing' : 'Almost There') + '</p>' : '') +
          (data.aiDpeTrend.length ? '<ul class="portal-report__list" style="margin-top:8px">' + data.aiDpeTrend.map(function (t) { return '<li>' + escapeHtmlSafe(t.text) + '</li>'; }).join('') + '</ul>' : '')
        : '<p class="portal-report__empty">No AI DPE Practice sessions completed yet.</p>') +
      '</div>' +

      '<div class="portal-report__section"><h4>Recent Activity</h4>' +
      trainingReportStatRow([{ value: String(data.studyDaysTotal), label: 'Total days studied' }, { value: data.lastActiveDate ? fmtReportDate(data.lastActiveDate) : '—', label: 'Last active' }]) +
      '</div>' +

      '<p class="portal-report__footer">Generated from Apex Advantage member portal data. Does not include billing or account credential information.</p>';
  }

  // ---- Sprint 4: performance vs. evidence-sufficiency bucketing ----
  // (Core Architecture Decision 1) evidence_level answers "how much
  // evidence exists" and NEVER by itself decides "Needs Reinforcement."
  // trainingReportPerformanceLabel() answers "how did the student do,"
  // driven only by real negative/positive signal already present on the
  // snapshot's own category_breakdown entries (score, weak_task_count)
  // plus due Review Queue items for that category -- never a second
  // scoring formula competing with compute_readiness_snapshot().
  function dueReviewCountForCategory(catId) {
    return dueReviewItemsForCategory(catId).length;
  }

  function trainingReportPerformanceLabel(cat) {
    if (cat.score === null) return null;
    if (cat.score < 60 || cat.weak_task_count > 0 || dueReviewCountForCategory(cat.category) > 0) return 'needs_reinforcement';
    if (cat.score >= 80) return 'strong';
    return 'developing';
  }

  var TRAINING_REPORT_EVIDENCE_RANK = { none: 0, limited: 1, developing: 2, strong: 3 };

  // Three-way split -- a category lands in at most one bucket.
  // "Solid but unremarkable" (sufficient evidence, no negative signal,
  // not top-2-3) intentionally lands in none of them, so every section
  // stays short by design rather than force-listing every category.
  function bucketTrainingReportCategories(categoryBreakdown) {
    var strongest = [], reinforcement = [], insufficient = [];
    (categoryBreakdown || []).forEach(function (cat) {
      var perf = trainingReportPerformanceLabel(cat);
      if (perf === 'needs_reinforcement') {
        reinforcement.push(cat);
      } else if (perf === 'strong' && (cat.evidence_level === 'developing' || cat.evidence_level === 'strong')) {
        strongest.push(cat);
      } else if (cat.evidence_level === 'none' || cat.evidence_level === 'limited') {
        insufficient.push(cat);
      }
    });
    strongest.sort(function (a, b) {
      var rankDiff = (TRAINING_REPORT_EVIDENCE_RANK[b.evidence_level] || 0) - (TRAINING_REPORT_EVIDENCE_RANK[a.evidence_level] || 0);
      return rankDiff !== 0 ? rankDiff : (b.score || 0) - (a.score || 0);
    });
    reinforcement.sort(function (a, b) { return (a.score === null ? -1 : a.score) - (b.score === null ? -1 : b.score); });
    return { strongest: strongest.slice(0, 3), reinforcement: reinforcement, insufficient: insufficient };
  }

  // ---- Sprint 4: small aggregate queries for report-only metrics ----
  // Every field here is either the cached v2 snapshot or one of these
  // three lightweight queries against tables already RLS-scoped to the
  // caller's own profile_id -- no new report-facing RPC. Only ever
  // selects guided_notes.response_text for rows matching the exact
  // structural "-rating" prompt convention (confident/needs_review/
  // not_yet) -- free-text Guided Notes/Scenario Workshop/Checkride
  // Corner written answers are never read here (privacy).
  function computeTrainingReportAggregates() {
    var empty = { confidenceCounts: { confident: 0, needs_review: 0, not_yet: 0 }, mostRecentModuleId: null, mostRecentModuleAt: null, reviewsCompletedCount: 0, activeModuleIds: {} };
    if (!member) return Promise.resolve(empty);
    return Promise.all([
      apexSupabase.from('guided_notes').select('module_id, response_text, updated_at')
        .eq('profile_id', member.id).like('prompt_id', '%-rating').in('response_text', ['confident', 'needs_review', 'not_yet']),
      apexSupabase.from('module_quiz_attempts').select('module_id, completed_at')
        .eq('profile_id', member.id).order('completed_at', { ascending: false }),
      apexSupabase.from('review_outcome_submissions').select('idempotency_key', { count: 'exact', head: true })
        .eq('profile_id', member.id)
    ]).then(function (results) {
      var ratingRows = (results[0] && results[0].data) || [];
      var quizRows = (results[1] && results[1].data) || [];
      var reviewCount = (results[2] && results[2].count) || 0;

      var confidenceCounts = { confident: 0, needs_review: 0, not_yet: 0 };
      var activeModuleIds = {};
      var mostRecentModuleId = null, mostRecentModuleAt = null;
      ratingRows.forEach(function (r) {
        if (confidenceCounts.hasOwnProperty(r.response_text)) confidenceCounts[r.response_text]++;
        activeModuleIds[r.module_id] = true;
        if (!mostRecentModuleAt || new Date(r.updated_at) > new Date(mostRecentModuleAt)) {
          mostRecentModuleAt = r.updated_at;
          mostRecentModuleId = r.module_id;
        }
      });
      quizRows.forEach(function (r) {
        activeModuleIds[r.module_id] = true;
        if (!mostRecentModuleAt || new Date(r.completed_at) > new Date(mostRecentModuleAt)) {
          mostRecentModuleAt = r.completed_at;
          mostRecentModuleId = r.module_id;
        }
      });

      return { confidenceCounts: confidenceCounts, mostRecentModuleId: mostRecentModuleId, mostRecentModuleAt: mostRecentModuleAt, reviewsCompletedCount: reviewCount, activeModuleIds: activeModuleIds };
    }).catch(function () { return empty; });
  }

  // ---- Sprint 4: instructor-ready unified report -------------------
  // Section order is fixed and deliberate (never re-ordered by score):
  // Header, Knowledge & Oral Readiness, Recommended Next Training
  // Action, Strongest Demonstrated Areas, Areas Needing Reinforcement,
  // Insufficient or Limited Evidence, Flight Proficiency Not Yet
  // Tracked, Evidence Summary, Ground School Progress, ACS Knowledge
  // Evidence, My Review Queue, AI Oral Practice, Areas to Address.
  // Empty sections are omitted entirely, never rendered blank.
  function renderUnifiedTrainingReport(snapshot, aggregates) {
    var el = document.getElementById('trainingReportContent');
    var categories = snapshot.category_breakdown || [];
    var buckets = bucketTrainingReportCategories(categories);
    var plan = computeTrainingPlan();

    var totalAssessable = 0, totalEvidenced = 0;
    categories.forEach(function (c) {
      totalAssessable += (c.assessable_task_count || 0);
      totalEvidenced += (c.evidenced_task_count || 0);
    });

    var sections = [];

    // Header
    sections.push(
      '<p class="portal-report__eyebrow">Apex Advantage — Training Record</p>' +
      '<h1 class="portal-report__title">' + escapeHtmlSafe(member.name) + '</h1>' +
      '<p class="portal-report__meta">Certificate goal: ' + escapeHtmlSafe(member.certificateStatus || 'Not set') +
        (checkrideDate ? ' &nbsp;·&nbsp; Checkride: ' + fmtReportDate(checkrideDate) : '') +
        ' &nbsp;·&nbsp; Generated ' + fmtReportDate(new Date()) + '</p>'
    );

    // Knowledge & Oral Readiness
    var evidenceLabel = GAUGE_EVIDENCE_LABELS[snapshot.evidence_level] || snapshot.evidence_level;
    sections.push(
      '<div class="portal-report__section"><h4>Knowledge &amp; Oral Readiness</h4>' +
      trainingReportStatRow([
        { value: Math.round(snapshot.overall_score) + '%', label: 'Apex Checkride Readiness' },
        { value: evidenceLabel, label: 'Overall Evidence Level' }
      ]) +
      '<p class="portal-report__caption">Based on the training evidence Apex Advantage can currently evaluate — oral-exam knowledge, Ground School, and review performance. Apex does not yet digitally assess hands-on flight maneuvers (takeoffs, landings, stalls, and similar Areas of Operation).</p>' +
      '</div>'
    );

    // Recommended Next Training Action -- computeTrainingPlan()'s own
    // first not-done task, reworded plainly. This is the report's ONLY
    // recommendation surface (Core Architecture Decision 3); "Areas to
    // Address" below is a structural restatement, never a second ranking.
    var nextTask = plan.tasks.filter(function (t) { return !t.done; })[0];
    sections.push(
      '<div class="portal-report__section"><h4>Recommended Next Training Action</h4>' +
      (nextTask
        ? '<p style="font-size:14.5px;color:#16233b;font-weight:600;margin:0 0 6px">' + escapeHtmlSafe(nextTask.label) + '</p>' +
          (plan.whyText ? '<p class="portal-report__caption" style="margin-top:0">' + escapeHtmlSafe(plan.whyText) + '</p>' : '')
        : '<p class="portal-report__empty">No specific next action identified right now.</p>') +
      '</div>'
    );

    // Strongest Demonstrated Areas
    if (buckets.strongest.length) {
      sections.push(
        '<div class="portal-report__section"><h4>Strongest Demonstrated Areas</h4>' +
        '<div class="portal-report__category-list">' + buckets.strongest.map(function (c) {
          return '<div class="portal-report__category-line"><span>' + escapeHtmlSafe(c.label) + ' — ' + Math.round(c.score) + '%</span><span class="portal-report__category-status">Strong Evidence</span></div>';
        }).join('') + '</div></div>'
      );
    }

    // Areas Needing Reinforcement
    if (buckets.reinforcement.length) {
      sections.push(
        '<div class="portal-report__section"><h4>Areas Needing Reinforcement</h4>' +
        '<div class="portal-report__category-list">' + buckets.reinforcement.map(function (c) {
          var scoreText = c.score === null ? '—' : Math.round(c.score) + '%';
          return '<div class="portal-report__category-line"><span>' + escapeHtmlSafe(c.label) + ' — ' + scoreText + '</span><span class="portal-report__category-status">Needs Reinforcement</span></div>';
        }).join('') + '</div></div>'
      );
    }

    // Insufficient or Limited Evidence -- framed as uncertainty, never
    // as a weakness: "Apex has no digital way to assess this yet" must
    // never read as "student performed poorly."
    if (buckets.insufficient.length) {
      sections.push(
        '<div class="portal-report__section"><h4>Insufficient or Limited Evidence</h4>' +
        '<p class="portal-report__caption" style="margin:0 0 10px">Not enough training evidence yet to confidently assess these areas — this reflects available data, not performance.</p>' +
        '<div class="portal-report__category-list">' + buckets.insufficient.map(function (c) {
          var label = EVIDENCE_SUFFICIENCY_LABELS[c.evidence_level] || c.evidence_level;
          return '<div class="portal-report__category-line"><span>' + escapeHtmlSafe(c.label) + '</span><span class="portal-report__category-status">' + escapeHtmlSafe(label) + '</span></div>';
        }).join('') + '</div></div>'
      );
    }

    // Flight Proficiency Not Yet Tracked -- static, always present
    sections.push(
      '<div class="portal-report__section"><h4>Flight Proficiency Not Yet Tracked</h4>' +
      '<p class="portal-report__caption" style="margin:0">Apex Advantage currently evaluates oral-exam knowledge, Ground School progress, and review performance. Hands-on flight maneuvers (takeoffs, landings, stalls, and other flight-only Areas of Operation) are outside Apex’s current digital assessment scope and are not reflected in this report — they remain your CFI’s direct evaluation.</p>' +
      '</div>'
    );

    // Evidence Summary -- only reliably-supported metrics, no vanity numbers
    sections.push(
      '<div class="portal-report__section"><h4>Evidence Summary</h4>' +
      trainingReportStatRow([
        { value: totalEvidenced + ' of ' + totalAssessable, label: 'Assessable ACS tasks with evidence' },
        { value: String(snapshot.evidence_volume || 0), label: 'Total training attempts recorded' },
        { value: String(aggregates.reviewsCompletedCount), label: 'Review Queue items completed' }
      ]) +
      '</div>'
    );

    // Ground School Progress -- summarizes state, never dumps private
    // free text (ratings only)
    var confidence = aggregates.confidenceCounts;
    var mostRecentModuleDef = aggregates.mostRecentModuleId ? moduleDefFor(aggregates.mostRecentModuleId) : null;
    sections.push(
      '<div class="portal-report__section"><h4>Ground School Progress</h4>' +
      trainingReportStatRow([
        { value: Object.keys(aggregates.activeModuleIds).length + ' of ' + (groundSchoolModuleCount || '—'), label: 'Modules with recorded activity' },
        { value: String(confidence.confident), label: 'Self-rated Confident' },
        { value: String(confidence.needs_review + confidence.not_yet), label: 'Self-rated Needs Review' }
      ]) +
      (mostRecentModuleDef
        ? '<p class="portal-report__caption">Most recent module activity: ' + escapeHtmlSafe(mostRecentModuleDef.moduleLabel) + (aggregates.mostRecentModuleAt ? ' — ' + fmtReportDate(aggregates.mostRecentModuleAt) : '') + '</p>'
        : '') +
      '</div>'
    );

    // ACS Knowledge Evidence -- exact counts, "outside current Apex
    // digital readiness scope" wording, never "missing"
    sections.push(
      '<div class="portal-report__section"><h4>ACS Knowledge Evidence</h4>' +
      '<p class="portal-report__caption" style="margin:0">' + totalEvidenced + ' of ' + totalAssessable + ' ACS tasks Apex Advantage currently assesses digitally have recorded evidence. Flight-only ACS tasks are outside Apex’s current digital readiness scope, not missing evidence.</p>' +
      '</div>'
    );

    // My Review Queue -- due counts by category, never question text
    var dueByCategory = {};
    myReviewQueue.forEach(function (it) {
      if (it.source_type !== 'dpe_question' || !it.acs_category) return;
      dueByCategory[it.acs_category] = (dueByCategory[it.acs_category] || 0) + 1;
    });
    var dueCatKeys = Object.keys(dueByCategory);
    var totalDue = myReviewQueue.length;
    sections.push(
      '<div class="portal-report__section"><h4>My Review Queue</h4>' +
      (totalDue
        ? trainingReportStatRow([{ value: String(totalDue), label: 'Items currently due' }]) +
          (dueCatKeys.length ? '<ul class="portal-report__list" style="margin-top:12px">' + dueCatKeys.map(function (catId) {
            var catRow = categories.filter(function (c) { return c.category === catId; })[0];
            var label = catRow ? catRow.label : catId;
            return '<li>' + escapeHtmlSafe(label) + ' — ' + dueByCategory[catId] + ' due</li>';
          }).join('') + '</ul>' : '')
        : '<p class="portal-report__empty">No review items currently due.</p>') +
      '</div>'
    );

    // AI Oral Practice -- only if a completed session exists within 30
    // days; last-session recency + recent_ai_dpe_weak-flagged categories
    // only (the same 30-day gate the snapshot itself already applies) --
    // no fabricated "Strong domains" list, no transcript.
    var aiDpeCompleted = myAiDpeSessions.filter(function (s) { return s.status === 'completed'; });
    var latestAiDpe = aiDpeCompleted[0];
    var latestAiDpeRecent = latestAiDpe && latestAiDpe.ended_at && ((Date.now() - new Date(latestAiDpe.ended_at).getTime()) <= 30 * 86400000);
    if (latestAiDpeRecent) {
      var aiWeakCats = categories.filter(function (c) { return c.ai_dpe_reason_code === 'recent_ai_dpe_weak'; });
      sections.push(
        '<div class="portal-report__section"><h4>AI Oral Practice</h4>' +
        trainingReportStatRow([{ value: fmtReportDate(latestAiDpe.ended_at), label: 'Most recent session' }]) +
        (aiWeakCats.length
          ? '<ul class="portal-report__list" style="margin-top:12px">' + aiWeakCats.map(function (c) { return '<li>' + escapeHtmlSafe(c.label) + ' flagged for reinforcement</li>'; }).join('') + '</ul>'
          : '') +
        '</div>'
      );
    }

    // Areas to Address -- fixed-order RESTATEMENT of what earlier
    // sections already identified (due Review Queue, then Reinforcement
    // categories, then one relevant incomplete Ground School module).
    // Never independently ranked; action buttons route through the
    // existing Sprint 3 routing primitives, never a new priority formula.
    var addressRows = [];
    if (totalDue) {
      addressRows.push({ text: totalDue + ' Review Queue item' + (totalDue === 1 ? '' : 's') + ' due', buttonLabel: 'Open Review Queue', run: function () { openReviewSession(myReviewQueue); } });
    }
    buckets.reinforcement.forEach(function (c) {
      var action = readinessCategoryActionLabel(c, aggregates.activeModuleIds);
      addressRows.push({ text: c.label + ' needs reinforcement', buttonLabel: action.label, run: function () { routeReadinessCategoryAction(c, action.type, action.moduleId); } });
    });
    var incompleteModule = GUIDED_NOTES_MODULES.filter(function (m) {
      return hasModuleAccess(m.moduleId) && !aggregates.activeModuleIds[m.moduleId];
    })[0];
    if (incompleteModule) {
      addressRows.push({ text: 'Continue ' + incompleteModule.moduleLabel, buttonLabel: 'Open Module', run: function () { openGuidedNotesModule(incompleteModule.moduleId); } });
    }

    sections.push(
      '<div class="portal-report__section"><h4>Areas to Address</h4>' +
      (addressRows.length
        ? '<div class="portal-report__action-list">' + addressRows.map(function (row, i) {
            return '<div class="portal-report__action-row"><span>' + escapeHtmlSafe(row.text) + '</span>' +
              '<button type="button" class="btn btn--ghost portal-report__action-btn" data-address-idx="' + i + '">' + escapeHtmlSafe(row.buttonLabel) + '</button></div>';
          }).join('') + '</div>'
        : '<p class="portal-report__empty">Nothing currently needs attention — keep up the consistent training.</p>') +
      '</div>'
    );

    sections.push('<p class="portal-report__footer">Generated from Apex Advantage member portal data. Does not include billing or account credential information.</p>');

    el.innerHTML = sections.join('');

    el.querySelectorAll('[data-address-idx]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var row = addressRows[Number(btn.dataset.addressIdx)];
        if (!row) return;
        if (window.apexTrack) apexTrack('training_report_priority_clicked', {});
        document.getElementById('trainingReportOverlay').hidden = true;
        row.run();
      });
    });
  }

  // ---- Orchestrator: version-gate, fetch, fallback branch ----------
  function renderTrainingReport() {
    var el = document.getElementById('trainingReportContent');
    el.innerHTML = '<p class="portal-report__empty">Loading training report…</p>';

    if (!member || !member.checkridePrepUnlocked) { renderLegacyTrainingReport(); return; }

    Promise.all([fetchCurrentReadinessSnapshot(), computeTrainingReportAggregates()]).then(function (results) {
      var snapshot = results[0];
      var aggregates = results[1];
      if (!snapshot || snapshot.algorithm_version !== CURRENT_READINESS_ALGORITHM_VERSION) {
        renderLegacyTrainingReport();
        return;
      }
      if (snapshot !== latestReadinessSnapshot) applyReadinessSnapshot(snapshot);
      renderUnifiedTrainingReport(snapshot, aggregates);
    });
  }

  document.getElementById('openTrainingReportBtn').addEventListener('click', function () {
    document.getElementById('trainingReportOverlay').hidden = false;
    if (window.apexTrack) apexTrack('training_report_viewed', {});
    renderTrainingReport();
  });
  document.getElementById('trainingReportCloseBtn').addEventListener('click', function () {
    document.getElementById('trainingReportOverlay').hidden = true;
  });
  document.getElementById('trainingReportPrintBtn').addEventListener('click', function () {
    if (window.apexTrack) apexTrack('training_report_printed', {});
    window.print();
  });

  // ── Delete Account ──────────────────────────────────────────────
  // Required for App Store submission (Guideline 5.1.1(v): any app with
  // account creation must offer in-app account deletion). Type-to-confirm
  // with the member's own email, since this is irreversible -- calls the
  // delete-account edge function, which anonymizes identity fields,
  // erases AI chat/Guided Notes content, cancels any active subscription,
  // and soft-deletes the auth account server-side.
  document.getElementById('openDeleteAccountBtn').addEventListener('click', function () {
    var overlay = document.getElementById('deleteAccountOverlay');
    overlay.hidden = false;
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<button class="portal-practice-panel__close" id="deleteAccountCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<h3 style="color:#f87171;font-size:19px;font-weight:700;margin-bottom:14px">Delete your account?</h3>' +
        '<p style="color:rgba(255,255,255,0.6);font-size:14px;line-height:1.7;margin-bottom:18px">This immediately disables your login, cancels any active subscription, and erases your name, email, and AI chat history. Purchase and Ground School attendance records are kept in anonymized form for accounting purposes. <strong style="color:#fff">This can\'t be undone.</strong></p>' +
        '<div class="form-group" style="margin-bottom:18px"><label style="font-size:13px;font-weight:600;color:rgba(255,255,255,0.6);display:block;margin-bottom:6px">Type your email (' + escapeHtmlSafe(member.email) + ') to confirm</label>' +
          '<input type="text" id="deleteAccountConfirmInput" autocomplete="off" style="width:100%;padding:11px 14px;border:1.5px solid rgba(248,113,113,0.3);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none" /></div>' +
        '<button class="btn btn--full" id="deleteAccountConfirmBtn" disabled style="background:#f87171;color:#1a0a0a;opacity:0.5;cursor:not-allowed">Permanently Delete My Account</button>' +
        '<p id="deleteAccountError" class="portal-modal__error"></p>' +
      '</div>';
    document.getElementById('deleteAccountCloseBtn').addEventListener('click', function () { overlay.hidden = true; });
    var input = document.getElementById('deleteAccountConfirmInput');
    var confirmBtn = document.getElementById('deleteAccountConfirmBtn');
    input.addEventListener('input', function () {
      var matches = input.value.trim().toLowerCase() === String(member.email || '').trim().toLowerCase();
      confirmBtn.disabled = !matches;
      confirmBtn.style.opacity = matches ? '1' : '0.5';
      confirmBtn.style.cursor = matches ? 'pointer' : 'not-allowed';
    });
    confirmBtn.addEventListener('click', function () {
      confirmBtn.disabled = true;
      confirmBtn.textContent = 'Deleting…';
      var errorEl = document.getElementById('deleteAccountError');
      errorEl.classList.remove('show');
      apexSupabase.functions.invoke('delete-account', {
        headers: { Authorization: 'Bearer ' + accessToken }
      }).then(function (res) {
        if (res.error || !res.data || !res.data.success) {
          return extractInvokeError(res).then(function (msg) {
            errorEl.textContent = msg || 'Could not delete your account. Please try again or contact info@apexaviationtx.com.';
            errorEl.classList.add('show');
            confirmBtn.disabled = false;
            confirmBtn.textContent = 'Permanently Delete My Account';
          });
        }
        apexSupabase.auth.signOut().then(function () {
          window.location.href = 'portal-login.html?deleted=1';
        });
      });
    });
  });

  document.getElementById('openPassedFormBtn').addEventListener('click', function () {
    var overlay = document.getElementById('passedOverlay');
    overlay.hidden = false;
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<button class="portal-practice-panel__close" id="passedCloseBtn" type="button">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
        '</button>' +
        '<h3 style="color:#fff;font-size:19px;font-weight:700;margin-bottom:18px">🎉 You passed your checkride!</h3>' +
        '<div class="form-group" style="margin-bottom:14px"><label style="font-size:13px;font-weight:600;color:rgba(255,255,255,0.6);display:block;margin-bottom:6px">Exam date</label>' +
          '<input type="date" id="passedDate" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none" /></div>' +
        '<div class="form-group" style="margin-bottom:14px"><label style="font-size:13px;font-weight:600;color:rgba(255,255,255,0.6);display:block;margin-bottom:6px">Examiner</label>' +
          '<input type="text" id="passedExaminer" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none" /></div>' +
        '<div class="form-group" style="margin-bottom:20px"><label style="font-size:13px;font-weight:600;color:rgba(255,255,255,0.6);display:block;margin-bottom:6px">Aircraft</label>' +
          '<input type="text" id="passedAircraft" placeholder="e.g. Cessna 172" style="width:100%;padding:11px 14px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:14px;color:#fff;background:rgba(11,31,58,0.6);outline:none" /></div>' +
        '<button class="btn btn--primary btn--full" id="passedSubmitBtn">Save &amp; Celebrate</button>' +
      '</div>';
    document.getElementById('passedCloseBtn').addEventListener('click', function () { overlay.hidden = true; });
    document.getElementById('passedSubmitBtn').addEventListener('click', function () {
      var examDate = document.getElementById('passedDate').value || getTodayStr();
      var examiner = document.getElementById('passedExaminer').value.trim();
      var aircraft = document.getElementById('passedAircraft').value.trim();
      apexSupabase.from('portal_checkride_results').upsert({
        profile_id: member.id,
        display_name: firstName(member.name) + ' ' + (member.name.trim().split(/\s+/).slice(-1)[0] || '').charAt(0) + '.',
        passed: true, exam_date: examDate, examiner_name: examiner, aircraft: aircraft
      }, { onConflict: 'profile_id' }).then(function (res) {
        if (res.error) { toast('Could not save: ' + res.error.message); return; }
        checkrideResult = { exam_date: examDate, examiner_name: examiner, aircraft: aircraft, passed: true };
        renderPassedBanner();
        renderSuccessWall();
        claimMilestoneEmailOnce('checkride_passed', function () {
          sendPortalEmail(member.email, 'Congratulations on passing your checkride! 🎉', emailTemplatePassed());
        });
        showCelebration();
      });
    });
  });

  function emailTemplatePassed() {
    return '<h2 style="color:#0B1F3A;margin:0 0 12px;font-size:22px;line-height:1.3;">You did it. Congratulations!</h2>' +
      '<p style="color:#1F2937;font-size:15px;line-height:1.7;">Every question, every scenario, every study streak led here. Welcome to the ranks of certificated pilots — fly safe out there.</p>';
  }

  var NEXT_RATING_OPTIONS = [
    { value: 'build_confidence', label: 'Build confidence as a new Private Pilot' },
    { value: 'instrument', label: 'Begin Instrument training' },
    { value: 'cross_country_experience', label: 'Build cross-country experience' },
    { value: 'commercial', label: 'Prepare for Commercial' },
    { value: 'stay_current', label: 'Stay current with live workshops' },
    { value: 'not_sure', label: "Not sure yet" },
  ];

  function showCelebration() {
    var overlay = document.getElementById('passedOverlay');
    overlay.hidden = false;
    overlay.innerHTML =
      '<div class="portal-practice-panel"><div class="portal-celebration">' +
        '<div class="portal-celebration__emoji">🎉🛩️🎓</div>' +
        '<h2>You passed your checkride!</h2>' +
        '<p>Congratulations from everyone at Apex Aviation. You\'ll now show up on the Success Wall for other students to see.</p>' +
        '<button class="btn btn--primary" id="celebrationCloseBtn">Close</button>' +
      '</div></div>';
    document.getElementById('celebrationCloseBtn').addEventListener('click', function () {
      overlay.hidden = true;
      showNextRatingPrompt();
    });
  }

  // Per the product spec: don't let the experience end at "you passed."
  // The answer is stored (profiles.next_rating_interest, v52) for future
  // Dispatch personalization -- not yet wired to any actual personalized
  // content, so this is a real, honest data-capture step, not a
  // finished personalization feature.
  function showNextRatingPrompt() {
    var overlay = document.getElementById('passedOverlay');
    overlay.hidden = false;
    overlay.innerHTML =
      '<div class="portal-practice-panel">' +
        '<h3 style="color:#fff;font-size:18px;font-weight:700;margin-bottom:8px">What\'s next in your Pilot Journey?</h3>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:13.5px;margin-bottom:18px">This just helps us point you toward what\'s actually useful next — no wrong answer.</p>' +
        '<div style="display:flex;flex-direction:column;gap:8px">' +
          NEXT_RATING_OPTIONS.map(function (o) {
            return '<button class="btn btn--ghost" data-next-rating="' + o.value + '" style="text-align:left">' + o.label + '</button>';
          }).join('') +
        '</div>' +
      '</div>';
    overlay.querySelectorAll('[data-next-rating]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        apexSupabase.from('profiles').update({ next_rating_interest: btn.dataset.nextRating }).eq('id', member.id).then(function () {
          overlay.hidden = true;
          toast("Got it — we'll tailor what we show you next.");
        });
      });
    });
  }

  /* ══════════════════════════════════════════════════════════════
     SUCCESS WALL
     ══════════════════════════════════════════════════════════════ */
  function renderSuccessWall() {
    var wallGrid = document.getElementById('successWallGrid');
    var testimonialGrid = document.getElementById('testimonialWallGrid');
    Promise.all([
      apexSupabase.from('portal_checkride_results').select('*').eq('passed', true).order('exam_date', { ascending: false }).limit(12),
      apexSupabase.from('portal_testimonials').select('*').eq('status', 'approved').order('created_at', { ascending: false }).limit(9)
    ]).then(function (results) {
      var passes = results[0].data || [];
      var testimonials = results[1].data || [];

      wallGrid.innerHTML = passes.length ? passes.map(function (p) {
        return '<div class="portal-card portal-success-card">' +
          '<div class="portal-success-card__badge">🎓</div>' +
          '<h3>' + escapeHtmlSafe(p.display_name || 'Apex Student') + '</h3>' +
          '<p>' + (p.aircraft ? escapeHtmlSafe(p.aircraft) + ' · ' : '') + new Date(p.exam_date + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + '</p>' +
        '</div>';
      }).join('') : '<p style="color:rgba(255,255,255,0.4);font-size:14px">No results yet — be the first on the wall.</p>';

      testimonialGrid.innerHTML = testimonials.length ? testimonials.map(function (t) {
        return '<div class="portal-card portal-testimonial-card">' +
          '<p class="quote">"' + escapeHtmlSafe(t.content) + '"</p>' +
          '<p class="name">' + escapeHtmlSafe(t.display_name || 'Apex Student') + '</p>' +
        '</div>';
      }).join('') : '<p style="color:rgba(255,255,255,0.4);font-size:14px">No testimonials yet.</p>';
    }).catch(function (e) {
      wallGrid.innerHTML = '<p style="color:#ff8b8b;font-size:14px">Could not load: ' + e.message + '</p>';
    });
  }

  /* ══════════════════════════════════════════════════════════════
     DASHBOARD STATS
     ══════════════════════════════════════════════════════════════ */
  function renderDashboardStats() {
    var qStudied = DPE_DATA.filter(function (d) { return studied[d.id]; }).length;
    var overallItems = DPE_DATA.length + SCENARIOS.length + LESSON_LIST.length;
    var overallDone = qStudied + SCENARIOS.filter(function (s) { return studied[s.id]; }).length + LESSON_LIST.filter(function (id) { return lessonComplete[id]; }).length;
    document.getElementById('statOverallPct').textContent = Math.round((overallDone / overallItems) * 100) + '%';

    // DPE_DATA/SCENARIOS only populate for unlocked members (get-premium-content
    // returns nothing otherwise) -- leave the marketing-copy defaults in the
    // markup alone rather than overwrite them with a misleading "0".
    if (DPE_DATA.length) document.getElementById('statQuestionsCount').textContent = DPE_DATA.length;
    if (SCENARIOS.length) document.getElementById('statScenariosCount').textContent = SCENARIOS.length;

    // "Available" means actually downloadable today, not a coming-soon
    // placeholder card -- computed from the real vault markup so this
    // number can never drift out of sync with what's actually in the vault.
    var vaultCards = document.querySelectorAll('.portal-vault-card');
    var vaultAvailable = Array.prototype.filter.call(vaultCards, function (card) {
      return !card.querySelector('.portal-badge-locked');
    }).length;
    document.getElementById('statVaultCount').textContent = vaultAvailable + ' of ' + vaultCards.length;
    renderCommandCenter();
  }

  /* ══════════════════════════════════════════════════════════════
     CONVERSION STATE — a single, reusable read of "where is this member
     in the acquisition funnel" (Visitor -> Free Member -> Engaged Member
     -> $25 Ground School -> $400 Full Pack / Checkride Prep), built
     entirely from data already loaded above (entitlements, real
     enrollment counts, the member's own checkride date/timing, logged
     portal_events). No new tracking, no invasive signals -- this exists
     so the "Recommended Next Step" card (and anything else contextual
     going forward) reads member state from one place instead of
     scattering ad hoc if/else checks through the UI.
     ══════════════════════════════════════════════════════════════ */
  var CONVERSION_STATES = [
    'multi_product_customer', 'full_ground_school_student', 'checkride_prep_customer',
    'repeat_class_student', 'individual_class_student', 'checkride_soon',
    'ground_school_interested', 'active_free_member', 'new_free_member'
  ];

  function daysToCheckride() {
    if (!checkrideDate) return null;
    var target = new Date(checkrideDate + 'T00:00:00');
    return Math.ceil((target - new Date()) / 86400000);
  }

  function paidClassCount() {
    var scheduled = myScheduledEnrollments.filter(function (e) {
      return e.payment_status === 'paid' || e.payment_status === 'ground_school_pack';
    }).length;
    var legacy = myGroundRegistrations.filter(function (r) {
      return r.payment_status === 'paid' || r.payment_status === 'free_referral';
    }).length;
    return scheduled + legacy;
  }

  function getMemberConversionState() {
    if (!member) return 'new_free_member';

    if (member.checkridePrepUnlocked && member.groundSchoolPackUnlocked) return 'multi_product_customer';
    if (member.groundSchoolPackUnlocked) return 'full_ground_school_student';
    if (member.checkridePrepUnlocked) return 'checkride_prep_customer';

    var classCount = paidClassCount();
    if (classCount >= 2) return 'repeat_class_student';
    if (classCount === 1) return 'individual_class_student';

    // "Soon" prefers the member's own real checkride date
    // (portal_checkride_date) over the coarser signup-time
    // checkride_timing bucket whenever they've set one -- it's the more
    // precise, self-maintained signal of the two.
    var realDaysOut = daysToCheckride();
    var soonByRealDate = realDaysOut !== null && realDaysOut <= 30;
    var soonByTimingBucket = realDaysOut === null &&
      (member.checkrideTiming === 'within_14_days' || member.checkrideTiming === 'within_30_days');
    if (soonByRealDate || soonByTimingBucket) return 'checkride_soon';

    if (loggedEventTypes['ground_school_calendar_viewed'] || loggedEventTypes['ground_school_class_viewed']) {
      return 'ground_school_interested';
    }

    var hasEngaged = DPE_DATA.some(function (d) { return studied[d.id]; }) ||
      SCENARIOS.some(function (s) { return studied[s.id]; }) ||
      checkrideModeDone ||
      Object.keys(studyDays).length > 0;
    return hasEngaged ? 'active_free_member' : 'new_free_member';
  }

  // Recommended Next Step -- contextual by design (spec: "Apex knows what
  // would help me next," not an ad slot). Deliberately separate from
  // renderMyTraining's study-progress "Next Best Action" card below --
  // that one is about *what to study*, this one is about *what stage of
  // the program you're at*. Never links straight to checkout; every
  // paid-product recommendation goes to the section/page where the
  // member can read about it first (spec: "allow the member to
  // understand the product first").
  function renderRecommendedNextStep() {
    var el = document.getElementById('recommendedNextStepCard');
    if (!el) return;
    var state = getMemberConversionState();
    var content;

    if (state === 'multi_product_customer' || state === 'full_ground_school_student') {
      content = null; // handled by the Ground School Progress card instead -- see renderGroundSchoolProgress
    } else if (state === 'checkride_prep_customer') {
      content = {
        eyebrow: 'Keep Going',
        title: 'Stay Sharp for Checkride Day',
        body: "You're unlocked. Keep working weak areas and running AI DPE Practice so nothing on oral exam day is a surprise.",
        cta: 'Open AI DPE Practice',
        go: function () { showSection('ai-dpe-practice'); }
      };
    } else if (state === 'repeat_class_student') {
      content = {
        eyebrow: 'Keep Going',
        title: "You've Already Started Training With Apex Advantage",
        body: 'Group Ground School has been replaced by Private Instruction — flexible, 1-on-1 time with an instructor, $55 per hour, any certificate level.',
        cta: 'Explore Private Instruction',
        go: function () { window.location.href = 'apex-advantage-private-instruction.html'; }
      };
    } else if (state === 'individual_class_student') {
      content = {
        eyebrow: 'Keep Going',
        title: 'Continue Building Your Private Pilot Knowledge',
        body: 'Group Ground School has been replaced by Private Instruction — book 1-on-1 time with an instructor whenever you need it.',
        cta: 'Explore Private Instruction',
        go: function () { window.location.href = 'apex-advantage-private-instruction.html'; }
      };
    } else if (state === 'checkride_soon') {
      content = {
        eyebrow: 'Your Checkride Is Getting Close',
        title: 'Turn Studying Into Checkride-Ready Answers',
        body: 'The complete Apex Advantage Checkride Prep System — DPE question bank, scenarios, AI DPE Practice, and progress tracking — is built for exactly this window.',
        cta: 'Explore Checkride Prep',
        go: function () { showSection('checkride-prep'); }
      };
    } else if (state === 'ground_school_interested') {
      content = {
        eyebrow: 'Join Us Live',
        title: 'Apex Advantage Private Instruction Is Live',
        body: '1-on-1 time with an instructor, built around what you actually need — not a fixed curriculum. $55 per hour.',
        cta: 'Explore Private Instruction',
        go: function () { window.location.href = 'apex-advantage-private-instruction.html'; }
      };
    } else if (state === 'active_free_member') {
      content = {
        eyebrow: 'Keep Exploring',
        title: 'Round Out Your Free Account',
        body: "You've started studying — Apex Advantage Private Instruction is live if you'd rather train with an instructor in real time.",
        cta: 'Explore Private Instruction',
        go: function () { window.location.href = 'apex-advantage-private-instruction.html'; }
      };
    } else {
      // Explicitly an upsell card (eyebrow "Get Started"), unlike the
      // welcome onboarding card -- so a locked AI DPE CTA here is fine,
      // but the label has to say so; it can't read as a free action.
      content = {
        eyebrow: 'Get Started',
        title: 'Start Practicing for Your Checkride',
        body: 'Practice realistic oral-exam questions with AI DPE Practice and start building confidence answering out loud.',
        cta: member.checkridePrepUnlocked ? 'Start AI DPE Practice' : 'Unlock AI DPE Practice — $29',
        go: function () { if (member.checkridePrepUnlocked) showSection('ai-dpe-practice'); else openUnlockModal(); }
      };
    }

    if (!content) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML =
      '<div class="portal-header__eyebrow" style="margin-bottom:8px">' + content.eyebrow + '</div>' +
      '<h3 style="color:#fff;font-size:18px;font-weight:800;margin-bottom:8px">' + content.title + '</h3>' +
      '<p style="color:rgba(255,255,255,0.6);font-size:14px;line-height:1.6;margin-bottom:16px">' + content.body + '</p>' +
      '<button type="button" class="btn btn--primary" id="recommendedNextStepCta">' + content.cta + '</button>';
    document.getElementById('recommendedNextStepCta').addEventListener('click', content.go);
  }

  // Full Ground School students: replace the sales pitch with a coherent
  // "Your Ground School" progress card instead -- real enrollment/
  // attendance data only (get_my_ground_school_enrollments,
  // get_ground_school_module_count, supabase-portal-schema-v58.sql),
  // never fabricated from the calendar date alone. "Completed" means
  // attendance_status = 'attended', not just that the class date passed.
  // Ground school $25-class registration success card -- confirmation is
  // the dominant purpose; the Full Ground School mention is one line at
  // the bottom, not a competing pitch (spec: don't overwhelm the
  // confirmation). Reads the real most-recently-registered class from
  // already-loaded data (myScheduledEnrollments/myGroundRegistrations)
  // rather than needing extra params on the Stripe success_url.
  function renderGroundSchoolRegistrationSuccess() {
    var el = document.getElementById('groundSchoolRegistrationSuccessCard');
    if (!el || urlParams.get('registered') !== '1') return;

    var scheduled = myScheduledEnrollments.slice().sort(function (a, b) {
      return (a.class_date + a.start_time) < (b.class_date + b.start_time) ? 1 : -1;
    })[0];
    var legacy = myGroundRegistrations.filter(function (r) { return r.session; }).sort(function (a, b) {
      return new Date(b.session.scheduled_at) - new Date(a.session.scheduled_at);
    })[0];

    var title, whenText, meetingUrl;
    if (scheduled) {
      title = scheduled.class_title;
      whenText = zonedWallClockToUtc(scheduled.class_date, scheduled.start_time, scheduled.timezone).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      meetingUrl = scheduled.meeting_url;
    } else if (legacy) {
      title = legacy.session.title;
      whenText = new Date(legacy.session.scheduled_at).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' });
      meetingUrl = null;
    } else {
      title = null;
      whenText = null;
      meetingUrl = null;
    }

    // Post-purchase $400-pack upgrade offer: only for a member who (a)
    // isn't already pack-unlocked and (b) has at least one real *paid*
    // enrollment on file (amount_cents from get_my_ground_school_
    // enrollments, v65.sql) -- 'ground_school_pack'-status rows aren't
    // real payments and credit nothing. Shows the real computed credit
    // client-side for a clear offer, but create-checkout-session
    // recomputes and verifies this same figure server-side at checkout
    // time from the same source rows -- this display is informational,
    // not the authority.
    var creditedCents = myScheduledEnrollments
      .filter(function (e) { return e.payment_status === 'paid'; })
      .reduce(function (sum, e) { return sum + (e.amount_cents || 0); }, 0);
    var upgradeEligible = !member.groundSchoolPackUnlocked && creditedCents > 0 && creditedCents < 40000;
    var upgradeRemainingCents = 40000 - creditedCents;

    el.hidden = false;
    el.innerHTML =
      '<div class="portal-header__eyebrow" style="margin-bottom:8px">Registration Confirmed</div>' +
      '<h3 style="color:#fff;font-size:19px;font-weight:800;margin-bottom:10px">You\'re registered.</h3>' +
      (title ? '<p style="color:rgba(255,255,255,0.7);font-size:14px;margin-bottom:4px"><strong style="color:#fff">' + title + '</strong></p><p style="color:rgba(255,255,255,0.55);font-size:14px;margin-bottom:16px">' + whenText + '</p>' : '<p style="color:rgba(255,255,255,0.55);font-size:14px;margin-bottom:16px">Check your email for the exact class time and any prep materials.</p>') +
      (meetingUrl ? '<a href="' + meetingUrl + '" target="_blank" rel="noopener" class="btn btn--primary" style="width:100%;margin-bottom:14px">Join the Class →</a>' : '') +
      '<hr style="border:none;border-top:1px solid rgba(255,255,255,0.08);margin:0 0 14px" />' +
      (upgradeEligible
        ? '<p style="color:#fff;font-size:15px;font-weight:700;margin-bottom:6px">Want the complete Ground School?</p>' +
          '<div style="display:flex;justify-content:space-between;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:6px"><span>All 20 live classes</span><span>$400</span></div>' +
          '<div style="display:flex;justify-content:space-between;font-size:13px;color:rgba(255,255,255,0.55);margin-bottom:10px;padding-bottom:10px;border-bottom:1px solid rgba(255,255,255,0.08)"><span>You already paid</span><span>-$' + (creditedCents / 100).toFixed(0) + '</span></div>' +
          '<div style="display:flex;justify-content:space-between;font-size:15px;color:var(--gold);font-weight:800;margin-bottom:14px"><span>Upgrade remaining access</span><span>$' + (upgradeRemainingCents / 100).toFixed(0) + '</span></div>' +
          '<button type="button" class="btn btn--primary" id="gsRegistrationSuccessUpgradeBtn" style="width:100%;margin-bottom:10px">Upgrade to Complete Ground School</button>' +
          '<p id="gsRegistrationSuccessUpgradeError" class="portal-modal__error"></p>'
        : '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:12px">Enjoy Apex Advantage? Your class is part of the same live Ground School curriculum. Students who want the complete program can enroll in the Full Ground School.</p>' +
          '<button type="button" class="btn btn--ghost" id="gsRegistrationSuccessFullPackBtn">Explore Full Ground School</button>');

    var fullPackBtn = document.getElementById('gsRegistrationSuccessFullPackBtn');
    if (fullPackBtn) fullPackBtn.addEventListener('click', function () { el.hidden = true; document.getElementById('groundSchoolPackCard').scrollIntoView({ behavior: 'smooth', block: 'center' }); });

    var upgradeBtn = document.getElementById('gsRegistrationSuccessUpgradeBtn');
    if (upgradeBtn) upgradeBtn.addEventListener('click', function () {
      upgradeBtn.disabled = true;
      upgradeBtn.textContent = 'Redirecting to secure checkout…';
      var errorEl = document.getElementById('gsRegistrationSuccessUpgradeError');
      errorEl.classList.remove('show');
      apexSupabase.functions.invoke('create-checkout-session', {
        body: { purpose: 'upgrade-ground-school-pack', origin: window.location.origin, utm: window.apexGetUtm ? apexGetUtm() : undefined },
        headers: { Authorization: 'Bearer ' + accessToken }
      }).then(function (res) {
        if (res.error || !res.data || !res.data.url) {
          return extractInvokeError(res).then(function (msg) {
            errorEl.textContent = msg || 'Could not start checkout. Please try again.';
            errorEl.classList.add('show');
            upgradeBtn.disabled = false;
            upgradeBtn.textContent = 'Upgrade to Complete Ground School';
          });
        }
        if (window.apexTrackStandard) apexTrackStandard('InitiateCheckout', { content_name: 'Ground School Upgrade', value: upgradeRemainingCents / 100, currency: 'USD' });
        window.location.href = res.data.url;
      });
    });
  }

  function renderGroundSchoolProgress() {
    var el = document.getElementById('groundSchoolProgressCard');
    if (!el) return;
    if (!member || !member.groundSchoolPackUnlocked) { el.hidden = true; return; }
    el.hidden = false;

    var completed = myScheduledEnrollments.filter(function (e) { return e.attendance_status === 'attended'; }).length;
    var todayStr = new Date().toISOString().slice(0, 10);
    var next = myScheduledEnrollments
      .filter(function (e) { return e.attendance_status === 'registered' && e.class_date >= todayStr; })
      .sort(function (a, b) { return (a.class_date + a.start_time) < (b.class_date + b.start_time) ? -1 : 1; })[0];

    var totalLabel = groundSchoolModuleCount > 0 ? groundSchoolModuleCount : '—';
    var nextHtml = next
      ? '<p style="color:rgba(255,255,255,0.6);font-size:14px"><strong style="color:#fff">Next class:</strong> ' + next.class_title + ' — ' + zonedWallClockToUtc(next.class_date, next.start_time, next.timezone).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) +
        (next.meeting_url ? ' &middot; <a href="' + next.meeting_url + '" target="_blank" rel="noopener" style="color:#fff;text-decoration:underline">Join link</a>' : '') +
        '</p>'
      : '<p style="color:rgba(255,255,255,0.5);font-size:14px">No upcoming class registered yet — register for your next session below.</p>';

    el.innerHTML =
      '<div class="portal-header__eyebrow" style="margin-bottom:8px">Your Ground School</div>' +
      '<h3 style="color:#fff;font-size:18px;font-weight:800;margin-bottom:10px">' + completed + ' of ' + totalLabel + ' Modules</h3>' +
      '<div class="portal-progress-bar" style="margin-bottom:14px"><div class="portal-progress-bar__fill" style="width:' + (groundSchoolModuleCount > 0 ? Math.round((completed / groundSchoolModuleCount) * 100) : 0) + '%"></div></div>' +
      nextHtml;
  }

  // Class recordings -- entitlement is entirely server-side
  // (get_my_ground_school_recordings, v96): a full-course member's rows
  // cover every past published/completed PPL class regardless of
  // whether they personally registered for it, a per-class buyer's rows
  // cover only the specific classes they paid for. Nothing here re-
  // derives or second-guesses that split client-side. A row with no
  // recording_url yet (class happened, Drive link not posted) still
  // shows so the member knows it's coming -- never a fake/dead link.
  function renderGroundSchoolRecordings() {
    var el = document.getElementById('groundSchoolRecordingsCard');
    if (!el) return;
    if (!member || !myGroundSchoolRecordings.length) { el.hidden = true; return; }
    el.hidden = false;

    var rows = myGroundSchoolRecordings.map(function (r) {
      var when = zonedWallClockToUtc(r.class_date, r.start_time, r.timezone).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      return '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 0;border-top:1px solid rgba(255,255,255,0.08)">' +
        '<div style="min-width:0">' +
          '<p style="color:#fff;font-size:14px;font-weight:600;margin:0 0 2px">' + r.title + '</p>' +
          '<p style="color:rgba(255,255,255,0.45);font-size:12.5px;margin:0">' + when + (r.instructor_name ? ' · ' + r.instructor_name : '') + '</p>' +
        '</div>' +
        (r.recording_url
          ? '<a href="' + r.recording_url + '" target="_blank" rel="noopener" style="color:#fff;text-decoration:underline;font-size:13px;font-weight:600;white-space:nowrap;flex-shrink:0">Watch Recording</a>'
          : '<span style="color:rgba(255,255,255,0.35);font-size:12.5px;white-space:nowrap;flex-shrink:0">Not yet posted</span>') +
      '</div>';
    }).join('');

    el.innerHTML =
      '<div class="portal-header__eyebrow" style="margin-bottom:8px">Class Recordings</div>' +
      '<h3 style="color:#fff;font-size:18px;font-weight:800;margin-bottom:4px">Missed a class? Catch up here.</h3>' +
      '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:4px">' + myGroundSchoolRecordings.length + ' class' + (myGroundSchoolRecordings.length === 1 ? '' : 'es') + ' available.</p>' +
      '<div style="max-height:340px;overflow-y:auto">' + rows + '</div>';
  }

  /* ══════════════════════════════════════════════════════════════
     MY TRAINING — "what should I study today" panel + study plan.
     Every recommendation here is derived live from real progress data
     (studied{}, CATEGORY_META coverage, SCENARIOS, myGroundRegistrations)
     -- nothing here is static placeholder copy.
     ══════════════════════════════════════════════════════════════ */
  function weakestCategory() {
    var cats = Object.keys(CATEGORY_META).map(function (cat) {
      return { cat: cat, label: CATEGORY_META[cat].label, pct: categoryPct(cat) };
    }).filter(function (c) { return c.pct < 1; }).sort(function (a, b) { return a.pct - b.pct; });
    return cats.length ? cats[0] : null;
  }

  // Sprint 3 Part F -- prefer the unified, evidence-based readiness
  // snapshot's weakest category over the coverage-only weakestCategory()
  // above wherever a fresh snapshot is already cached (latestReadinessSnapshot,
  // populated by refreshDashboardReadinessGauge() on dashboard load).
  // "Weakest" ranks by evidence sufficiency first (none < limited <
  // developing < strong -- the least-evidenced area is the biggest blind
  // spot, independent of its raw score) and score as a same-tier
  // tiebreak. Returns the SAME {cat, label, pct} shape weakestCategory()
  // does so every existing downstream consumer (matchingReview filter,
  // weakScenario filter, task label text) works unchanged. Returns null
  // -- triggering the coverage-based fallback one layer up -- whenever no
  // snapshot has loaded yet, the RPC failed, or every assessed category
  // is already "strong" (nothing evidence-based left to flag).
  var READINESS_SUFFICIENCY_RANK = { none: 0, limited: 1, developing: 2, strong: 3 };
  function snapshotWeakestCategory() {
    var ranking = rankWeakAreas(latestReadinessSnapshot, [], 1);
    if (ranking.basis !== 'evidence' || !ranking.areas.length) return null;
    var weakest = ranking.areas[0];
    return { cat: weakest.cat, label: weakest.label, pct: weakest.pct === null ? 0 : weakest.pct };
  }

  // The ONE weak-area ranking every surface uses (dashboard Weak Areas,
  // question bank "Suggested for you", Your Week, Training Plan via
  // snapshotWeakestCategory()). Pure: no DOM, no globals except the
  // READINESS_SUFFICIENCY_RANK constant. When the authoritative readiness
  // snapshot has a category breakdown, areas are ranked by evidence
  // (least-evidenced first, score as same-tier tiebreak -- the Sprint 3
  // Part F rule) and "strong" categories are never called weak. Otherwise
  // it falls back to coverage rows ({cat, label, pct} with pct = share
  // marked studied), flagged as basis 'coverage' so the UI can say which
  // signal it is showing.
  function rankWeakAreas(snapshot, coverageRows, limit) {
    var breakdown = snapshot && snapshot.category_breakdown;
    if (breakdown && breakdown.length) {
      var areas = breakdown.filter(function (c) { return c.evidence_level !== 'strong'; }).sort(function (a, b) {
        var rankDiff = (READINESS_SUFFICIENCY_RANK[a.evidence_level] || 0) - (READINESS_SUFFICIENCY_RANK[b.evidence_level] || 0);
        return rankDiff !== 0 ? rankDiff : (a.score == null ? 0 : a.score) - (b.score == null ? 0 : b.score);
      }).slice(0, limit).map(function (c) {
        return {
          cat: c.category, label: c.label,
          pct: c.score == null ? null : c.score / 100,
          evidence: c.evidence_level || 'none',
          aiFlagged: c.ai_dpe_reason_code === 'recent_ai_dpe_weak'
        };
      });
      return { basis: 'evidence', areas: areas };
    }
    var rows = (coverageRows || []).filter(function (c) { return c.pct < 1; }).sort(function (a, b) { return a.pct - b.pct; }).slice(0, limit);
    return { basis: 'coverage', areas: rows.map(function (c) { return { cat: c.cat, label: c.label, pct: c.pct, evidence: null, aiFlagged: false }; }) };
  }

  function coverageWeakAreaRows() {
    return Object.keys(CATEGORY_META).map(function (cat) {
      return { cat: cat, label: CATEGORY_META[cat].label, pct: categoryPct(cat) };
    });
  }

  function truncate(text, max) {
    return text.length > max ? text.slice(0, max - 1).trim() + '…' : text;
  }

  // Merges both Ground School sources (scheduled_ground_classes via
  // myScheduledEnrollments, and legacy ground_sessions via
  // myGroundRegistrations) into one "what's the member's next class"
  // answer -- the old Next Class card only ever checked the legacy
  // source, so a member registered only for a modern scheduled class saw
  // "No registered class yet".
  function upcomingRegisteredClass() {
    var now = new Date();
    var candidates = [];
    myScheduledEnrollments.forEach(function (e) {
      if (e.attendance_status === 'canceled') return;
      if (e.payment_status !== 'paid' && e.payment_status !== 'ground_school_pack') return;
      var when = zonedWallClockToUtc(e.class_date, e.start_time, e.timezone);
      if (when > now) candidates.push({ title: e.class_title, when: when, meetingUrl: e.meeting_url, moduleId: e.lesson_id });
    });
    myGroundRegistrations.forEach(function (r) {
      if (!r.session) return;
      if (r.payment_status === 'refunded' || r.payment_status === 'canceled') return;
      var when = new Date(r.session.scheduled_at);
      if (when > now) candidates.push({ title: r.session.title, when: when, meetingUrl: null, moduleId: null });
    });
    candidates.sort(function (a, b) { return a.when - b.when; });
    return candidates[0] || null;
  }

  // ── Readiness Plan Routing Engine ───────────────────────────────
  // Readiness Bridge Phase 2: turns one completed, profile-linked
  // Readiness Assessment (memberReadinessContext) into ONE next-best-
  // action recommendation. Deliberately does NOT route on score --
  // real production data showed scores clustering at 80%+ across every
  // lead source (Meta avg ~94%, all 9 Meta-linked leads >=82%), so a
  // score-threshold router would sort nearly everyone into the same
  // bucket. Routes instead on checkride_timing (how soon the real
  // checkride is, captured at signup) crossed with training_stage (how
  // far into training they self-reported at onboarding) -- both real,
  // already-persisted signals, matching the same taxonomy this file's
  // onboarding survey and create-free-account already use.
  //
  // Returns null when there's no linked assessment to route from --
  // callers must leave the existing portal experience completely
  // untouched in that case (Test 6), never render an empty plan.
  function computeReadinessRoute() {
    if (!member || !memberReadinessContext) return null;
    var ctx = memberReadinessContext;
    var timing = ctx.checkrideTiming;
    var stage = member.trainingStage;
    var prepStage = stage === 'written_passed' || stage === 'checkride_preparation';
    var unlocked = !!member.checkridePrepUnlocked;

    var route;
    if (timing === 'within_14_days') {
      route = 'imminent';
    } else if (timing === 'within_30_days' || (timing === 'within_60_days' && prepStage)) {
      route = 'active_prep';
    } else {
      route = 'foundation';
    }

    // Free action: a real per-category free destination only exists for
    // unlocked members -- CATEGORY_META/DPE_DATA are premium content,
    // empty for locked members by design (server-side 403 gate in
    // loadPremiumContent()), so goToCategory() would be a dead click for
    // anyone who hasn't unlocked Checkride Prep. Locked/free members
    // instead get the one real free action every member has today --
    // the daily oral exam question -- framed around their weak area
    // rather than pretending a per-category free lesson exists that
    // doesn't. Never invents a content association that isn't real.
    var weakestCat = ctx.weakestCats[0] || null;
    var freeAction;
    // `done` on each branch is a real, already-tracked signal (never
    // fabricated) -- it's what gates the card's "Ready To Go Further?"
    // paid step, matching the ASCII mockup's free-action-before-paid-ask
    // sequencing without ever hiding the paid option from someone who
    // wants it now (the existing unlock CTAs elsewhere in the portal --
    // sidebar, Training Plan tasks -- are never gated by this card).
    if (unlocked && weakestCat) {
      freeAction = {
        label: 'TRAIN THIS AREA',
        detail: 'Train ' + (ctx.weakestLabels[0] || 'your weak area'),
        done: categoryPct(weakestCat) > 0,
        go: function () { goToCategory(weakestCat); }
      };
    } else if (qotdQuestion) {
      // Foundation's free-action label is deliberately distinct from its
      // paid CTA's label below ("VIEW GROUND SCHOOL OPTIONS") -- both used
      // to read "BUILD MY TRAINING PLAN", making the free QOTD action and
      // the paid Ground School pitch look like the same button to a
      // member scanning the card.
      freeAction = {
        label: route === 'foundation' ? "ANSWER TODAY'S QUESTION" : (route === 'imminent' ? 'PRESSURE-TEST MY KNOWLEDGE' : 'PRACTICE MY WEAK AREAS'),
        detail: "Answer today's oral exam question",
        done: !!studied[qotdQuestion.id],
        go: function () {
          showSection('dashboard');
          var el = document.getElementById('qotdRevealBtn');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      };
    } else {
      freeAction = { label: 'EXPLORE MY DASHBOARD', detail: 'Explore your dashboard', done: true, go: function () { showSection('dashboard'); } };
    }

    // Paid CTA: never shown for a product the member already owns
    // (Test 7) -- an unlocked member is routed straight into that owned
    // content (their DPE library for Active Prep, a real Mock Oral
    // booking for Imminent) instead of a purchase pitch. Foundation's
    // paid path used to pitch the Ground School pack ($400, gated on
    // member.groundSchoolPackUnlocked); that product is fully
    // discontinued, so this now points at Private Instruction instead
    // (not gated on any prior purchase -- there's no "already owns an
    // hour of 1-on-1 time" state the way a one-time pack unlock works).
    var paidCta;
    if (route === 'foundation') {
      paidCta = { product: 'private_instruction', label: 'EXPLORE PRIVATE INSTRUCTION', go: function () { window.location.href = 'apex-advantage-private-instruction.html'; } };
    } else if (route === 'imminent') {
      // product: 'mock_oral' -- the canonical analytics product identifier
      // (matches mock_oral_page_view/mock_oral_checkout_started/etc. in
      // site/analytics-events.js), not null. Booking/entitlement behavior
      // is unchanged -- this only fixes what the funnel events record.
      paidCta = unlocked
        ? { product: 'mock_oral', label: 'BOOK A MOCK ORAL', go: function () { showSection('mock-oral'); } }
        : { product: 'checkride_prep', label: 'CONTINUE CHECKRIDE PREP', go: function () { openUnlockModal(ctx); } };
    } else {
      paidCta = unlocked
        ? null
        : { product: 'checkride_prep', label: 'CONTINUE MY CHECKRIDE PREP', go: function () { openUnlockModal(ctx); } };
    }

    var headline, subhead;
    if (route === 'foundation') {
      headline = 'Build the knowledge before you start cramming.';
      subhead = ctx.weakestLabels.length
        ? ctx.weakestLabels.join(' and ') + ' scored lowest on your assessment -- that\'s where to start.'
        : 'Structured Ground School builds the foundation Checkride Prep later tests.';
    } else if (route === 'imminent') {
      headline = "You're close. Pressure-test what you know.";
      subhead = ctx.weakestLabels.length
        ? ctx.weakestLabels.join(' and ') + ' scored lowest -- confirm you\'ve got it before the DPE asks.'
        : 'A final round of realistic, DPE-style pressure testing before your checkride.';
    } else {
      headline = "You're getting close.";
      subhead = ctx.weakestLabels.length
        ? ctx.weakestLabels.join(' and ') + ' scored lowest on your assessment -- targeted practice there moves readiness fastest.'
        : 'Keep building toward your checkride with targeted, weak-area practice.';
    }

    return {
      route: route, timing: timing, unlocked: unlocked,
      score: ctx.score, band: ctx.band, weakestCats: ctx.weakestCats, weakestLabels: ctx.weakestLabels,
      headline: headline, subhead: subhead,
      freeAction: freeAction, paidCta: paidCta
    };
  }

  // ── Readiness Plan Card ──────────────────────────────────────────
  // Readiness Bridge Phase 3/4: renders computeReadinessRoute() into
  // #readinessPlanCard (site/portal.html, between the activation
  // celebration and the existing Training Plan card). Hidden entirely
  // when there's no linked assessment (Test 6) -- every other member's
  // dashboard renders exactly as before this feature existed. Safe to
  // call repeatedly (every renderMyTraining() call site, plus once when
  // loadMemberReadinessContext() itself resolves, since that fetch is
  // fire-and-forget and can resolve after the first dashboard render) --
  // "viewed" events are guarded with one-time flags so a re-render never
  // double-fires them (Test 8).
  //
  // Analytics: readiness_plan_viewed and readiness_paid_recommendation_
  // viewed/_clicked are new (no existing event captures "the plan card
  // itself became visible" or "its paid step became visible/was
  // clicked"). The free action's click reuses the existing readiness_
  // free_action_clicked verbatim (same semantic: the free, weak-area-
  // linked action inside a personalized readiness pitch was clicked) --
  // just tagged with source: 'readiness_plan_card' so it's still
  // distinguishable from the same event firing out of the unlock modal.
  // When the paid CTA is Checkride Prep, clicking it calls
  // openUnlockModal(ctx) which already fires the existing readiness_
  // checkride_prep_offer_viewed once the modal itself opens -- that is
  // a separate, later funnel step (the modal's own personalized offer
  // rendering), not a duplicate of this card's paid-step-visible or
  // paid-CTA-clicked events.
  var readinessPlanViewedFired = false;
  var readinessPaidStepViewedFired = false;
  function renderReadinessPlanCard() {
    var card = document.getElementById('readinessPlanCard');
    if (!card) return;
    var route = computeReadinessRoute();
    if (!route) { card.hidden = true; return; }

    card.hidden = false;
    document.getElementById('readinessPlanHeadline').textContent = route.headline;
    document.getElementById('readinessPlanSubhead').textContent = route.subhead;

    var freeBtn = document.getElementById('readinessPlanFreeBtn');
    freeBtn.textContent = route.freeAction.label;
    freeBtn.onclick = function () {
      if (window.apexTrack) apexTrack('readiness_free_action_clicked', { profile_id: member.id, source: 'readiness_plan_card', route: route.route });
      route.freeAction.go();
    };

    var paidStep = document.getElementById('readinessPlanPaidStep');
    var paidBtn = document.getElementById('readinessPlanPaidBtn');
    var showPaid = !!route.paidCta && route.freeAction.done;
    paidStep.hidden = !showPaid;
    if (showPaid) {
      // Conversion pass (readiness_paid_recommendation_viewed -> _clicked):
      // this specific outcome-focused copy/pricing is Checkride-Prep-only
      // -- Ground School and Mock Oral keep the original generic "Ready
      // To Go Further?" treatment (label text unchanged) since neither
      // is the $29 Checkride Prep offer this copy describes.
      var isCheckridePrepCta = route.paidCta.product === 'checkride_prep';
      var ctaText = isCheckridePrepCta ? 'Start My Checkride Prep Plan →' : route.paidCta.label;
      document.getElementById('readinessPlanPaidCheckridePrep').hidden = !isCheckridePrepCta;
      document.getElementById('readinessPlanPaidGenericLabel').hidden = isCheckridePrepCta;
      document.getElementById('readinessPlanPaidPrice').hidden = !isCheckridePrepCta;
      paidBtn.textContent = ctaText;
      paidBtn.onclick = function () {
        if (window.apexTrack) {
          apexTrack('readiness_paid_recommendation_clicked', {
            profile_id: member.id, route: route.route, product: route.paidCta.product,
            // Additive only -- existing consumers of this event only ever
            // read profile_id/route/product above, unaffected by new keys.
            cta_variant: isCheckridePrepCta ? 'outcome_v1' : null,
            cta_text: ctaText,
            readiness_level: route.band || null,
            weakest_category: route.weakestCats[0] || null,
            surface: 'readiness_results'
          });
        }
        route.paidCta.go();
      };
      if (!readinessPaidStepViewedFired) {
        readinessPaidStepViewedFired = true;
        if (window.apexTrack) apexTrack('readiness_paid_recommendation_viewed', { profile_id: member.id, route: route.route, product: route.paidCta.product });
      }

      // Low-commitment alternative (Growth Sprint Phase 0 follow-up):
      // 109 members saw this exact paid pitch and only a handful bought --
      // most who don't convert aren't rejecting the product, they're not
      // ready for a $29 commitment yet. Offers the $19 Airspace Mastery
      // Study Pack as a real, cheaper first step instead of only "not
      // now" -- Checkride-Prep-only, same gate as the outcome-focused
      // copy above.
      var lowCommitLink = document.getElementById('readinessPlanLowCommitLink');
      if (lowCommitLink) {
        lowCommitLink.hidden = !isCheckridePrepCta;
        if (isCheckridePrepCta) {
          document.getElementById('readinessPlanLowCommitBtn').onclick = function (e) {
            e.preventDefault();
            if (window.apexTrack) apexTrack('readiness_low_commitment_clicked', { profile_id: member.id, route: route.route, product: 'study_pack_airspace_mastery' });
            showSection('study-packs');
          };
        }
      }
    }

    if (!readinessPlanViewedFired) {
      readinessPlanViewedFired = true;
      if (window.apexTrack) {
        apexTrack('readiness_plan_viewed', {
          profile_id: member.id, route: route.route, score: route.score,
          weakest_category_1: route.weakestCats[0] || null, weakest_category_2: route.weakestCats[1] || null
        });
      }
    }
  }

  // ── Apex Training Plan ──────────────────────────────────────────
  // Single source of truth for "what should this member do today,"
  // superseding what used to be three independently-computed answers
  // (My Training's Next Best Action, Recommended Next Step, and the
  // Checkride Countdown card all read the same underlying signals but
  // never shared logic). Priority order is deliberate and deterministic
  // -- see docs/training-plan-architecture.md for the full writeup and
  // the reasoning behind computing this live instead of persisting a
  // daily_tasks table.
  //
  // Every `done` flag reflects a real, already-tracked completion signal
  // (studied{}, SCENARIOS completion) -- never fabricated. Action-type
  // tasks (join a class, run AI DPE, Rapid Fire) have no "done" concept
  // because there's no persisted "did they actually do it today" signal
  // for those yet; they're always offered as an open action, same as
  // they were as standalone buttons before this.
  function computeTrainingPlan() {
    var next = upcomingRegisteredClass();
    var hoursToClass = next ? (next.when.getTime() - Date.now()) / 3600000 : null;
    var classImminent = hoursToClass !== null && hoursToClass <= 24;
    var checkrideDays = checkrideDate ? Math.ceil((new Date(checkrideDate + 'T00:00:00') - new Date()) / 86400000) : null;
    var unlocked = !!(member && member.checkridePrepUnlocked);
    var readinessPct = unlocked ? computeReadiness() : 0;
    // Sprint 3 Part F -- prefer the unified evidence-based snapshot's
    // weakest category when one is already cached; never trust a stale
    // reference otherwise (same precedent as Sprint 1/2's other fallback
    // chains) -- fall back to the coverage-only signal whenever no
    // snapshot exists yet, the RPC failed, or nothing evidence-based is
    // left to flag. computeTrainingPlan() itself stays fully synchronous;
    // this never triggers a network call of its own.
    var weakest = unlocked ? (snapshotWeakestCategory() || weakestCategory()) : null;

    var tasks = [];
    if (classImminent) {
      tasks.push({
        type: 'ground_school_class',
        label: 'Join ' + next.title + ' — ' + next.when.toLocaleString('en-US', { hour: 'numeric', minute: '2-digit' }),
        done: false,
        go: function () { showSection('ground-school'); }
      });
    }

    // Today's oral-exam question is free for every member (Retention
    // Sprint Tier 1 -- computeQotdQuestion() now populates qotdQuestion
    // for locked members too, via get_daily_question()), so this is
    // pushed before the locked/unlocked split below: a free member's
    // first Training Plan task should be something they can actually do,
    // not a paywall dressed up as a task ("Answer your first oral exam
    // question" used to route straight to openUnlockModal() here, which
    // stopped being true the moment QOTD was unlocked -- fixed as part
    // of Tier 3, since the new onboarding flow surfaces this task first).
    if (qotdQuestion) {
      tasks.push({
        label: "Answer today's oral exam question",
        done: !!studied[qotdQuestion.id],
        go: function () {
          showSection('dashboard');
          var el = document.getElementById('qotdRevealBtn');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }

    if (!unlocked) {
      // Growth Sprint section 15 -- an early-stage member (not yet solo,
      // no checkride in sight) got the same two-paywall-CTA task list as
      // someone actively checkride-prepping, making the whole product
      // read as "only for people already scheduled." training_stage is
      // real, self-reported data (the onboarding survey at line ~4380),
      // not a guess -- when it says the member is early, the second task
      // points at something actually useful for that stage instead of a
      // second unlock pitch. Previously pointed at Ground School
      // ($25/session); that product is fully discontinued, so this now
      // points at Private Instruction, its direct replacement.
      var earlyStage = member && (member.trainingStage === 'just_starting' || member.trainingStage === 'pre_solo');
      // locked: true marks upsell-only tasks (they just open the unlock
      // modal) so the dashboard hero never presents one as "today's training".
      tasks.push({ label: 'Unlock the Checkride Prep System', done: false, locked: true, go: function () { openUnlockModal(); } });
      if (earlyStage) {
        tasks.push({ label: 'Explore 1-on-1 Private Instruction', done: false, go: function () { window.location.href = 'apex-advantage-private-instruction.html'; } });
      } else {
        tasks.push({ label: 'Try your first training scenario', done: false, locked: true, go: function () { openUnlockModal(); } });
      }
      return {
        unlocked: false, checkrideDays: checkrideDays, readinessPct: 0, primaryFocus: null,
        nextClass: next, classImminent: classImminent, tasks: tasks,
        whyText: classImminent ? null : (earlyStage
          ? "You're early in training — Private Instruction and free daily questions are the best use of Apex Advantage right now."
          : "You haven't unlocked Checkride Prep yet — every recommendation below depends on real study data, so start there.")
      };
    }

    // Sprint 2 -- Review Queue evidence, when it names the SAME weakness
    // computeTrainingPlan() would otherwise recommend generically,
    // supersedes (replaces, never appends alongside) the generic
    // weakest-category task: "3 items overdue in Aircraft Systems" is
    // strictly more actionable than "review your weakest category," and
    // showing both would just be two representations of one problem.
    // dueReviewItems()/reviewQueueLabel() are defined near
    // renderReviewQueueWidget() below. Sprint 4.1 -- Ground School
    // module_quiz_question/checkride_corner/scenario review items now
    // resolve a real acs_category through content_acs_mappings
    // (sync_review_queue(), the same taxonomy dpe_question items already
    // used), so due evidence from any source type can supersede this
    // block, not only dpe_question.
    var due = dueReviewItems();
    var matchingReview = weakest ? due.filter(function (it) { return it.acs_category === weakest.cat; }) : [];

    if (weakest) {
      if (matchingReview.length) {
        tasks.push({
          type: 'review_queue',
          label: 'Review ' + matchingReview.length + ' overdue ' + weakest.label + ' item' + (matchingReview.length === 1 ? '' : 's'),
          done: false,
          go: function () { openReviewSession(matchingReview); }
        });
      } else {
        tasks.push({
          label: 'Review ' + weakest.label + ' (' + Math.round(weakest.pct * 100) + '% complete)',
          done: false,
          go: function () { goToCategory(weakest.cat); }
        });
      }
      var weakScenario = SCENARIOS.filter(function (s) { return s.category === weakest.cat && !studied[s.id]; })[0];
      if (weakScenario) {
        tasks.push({ label: 'Complete the ' + truncate(weakScenario.title, 60) + ' scenario', done: false, go: function () { showSection('scenarios'); } });
      }
    } else {
      var allScenariosDone = SCENARIOS.length > 0 && SCENARIOS.every(function (s) { return studied[s.id]; });
      tasks.push({ label: 'All ACS areas complete', done: true, go: function () { showSection('dpe-library'); } });
      tasks.push({ label: allScenariosDone ? 'Scenario Training complete' : 'Complete Scenario Training', done: allScenariosDone, go: function () { showSection('scenarios'); } });
    }

    // Other due Review Queue work NOT already represented by the block
    // above -- e.g. a Ground School module's overdue Checkride Corner/
    // Scenario Workshop items when the member's weakest ACS category is
    // an unrelated DPE-question area. Never fights QOTD (still ranked
    // ahead, next); only surfaces when there's real, specific, non-
    // duplicate work to name.
    if (tasks.length < 4) {
      var nonOverlapping = due.filter(function (it) {
        return matchingReview.indexOf(it) === -1;
      });
      if (nonOverlapping.length) {
        tasks.push({
          type: 'review_queue',
          label: 'Review ' + nonOverlapping.length + ' other item' + (nonOverlapping.length === 1 ? '' : 's') + ' due',
          done: false,
          go: function () { openReviewSession(nonOverlapping); }
        });
      }
    }

    // AI DPE Practice if not run in the last 7 days, else a lighter
    // Rapid Fire suggestion -- myAiDpeSessions is most-recent-first
    // (get_my_recent_ai_dpe_sessions, v64.sql).
    if (tasks.length < 4) {
      var lastAiDpe = myAiDpeSessions[0];
      var daysSinceAiDpe = lastAiDpe ? Math.floor((Date.now() - new Date(lastAiDpe.started_at).getTime()) / 86400000) : null;
      if (daysSinceAiDpe === null || daysSinceAiDpe >= 7) {
        tasks.push({ label: 'Run an AI DPE Practice round', done: false, go: function () { showSection('ai-dpe-practice'); } });
      } else {
        tasks.push({
          label: 'Complete a 5-minute DPE Rapid Fire', done: false,
          go: function () {
            showSection('dpe-library');
            var btn = document.getElementById('launchRapidFire');
            if (btn) btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        });
      }
    }

    var whyText;
    if (classImminent) {
      whyText = next.title + ' starts ' + (hoursToClass <= 1 ? 'within the hour' : 'today') + ' — get ready before it starts.';
    } else if (checkrideDays !== null && checkrideDays >= 0 && checkrideDays <= 14 && weakest) {
      whyText = 'Your checkride is ' + checkrideDays + ' day' + (checkrideDays === 1 ? '' : 's') + ' away, and ' + weakest.label + ' is your lowest-scoring area — this is the fastest way to move readiness before then.';
    } else if (weakest) {
      whyText = weakest.label + ' is currently your lowest-performing ACS category.';
    } else {
      whyText = "You're fully caught up on questions and scenarios. Keep your streak alive with a Rapid Fire review.";
    }

    return {
      unlocked: true, checkrideDays: checkrideDays, readinessPct: readinessPct, primaryFocus: weakest,
      nextClass: next, classImminent: classImminent, tasks: tasks, whyText: whyText
    };
  }

  // ── AI DPE History ──────────────────────────────────────────────
  // ai_dpe_sessions has always stored a full transcript + qualitative
  // debrief per session (v32.sql); this is the first place any of it is
  // shown back to the member. Trend is derived deterministically by
  // comparing the two most recent COMPLETED sessions' per-domain verdicts
  // -- no numeric scoring exists anywhere in the AI DPE pipeline, so this
  // stays qualitative throughout rather than inventing a percentage.
  var AI_DPE_VERDICT_RANK = { weak: 0, ok: 1, strong: 2 };
  var AI_DPE_VERDICT_LABEL = { weak: 'Weak', ok: 'OK', strong: 'Strong' };

  function computeAiDpeTrend() {
    var completed = myAiDpeSessions.filter(function (s) { return s.status === 'completed' && s.debrief; });
    if (!completed.length) return [];
    var latest = completed[0].debrief;
    var prior = completed[1] ? completed[1].debrief : null;
    return (latest.perDomain || []).map(function (d) {
      var priorDomain = prior ? (prior.perDomain || []).filter(function (p) { return p.domain === d.domain; })[0] : null;
      var direction = 'flat';
      if (priorDomain && AI_DPE_VERDICT_RANK[d.verdict] > AI_DPE_VERDICT_RANK[priorDomain.verdict]) direction = 'up';
      else if (priorDomain && AI_DPE_VERDICT_RANK[d.verdict] < AI_DPE_VERDICT_RANK[priorDomain.verdict]) direction = 'down';
      var text = direction === 'up' ? d.domain + ' improving' : direction === 'down' ? d.domain + ' slipping' : d.domain + ' — ' + AI_DPE_VERDICT_LABEL[d.verdict];
      return { text: text, direction: direction };
    });
  }

  function escapeHtmlSafe(str) {
    var div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function renderAiDpeHistory() {
    var card = document.getElementById('aiDpeHistoryCard');
    if (!card) return;
    if (!myAiDpeSessions.length) { card.hidden = true; return; }
    card.hidden = false;

    var trend = computeAiDpeTrend();
    var trendEl = document.getElementById('aiDpeTrendList');
    trendEl.innerHTML = trend.length
      ? '<div class="portal-dpe-history__trend">' + trend.map(function (t) {
          return '<span class="portal-dpe-history__trend-pill' + (t.direction === 'up' ? ' portal-dpe-history__trend-pill--up' : t.direction === 'down' ? ' portal-dpe-history__trend-pill--down' : '') + '">' + escapeHtmlSafe(t.text) + '</span>';
        }).join('') + '</div>'
      : '<p style="color:rgba(255,255,255,0.4);font-size:13px">Complete a second session to see a trend by ACS area.</p>';

    var listEl = document.getElementById('aiDpeSessionList');
    listEl.innerHTML = myAiDpeSessions.slice(0, 5).map(function (s) {
      var when = new Date(s.started_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      var badge = (s.status === 'completed' && s.debrief && s.debrief.overallReadiness)
        ? '<span class="portal-debrief__badge portal-debrief__badge--' + escapeHtmlSafe(s.debrief.overallReadiness) + '" style="padding:4px 10px;font-size:11px">' +
          (s.debrief.overallReadiness === 'ready' ? 'Ready' : s.debrief.overallReadiness === 'not_yet' ? 'Not Yet' : 'Almost') + '</span>'
        : '<span style="color:rgba(255,255,255,0.4);font-size:12px;text-transform:capitalize">' + escapeHtmlSafe(String(s.status || '').replace('_', ' ')) + '</span>';
      return '<div class="portal-dpe-history__session">' +
        '<div><div class="portal-dpe-history__session-date">' + when + '</div>' +
        '<div class="portal-dpe-history__session-meta">' + (s.questions_asked || 0) + ' question' + (s.questions_asked === 1 ? '' : 's') + '</div></div>' +
        badge + '</div>';
    }).join('');
  }

  // Sprint 1 -- "Recent Training": a read-only continuity aid, never a
  // second recommendation engine (computeTrainingPlan()/renderMyTraining()
  // above remains the sole source of truth for what to do next). Sourced
  // from guided_notes.updated_at and module_quiz_attempts.completed_at --
  // both rows only exist once a student actually typed/submitted
  // something into that module, not merely opened a page, which is why
  // this is "Recent Training" and not "Recently Viewed." Both tables
  // already grant own-row RLS (supabase-portal-schema-v88.sql), so this
  // is a direct client-side SELECT -- no new RPC or table.
  var RECENT_TRAINING_SECTION_LABELS = { 'objectives': 'Objectives', 'checkride-corner': 'Checkride Corner', 'key-concepts': 'Key Concepts' };
  function recentTrainingSectionLabel(sectionId) {
    if (!sectionId) return null;
    // The rich-content module companion (currently PPL-M01 only) writes
    // a handful of known slugs -- translate those. Every other module's
    // guided notes (GUIDED_NOTES_MODULES, the fallback prompt list) store
    // the prompt's own real section label directly as section_id already
    // (e.g. "Electrical System") -- never a slug -- so anything not in
    // the known-slug map above is already a real label, not a guess.
    return RECENT_TRAINING_SECTION_LABELS[sectionId] || sectionId;
  }

  function renderRecentTraining() {
    var blockEl = document.getElementById('recentTrainingBlock');
    var listEl = document.getElementById('recentTrainingList');
    if (!blockEl || !listEl || !member) return;

    Promise.all([
      apexSupabase.from('guided_notes').select('module_id,section_id,updated_at').eq('profile_id', member.id).order('updated_at', { ascending: false }).limit(3),
      apexSupabase.from('module_quiz_attempts').select('module_id,completed_at').eq('profile_id', member.id).order('completed_at', { ascending: false }).limit(3)
    ]).then(function (results) {
      var notesRows = (results[0] && results[0].data) || [];
      var quizRows = (results[1] && results[1].data) || [];

      var items = [];
      notesRows.forEach(function (r) {
        if (!r.updated_at) return;
        items.push({ moduleId: r.module_id, sectionId: r.section_id, ts: new Date(r.updated_at).getTime() });
      });
      quizRows.forEach(function (r) {
        if (!r.completed_at) return;
        items.push({ moduleId: r.module_id, sectionId: null, ts: new Date(r.completed_at).getTime() });
      });

      // A module can appear from both sources -- keep only its single
      // most recent touch, capped at the 3 most recently touched modules.
      var byModule = {};
      items.forEach(function (it) {
        if (!byModule[it.moduleId] || it.ts > byModule[it.moduleId].ts) byModule[it.moduleId] = it;
      });
      // Post-review fix: guided_notes/module_quiz_attempts rows can
      // outlive the entitlement that created them (a module purchased
      // individually, later revoked; a pack that no longer covers it) --
      // filter against the member's CURRENT accessible set before this
      // ever reaches the DOM, so an inaccessible module is never even
      // offered as a Recent Training item, let alone clicked into.
      var accessibleIds = {};
      accessibleGuidedNotesModules().forEach(function (m) { accessibleIds[m.moduleId] = true; });
      var recent = Object.keys(byModule).map(function (k) { return byModule[k]; })
        .filter(function (it) { return accessibleIds[it.moduleId]; })
        .sort(function (a, b) { return b.ts - a.ts; })
        .slice(0, 3);

      if (!recent.length) { blockEl.hidden = true; return; }

      blockEl.hidden = false;
      listEl.innerHTML = recent.map(function (it) {
        var content = getModuleContent(it.moduleId);
        var title = content ? content.title : it.moduleId;
        var sectionLabel = recentTrainingSectionLabel(it.sectionId);
        return '<div class="portal-plan-item" data-recent-module="' + escapeHtmlSafe(it.moduleId) + '" style="cursor:pointer;justify-content:space-between">' +
          '<span class="portal-plan-item__label">' + escapeHtmlSafe(title) + (sectionLabel ? ' — ' + escapeHtmlSafe(sectionLabel) : '') + '</span>' +
          '<span style="color:rgba(255,255,255,0.4);font-size:12px;flex-shrink:0;margin-left:12px">' + timeAgo(it.ts) + '</span>' +
        '</div>';
      }).join('');
      listEl.querySelectorAll('[data-recent-module]').forEach(function (row) {
        row.addEventListener('click', function () {
          var moduleId = row.dataset.recentModule;
          if (window.apexTrack) {
            apexTrack('resume_training_clicked', { profile_id: member.id, task_type: 'recent_training', module_id: moduleId, is_primary_action: false });
          }
          openGuidedNotesModule(moduleId);
        });
      });
    }, function (err) {
      console.error('renderRecentTraining failed, hiding the block', err);
      blockEl.hidden = true;
    });
  }

  // Student Training Command Center -- hero ("Today's Flight Plan") and
  // plan task list. The recommendation itself is still computed by
  // computeTrainingPlan() (unchanged engine); ApexCommandCenter only picks
  // which of its tasks is the hero action and labels locked/onboarding
  // states (site/portal-command-center.js, unit-tested).
  function ccScrollBehavior() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  }

  function ccScrollToAndFocus(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: ccScrollBehavior(), block: 'start' });
    el.focus({ preventScroll: true });
  }

  // Hero "Finish Setup" action: re-opens the existing onboarding questions
  // (never a second implementation) and moves keyboard focus into them.
  function openOnboardingFromHero() {
    var card = document.getElementById('welcomeOnboardingCard');
    if (!card || !member) return;
    if (!onboardingShownThisLoad) { onboardingShownThisLoad = true; showWelcomeOnboarding(); }
    else card.hidden = false;
    card.scrollIntoView({ behavior: ccScrollBehavior(), block: 'center' });
    var options = Array.prototype.slice.call(card.querySelectorAll('.cc-option, #welcomeOnboardingStartBtn'));
    var firstVisible = options.filter(function (el) { return !el.closest('[hidden]'); })[0];
    if (firstVisible) firstVisible.focus({ preventScroll: true });
  }

  function renderMyTraining() {
    if (!member) return;
    var CC = ApexCommandCenter;
    var plan = computeTrainingPlan();
    var onboarding = CC.onboardingState(member);
    var hasHistory = hasMeaningfulActivity() || labAttempts.length > 0;
    var hero = CC.selectFlightPlanAction({
      onboarding: onboarding, tasks: plan.tasks, unlocked: plan.unlocked,
      hasHistory: hasHistory, whyText: plan.whyText
    });

    var primaryLabelEl = document.getElementById('todayAtApexPrimaryLabel');
    if (primaryLabelEl) primaryLabelEl.textContent = hero.title;

    var whyEl = document.getElementById('trainingPlanWhy');
    var whyText = hero.why ? hero.why + (hero.nextTaskLabel ? ' Up next: ' + hero.nextTaskLabel + '.' : '') : '';
    if (whyEl) { whyEl.hidden = !whyText; whyEl.textContent = whyText; }

    var lockNoteEl = document.getElementById('flightPlanLockNote');
    if (lockNoteEl) { lockNoteEl.hidden = !hero.lockNote; lockNoteEl.textContent = hero.lockNote || ''; }

    var summary = CC.summarizeTasks(plan.tasks);
    var summaryEl = document.getElementById('flightPlanTaskSummary');
    if (summaryEl) {
      summaryEl.hidden = summary.total === 0;
      summaryEl.textContent = summary.done + ' of ' + summary.total + ' task' + (summary.total === 1 ? '' : 's') + ' done today';
    }

    // The original primary task (first not-done, else first) still drives
    // analytics task_type for task-based hero actions -- event semantics
    // (resume_training_clicked / training_plan_action_clicked) are unchanged.
    var primaryTask = hero.taskIndex !== null ? plan.tasks[hero.taskIndex] : (plan.tasks[0] || null);
    var continueBtn = document.getElementById('continueTrainingBtn');
    if (continueBtn) {
      continueBtn.textContent = hero.ctaLabel;
      continueBtn.onclick = function (e) {
        e.preventDefault();
        if (hero.action === 'onboarding') { openOnboardingFromHero(); return; }
        if (hero.action === 'free-resources') { showSection('free-resources'); return; }
        if (window.apexTrack) {
          apexTrack('resume_training_clicked', {
            profile_id: member ? member.id : null,
            task_type: primaryTask ? (primaryTask.type || 'training_plan_task') : null,
            is_primary_action: true
          });
        }
        if (hero.action === 'task' && primaryTask) primaryTask.go();
        else showSection(hero.action);
      };
    }

    var secondaryBtn = document.getElementById('flightPlanSecondary');
    if (secondaryBtn) {
      var showUnlockLink = hero.kind === 'locked_alternative';
      secondaryBtn.hidden = !showUnlockLink;
      secondaryBtn.textContent = showUnlockLink ? 'See what Checkride Prep includes' : '';
      secondaryBtn.onclick = showUnlockLink ? function () { openUnlockModal(); } : null;
    }

    var preclassEl = document.getElementById('trainingPlanPreclassBanner');
    if (plan.classImminent && plan.nextClass) {
      preclassEl.hidden = false;
      preclassEl.innerHTML =
        '<div><div class="portal-header__eyebrow">Starting Soon</div><h3>' + plan.nextClass.title + '</h3><p>' +
        plan.nextClass.when.toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + '</p></div>' +
        '<div class="portal-my-training__preclass-actions">' +
        '<button type="button" class="btn btn--ghost" id="trainingPlanPreclassGs">View in Ground School</button>' +
        (plan.nextClass.meetingUrl ? '<a href="' + plan.nextClass.meetingUrl + '" target="_blank" rel="noopener" class="btn btn--primary">Join Class →</a>' : '') +
        '</div>';
      var gsBtn = document.getElementById('trainingPlanPreclassGs');
      if (gsBtn) gsBtn.addEventListener('click', function () { showSection('ground-school'); });
    } else {
      preclassEl.hidden = true;
    }

    // Growth Sprint section 12's "Want help with this live?" cross-sell
    // promoted a new $25/session Ground School registration -- Group
    // Ground School is fully discontinued (Private Instruction replaces
    // it), so this always stays hidden now. findGsClassForWeakArea() is
    // left in place (still used to compute gsMatch here previously) but
    // no longer called, since nothing should surface an open class to
    // register for anymore.
    var crossSellEl = document.getElementById('trainingPlanGsCrossSell');
    if (crossSellEl) crossSellEl.hidden = true;

    var planEl = document.getElementById('studentStudyPlanList');
    var planCompleteEl = document.getElementById('studentStudyPlanComplete');
    var allPlanItemsDone = plan.unlocked && plan.tasks.length > 0 && plan.tasks.every(function (item) { return item.done; });

    planEl.hidden = allPlanItemsDone;
    planCompleteEl.hidden = !allPlanItemsDone;

    // Available training first; paid-only opportunities are separated
    // below and labelled optional so they never read as required daily
    // work. data-plan-idx stays the index into plan.tasks either way.
    function planRowHtml(item, i) {
      return '<button type="button" class="portal-plan-item' + (item.done ? ' portal-plan-item--done' : '') + (item.locked ? ' portal-plan-item--locked' : '') + '" data-plan-idx="' + i + '">' +
        '<span class="portal-plan-item__check" aria-hidden="true">' + (item.done ? '✓' : '') + '</span>' +
        '<span class="portal-plan-item__label">' + ccEsc(item.label) + '</span>' +
        (item.done ? '<span class="cc-sr-only">Completed</span>' : '') +
        (item.locked ? '<span class="cc-task-tag">Checkride Prep</span>' : '') +
      '</button>';
    }
    var availableRows = [];
    var lockedRows = [];
    plan.tasks.forEach(function (item, i) { (item.locked ? lockedRows : availableRows).push(planRowHtml(item, i)); });
    planEl.innerHTML = availableRows.join('') +
      (lockedRows.length
        ? '<div class="cc-tasks__optional" role="group" aria-label="Optional, included with Checkride Prep"><p class="cc-tasks__optional-title">Optional · included with Checkride Prep</p>' + lockedRows.join('') + '</div>'
        : '');
    planEl.querySelectorAll('[data-plan-idx]').forEach(function (row, i) {
      row.addEventListener('click', function () {
        if (window.apexTrack) {
          apexTrack('training_plan_action_clicked', {
            profile_id: member ? member.id : null,
            task_type: plan.tasks[i].type || 'training_plan_task',
            is_primary_action: i === 0
          });
        }
        plan.tasks[i].go();
      });
    });

    renderRecentTraining();
    renderCommandCenter(plan);
  }

  /* ── Command Center: progress overview + training tools ────────── */
  var CC_STATUS_TEXT = {
    not_started: 'Not started', not_enough_data: 'Not enough data', locked: 'Locked', unavailable: 'Unavailable',
    loading: 'Loading', in_progress: 'In progress', estimate: 'Estimate', complete: 'Complete'
  };
  var CC_STATUS_ICON = { not_started: '○', not_enough_data: '◔', locked: '🔒', unavailable: '!', loading: '…', in_progress: '◑', estimate: '◑', complete: '✓' };
  var CC_TOOL_ICONS = {
    'acs-mastery': '<path d="M9 12l2 2 4-4M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z"/>',
    'systems-lab': '<circle cx="12" cy="13" r="7.5"/><path d="M12 13l3.5-3.5M12 5.5V3.5M9 3.5h6"/>',
    'dpe-question-bank': '<path d="M12 6.25v13M12 6.25C10.8 5.5 9.2 5 7.5 5S4.2 5.5 3 6.25v13C4.2 18.5 5.8 18 7.5 18s3.3.5 4.5 1.25m0-13C13.2 5.5 14.8 5 16.5 5c1.7 0 3.3.5 4.5 1.25v13C19.8 18.5 18.2 18 16.5 18c-1.7 0-3.3.5-4.5 1.25"/>',
    'ask-andrew': '<path d="M12 4.5c-4.5 0-8 2.5-8 6.5 0 2 1 3.7 2.6 4.9-.2 1-.7 2.1-1.6 3.1 1.6 0 3.1-.6 4.3-1.5.8.2 1.7.3 2.7.3 4.5 0 8-2.5 8-6.8s-3.5-6.5-8-6.5z"/>',
    'daily-plan': '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16M9 15l2 2 4-4"/>'
  };
  var ccLastHtml = { overview: '', tools: '' };

  // Full HTML escape (text and attribute contexts) -- escapeHtmlSafe() above
  // does not escape quotes.
  function ccEsc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function ccMeterHtml(progress, label) {
    if (!progress || !progress.max) return '';
    var pct = Math.max(0, Math.min(100, Math.round((progress.value / progress.max) * 100)));
    var text = progress.value + ' of ' + progress.max + ' ' + (progress.label || label || '');
    return '<div class="cc-meter" role="progressbar" aria-label="' + ccEsc(label || progress.label || 'Progress') + '" aria-valuemin="0" aria-valuemax="' + progress.max +
      '" aria-valuenow="' + progress.value + '" aria-valuetext="' + ccEsc(text) + '"><span style="width:' + pct + '%"></span></div>';
  }

  function ccStatusHtml(state, text, modifier) {
    return '<span class="cc-status cc-status--' + modifier + '"><span aria-hidden="true">' + (CC_STATUS_ICON[state] || '') + '</span> ' + ccEsc(text) + '</span>';
  }

  function ccMetricHtml(m) {
    return '<article class="cc-metric" data-state="' + m.state + '">' +
      '<div class="cc-metric__head"><h4 class="cc-metric__label">' + ccEsc(m.label) + '</h4>' + ccStatusHtml(m.state, CC_STATUS_TEXT[m.state] || m.state, m.state) + '</div>' +
      '<p class="cc-metric__value">' + ccEsc(m.value) + '</p>' +
      (m.meter ? ccMeterHtml(m.meter, m.meterLabel) : '') +
      (m.detail ? '<p class="cc-metric__detail">' + ccEsc(m.detail) + '</p>' : '') +
      (m.extra ? '<p class="cc-metric__detail">' + ccEsc(m.extra) + '</p>' : '') +
      (m.action ? '<button type="button" class="cc-link" data-cc-action="' + m.action.key + '">' + ccEsc(m.action.label) + ' →</button>' : '') +
    '</article>';
  }

  function ccToolHtml(tool) {
    var icon = '<span class="cc-tool__icon" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (CC_TOOL_ICONS[tool.id] || '') + '</svg></span>';
    var inner = icon +
      '<span class="cc-tool__body">' +
        '<span class="cc-tool__name">' + ccEsc(tool.name) + '</span>' +
        '<span class="cc-tool__desc">' + ccEsc(tool.description) + '</span>' +
        (tool.meta ? '<span class="cc-tool__meta">' + ccEsc(tool.meta) + '</span>' : '') +
        (tool.progress ? ccMeterHtml(tool.progress, tool.name + ' progress') : '') +
      '</span>' +
      '<span class="cc-tool__side">' + ccStatusHtml(tool.status, tool.statusLabel, tool.status) +
        (tool.ctaLabel ? '<span class="cc-tool__cta">' + ccEsc(tool.ctaLabel) + ' →</span>' : '') + '</span>';
    var t = tool.target || { type: 'none' };
    var cls = 'cc-tool__link';
    var body;
    if (t.type === 'section') body = '<a class="' + cls + '" href="#' + ccEsc(t.value) + '" data-cc-action="section:' + ccEsc(t.value) + '">' + inner + '</a>';
    else if (t.type === 'href') body = '<a class="' + cls + '" href="' + ccEsc(t.value) + '">' + inner + '</a>';
    else if (t.type === 'anchor') body = '<a class="' + cls + '" href="#' + ccEsc(t.value) + '" data-cc-action="anchor:' + ccEsc(t.value) + '">' + inner + '</a>';
    else if (t.type === 'unlock') body = '<button type="button" class="' + cls + '" data-cc-action="unlock">' + inner + '</button>';
    else body = '<div class="' + cls + ' cc-tool__link--static">' + inner + '</div>';
    return '<li class="cc-tool cc-tool--' + tool.status + '">' + body + '</li>';
  }

  function renderCommandCenter(plan) {
    var overviewEl = document.getElementById('trainingProgressOverview');
    var toolsEl = document.getElementById('trainingTools');
    if (!member || !overviewEl || !toolsEl) return;
    var CC = ApexCommandCenter;
    plan = plan || computeTrainingPlan();

    var access = {
      unlocked: !!member.checkridePrepUnlocked,
      accessKnown: member.serverAccessKnown === true,
      snapshotStatus: readinessSnapshotStatus,
      snapshot: latestReadinessSnapshot
    };
    var acs = CC.acsMasteryState(access);
    var ready = CC.readinessState(access);
    var planState = CC.planProgressState(plan.tasks);
    var detailsAction = access.unlocked
      ? { key: 'section:progress', label: 'View details' }
      : (access.accessKnown ? { key: 'unlock', label: 'See what\'s included' } : null);

    // Re-runs the same server-verified load; never grants anything itself.
    var retryAction = { key: 'retry', label: 'Try again' };
    var metrics = [
      {
        label: 'ACS Mastery', state: acs.state,
        value: acs.state === 'in_progress' ? acs.label : (acs.state === 'locked' || acs.state === 'unavailable' || acs.state === 'loading' ? '—' : acs.label),
        detail: acs.detail,
        meter: acs.state === 'in_progress' ? { value: acs.strong, max: acs.assessable, label: 'ACS tasks with strong evidence' } : null,
        meterLabel: 'ACS Mastery',
        action: acs.state === 'loading' ? null : acs.state === 'unavailable' ? retryAction : detailsAction
      },
      {
        label: 'Today\'s Plan', state: planState.state,
        value: planState.label, detail: planState.detail,
        meter: planState.total ? { value: planState.done, max: planState.total, label: 'of today\'s tasks done' } : null,
        meterLabel: 'Today\'s Plan',
        action: { key: 'anchor:flightPlanTasks', label: 'View today\'s tasks' }
      },
      {
        label: 'Checkride Readiness', state: ready.state === 'estimate' ? 'estimate' : ready.state,
        value: ready.state === 'estimate' ? ready.label : (ready.state === 'locked' || ready.state === 'unavailable' || ready.state === 'loading' ? '—' : ready.label),
        detail: ready.detail,
        meter: ready.state === 'estimate' ? { value: ready.score, max: 100, label: 'percent estimated readiness' } : null,
        meterLabel: 'Checkride Readiness estimate',
        extra: CC.checkrideLabel(plan.checkrideDays),
        action: ready.state === 'loading' ? null : ready.state === 'unavailable' ? retryAction : detailsAction
      }
    ];
    var overviewHtml = metrics.map(ccMetricHtml).join('');
    if (overviewHtml !== ccLastHtml.overview) { overviewEl.innerHTML = overviewHtml; ccLastHtml.overview = overviewHtml; }

    var tools = CC.trainingTools({
      unlocked: access.unlocked, accessKnown: access.accessKnown, isAdmin: member.role === 'admin', isMember: member.hasMembership === true,
      snapshotStatus: access.snapshotStatus, snapshot: access.snapshot,
      dpeTotal: DPE_DATA.length,
      dpeStudied: DPE_DATA.filter(function (d) { return studied[d.id]; }).length,
      labRows: summarizeSystemsLabs(SYSTEMS_LABS, labAttempts, lastViewed),
      tasks: plan.tasks
    });
    var toolsHtml = tools.map(ccToolHtml).join('');
    if (toolsHtml !== ccLastHtml.tools) { toolsEl.innerHTML = toolsHtml; ccLastHtml.tools = toolsHtml; }
  }

  // One delegated handler per container (the markup is re-rendered as data
  // changes). Section navigation still goes through showSection(), so the
  // existing client-side gates and server-side enforcement apply unchanged.
  function ccHandleAction(e) {
    var el = e.target.closest ? e.target.closest('[data-cc-action]') : null;
    if (!el) return;
    var action = el.getAttribute('data-cc-action');
    if (action === 'unlock') { e.preventDefault(); openUnlockModal(); return; }
    if (action === 'retry') { e.preventDefault(); window.location.reload(); return; }
    var parts = action.split(':');
    if (parts[0] === 'section') { e.preventDefault(); showSection(parts[1]); }
    else if (parts[0] === 'anchor') { e.preventDefault(); ccScrollToAndFocus(parts[1]); }
  }
  ['trainingProgressOverview', 'trainingTools'].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) el.addEventListener('click', ccHandleAction);
  });

  /* ══════════════════════════════════════════════════════════════
     7-DAY CHECKRIDE CHALLENGE -- Growth Sprint Tier 2
     Free-tier feature: content comes from get_challenge_day_questions()
     (supabase-portal-schema-v74.sql), a small SECURITY DEFINER slice of
     the DPE bank granted to every authenticated member -- DPE_DATA/
     CATEGORY_META are empty client-side for locked members, so this
     can't reuse those arrays. Progress is tracked entirely through
     existing portal_events rows (challenge_started, challenge_day_N_
     completed) via logEventOnce/loggedEventTypes -- no new table.
     Days 1-6 map to real dpe_categories ids (verified against the
     actual seeded set in supabase-portal-schema-v5.sql); 9 real
     categories exist but only 6 are used here by design, since a 7-day
     on-ramp is meant to be a fast, representative preview, not full
     coverage -- the remaining categories are still fully covered in the
     DPE Library after unlock. Day 7 pulls one question from each of the
     six to form a "mixed mock oral" review.
     ══════════════════════════════════════════════════════════════ */
  var CHALLENGE_DAYS = [
    { day: 1, title: 'Documents & Eligibility', category: 'eligibility' },
    { day: 2, title: 'Airworthiness & Aircraft Systems', category: 'airworthiness' },
    { day: 3, title: 'Weather', category: 'weather' },
    { day: 4, title: 'Airspace', category: 'airspace' },
    { day: 5, title: 'Performance & Weight/Balance', category: 'performance' },
    { day: 6, title: 'ADM & Emergency Scenarios', category: 'emergency' },
    { day: 7, title: 'Mock Oral — Mixed Review', category: null }
  ];
  var challengeQuestionsCache = {};
  var challengeRevealed = {};

  function challengeCurrentDay() {
    for (var i = 0; i < CHALLENGE_DAYS.length; i++) {
      if (!loggedEventTypes['challenge_day_' + CHALLENGE_DAYS[i].day + '_completed']) return CHALLENGE_DAYS[i].day;
    }
    return null;
  }

  function fetchChallengeDayQuestions(dayInfo) {
    if (challengeQuestionsCache[dayInfo.day]) return Promise.resolve(challengeQuestionsCache[dayInfo.day]);
    var req = dayInfo.category
      ? apexSupabase.rpc('get_challenge_day_questions', { p_category: dayInfo.category, p_limit: 3 })
      : Promise.all(CHALLENGE_DAYS.filter(function (d) { return d.category; }).map(function (d) {
          return apexSupabase.rpc('get_challenge_day_questions', { p_category: d.category, p_limit: 1 });
        })).then(function (results) {
          return { data: results.reduce(function (acc, r) { return acc.concat((r && r.data) || []); }, []) };
        });
    return Promise.resolve(req).then(function (res) {
      var qs = (res && res.data) || [];
      challengeQuestionsCache[dayInfo.day] = qs;
      return qs;
    });
  }

  function renderChallengeDots() {
    var dotsEl = document.getElementById('challengeDots');
    if (!dotsEl) return;
    var current = challengeCurrentDay();
    dotsEl.innerHTML = CHALLENGE_DAYS.map(function (d) {
      var done = !!loggedEventTypes['challenge_day_' + d.day + '_completed'];
      var isCurrent = d.day === current;
      var bg = done ? 'var(--gold)' : (isCurrent ? 'rgba(244,180,0,0.25)' : 'rgba(255,255,255,0.08)');
      var border = isCurrent ? '1.5px solid var(--gold)' : '1.5px solid transparent';
      var color = done ? '#0b1f3a' : '#fff';
      return '<div title="Day ' + d.day + ': ' + d.title + '" style="width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:700;color:' + color + ';background:' + bg + ';border:' + border + '">' + (done ? '✓' : d.day) + '</div>';
    }).join('');
  }

  function renderChallengeQuestionsList(questions) {
    return questions.map(function (q) {
      var revealed = !!challengeRevealed[q.id];
      return '<div style="background:rgba(11,31,58,0.4);border-radius:10px;margin-bottom:10px;padding:14px 16px">' +
        '<p style="color:#fff;font-size:14px;font-weight:600;margin-bottom:8px">' + escapeHtmlSafe(q.question) + '</p>' +
        (revealed
          ? '<p style="color:rgba(255,255,255,0.65);font-size:13px;line-height:1.6">' + escapeHtmlSafe(q.model_answer) + '</p>'
          : '<button type="button" class="btn btn--ghost" data-challenge-reveal="' + escapeHtmlSafe(q.id) + '" style="font-size:12px;padding:8px 14px">Reveal Answer</button>') +
      '</div>';
    }).join('');
  }

  function renderChallenge() {
    var card = document.getElementById('challengeCard');
    var bodyEl = document.getElementById('challengeBody');
    if (!card || !bodyEl) return;
    renderChallengeDots();

    var current = challengeCurrentDay();
    if (current === null) {
      // Growth Sprint section 10 -- Day 7 doubles as the free "mock oral"
      // premium preview: lowest-complexity option that reuses this same
      // challenge infrastructure rather than exposing free members to
      // the paid, per-call-billed AI DPE Chat (dpe-chat edge function).
      // No fabricated readiness/weak-area precision for locked members --
      // this app has never scored oral answers (studied/not-studied only,
      // same as the DPE Library everywhere else), so "strongest/weakest"
      // is only ever shown when it's the member's real, unlocked
      // readiness data (computeTrainingPlan()), never invented from the
      // 6-question preview alone.
      logEventOnce('challenge_completed', {});
      var totalCovered = CHALLENGE_DAYS.reduce(function (sum, d) { return sum + ((challengeQuestionsCache[d.day] || []).length); }, 0);
      var resultsPlan = computeTrainingPlan();
      bodyEl.innerHTML =
        '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-bottom:4px">Mock Oral Results</h3>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:14px">7-Day Checkride Challenge complete.</p>' +
        '<div class="portal-grid portal-grid--3" style="margin-bottom:14px">' +
          '<div class="portal-my-training__panel"><p class="portal-my-training__label">Questions Covered</p><h3>' + totalCovered + '</h3></div>' +
          '<div class="portal-my-training__panel"><p class="portal-my-training__label">Weakest Area</p><h3>' + (resultsPlan.unlocked && resultsPlan.primaryFocus ? escapeHtmlSafe(resultsPlan.primaryFocus.label) : '—') + '</h3></div>' +
          '<div class="portal-my-training__panel"><p class="portal-my-training__label">Readiness</p><h3>' + (resultsPlan.unlocked ? resultsPlan.readinessPct + '%' : '—') + '</h3></div>' +
        '</div>' +
        (resultsPlan.unlocked ? '' :
          '<p style="color:rgba(255,255,255,0.55);font-size:13px;line-height:1.6;margin-bottom:14px">This preview covered 6 real exam areas — documents, airworthiness, weather, airspace, performance, and emergency judgment. Unlock the full 328-question bank for a true readiness score with weak-area tracking, Scenario Training, and AI Oral Practice.</p>') +
        '<button type="button" class="btn btn--primary" id="challengeUnlockBtn">' + (resultsPlan.unlocked ? 'Go to Checkride Prep →' : 'Unlock Full Checkride Prep →') + '</button>';
      var unlockBtn = document.getElementById('challengeUnlockBtn');
      if (unlockBtn) unlockBtn.addEventListener('click', function () {
        logEventOnce('challenge_upgrade_cta_clicked', {});
        if (resultsPlan.unlocked) showSection('dpe-library'); else openUnlockModal();
      });
      return;
    }

    var dayInfo = CHALLENGE_DAYS[current - 1];
    var started = !!loggedEventTypes['challenge_started'];

    if (!started && current === 1) {
      bodyEl.innerHTML =
        '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-bottom:8px">7 days, 5-10 minutes a day.</h3>' +
        '<p style="color:rgba(255,255,255,0.6);font-size:14px;line-height:1.6;margin-bottom:14px">A short daily walk through the exam areas that matter most: documents, airworthiness, weather, airspace, performance, and emergency judgment — capped off with a mixed mock-oral review.</p>' +
        '<button type="button" class="btn btn--primary" id="challengeStartBtn">Start Day 1: ' + dayInfo.title + '</button>';
      var startBtn = document.getElementById('challengeStartBtn');
      if (startBtn) startBtn.addEventListener('click', function () {
        logEventOnce('challenge_started', { start_date: getTodayStr() });
        renderChallenge();
      });
      return;
    }

    bodyEl.innerHTML = '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-bottom:4px">Day ' + current + ': ' + dayInfo.title + '</h3><p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:14px">Loading today’s questions…</p>';

    fetchChallengeDayQuestions(dayInfo).then(function (questions) {
      if (challengeCurrentDay() !== current) return;
      if (!questions.length) {
        bodyEl.innerHTML = '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-bottom:8px">Day ' + current + ': ' + dayInfo.title + '</h3><p style="color:rgba(255,255,255,0.5);font-size:13px">No questions available for this day yet — check back soon.</p>';
        return;
      }
      bodyEl.innerHTML =
        '<h3 style="color:#fff;font-size:16px;font-weight:700;margin-bottom:4px">Day ' + current + ': ' + dayInfo.title + '</h3>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:14px">' + questions.length + ' question' + (questions.length === 1 ? '' : 's') + ' — about 5-10 minutes.</p>' +
        renderChallengeQuestionsList(questions) +
        '<button type="button" class="btn btn--primary" id="challengeCompleteBtn" style="margin-top:6px">Mark Day ' + current + ' Complete →</button>';

      questions.forEach(function (q) { touchLastViewed(q.id); });

      bodyEl.querySelectorAll('[data-challenge-reveal]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          challengeRevealed[btn.dataset.challengeReveal] = true;
          renderChallenge();
        });
      });
      var completeBtn = document.getElementById('challengeCompleteBtn');
      if (completeBtn) completeBtn.addEventListener('click', function () {
        logEventOnce('challenge_day_' + current + '_completed', { category: dayInfo.category });
        renderChallenge();
        renderMyTraining();
      });
    });
  }

  // Your Week -- Retention Sprint Tier 2. Pure client-side aggregation of
  // data loadProgress() already fetched (studied/answeredCounts/lastViewed
  // from portal_question_progress + portal_scenario_progress, studyDays
  // from portal_study_activity, myAiDpeSessions) -- no new network calls.
  // "This week" = the 7 calendar days ending today, browser-local, same
  // basis computeStreaks() already uses (see that function's own note on
  // why -- consistent, not necessarily member-timezone-exact).
  // Strongest/weakest topic reuses categoryPct() (coverage-based, the
  // same signal weakestCategory()/renderWeakAreas() already use) rather
  // than introducing a second, different definition of "weak" -- and is
  // only shown for unlocked members, since CATEGORY_META is empty for a
  // free member (loadPremiumContent() is a premium-only fetch).
  function renderWeeklyProgress() {
    var emptyEl = document.getElementById('weeklyProgressEmpty');
    var statsEl = document.getElementById('weeklyProgressStats');
    if (!emptyEl || !statsEl) return;

    var weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 6);
    weekAgo.setHours(0, 0, 0, 0);

    var questionsThisWeek = Object.keys(answeredCounts).filter(function (id) {
      return answeredCounts[id] > 0 && lastViewed[id] && lastViewed[id] >= weekAgo.getTime();
    }).length;

    var trainingDaysThisWeek = Object.keys(studyDays).filter(function (dateStr) {
      return new Date(dateStr + 'T00:00:00') >= weekAgo && (studyDays[dateStr] || 0) > 0;
    }).length;

    var scenariosThisWeek = SCENARIOS.filter(function (s) {
      return studied[s.id] && lastViewed[s.id] && lastViewed[s.id] >= weekAgo.getTime();
    }).length;

    var aiDpeThisWeek = myAiDpeSessions.filter(function (s) {
      return new Date(s.started_at) >= weekAgo;
    }).length;

    var hasActivity = questionsThisWeek > 0 || trainingDaysThisWeek > 0 || scenariosThisWeek > 0 || aiDpeThisWeek > 0;

    if (!hasActivity) {
      emptyEl.style.display = 'block';
      statsEl.style.display = 'none';
      return;
    }

    emptyEl.style.display = 'none';
    statsEl.style.display = 'block';
    document.getElementById('weeklyQuestions').textContent = questionsThisWeek;
    document.getElementById('weeklyDays').textContent = trainingDaysThisWeek;
    document.getElementById('weeklyScenarios').textContent = scenariosThisWeek;
    document.getElementById('weeklyAiDpe').textContent = aiDpeThisWeek;

    var topicLine = document.getElementById('weeklyTopicLine');
    var cats = Object.keys(CATEGORY_META).map(function (cat) {
      return { label: CATEGORY_META[cat].label, pct: categoryPct(cat) };
    });
    if (!cats.length) {
      topicLine.textContent = '';
    } else {
      var strongest = cats.slice().sort(function (a, b) { return b.pct - a.pct; })[0];
      var weakest = cats.slice().sort(function (a, b) { return a.pct - b.pct; })[0];
      // "Focus next" follows the same evidence ranking as Weak Areas when a
      // readiness snapshot exists, so the two never name different areas.
      var evidenceWeakest = snapshotWeakestCategory();
      var focus = evidenceWeakest ? evidenceWeakest.label : (weakest.pct < 1 ? weakest.label : null);
      topicLine.textContent = 'Most studied: ' + strongest.label + (focus ? ' · Focus next: ' + focus : '');
    }
  }
  var weeklyProgressStartBtn = document.getElementById('weeklyProgressStartBtn');
  if (weeklyProgressStartBtn) weeklyProgressStartBtn.addEventListener('click', function () {
    var plan = computeTrainingPlan();
    var firstIncomplete = plan.tasks.filter(function (t) { return !t.done; })[0];
    if (firstIncomplete) firstIncomplete.go(); else showSection('dpe-library');
  });

  /* ── Init — waits for the real Supabase session + profile ────── */
  function initPortalData() {
    applyUnlockState();
    return loadProgress().then(function () {
      renderLessons();
      renderQuickRef();
      renderDpeLibrary();
      renderScenarios();
      renderProgress();
      renderDashboardStats();
      renderReadiness();
      refreshDashboardReadinessGauge();
      renderStreak();
      renderXpRank();
      renderWeakAreas();
      renderAcsCoverage();
      computeQotdQuestion().then(function () { renderQotd(); renderReadinessPlanCard(); });
      renderMyTraining();
      renderReadinessPlanCard();
      // Growth Sprint section 12 -- loadGroundSchool() is normally lazy
      // (only triggered on Ground School section entry), but the weak-area
      // cross-sell needs real class data on the very first dashboard
      // render too. Reuses the same loader/data the Ground School section
      // itself renders from rather than a second parallel fetch.
      loadGroundSchool().then(renderMyTraining);
      loadReviewQueue().then(function () { renderMyTraining(); renderReviewQueueWidget(); });
      loadSystemsLabAttempts().then(function () { if (labAttempts.length) renderProgress(); });
      renderWeeklyProgress();
      renderChallenge();
      renderAiDpeHistory();
      renderRecommendedNextStep();
      renderGroundSchoolProgress();
      renderGroundSchoolRecordings();
      renderGroundSchoolRegistrationSuccess();
      refreshMockOral();
      refreshPrivateInstruction();
      renderAchievements();
      loadAchievementRarity();
      renderStudyHeatmap();
      renderWeeklyActivityChart();
      renderMissions();
      renderPilotJourney();
      checkAchievements();
      renderAdminIfApplicable();
      renderModuleWorkbookNavIfApplicable();
      enforceGuidedNotesAccess();
      renderGroundSchoolNavIfApplicable();
      enforceGroundSchoolAccess();
      enforceAskAndrewAccess();
      enforceUpgradeDeepLink();
      enforceTopicDeepLink();
      renderCheckrideCountdown();
      renderReadinessBaseline();
      renderMembership();
      renderMembershipSubscription();
      renderGroundSchoolPackCard();
      renderBillingHistory();
      renderMySessions();
      ensureReferralCode();
      renderPassedBanner();
      renderSuccessWall();
      checkWeakAreaEmail();
      // Replays showSection() for whatever section the URL hash says is
      // active. The very first showSection(initial) call (script init,
      // below) always runs before authReady's .then() gets a single
      // microtask, so `member` is unconditionally unset that first time --
      // every per-section on-enter effect in showSection()/
      // runSectionEnterEffects() (data loads like loadGroundSchool(),
      // gating checks, analytics) silently no-ops on any load that lands
      // directly on a non-dashboard hash (reload, bookmark, shared link),
      // e.g. Ground School staying on "Loading sessions..." forever with
      // no retry. member and myGroundRegistrations/myScheduledEnrollments
      // (set just above by loadProgress()) are both guaranteed ready by
      // this point, so this is the real first execution, not a duplicate.
      showSection((window.location.hash || '#dashboard').replace('#', ''));
    });
  }

  /* ══════════════════════════════════════════════════════════════
     STUDY PACKS -- generic engine (Airspace Mastery is Pack #1)

     Content (lessons/scenarios/checkride_corner/mastery_check/
     quick_reference) is entirely data-driven from study_pack_versions.
     content, fetched per-pack from get-study-pack-content (server-side
     entitlement check -- see supabase-portal-schema-v99.sql). Nothing
     here is Airspace-specific; a future pack works through the exact
     same renderers as long as its content JSON matches this shape.

     Known limitation (documented, not a security gap): Mastery Check
     grading is computed client-side and submitted as a score/total pair
     -- submit_study_pack_attempt() trusts that score rather than
     re-deriving it server-side from correct_option. This differs from
     the paid-content boundary itself (which IS strictly server-
     enforced, see get-study-pack-content) -- an owner who already has
     the full content JSON (including every correct_option) could in
     principle fabricate a passing score for their own completion
     certificate. Accepted for V1 because the certificate is not itself
     a security or payment boundary; flagged here for anyone extending
     this later with a real per-question server-side grading pass.
     ══════════════════════════════════════════════════════════════ */
  var studyPacksState = {
    packId: null,
    content: null,
    lessonProgress: {},
    scenarioProgress: {},
    attempts: [],
    masteryOrder: null,
    masteryAnswers: {}
  };

  var SP_LESSON_SECTION_LABELS = {
    what_is_it: 'What Is It?',
    why_it_matters: 'Why It Matters',
    flight_operations: 'How It Affects Flight Operations',
    adm_legal_vs_wise: 'Legal vs. Wise',
    checkride_connection: 'How This Could Appear on Your Checkride',
    safety_connection: 'Safety Connection'
  };
  // portal_presentation_guidance is deliberately NOT in this list --
  // it's internal content-team direction for how to build this exact
  // renderer, never student-facing copy.

  function spEscape(s) { return escapeHtmlSafe(s); }

  function spParagraphs(arr) {
    return (arr || []).map(function (p) { return '<p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7;margin-bottom:10px">' + spEscape(p).replace(/\n\n/g, '</p><p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7;margin-bottom:10px">') + '</p>'; }).join('');
  }

  function loadStudyPacksCatalog() {
    var root = document.getElementById('studyPacksRoot');
    if (!root) return;
    root.innerHTML = '<p style="color:rgba(255,255,255,0.4)">Loading Study Packs…</p>';
    if (window.apexTrack) apexTrack('study_pack_sales_page_view', { profile_id: member.id, surface: 'portal_catalog' });
    Promise.all([
      apexSupabase.from('study_packs').select('id, name, subtitle, price_cents, estimated_minutes_min, estimated_minutes_max').eq('active', true).order('sort_order'),
      apexSupabase.rpc('get_my_study_packs')
    ]).then(function (results) {
      var packs = (results[0] && results[0].data) || [];
      var owned = {};
      ((results[1] && results[1].data) || []).forEach(function (o) { owned[o.pack_id] = o; });
      renderStudyPacksCatalog(packs, owned);
    });
  }

  function renderStudyPacksCatalog(packs, owned) {
    var root = document.getElementById('studyPacksRoot');
    if (!packs.length) {
      root.innerHTML = '<div class="portal-header"><div class="portal-header__eyebrow">Study Packs</div><h1>Nothing available yet</h1><p>Check back soon -- new standalone study packs are on the way.</p></div>';
      return;
    }
    var cardsHtml = packs.map(function (p) {
      var ownedRow = owned[p.id];
      var priceText = '$' + (p.price_cents / 100).toFixed(0);
      var timeText = (p.estimated_minutes_min && p.estimated_minutes_max) ? (p.estimated_minutes_min + '–' + p.estimated_minutes_max + ' min' ) : '';
      if (ownedRow) {
        var pct = ownedRow.lessons_total > 0 ? Math.round((ownedRow.lessons_completed / ownedRow.lessons_total) * 100) : 0;
        return '<div class="portal-card" style="margin-bottom:16px">' +
          '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px">' +
            '<div>' +
              '<h3 style="color:#fff;font-size:17px;font-weight:800;margin-bottom:4px">' + spEscape(p.name) + '</h3>' +
              '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:10px">' + spEscape(p.subtitle || '') + '</p>' +
            '</div>' +
            (ownedRow.mastery_passed ? '<span style="background:rgba(74,222,128,0.15);color:#4ade80;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;padding:4px 10px;border-radius:100px;white-space:nowrap">Completed</span>' : '') +
          '</div>' +
          '<div style="height:6px;border-radius:100px;background:rgba(255,255,255,0.08);overflow:hidden;margin-bottom:6px"><div style="height:100%;border-radius:100px;background:#F4B400;width:' + pct + '%"></div></div>' +
          '<p style="color:rgba(255,255,255,0.4);font-size:12.5px;margin-bottom:16px">' + ownedRow.lessons_completed + ' / ' + ownedRow.lessons_total + ' lessons complete</p>' +
          '<button type="button" class="btn btn--primary" data-sp-open="' + p.id + '">' + (pct > 0 ? 'Continue' : 'Start') + '</button>' +
        '</div>';
      }
      return '<div class="portal-card" style="margin-bottom:16px">' +
        '<h3 style="color:#fff;font-size:17px;font-weight:800;margin-bottom:4px">' + spEscape(p.name) + '</h3>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:13px;margin-bottom:10px">' + spEscape(p.subtitle || '') + '</p>' +
        (timeText ? '<p style="color:rgba(255,255,255,0.35);font-size:12px;margin-bottom:14px">' + timeText + ' · Lifetime access</p>' : '') +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px">' +
          '<span style="color:#F4B400;font-size:22px;font-weight:800">' + priceText + '</span>' +
          '<button type="button" class="btn btn--primary" data-sp-unlock="' + p.id + '">Unlock — ' + priceText + '</button>' +
        '</div>' +
        '<p class="portal-modal__error" data-sp-error="' + p.id + '"></p>' +
      '</div>';
    }).join('');

    root.innerHTML =
      '<div class="portal-header"><div class="portal-header__eyebrow">Study Packs</div><h1>Standalone Study Packs</h1><p>Focused, lifetime-access study packs on a single topic -- lessons, a Scenario Lab, Checkride Corner, and a Mastery Check with a completion certificate.</p></div>' +
      cardsHtml;

    root.querySelectorAll('[data-sp-open]').forEach(function (btn) {
      btn.addEventListener('click', function () { openStudyPack(btn.dataset.spOpen); });
    });
    root.querySelectorAll('[data-sp-unlock]').forEach(function (btn) {
      btn.addEventListener('click', function () { unlockStudyPack(btn.dataset.spUnlock, btn); });
    });
  }

  function unlockStudyPack(packId, btnEl) {
    var errorEl = document.querySelector('[data-sp-error="' + packId + '"]');
    if (errorEl) { errorEl.textContent = ''; errorEl.classList.remove('show'); }
    if (btnEl) { btnEl.disabled = true; btnEl.textContent = 'Redirecting to secure checkout…'; }
    apexSupabase.functions.invoke('create-checkout-session', {
      body: { purpose: 'unlock-study-pack', packId: packId, origin: window.location.origin, utm: window.apexGetUtm ? apexGetUtm() : undefined },
      headers: { Authorization: 'Bearer ' + accessToken }
    }).then(function (res) {
      if (res.error || !res.data || !res.data.url) {
        return extractInvokeError(res).then(function (msg) {
          if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Unlock Now'; }
          if (errorEl) { errorEl.textContent = msg; errorEl.classList.add('show'); }
        });
      }
      if (window.apexTrack) apexTrack('study_pack_checkout_started', { profile_id: member.id, pack_id: packId });
      if (window.apexTrackStandard) apexTrackStandard('InitiateCheckout', { content_name: 'Apex Advantage Study Pack' });
      window.location.href = res.data.url;
    }).catch(function () {
      if (btnEl) { btnEl.disabled = false; btnEl.textContent = 'Unlock Now'; }
      if (errorEl) { errorEl.textContent = 'Could not start checkout. Please try again.'; errorEl.classList.add('show'); }
    });
  }

  function openStudyPack(packId) {
    var root = document.getElementById('studyPacksRoot');
    root.innerHTML = '<p style="color:rgba(255,255,255,0.4)">Loading…</p>';
    Promise.all([
      apexSupabase.functions.invoke('get-study-pack-content', { body: { pack_id: packId }, headers: { Authorization: 'Bearer ' + accessToken } }),
      apexSupabase.from('study_pack_lesson_progress').select('lesson_id, completed').eq('pack_id', packId),
      apexSupabase.from('study_pack_scenario_progress').select('scenario_id, student_commitment, revealed_at, self_rating').eq('pack_id', packId),
      apexSupabase.from('study_pack_attempts').select('attempt_type, lesson_id, score, total, passed, completed_at').eq('pack_id', packId).order('completed_at', { ascending: false })
    ]).then(function (results) {
      var contentRes = results[0];
      if (contentRes.error || !contentRes.data || !contentRes.data.content) {
        root.innerHTML = '<p style="color:#f87171">This Study Pack is not unlocked on this account, or could not be loaded. <a href="#" data-goto="study-packs" style="color:var(--gold)">Back to Study Packs</a></p>';
        root.querySelectorAll('[data-goto]').forEach(function (el) { el.addEventListener('click', function (e) { e.preventDefault(); showSection('study-packs'); }); });
        return;
      }
      studyPacksState.packId = packId;
      studyPacksState.content = contentRes.data.content;
      studyPacksState.lessonProgress = {};
      (results[1].data || []).forEach(function (r) { studyPacksState.lessonProgress[r.lesson_id] = r; });
      studyPacksState.scenarioProgress = {};
      (results[2].data || []).forEach(function (r) { studyPacksState.scenarioProgress[r.scenario_id] = r; });
      studyPacksState.attempts = results[3].data || [];
      if (window.apexTrack) apexTrack('study_pack_opened', { profile_id: member.id, pack_id: packId });
      renderStudyPackHome();
    });
  }

  function spLessonUnlocked(index) {
    var lessons = studyPacksState.content.lessons;
    if (index === 0) return true;
    var prev = lessons[index - 1];
    var prog = studyPacksState.lessonProgress[prev.id];
    return !!(prog && prog.completed);
  }

  function spMasteryPassed() {
    return studyPacksState.attempts.some(function (a) { return a.attempt_type === 'mastery_check' && a.passed; });
  }

  function renderStudyPackHome() {
    var content = studyPacksState.content;
    var lessons = content.lessons || [];
    var completedCount = lessons.filter(function (l) { return studyPacksState.lessonProgress[l.id] && studyPacksState.lessonProgress[l.id].completed; }).length;
    var scenariosDone = (content.scenarios || []).filter(function (s) { return studyPacksState.scenarioProgress[s.id] && studyPacksState.scenarioProgress[s.id].self_rating; }).length;
    var masteryPassed = spMasteryPassed();
    var lastMastery = studyPacksState.attempts.filter(function (a) { return a.attempt_type === 'mastery_check'; })[0];

    var lessonRows = lessons.map(function (l, i) {
      var unlocked = spLessonUnlocked(i);
      var done = studyPacksState.lessonProgress[l.id] && studyPacksState.lessonProgress[l.id].completed;
      return '<button type="button" class="btn btn--ghost" data-sp-lesson="' + i + '" ' + (unlocked ? '' : 'disabled') + ' style="width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding:12px 16px' + (unlocked ? '' : ';opacity:0.45') + '">' +
        '<span>' + (i + 1) + '. ' + spEscape(l.title) + '</span>' +
        '<span style="font-size:12px;color:' + (done ? '#4ade80' : 'rgba(255,255,255,0.4)') + '">' + (done ? '✓ Complete' : (unlocked ? l.estimated_time : 'Locked')) + '</span>' +
      '</button>';
    }).join('');

    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<button type="button" class="btn btn--ghost" data-sp-back style="margin-bottom:16px">← All Study Packs</button>' +
      '<div class="portal-header"><div class="portal-header__eyebrow">' + spEscape(content.product.brand || 'Apex Advantage') + '</div><h1>' + spEscape(content.product.name) + '</h1><p>' + spEscape(content.product.primary_promise || '') + '</p></div>' +
      (masteryPassed ? '<div class="portal-card" style="margin-bottom:20px;border-color:rgba(74,222,128,0.35);background:rgba(74,222,128,0.06)"><h3 style="color:#4ade80;font-size:16px;font-weight:800;margin-bottom:4px">✓ Completed — ' + lastMastery.score + '/' + lastMastery.total + ' on the Mastery Check</h3><p style="color:rgba(255,255,255,0.55);font-size:13px;margin:0">You can keep revisiting lessons, the Scenario Lab, and the Quick Reference any time before your checkride.</p></div>' : '') +
      '<div class="portal-card" style="margin-bottom:20px">' +
        '<h3 style="color:#fff;font-size:16px;font-weight:800;margin-bottom:12px">Lessons</h3>' +
        lessonRows +
      '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:20px">' +
        '<button type="button" class="btn btn--ghost" data-sp-nav="scenario-lab" style="text-align:left;padding:16px">Scenario Lab<br><span style="font-size:12px;color:rgba(255,255,255,0.4)">' + scenariosDone + ' / ' + (content.scenarios || []).length + ' rated</span></button>' +
        '<button type="button" class="btn btn--ghost" data-sp-nav="checkride-corner" style="text-align:left;padding:16px">Checkride Corner<br><span style="font-size:12px;color:rgba(255,255,255,0.4)">' + (content.checkride_corner || []).length + ' DPE-style questions</span></button>' +
        '<button type="button" class="btn btn--ghost" data-sp-nav="mastery-check" style="text-align:left;padding:16px">Mastery Check<br><span style="font-size:12px;color:rgba(255,255,255,0.4)">' + (masteryPassed ? 'Passed — retake any time' : ((content.mastery_check.questions || []).length + ' questions, ' + content.mastery_check.passing_percent + '% to pass')) + '</span></button>' +
        '<button type="button" class="btn btn--ghost" data-sp-nav="quick-reference" style="text-align:left;padding:16px">Quick Reference<br><span style="font-size:12px;color:rgba(255,255,255,0.4)">Available any time</span></button>' +
      '</div>';

    root.querySelector('[data-sp-back]').addEventListener('click', function () { studyPacksState.packId = null; loadStudyPacksCatalog(); });
    root.querySelectorAll('[data-sp-lesson]').forEach(function (btn) {
      btn.addEventListener('click', function () { renderStudyPackLesson(parseInt(btn.dataset.spLesson, 10)); });
    });
    root.querySelectorAll('[data-sp-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var view = btn.dataset.spNav;
        if (view === 'scenario-lab') renderStudyPackScenarioLab();
        else if (view === 'checkride-corner') renderStudyPackCheckrideCorner();
        else if (view === 'mastery-check') renderStudyPackMasteryIntro();
        else if (view === 'quick-reference') renderStudyPackQuickReference();
      });
    });
  }

  function renderStudyPackLesson(index) {
    var content = studyPacksState.content;
    var lesson = content.lessons[index];
    if (!lesson || !spLessonUnlocked(index)) { renderStudyPackHome(); return; }

    apexSupabase.rpc('upsert_study_pack_lesson_progress', { p_pack_id: studyPacksState.packId, p_lesson_id: lesson.id, p_completed: false }).then(function () {}, function () {});
    if (window.apexTrack) apexTrack('study_pack_lesson_started', { profile_id: member.id, pack_id: studyPacksState.packId, lesson_id: lesson.id });

    var sectionsHtml = Object.keys(SP_LESSON_SECTION_LABELS).map(function (key) {
      var arr = lesson.sections && lesson.sections[key];
      if (!arr || !arr.length) return '';
      return '<div style="margin-bottom:20px"><h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px">' + SP_LESSON_SECTION_LABELS[key] + '</h4>' + spParagraphs(arr) + '</div>';
    }).join('');

    var kcHtml = (lesson.knowledge_check || []).map(function (q, qi) {
      return '<div class="portal-card" style="margin-bottom:12px">' +
        '<p style="color:#fff;font-size:14px;font-weight:600;margin-bottom:10px">' + (qi + 1) + '. ' + spEscape(q.question) + '</p>' +
        '<button type="button" class="btn btn--ghost" data-sp-kc-reveal="' + qi + '" style="margin-bottom:10px">Reveal Answer</button>' +
        '<div data-sp-kc-answer="' + qi + '" hidden>' +
          '<p style="color:#4ade80;font-size:13.5px;margin-bottom:6px"><strong>Answer:</strong> ' + spEscape(q.correct_answer) + '</p>' +
          '<p style="color:rgba(255,255,255,0.6);font-size:13px;margin-bottom:6px">' + spEscape(q.explanation) + '</p>' +
          (q.common_mistake ? '<p style="color:#f87171;font-size:12.5px;margin:0"><strong>Common mistake:</strong> ' + spEscape(q.common_mistake) + '</p>' : '') +
        '</div>' +
      '</div>';
    }).join('');

    var alreadyDone = studyPacksState.lessonProgress[lesson.id] && studyPacksState.lessonProgress[lesson.id].completed;

    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<button type="button" class="btn btn--ghost" data-sp-back-home style="margin-bottom:16px">← ' + spEscape(content.product.name) + '</button>' +
      '<div class="portal-header"><div class="portal-header__eyebrow">Lesson ' + lesson.lesson_number + ' of ' + content.lessons.length + '</div><h1>' + spEscape(lesson.title) + '</h1></div>' +
      sectionsHtml +
      '<h3 style="color:#fff;font-size:16px;font-weight:800;margin:24px 0 12px">Knowledge Check</h3>' +
      kcHtml +
      (alreadyDone
        ? '<div style="display:flex;gap:12px"><span style="color:#4ade80;font-size:13px;font-weight:700;padding:12px 0">✓ Already completed</span>' + (index < content.lessons.length - 1 ? '<button type="button" class="btn btn--primary" data-sp-next-lesson>Next Lesson →</button>' : '<button type="button" class="btn btn--primary" data-sp-back-home-2>Back to ' + spEscape(content.product.name) + '</button>') + '</div>'
        : '<button type="button" class="btn btn--primary" id="spMarkLessonComplete">I\'ve Reviewed These — Mark Lesson Complete</button>');

    root.querySelectorAll('[data-sp-back-home], [data-sp-back-home-2]').forEach(function (b) { b.addEventListener('click', renderStudyPackHome); });
    root.querySelectorAll('[data-sp-kc-reveal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = btn.dataset.spKcReveal;
        document.querySelector('[data-sp-kc-answer="' + i + '"]').hidden = false;
        btn.hidden = true;
      });
    });
    var nextBtn = root.querySelector('[data-sp-next-lesson]');
    if (nextBtn) nextBtn.addEventListener('click', function () { renderStudyPackLesson(index + 1); });
    var markBtn = document.getElementById('spMarkLessonComplete');
    if (markBtn) {
      markBtn.addEventListener('click', function () {
        markBtn.disabled = true;
        markBtn.textContent = 'Saving…';
        var kcCount = (lesson.knowledge_check || []).length;
        apexSupabase.rpc('submit_study_pack_attempt', {
          p_pack_id: studyPacksState.packId,
          p_attempt_type: 'knowledge_check',
          p_lesson_id: lesson.id,
          p_question_ids: (lesson.knowledge_check || []).map(function (q) { return q.id; }),
          p_answers: {},
          p_score: kcCount,
          p_total: kcCount,
          p_started_at: new Date().toISOString()
        }).then(function (res) {
          if (res.error) {
            markBtn.disabled = false;
            markBtn.textContent = "I've Reviewed These — Mark Lesson Complete";
            return;
          }
          studyPacksState.lessonProgress[lesson.id] = { lesson_id: lesson.id, completed: true };
          if (window.apexTrack) {
            apexTrack('study_pack_knowledge_check_completed', { profile_id: member.id, pack_id: studyPacksState.packId, lesson_id: lesson.id });
            apexTrack('study_pack_lesson_completed', { profile_id: member.id, pack_id: studyPacksState.packId, lesson_id: lesson.id });
          }
          if (index < content.lessons.length - 1) renderStudyPackLesson(index + 1);
          else renderStudyPackHome();
        });
      });
    }
  }

  function renderStudyPackScenarioLab() {
    var content = studyPacksState.content;
    var rows = (content.scenarios || []).map(function (s, i) {
      var prog = studyPacksState.scenarioProgress[s.id];
      var status = prog && prog.self_rating ? (prog.self_rating === 'confident' ? '✓ Confident' : '↻ Needs Review') : 'Not started';
      var statusColor = prog && prog.self_rating ? (prog.self_rating === 'confident' ? '#4ade80' : '#F4B400') : 'rgba(255,255,255,0.4)';
      return '<button type="button" class="btn btn--ghost" data-sp-scenario="' + i + '" style="width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding:12px 16px">' +
        '<span>Scenario ' + s.scenario_number + ': ' + spEscape(s.title) + '</span>' +
        '<span style="font-size:12px;color:' + statusColor + '">' + status + '</span>' +
      '</button>';
    }).join('');
    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<button type="button" class="btn btn--ghost" data-sp-back-home style="margin-bottom:16px">← ' + spEscape(content.product.name) + '</button>' +
      '<div class="portal-header"><div class="portal-header__eyebrow">Scenario Lab</div><h1>Apply what you\'ve learned</h1><p>Write your own plan before revealing the discussion -- that\'s what makes this useful, not just reading the answer first.</p></div>' +
      rows;
    root.querySelector('[data-sp-back-home]').addEventListener('click', renderStudyPackHome);
    root.querySelectorAll('[data-sp-scenario]').forEach(function (btn) {
      btn.addEventListener('click', function () { renderStudyPackScenarioDetail(parseInt(btn.dataset.spScenario, 10)); });
    });
  }

  function renderStudyPackScenarioDetail(index) {
    var content = studyPacksState.content;
    var scenario = content.scenarios[index];
    var prog = studyPacksState.scenarioProgress[scenario.id];
    var revealed = !!(prog && prog.revealed_at);

    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<button type="button" class="btn btn--ghost" data-sp-back-lab style="margin-bottom:16px">← Scenario Lab</button>' +
      '<div class="portal-header"><div class="portal-header__eyebrow">Scenario ' + scenario.scenario_number + '</div><h1>' + spEscape(scenario.title) + '</h1></div>' +
      '<div class="portal-card" style="margin-bottom:16px"><h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;margin-bottom:8px">Situation</h4><p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7">' + spEscape(scenario.situation) + '</p></div>' +
      '<div class="portal-card" style="margin-bottom:16px"><h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;margin-bottom:8px">Decision Point</h4><p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7">' + spEscape(scenario.decision_point) + '</p></div>' +
      '<div class="portal-card" style="margin-bottom:16px">' +
        '<h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;margin-bottom:8px">Your Commitment</h4>' +
        '<p style="color:rgba(255,255,255,0.5);font-size:12.5px;margin-bottom:10px">' + spEscape(scenario.student_commitment_prompt) + '</p>' +
        '<textarea id="spScenarioCommitment" rows="5" style="width:100%;background:#0d1e35;border:1px solid rgba(255,255,255,0.12);border-radius:8px;color:#fff;padding:12px;font-size:14px" ' + (revealed ? 'readonly' : '') + '>' + spEscape((prog && prog.student_commitment) || '') + '</textarea>' +
        (revealed ? '' : '<button type="button" class="btn btn--primary" id="spRevealScenarioBtn" style="margin-top:12px">Reveal Discussion</button>') +
      '</div>' +
      '<div id="spScenarioReveal"' + (revealed ? '' : ' hidden') + '>' +
        '<div class="portal-card" style="margin-bottom:16px"><h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;margin-bottom:8px">Discussion</h4><p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7">' + spEscape(scenario.reveal_discussion) + '</p></div>' +
        '<div class="portal-card" style="margin-bottom:16px"><h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;margin-bottom:8px">Recommended Action</h4><p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7">' + spEscape(scenario.recommended_action) + '</p></div>' +
        '<div class="portal-card" style="margin-bottom:16px"><h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;margin-bottom:8px">Debrief</h4><p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7">' + spEscape(scenario.debrief) + '</p></div>' +
        '<div class="portal-card">' +
          '<h4 style="color:#F4B400;font-size:12.5px;font-weight:800;text-transform:uppercase;margin-bottom:10px">Self-Rating</h4>' +
          '<div style="display:flex;gap:12px">' +
            '<button type="button" class="btn ' + (prog && prog.self_rating === 'confident' ? 'btn--primary' : 'btn--ghost') + '" data-sp-rating="confident">Confident</button>' +
            '<button type="button" class="btn ' + (prog && prog.self_rating === 'needs_review' ? 'btn--primary' : 'btn--ghost') + '" data-sp-rating="needs_review">Needs Review</button>' +
          '</div>' +
        '</div>' +
      '</div>';

    root.querySelector('[data-sp-back-lab]').addEventListener('click', renderStudyPackScenarioLab);
    var revealBtn = document.getElementById('spRevealScenarioBtn');
    if (revealBtn) {
      revealBtn.addEventListener('click', function () {
        var commitment = document.getElementById('spScenarioCommitment').value.trim();
        if (!commitment) { document.getElementById('spScenarioCommitment').focus(); return; }
        revealBtn.disabled = true;
        apexSupabase.rpc('submit_study_pack_scenario', {
          p_pack_id: studyPacksState.packId, p_scenario_id: scenario.id, p_student_commitment: commitment, p_self_rating: null
        }).then(function () {
          studyPacksState.scenarioProgress[scenario.id] = { scenario_id: scenario.id, student_commitment: commitment, revealed_at: new Date().toISOString(), self_rating: null };
          if (window.apexTrack) apexTrack('study_pack_scenario_submitted', { profile_id: member.id, pack_id: studyPacksState.packId, scenario_id: scenario.id });
          document.getElementById('spScenarioCommitment').setAttribute('readonly', 'readonly');
          document.getElementById('spScenarioReveal').hidden = false;
          revealBtn.hidden = true;
        });
      });
    }
    root.querySelectorAll('[data-sp-rating]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var rating = btn.dataset.spRating;
        apexSupabase.rpc('submit_study_pack_scenario', {
          p_pack_id: studyPacksState.packId, p_scenario_id: scenario.id, p_student_commitment: (studyPacksState.scenarioProgress[scenario.id] || {}).student_commitment || '', p_self_rating: rating
        }).then(function () {
          studyPacksState.scenarioProgress[scenario.id] = studyPacksState.scenarioProgress[scenario.id] || { scenario_id: scenario.id };
          studyPacksState.scenarioProgress[scenario.id].self_rating = rating;
          renderStudyPackScenarioDetail(index);
        });
      });
    });
  }

  function renderStudyPackCheckrideCorner() {
    var content = studyPacksState.content;
    var byDifficulty = {};
    var order = [];
    (content.checkride_corner || []).forEach(function (q) {
      if (!byDifficulty[q.difficulty_label]) { byDifficulty[q.difficulty_label] = []; order.push(q.difficulty_label); }
      byDifficulty[q.difficulty_label].push(q);
    });
    var html = order.map(function (label) {
      var itemsHtml = byDifficulty[label].map(function (q, qi) {
        var uid = label.replace(/\W/g, '') + qi;
        return '<div class="portal-card" style="margin-bottom:12px">' +
          '<p style="color:rgba(255,255,255,0.4);font-size:11px;font-weight:700;text-transform:uppercase;margin-bottom:6px">' + spEscape(q.topic) + '</p>' +
          '<p style="color:#fff;font-size:14px;font-weight:600;margin-bottom:10px">' + spEscape(q.question) + '</p>' +
          '<button type="button" class="btn btn--ghost" data-sp-cc-reveal="' + uid + '" style="margin-bottom:10px">Show Answer</button>' +
          '<div data-sp-cc-answer="' + uid + '" hidden>' +
            '<p style="color:#4ade80;font-size:13.5px;margin-bottom:8px">' + spEscape(q.model_answer) + '</p>' +
            '<p style="color:#f87171;font-size:12.5px;margin-bottom:8px"><strong>Common mistake:</strong> ' + spEscape(q.common_student_mistake) + '</p>' +
            (q.dpe_follow_up ? '<p style="color:rgba(255,255,255,0.55);font-size:13px;margin-bottom:4px"><strong>DPE follow-up:</strong> ' + spEscape(q.dpe_follow_up) + '</p>' : '') +
            (q.strong_follow_up_answer ? '<p style="color:rgba(255,255,255,0.55);font-size:13px;margin:0">' + spEscape(q.strong_follow_up_answer) + '</p>' : '') +
          '</div>' +
        '</div>';
      }).join('');
      return '<h3 style="color:#fff;font-size:15px;font-weight:800;margin:24px 0 12px">' + spEscape(label) + '</h3>' + itemsHtml;
    }).join('');

    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<button type="button" class="btn btn--ghost" data-sp-back-home style="margin-bottom:16px">← ' + spEscape(content.product.name) + '</button>' +
      '<div class="portal-header"><div class="portal-header__eyebrow">Checkride Corner</div><h1>DPE-style questions</h1><p>' + (content.checkride_corner || []).length + ' questions across four difficulty levels, with model answers, common mistakes, and DPE follow-ups.</p></div>' +
      html;
    root.querySelector('[data-sp-back-home]').addEventListener('click', renderStudyPackHome);
    if (window.apexTrack) apexTrack('study_pack_checkride_corner_viewed', { profile_id: member.id, pack_id: studyPacksState.packId });
    root.querySelectorAll('[data-sp-cc-reveal]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelector('[data-sp-cc-answer="' + btn.dataset.spCcReveal + '"]').hidden = false;
        btn.hidden = true;
      });
    });
  }

  function renderStudyPackMasteryIntro() {
    var content = studyPacksState.content;
    var passed = spMasteryPassed();
    var priorAttempts = studyPacksState.attempts.filter(function (a) { return a.attempt_type === 'mastery_check'; });
    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<button type="button" class="btn btn--ghost" data-sp-back-home style="margin-bottom:16px">← ' + spEscape(content.product.name) + '</button>' +
      '<div class="portal-header"><div class="portal-header__eyebrow">Mastery Check</div><h1>' + (passed ? 'Passed!' : 'Ready when you are') + '</h1><p>' + content.mastery_check.questions.length + ' questions, randomized order, ' + content.mastery_check.passing_percent + '% to pass. Unlimited retakes.</p></div>' +
      (priorAttempts.length ? '<div class="portal-card" style="margin-bottom:16px"><h4 style="color:#fff;font-size:14px;font-weight:700;margin-bottom:8px">Attempt History</h4>' + priorAttempts.slice(0, 5).map(function (a) { return '<p style="color:' + (a.passed ? '#4ade80' : 'rgba(255,255,255,0.5)') + ';font-size:13px;margin:0 0 4px">' + (a.passed ? '✓ Passed' : 'Not passed') + ' — ' + a.score + '/' + a.total + '</p>'; }).join('') + '</div>' : '') +
      '<button type="button" class="btn btn--primary" id="spStartMastery">' + (priorAttempts.length ? 'Retake Mastery Check' : 'Start Mastery Check') + '</button>';
    root.querySelector('[data-sp-back-home]').addEventListener('click', renderStudyPackHome);
    document.getElementById('spStartMastery').addEventListener('click', renderStudyPackMasteryQuiz);
  }

  function spShuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function renderStudyPackMasteryQuiz() {
    var content = studyPacksState.content;
    studyPacksState.masteryOrder = spShuffle(content.mastery_check.questions);
    studyPacksState.masteryAnswers = {};
    if (window.apexTrack) apexTrack('study_pack_mastery_attempted', { profile_id: member.id, pack_id: studyPacksState.packId });

    var qHtml = studyPacksState.masteryOrder.map(function (q, qi) {
      var optsHtml = q.options.map(function (opt) {
        return '<label style="display:flex;gap:10px;align-items:flex-start;padding:8px 0;cursor:pointer;color:rgba(255,255,255,0.75);font-size:13.5px">' +
          '<input type="radio" name="spmc-' + qi + '" value="' + opt.key + '" style="margin-top:3px" />' +
          '<span>' + spEscape(opt.text) + '</span>' +
        '</label>';
      }).join('');
      return '<div class="portal-card" style="margin-bottom:12px" data-sp-mc-question="' + qi + '">' +
        '<p style="color:#fff;font-size:14px;font-weight:600;margin-bottom:10px">' + (qi + 1) + '. ' + spEscape(q.question) + '</p>' +
        optsHtml +
      '</div>';
    }).join('');

    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<div class="portal-header"><div class="portal-header__eyebrow">Mastery Check</div><h1>Answer all ' + studyPacksState.masteryOrder.length + ' questions</h1></div>' +
      qHtml +
      '<p id="spMasteryError" class="portal-modal__error"></p>' +
      '<button type="button" class="btn btn--primary" id="spSubmitMastery">Submit Mastery Check</button>';

    document.getElementById('spSubmitMastery').addEventListener('click', function () {
      var answers = {};
      var unanswered = 0;
      studyPacksState.masteryOrder.forEach(function (q, qi) {
        var checked = document.querySelector('input[name="spmc-' + qi + '"]:checked');
        if (!checked) { unanswered++; return; }
        answers[q.id] = checked.value;
      });
      var errorEl = document.getElementById('spMasteryError');
      if (unanswered > 0) {
        errorEl.textContent = 'Answer all questions before submitting (' + unanswered + ' remaining).';
        errorEl.classList.add('show');
        return;
      }
      var score = 0;
      studyPacksState.masteryOrder.forEach(function (q) { if (answers[q.id] === q.correct_option) score++; });
      var total = studyPacksState.masteryOrder.length;
      this.disabled = true;
      this.textContent = 'Submitting…';
      apexSupabase.rpc('submit_study_pack_attempt', {
        p_pack_id: studyPacksState.packId,
        p_attempt_type: 'mastery_check',
        p_lesson_id: null,
        p_question_ids: studyPacksState.masteryOrder.map(function (q) { return q.id; }),
        p_answers: answers,
        p_score: score,
        p_total: total,
        p_started_at: new Date().toISOString()
      }).then(function (res) {
        if (res.error || !res.data || !res.data[0]) return;
        var passed = res.data[0].passed;
        studyPacksState.attempts.unshift({ attempt_type: 'mastery_check', score: score, total: total, passed: passed, completed_at: new Date().toISOString() });
        if (window.apexTrack && passed) apexTrack('study_pack_mastery_passed', { profile_id: member.id, pack_id: studyPacksState.packId, score: score, total: total });
        renderStudyPackMasteryResults(score, total, passed, answers);
      });
    });
  }

  function renderStudyPackMasteryResults(score, total, passed, answers) {
    var content = studyPacksState.content;
    var pct = Math.round((score / total) * 100);
    var reviewHtml = studyPacksState.masteryOrder.map(function (q, qi) {
      var yourKey = answers[q.id];
      var correct = yourKey === q.correct_option;
      var yourText = (q.options.filter(function (o) { return o.key === yourKey; })[0] || {}).text || '(no answer)';
      var correctText = (q.options.filter(function (o) { return o.key === q.correct_option; })[0] || {}).text || '';
      return '<div class="portal-card" style="margin-bottom:10px">' +
        '<div style="display:flex;justify-content:space-between;margin-bottom:6px"><span style="color:rgba(255,255,255,0.4);font-size:11.5px;font-weight:700;text-transform:uppercase">Question ' + (qi + 1) + '</span><span style="color:' + (correct ? '#4ade80' : '#f87171') + ';font-size:12px;font-weight:700">' + (correct ? '✓ Correct' : '✗ Incorrect') + '</span></div>' +
        '<p style="color:#fff;font-size:13.5px;font-weight:600;margin-bottom:6px">' + spEscape(q.question) + '</p>' +
        '<p style="color:rgba(255,255,255,0.6);font-size:13px;margin-bottom:4px">Your answer: ' + spEscape(yourText) + '</p>' +
        (correct ? '' : '<p style="color:#4ade80;font-size:13px;margin-bottom:4px">Correct answer: ' + spEscape(correctText) + '</p>') +
        '<p style="color:rgba(255,255,255,0.45);font-size:12.5px;margin:0">' + spEscape(q.explanation) + '</p>' +
      '</div>';
    }).join('');

    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<div class="portal-header"><div class="portal-header__eyebrow">Mastery Check Results</div><h1 style="color:' + (passed ? '#4ade80' : '#fff') + '">' + pct + '% — ' + (passed ? 'Passed' : 'Not Yet') + '</h1><p>' + score + ' of ' + total + ' correct (' + content.mastery_check.passing_percent + '% required).</p></div>' +
      (passed
        ? '<div class="portal-card" style="margin-bottom:20px;border-color:rgba(74,222,128,0.35);background:rgba(74,222,128,0.06)"><h3 style="color:#4ade80;font-size:16px;font-weight:800;margin-bottom:6px">Certificate of Completion</h3><p style="color:rgba(255,255,255,0.6);font-size:13.5px;margin-bottom:4px">' + spEscape(member.name) + ' — ' + spEscape(content.product.name) + '</p><p style="color:rgba(255,255,255,0.4);font-size:12.5px;margin:0">Completed ' + new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }) + '</p></div>'
        : '<button type="button" class="btn btn--primary" id="spRetakeMastery" style="margin-bottom:20px">Retake Mastery Check</button>') +
      '<h3 style="color:#fff;font-size:15px;font-weight:800;margin-bottom:12px">Question by Question</h3>' +
      reviewHtml +
      '<button type="button" class="btn btn--ghost" data-sp-back-home style="margin-top:16px">← ' + spEscape(content.product.name) + '</button>';

    root.querySelector('[data-sp-back-home]').addEventListener('click', renderStudyPackHome);
    var retakeBtn = document.getElementById('spRetakeMastery');
    if (retakeBtn) retakeBtn.addEventListener('click', renderStudyPackMasteryQuiz);
  }

  function renderStudyPackQuickReference() {
    var content = studyPacksState.content;
    var qr = content.quick_reference || { sections: [] };
    var html = (qr.sections || []).map(function (sec) {
      var tablesHtml = (sec.tables || []).map(function (t) {
        if (!t.rows || !t.rows.length) return '';
        var headerRow = t.rows[0];
        var bodyRows = t.rows.slice(1);
        return '<div style="overflow-x:auto;margin-bottom:16px"><table style="width:100%;border-collapse:collapse;font-size:12.5px">' +
          '<thead><tr>' + headerRow.map(function (h) { return '<th style="text-align:left;padding:8px;border-bottom:2px solid rgba(255,255,255,0.15);color:#F4B400;white-space:nowrap">' + spEscape(h) + '</th>'; }).join('') + '</tr></thead>' +
          '<tbody>' + bodyRows.map(function (row) { return '<tr>' + row.map(function (cell) { return '<td style="padding:8px;border-bottom:1px solid rgba(255,255,255,0.06);color:rgba(255,255,255,0.7)">' + spEscape(cell) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table></div>';
      }).join('');
      return '<div class="portal-card" style="margin-bottom:16px"><h3 style="color:#fff;font-size:15px;font-weight:800;margin-bottom:12px">' + spEscape(sec.title) + '</h3>' + tablesHtml + spParagraphs(sec.paragraphs) + '</div>';
    }).join('');

    var root = document.getElementById('studyPacksRoot');
    root.innerHTML =
      '<button type="button" class="btn btn--ghost" data-sp-back-home style="margin-bottom:16px">← ' + spEscape(content.product.name) + '</button>' +
      '<div class="portal-header"><div class="portal-header__eyebrow">Quick Reference</div><h1>Always available</h1></div>' +
      html;
    root.querySelector('[data-sp-back-home]').addEventListener('click', renderStudyPackHome);
    if (window.apexTrack) apexTrack('study_pack_resource_downloaded', { profile_id: member.id, pack_id: studyPacksState.packId, resource: 'quick_reference' });
  }

  /* ══════════════════════════════════════════════════════════════
     CHECKRIDE BINDER BUILDER -- bundled into the Checkride Prep
     unlock (no separate entitlement, no new checkout flow). One
     gated nav item ('checkride-binder', added to GATED_SECTIONS
     above) mounting into #checkrideBinderRoot; the 20 workbook
     sections + dashboard render as JS view-swaps inside that one
     div, the same pattern loadStudyPacksCatalog()/renderStudyPack*()
     above already use -- never routed through showSection() except
     at this single outer entry point.

     Content (section labels/checklist prompts/tips/source citations,
     transcribed from the source workbook PDF) is real paid IP, so it
     is fetched from get-checkride-binder-content -- server-side
     checkride_prep_unlocked enforcement, same trust model as
     loadPremiumContent()/get-premium-content above -- never stored
     client-side or hardcoded here. Student responses
     (checkride_binder_responses/checkride_binder_tracker_entries)
     are the student's own data, read/written directly via RLS
     (auth.uid() = profile_id), the same guided_notes-proven pattern
     wireModuleCompanionRich() already uses.

     Phase 1 skeleton: proves the gate -> nav -> route -> fetch path
     end-to-end with a placeholder view. Section-by-section rendering
     (checkbox/dual-state/free-text/tracker-row field types) lands in
     a later phase once all 20 sections' content is authored. ══════ */
  var checkrideBinderState = { content: null, responses: {}, trackerEntries: {} };

  function loadCheckrideBinder() {
    var root = document.getElementById('checkrideBinderRoot');
    if (!root || !member.checkridePrepUnlocked) return;
    root.innerHTML = '<p style="color:rgba(255,255,255,0.4)">Loading your Checkride Binder…</p>';
    if (window.apexTrack) apexTrack('checkride_binder_opened', { profile_id: member.id });

    Promise.all([
      apexSupabase.functions.invoke('get-checkride-binder-content', {
        headers: { Authorization: 'Bearer ' + accessToken }
      }),
      apexSupabase.from('checkride_binder_responses').select('section_id, prompt_id, response_text').eq('profile_id', member.id),
      apexSupabase.from('checkride_binder_tracker_entries').select('id, section_id, block_key, sort_order, fields').eq('profile_id', member.id).order('sort_order')
    ]).then(function (results) {
      var contentRes = results[0];
      if (contentRes.error || !contentRes.data) {
        extractInvokeError(contentRes).then(function (msg) { console.error('loadCheckrideBinder: content fetch failed', msg); });
        renderCheckrideBinderError();
        return;
      }
      checkrideBinderState.content = contentRes.data.sections || {};

      checkrideBinderState.responses = {};
      ((results[1] && results[1].data) || []).forEach(function (r) {
        if (!checkrideBinderState.responses[r.section_id]) checkrideBinderState.responses[r.section_id] = {};
        checkrideBinderState.responses[r.section_id][r.prompt_id] = r.response_text;
      });

      checkrideBinderState.trackerEntries = {};
      ((results[2] && results[2].data) || []).forEach(function (row) {
        if (!checkrideBinderState.trackerEntries[row.section_id]) checkrideBinderState.trackerEntries[row.section_id] = [];
        checkrideBinderState.trackerEntries[row.section_id].push(row);
      });

      renderCheckrideBinderHome();
    }).catch(function (err) {
      console.error('loadCheckrideBinder failed', err);
      renderCheckrideBinderError();
    });
  }

  function renderCheckrideBinderError() {
    var root = document.getElementById('checkrideBinderRoot');
    if (!root) return;
    root.innerHTML = '<div class="portal-header"><div class="portal-header__eyebrow">Checkride Binder Builder</div><h1>Could not load your binder</h1><p>Please refresh the page. If this keeps happening, contact info@apexaviationtx.com.</p></div>';
  }

  // ── Section grouping (mirrors the workbook's own 5-Part + front-matter
  //    structure) -- the 20 real master-checklist sections plus 5 utility
  //    pages (Open Items Log, 7-Day Countdown, and the three per-Part
  //    closeout audits) that exist to support the 20, not as their own
  //    counted item. ──────────────────────────────────────────────── */
  var CHECKRIDE_BINDER_PART_GROUPS = [
    { label: 'Getting Started', sections: ['start-here', 'binder-setup'] },
    { label: 'Part I — The Applicant', sections: ['applicant-documents', 'iacra-application', 'knowledge-test-report', 'endorsements-experience'] },
    { label: 'Part II — The Aircraft', sections: ['aircraft-documents', 'maintenance-airworthiness', 'know-your-aircraft'] },
    { label: 'Part III — The Flight', sections: ['cross-country-planning', 'weather-decision-making', 'wb-performance', 'personal-minimums-adm'] },
    { label: 'Part IV — The Oral', sections: ['dpe-show-me-drill', 'oral-answer-framework'] },
    { label: 'Part V — Final Readiness', sections: ['cfi-final-review', 'night-before-checklist', 'checkride-morning', 'master-quick-reference', 'notes-reference'] }
  ];
  var CHECKRIDE_BINDER_UTILITY_SECTIONS = [
    { id: 'open-items-log', label: 'Open Items Log' },
    { id: 'countdown-7day', label: '7-Day Completion Plan' },
    { id: 'part1-closeout', label: 'Part I Closeout' },
    { id: 'part2-closeout', label: 'Part II Closeout' },
    { id: 'part3-closeout', label: 'Part III Closeout' }
  ];
  var checkrideBinderView = { sectionId: null };

  /* ── Progress computation -- the digital dashboard COMPUTES "sections
     complete" from real per-item state instead of asking the student to
     hand-count, matching the source workbook's own "check it only when
     it's actually ready" rule. Only checklist/dual_checklist/choice
     fields count toward completion (a real yes/no or selected state);
     free-text fields and tracker rows are supplementary detail, not
     required for a section to read "complete." ─────────────────────── */
  function cbCountableFields(block) {
    if (block.type === 'checklist') return block.items.map(function (i) { return i.id; });
    if (block.type === 'choice') return [block.id];
    if (block.type === 'dual_checklist') {
      var subLabels = block.subLabels || [];
      if (block.singleState || subLabels.length <= 1) return block.items.map(function (i) { return i.id; });
      var out = [];
      block.items.forEach(function (item) { subLabels.forEach(function (_, idx) { out.push(item.id + '::' + idx); }); });
      return out;
    }
    return [];
  }

  function cbComputeSectionProgress(sectionId) {
    var content = checkrideBinderState.content[sectionId];
    if (!content) return { total: 0, done: 0 };
    var responses = checkrideBinderState.responses[sectionId] || {};
    var total = 0, done = 0;
    (content.blocks || []).forEach(function (block) {
      cbCountableFields(block).forEach(function (promptId) {
        total++;
        if (responses[promptId]) done++;
      });
    });
    return { total: total, done: done };
  }

  function cbOpenItemsCount() {
    var rows = checkrideBinderState.trackerEntries['open-items-log'] || [];
    return rows.filter(function (r) { return !(r.fields && r.fields.resolved); }).length;
  }

  /* ── Persistence helpers -- responses use the guided_notes-proven
     per-field-row upsert pattern; tracker rows are their own table since
     they're student-added/removed, not a fixed set of prompts. ─────── */
  function cbSaveResponse(sectionId, promptId, value) {
    if (!checkrideBinderState.responses[sectionId]) checkrideBinderState.responses[sectionId] = {};
    checkrideBinderState.responses[sectionId][promptId] = value;
    apexSupabase.from('checkride_binder_responses').upsert({
      profile_id: member.id, section_id: sectionId, prompt_id: promptId, response_text: value, updated_at: new Date().toISOString()
    }, { onConflict: 'profile_id,section_id,prompt_id' }).then(function (res) {
      if (res && res.error) console.error('checkride binder: save response failed', res.error);
    });
  }

  function cbAddTrackerRow(sectionId, blockKey, fields) {
    var sortOrder = (checkrideBinderState.trackerEntries[sectionId] || []).length;
    return apexSupabase.from('checkride_binder_tracker_entries').insert({
      profile_id: member.id, section_id: sectionId, block_key: blockKey, sort_order: sortOrder, fields: fields || {}
    }).select('id, section_id, block_key, sort_order, fields').single().then(function (res) {
      if (res.error) { console.error('checkride binder: add tracker row failed', res.error); return null; }
      if (!checkrideBinderState.trackerEntries[sectionId]) checkrideBinderState.trackerEntries[sectionId] = [];
      checkrideBinderState.trackerEntries[sectionId].push(res.data);
      return res.data;
    });
  }

  function cbUpdateTrackerRow(sectionId, rowId, fields) {
    apexSupabase.from('checkride_binder_tracker_entries').update({ fields: fields, updated_at: new Date().toISOString() }).eq('id', rowId).then(function (res) {
      if (res && res.error) console.error('checkride binder: update tracker row failed', res.error);
    });
  }

  function cbDeleteTrackerRow(sectionId, rowId) {
    apexSupabase.from('checkride_binder_tracker_entries').delete().eq('id', rowId).then(function (res) {
      if (res && res.error) { console.error('checkride binder: delete tracker row failed', res.error); return; }
      checkrideBinderState.trackerEntries[sectionId] = (checkrideBinderState.trackerEntries[sectionId] || []).filter(function (r) { return r.id !== rowId; });
      renderCheckrideBinderSection(sectionId);
    });
  }

  function cbEsc(s) { return escapeHtmlSafe(s == null ? '' : String(s)); }

  /* ── Block renderers -- one function per content block type. Each
     returns an HTML string; wiring (event listeners) happens once, after
     the whole section's HTML is in the DOM, via cbWireSection(). ────── */
  function cbRenderNote(block) {
    return '<div class="portal-card" style="margin-bottom:14px">' +
      (block.title ? '<div style="color:#F4B400;font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:8px">' + cbEsc(block.title) + '</div>' : '') +
      '<p style="color:rgba(255,255,255,0.65);font-size:14px;line-height:1.7;margin:0">' + cbEsc(block.text) + '</p>' +
    '</div>';
  }

  function cbRenderChecklist(block, sectionId, responses) {
    var rows = block.items.map(function (item) {
      var checked = responses[item.id] === 'checked';
      return '<label style="display:flex;align-items:flex-start;gap:10px;padding:8px 0;cursor:pointer">' +
        '<input type="checkbox" data-cb-checkbox data-prompt-id="' + cbEsc(item.id) + '"' + (checked ? ' checked' : '') + ' style="margin-top:3px">' +
        '<span style="color:rgba(255,255,255,0.8);font-size:14px;line-height:1.5">' + cbEsc(item.label) + '</span>' +
      '</label>';
    }).join('');
    return '<div class="portal-card" style="margin-bottom:14px">' +
      (block.title ? '<h3 style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:6px">' + cbEsc(block.title) + '</h3>' : '') +
      rows +
    '</div>';
  }

  function cbRenderDualChecklist(block, sectionId, responses) {
    var subLabels = block.subLabels || [];
    var singleCheckbox = block.singleState && subLabels.length <= 1;
    var radioSelect = block.singleState && subLabels.length >= 2;

    var rows = block.items.map(function (item) {
      if (singleCheckbox) {
        var checked = responses[item.id] === 'checked';
        var checkLabel = subLabels[0] || null;
        return '<label style="display:flex;align-items:flex-start;gap:10px;padding:8px 0;cursor:pointer">' +
          '<input type="checkbox" data-cb-checkbox data-prompt-id="' + cbEsc(item.id) + '"' + (checked ? ' checked' : '') + ' style="margin-top:3px">' +
          '<span style="color:rgba(255,255,255,0.8);font-size:14px;line-height:1.5">' + cbEsc(item.label) + (checkLabel ? ' <span style="color:rgba(255,255,255,0.4)">(' + cbEsc(checkLabel) + ')</span>' : '') + '</span>' +
        '</label>';
      }
      if (radioSelect) {
        var current = responses[item.id] || '';
        var btns = subLabels.map(function (sub) {
          var active = current === sub;
          return '<button type="button" class="btn ' + (active ? 'btn--primary' : 'btn--ghost') + '" data-cb-radio data-prompt-id="' + cbEsc(item.id) + '" data-value="' + cbEsc(sub) + '" style="padding:6px 14px;font-size:12.5px">' + cbEsc(sub) + '</button>';
        }).join('');
        return '<div style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06)">' +
          '<div style="color:rgba(255,255,255,0.8);font-size:14px;line-height:1.5;margin-bottom:8px">' + cbEsc(item.label) + '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' + btns + '</div>' +
        '</div>';
      }
      // independent multi-checkbox per subLabel
      var boxes = subLabels.map(function (sub, idx) {
        var promptId = item.id + '::' + idx;
        var checked = responses[promptId] === 'checked';
        return '<label style="display:flex;align-items:center;gap:6px;cursor:pointer">' +
          '<input type="checkbox" data-cb-checkbox data-prompt-id="' + cbEsc(promptId) + '"' + (checked ? ' checked' : '') + '>' +
          '<span style="color:rgba(255,255,255,0.55);font-size:12.5px">' + cbEsc(sub) + '</span>' +
        '</label>';
      }).join('');
      return '<div style="padding:10px 0;border-bottom:1px solid rgba(255,255,255,0.06)">' +
        '<div style="color:rgba(255,255,255,0.8);font-size:14px;line-height:1.5;margin-bottom:8px">' + cbEsc(item.label) + '</div>' +
        '<div style="display:flex;gap:16px;flex-wrap:wrap">' + boxes + '</div>' +
      '</div>';
    }).join('');

    return '<div class="portal-card" style="margin-bottom:14px">' +
      (block.title ? '<h3 style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:6px">' + cbEsc(block.title) + '</h3>' : '') +
      rows +
    '</div>';
  }

  function cbRenderChoice(block, sectionId, responses) {
    var current = responses[block.id] || '';
    var btns = block.options.map(function (opt) {
      var active = current === opt;
      return '<button type="button" class="btn ' + (active ? 'btn--primary' : 'btn--ghost') + '" data-cb-radio data-prompt-id="' + cbEsc(block.id) + '" data-value="' + cbEsc(opt) + '" style="padding:8px 16px;font-size:13px">' + cbEsc(opt) + '</button>';
    }).join('');
    return '<div class="portal-card" style="margin-bottom:14px">' +
      (block.title ? '<h3 style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:6px">' + cbEsc(block.title) + '</h3>' : '') +
      (block.text ? '<p style="color:rgba(255,255,255,0.6);font-size:13.5px;margin-bottom:10px">' + cbEsc(block.text) + '</p>' : '') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' + btns + '</div>' +
    '</div>';
  }

  function cbRenderFields(block, sectionId, responses) {
    var rows = block.items.map(function (item) {
      var val = responses[item.id] || '';
      var input = item.multiline
        ? '<textarea data-cb-field data-prompt-id="' + cbEsc(item.id) + '" rows="3" style="width:100%;padding:10px 12px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:13.5px;color:#fff;background:rgba(11,31,58,0.6);outline:none;resize:vertical">' + cbEsc(val) + '</textarea>'
        : '<input type="text" data-cb-field data-prompt-id="' + cbEsc(item.id) + '" value="' + cbEsc(val) + '" style="width:100%;padding:9px 12px;border:1.5px solid rgba(255,255,255,0.1);border-radius:8px;font-family:var(--font);font-size:13.5px;color:#fff;background:rgba(11,31,58,0.6);outline:none">';
      return '<div style="margin-bottom:12px">' +
        '<label style="display:block;color:rgba(255,255,255,0.55);font-size:12.5px;margin-bottom:5px">' + cbEsc(item.label) + '</label>' +
        input +
      '</div>';
    }).join('');
    return '<div class="portal-card" style="margin-bottom:14px">' +
      (block.title ? '<h3 style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:10px">' + cbEsc(block.title) + '</h3>' : '') +
      rows +
    '</div>';
  }

  function cbRenderGrid(block, sectionId, responses) {
    var header = '<tr><th style="text-align:left;padding:8px;border-bottom:2px solid rgba(255,255,255,0.15);color:#F4B400;font-size:11.5px;white-space:nowrap"></th>' +
      block.columns.map(function (c) { return '<th style="text-align:left;padding:8px;border-bottom:2px solid rgba(255,255,255,0.15);color:#F4B400;font-size:11.5px;white-space:nowrap">' + cbEsc(c.label) + '</th>'; }).join('') + '</tr>';
    var rows = block.rows.map(function (row) {
      var cells = block.columns.map(function (col) {
        var promptId = row.id + '::' + col.id;
        var val = responses[promptId] || '';
        return '<td style="padding:6px;border-bottom:1px solid rgba(255,255,255,0.06)"><input type="text" data-cb-field data-prompt-id="' + cbEsc(promptId) + '" value="' + cbEsc(val) + '" style="width:100%;min-width:90px;padding:7px 9px;border:1px solid rgba(255,255,255,0.1);border-radius:6px;font-size:12.5px;color:#fff;background:rgba(11,31,58,0.6);outline:none"></td>';
      }).join('');
      return '<tr><td style="padding:8px;border-bottom:1px solid rgba(255,255,255,0.06);color:rgba(255,255,255,0.7);font-size:12.5px;white-space:nowrap">' + cbEsc(row.label) + '</td>' + cells + '</tr>';
    }).join('');
    return '<div class="portal-card" style="margin-bottom:14px">' +
      (block.title ? '<h3 style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:10px">' + cbEsc(block.title) + '</h3>' : '') +
      '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse">' + header + rows + '</table></div>' +
    '</div>';
  }

  // Tracker Block Isolation Fix (v154) -- several sections have more than
  // one tracker block (endorsements-experience has 5), and rows are only
  // ever fetched/stored keyed by (profile_id, section_id) -- block_key is
  // what distinguishes rows belonging to THIS tracker from every other
  // tracker in the same section. A row written before block_key existed
  // has it NULL; those are only ever shown under the section's first
  // tracker block (matching where they'd have appeared before this fix),
  // never duplicated into every tracker the way the original bug did.
  function cbIsFirstTrackerBlockInSection(sectionId, blockIndex) {
    var content = checkrideBinderState.content[sectionId];
    var blocks = (content && content.blocks) || [];
    for (var i = 0; i < blockIndex; i++) {
      if (blocks[i] && blocks[i].type === 'tracker') return false;
    }
    return true;
  }

  function cbRenderTracker(block, sectionId, blockIndex) {
    var blockKey = block.id || null;
    var showLegacyNullRows = cbIsFirstTrackerBlockInSection(sectionId, blockIndex);
    var rows = (checkrideBinderState.trackerEntries[sectionId] || []).filter(function (row) {
      if (blockKey && row.block_key === blockKey) return true;
      return !row.block_key && showLegacyNullRows;
    });
    var cells = rows.map(function (row) {
      var colCells = block.columns.map(function (col) {
        var val = (row.fields && row.fields[col.id]) || '';
        if (col.type === 'checkbox') {
          return '<td style="padding:6px;border-bottom:1px solid rgba(255,255,255,0.06);text-align:center"><input type="checkbox" data-cb-tracker-field data-row-id="' + row.id + '" data-col-id="' + cbEsc(col.id) + '"' + (val ? ' checked' : '') + '></td>';
        }
        if (col.type === 'select') {
          var opts = (col.options || []).map(function (o) { return '<option value="' + cbEsc(o) + '"' + (val === o ? ' selected' : '') + '>' + cbEsc(o) + '</option>'; }).join('');
          return '<td style="padding:6px;border-bottom:1px solid rgba(255,255,255,0.06)"><select data-cb-tracker-field data-row-id="' + row.id + '" data-col-id="' + cbEsc(col.id) + '" style="width:100%;padding:6px 8px;border-radius:6px;font-size:12px;color:#fff;background:rgba(11,31,58,0.6);border:1px solid rgba(255,255,255,0.1)"><option value=""></option>' + opts + '</select></td>';
        }
        return '<td style="padding:6px;border-bottom:1px solid rgba(255,255,255,0.06)"><input type="text" data-cb-tracker-field data-row-id="' + row.id + '" data-col-id="' + cbEsc(col.id) + '" value="' + cbEsc(val) + '" style="width:100%;min-width:80px;padding:6px 8px;border:1px solid rgba(255,255,255,0.1);border-radius:6px;font-size:12px;color:#fff;background:rgba(11,31,58,0.6);outline:none"></td>';
      }).join('');
      return '<tr>' + colCells + '<td style="padding:6px;border-bottom:1px solid rgba(255,255,255,0.06)"><button type="button" class="btn btn--ghost" data-cb-tracker-remove data-row-id="' + row.id + '" style="padding:4px 8px;font-size:11px">Remove</button></td></tr>';
    }).join('');
    var header = '<tr>' + block.columns.map(function (c) { return '<th style="text-align:left;padding:8px;border-bottom:2px solid rgba(255,255,255,0.15);color:#F4B400;font-size:11.5px;white-space:nowrap">' + cbEsc(c.label) + '</th>'; }).join('') + '<th></th></tr>';
    return '<div class="portal-card" style="margin-bottom:14px" data-cb-tracker-block data-section-id="' + cbEsc(sectionId) + '" data-block-index="' + blockIndex + '">' +
      (block.title ? '<h3 style="color:#fff;font-size:14.5px;font-weight:700;margin-bottom:10px">' + cbEsc(block.title) + '</h3>' : '') +
      '<div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse">' + header + cells + '</table></div>' +
      '<button type="button" class="btn btn--ghost" data-cb-tracker-add data-section-id="' + cbEsc(sectionId) + '" data-block-key="' + cbEsc(blockKey || '') + '" style="margin-top:10px;padding:8px 16px;font-size:13px">+ Add ' + cbEsc(block.entryLabel || 'row') + '</button>' +
    '</div>';
  }

  function cbRenderBlock(block, sectionId, responses, blockIndex) {
    if (block.type === 'note') return cbRenderNote(block);
    if (block.type === 'checklist') return cbRenderChecklist(block, sectionId, responses);
    if (block.type === 'dual_checklist') return cbRenderDualChecklist(block, sectionId, responses);
    if (block.type === 'choice') return cbRenderChoice(block, sectionId, responses);
    if (block.type === 'fields') return cbRenderFields(block, sectionId, responses);
    if (block.type === 'grid') return cbRenderGrid(block, sectionId, responses);
    if (block.type === 'tracker') return cbRenderTracker(block, sectionId, blockIndex);
    return '';
  }

  // Fixed-row tracker blocks (e.g. W&B's 8 loading-input rows) ship a
  // seedRows array of pre-labeled starting rows -- pre-created once, the
  // first time a member opens a section that has any, so the table never
  // looks confusingly empty (matching the paper form's pre-printed
  // labels) while still leaving the real add/remove mechanism in place
  // for anything genuinely open-ended (an extra endorsement, an extra
  // open item).
  function cbSeedTrackerRowsIfNeeded(sectionId) {
    var content = checkrideBinderState.content[sectionId];
    if (!content) return Promise.resolve();
    var seedOps = [];
    (content.blocks || []).forEach(function (block) {
      if (block.type !== 'tracker' || !block.seedRows || !block.seedRows.length) return;
      var blockKey = block.id || null;
      // Tracker Block Isolation Fix (v154) -- this used to check whether
      // the whole SECTION had any tracker rows at all before seeding,
      // so a section with a second, unrelated tracker block that already
      // had rows (e.g. a manually-added "Calculation Workspace" entry)
      // would silently skip ever seeding "Loading Inputs" for that
      // member. Scoped to this block's own rows instead.
      var existing = (checkrideBinderState.trackerEntries[sectionId] || []).filter(function (r) {
        return blockKey ? r.block_key === blockKey : !r.block_key;
      });
      if (existing.length) return;
      block.seedRows.forEach(function (seed) {
        var fields = {};
        var firstColId = block.columns[0] && block.columns[0].id;
        var seedValue = seed.item || seed.scenario || '';
        if (firstColId && seedValue) fields[firstColId] = seedValue;
        seedOps.push(cbAddTrackerRow(sectionId, blockKey, fields));
      });
    });
    return Promise.all(seedOps);
  }

  function renderCheckrideBinderSection(sectionId) {
    checkrideBinderView.sectionId = sectionId;
    var root = document.getElementById('checkrideBinderRoot');
    var content = checkrideBinderState.content[sectionId];
    if (!root || !content) { renderCheckrideBinderHome(); return; }

    cbSeedTrackerRowsIfNeeded(sectionId).then(function () {
      var responses = checkrideBinderState.responses[sectionId] || {};
      var progress = cbComputeSectionProgress(sectionId);
      var blocksHtml = (content.blocks || []).map(function (block, idx) { return cbRenderBlock(block, sectionId, responses, idx); }).join('');

      root.innerHTML =
        '<button type="button" class="btn btn--ghost" data-cb-back style="margin-bottom:16px">← Checkride Binder</button>' +
        '<div class="portal-header">' +
          '<div class="portal-header__eyebrow">' + (content.pages ? 'Pages ' + cbEsc(content.pages) : 'Checkride Binder Builder') + '</div>' +
          '<h1>' + cbEsc(content.title) + '</h1>' +
          (content.intro ? '<p>' + cbEsc(content.intro) + '</p>' : '') +
          (progress.total > 0 ? '<p data-cb-progress style="color:rgba(255,255,255,0.4);font-size:12.5px">' + progress.done + ' of ' + progress.total + ' items checked</p>' : '') +
        '</div>' +
        blocksHtml +
        (content.sourceCheck ? '<div class="portal-card" style="background:rgba(244,180,0,0.06);border-color:rgba(244,180,0,0.2)"><p style="color:rgba(244,180,0,0.85);font-size:12px;margin:0"><strong>Source check:</strong> ' + cbEsc(content.sourceCheck) + '</p></div>' : '');

      cbWireSection(root, sectionId);
      if (window.apexTrack) apexTrack('checkride_binder_section_viewed', { profile_id: member.id, section_id: sectionId });
    });
  }

  function cbWireSection(root, sectionId) {
    root.querySelector('[data-cb-back]').addEventListener('click', renderCheckrideBinderHome);

    root.querySelectorAll('[data-cb-checkbox]').forEach(function (el) {
      el.addEventListener('change', function () {
        cbSaveResponse(sectionId, el.dataset.promptId, el.checked ? 'checked' : '');
        cbRefreshSectionProgressBadge(sectionId);
      });
    });

    root.querySelectorAll('[data-cb-radio]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        cbSaveResponse(sectionId, btn.dataset.promptId, btn.dataset.value);
        renderCheckrideBinderSection(sectionId);
      });
    });

    root.querySelectorAll('[data-cb-field]').forEach(function (el) {
      el.addEventListener('blur', function () { cbSaveResponse(sectionId, el.dataset.promptId, el.value); });
    });

    root.querySelectorAll('[data-cb-tracker-field]').forEach(function (el) {
      var handler = function () {
        var rowId = el.dataset.rowId;
        var row = (checkrideBinderState.trackerEntries[sectionId] || []).filter(function (r) { return r.id === rowId; })[0];
        if (!row) return;
        row.fields = row.fields || {};
        row.fields[el.dataset.colId] = el.type === 'checkbox' ? el.checked : el.value;
        cbUpdateTrackerRow(sectionId, rowId, row.fields);
      };
      el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'blur', handler);
    });

    root.querySelectorAll('[data-cb-tracker-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () { cbDeleteTrackerRow(sectionId, btn.dataset.rowId); });
    });

    root.querySelectorAll('[data-cb-tracker-add]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        cbAddTrackerRow(sectionId, btn.dataset.blockKey || null, {}).then(function () { renderCheckrideBinderSection(sectionId); });
      });
    });
  }

  // Cheap in-place progress update after a checkbox toggle -- avoids a
  // full section re-render (and the resulting scroll/focus jump) for the
  // single most frequent interaction on this page.
  function cbRefreshSectionProgressBadge(sectionId) {
    var root = document.getElementById('checkrideBinderRoot');
    var badge = root && root.querySelector('.portal-header p[data-cb-progress]');
    var progress = cbComputeSectionProgress(sectionId);
    if (badge) badge.textContent = progress.done + ' of ' + progress.total + ' items checked';
  }

  function renderCheckrideBinderHome() {
    checkrideBinderView.sectionId = null;
    var root = document.getElementById('checkrideBinderRoot');
    if (!root) return;

    var allSectionIds = CHECKRIDE_BINDER_PART_GROUPS.reduce(function (acc, g) { return acc.concat(g.sections); }, []);
    var completeCount = allSectionIds.filter(function (id) {
      var p = cbComputeSectionProgress(id);
      return p.total > 0 && p.done === p.total;
    }).length;
    var openItems = cbOpenItemsCount();

    var groupsHtml = CHECKRIDE_BINDER_PART_GROUPS.map(function (group) {
      var rows = group.sections.map(function (id) {
        var content = checkrideBinderState.content[id];
        if (!content) return '';
        var p = cbComputeSectionProgress(id);
        var pct = p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
        var statusLabel = p.total === 0 ? '' : (p.done === p.total ? 'Complete' : (p.done > 0 ? pct + '%' : 'Not started'));
        return '<button type="button" class="portal-card portal-quicklink" data-cb-open-section="' + cbEsc(id) + '" style="width:100%;text-align:left;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center">' +
          '<span style="color:#fff;font-size:14px;font-weight:600">' + cbEsc(content.title) + '</span>' +
          '<span style="color:' + (p.done === p.total && p.total > 0 ? '#F4B400' : 'rgba(255,255,255,0.4)') + ';font-size:12.5px;font-weight:700">' + statusLabel + '</span>' +
        '</button>';
      }).join('');
      return '<div style="margin-bottom:22px"><div class="portal-header__eyebrow" style="margin-bottom:10px">' + cbEsc(group.label) + '</div>' + rows + '</div>';
    }).join('');

    var utilityHtml = CHECKRIDE_BINDER_UTILITY_SECTIONS.filter(function (u) { return checkrideBinderState.content[u.id]; }).map(function (u) {
      return '<button type="button" class="btn btn--ghost" data-cb-open-section="' + cbEsc(u.id) + '" style="margin:0 8px 8px 0;padding:8px 14px;font-size:12.5px">' + cbEsc(u.label) + '</button>';
    }).join('');

    root.innerHTML =
      '<div class="portal-header">' +
        '<div class="portal-header__eyebrow">Checkride Binder Builder</div>' +
        '<h1>Build it once. Show up organized.</h1>' +
        '<p>Your guided workbook for organizing documents, aircraft records, cross-country planning, and checkride-day preparation.</p>' +
      '</div>' +
      '<div class="portal-admin-metrics" style="margin-bottom:20px">' +
        '<div class="portal-card portal-stat"><div class="portal-stat__value">' + completeCount + ' / ' + allSectionIds.length + '</div><div class="portal-stat__label">Sections Complete</div></div>' +
        '<div class="portal-card portal-stat"><div class="portal-stat__value">' + openItems + '</div><div class="portal-stat__label">Open Items</div></div>' +
      '</div>' +
      groupsHtml +
      '<div style="margin-top:8px"><div class="portal-header__eyebrow" style="margin-bottom:10px">More</div>' + utilityHtml + '</div>';

    root.querySelectorAll('[data-cb-open-section]').forEach(function (btn) {
      btn.addEventListener('click', function () { renderCheckrideBinderSection(btn.dataset.cbOpenSection); });
    });

    if (completeCount === allSectionIds.length && window.apexTrack) apexTrack('checkride_binder_all_complete', { profile_id: member.id });
  }
})();
