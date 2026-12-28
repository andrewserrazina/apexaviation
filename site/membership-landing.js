/* Retain the existing portal handoff and attribution event. No billing logic lives here.
   Used by every public page that links to the membership page or portal enrollment. */
(function () {
  'use strict';
  var allowed = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  var incoming = new URLSearchParams(window.location.search);
  document.querySelectorAll('[data-membership-handoff]').forEach(function (link) {
    var destination = new URL(link.href);
    var isPortal = destination.origin === 'https://apexaviationtx.com' && destination.pathname === '/portal' && destination.hash === '#account';
    var isMembershipPage = destination.pathname === '/membership' &&
      (destination.origin === 'https://apexaviationtx.com' || destination.origin === window.location.origin);
    if (!isPortal && !isMembershipPage) return;
    allowed.forEach(function (key) {
      var value = incoming.get(key);
      if (value) destination.searchParams.set(key, value.slice(0, 250));
    });
    link.href = destination.href;
    if (link.hasAttribute('data-membership-cta')) {
      link.addEventListener('click', function () {
        if (typeof window.apexTrack === 'function') window.apexTrack('membership_cta_clicked', { location: link.dataset.ctaLabel || 'membership_page' });
      });
    }
  });
})();
