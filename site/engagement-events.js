/*
 * AA-UX-002 web adapter for the shared engagement core
 * (site/engagement-core.js, generated from shared/engagement/).
 *
 * KILL SWITCH. ENGAGEMENT_MODE below is 'off' and must stay 'off' until the
 * owner approves turning instrumentation on in production. With 'off',
 * window.apexEngagement.track() returns immediately: no storage, no network.
 * Cloudflare branch previews use the production Supabase project, so this
 * default is what keeps a preview from writing rows.
 *
 * QA: append ?apx_engagement=dry_run to a portal URL. Events are validated,
 * deduped and logged to the console only (never sent) for that tab session.
 * There is deliberately no URL override to 'on'.
 *
 * First-party only: rows go to public.analytics_events through the existing
 * Supabase client. Nothing is sent to GA4, Meta or any third party, so this
 * file deliberately bypasses the apexTrack wrapper (which fans out to both).
 */
(function () {
  'use strict';

  var ENGAGEMENT_MODE = 'off';

  var core = window.ApexEngagementCore;
  if (!core || !core.DICTIONARY) {
    window.apexEngagement = { track: function () { return Promise.resolve('skipped:unavailable'); }, mode: 'off' };
    return;
  }

  function readOverride() {
    try {
      var param = new URLSearchParams(window.location.search).get('apx_engagement');
      if (param === 'dry_run') sessionStorage.setItem('apx_engagement', 'dry_run');
      if (param === 'off') sessionStorage.removeItem('apx_engagement');
      return sessionStorage.getItem('apx_engagement') === 'dry_run' ? 'dry_run' : null;
    } catch (e) {
      return null;
    }
  }

  var override = readOverride();
  function currentMode() {
    if (ENGAGEMENT_MODE === 'off') return override || 'off';
    return ENGAGEMENT_MODE;
  }

  function webStorage(store) {
    return {
      get: function (key) { try { return store.getItem(key); } catch (e) { return null; } },
      set: function (key, value) { try { store.setItem(key, value); } catch (e) { /* quota or privacy mode */ } }
    };
  }

  var newId = window.crypto && typeof window.crypto.randomUUID === 'function'
    ? function () { return window.crypto.randomUUID(); }
    : undefined;

  var tracker = core.createTracker({
    dictionary: core.DICTIONARY,
    platform: 'web',
    getMode: currentMode,
    getProfileId: function () {
      if (!window.apexSupabase) return null;
      return window.apexSupabase.auth.getSession().then(function (res) {
        var session = res && res.data && res.data.session;
        return session && session.user ? session.user.id : null;
      });
    },
    insert: function (row) {
      return window.apexSupabase.from('analytics_events').insert(row).then(function (res) {
        if (res && res.error) throw res.error;
      });
    },
    // "Session" dedupe is per page load (the portal is one page).
    // Persistent dedupe (completion by attempt/drill id) uses localStorage.
    storage: webStorage(window.localStorage),
    newId: newId,
    log: function (message, data) { if (currentMode() === 'dry_run' && window.console) console.info(message, data); },
    queueEnabled: false
  });

  window.apexEngagement = {
    mode: currentMode(),
    // Fire-and-forget: callers never await this, and it never throws.
    track: function (name, props) {
      try { return tracker.track(name, props); } catch (e) { return Promise.resolve('skipped:error'); }
    }
  };
})();
