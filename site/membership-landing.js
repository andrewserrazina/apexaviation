/* Retain the existing portal handoff and attribution event. No billing logic lives here. */
(function () {
  'use strict';
  var allowed = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var incoming = new URLSearchParams(window.location.search);
  function firstTouch(key) {
    return typeof window.apexGetFirstTouchUtm === 'function'
      ? (window.apexGetFirstTouchUtm() || {})[key.replace('utm_', '')]
      : null;
  }
  document.querySelectorAll('[data-membership-handoff]').forEach(function (link) {
    var destination = new URL(link.href);
    if (destination.origin !== 'https://apexaviationtx.com' || destination.pathname !== '/portal' || ['#membership', '#account'].indexOf(destination.hash) === -1) return;
    allowed.forEach(function (key) {
      var value = incoming.get(key);
      if (!value) value = firstTouch(key);
      if (value) destination.searchParams.set(key, value.slice(0, 250));
    });
    if (!destination.searchParams.has('first_touch_landing') && typeof window.apexGetFirstTouchLanding === 'function') {
      var landing = (window.apexGetFirstTouchLanding() || {}).landing_page;
      if (landing) destination.searchParams.set('first_touch_landing', landing.slice(0, 1000));
    }
    link.href = destination.href;
    if (link.hasAttribute('data-membership-cta')) {
      link.addEventListener('click', function () {
        if (typeof window.apexTrack === 'function') window.apexTrack('membership_cta_clicked', { location: link.dataset.ctaLabel || 'membership_page' });
      });
    }
  });
})();
