/* AA-UX-004 (#411): Phase 1 learning-UX quick wins, behind the
   ux_quick_wins_v1 flag.

   The flag ships OFF. With it off, nothing in this file changes the page:
   portal-stable.js and the Systems Lab hub only call into here after
   isEnabled() returns true. Turning it on in production is an owner
   decision (docs/ux/AA-UX-004_QUICK_WINS.md).

   Owner QA preview, one browser tab only: open any portal or Systems Lab
   page with ?ux_quick_wins_v1=1 on a preview host (a Cloudflare Pages
   preview deployment *.apexadvantage.pages.dev, or localhost). The choice
   is kept in sessionStorage for that tab, so navigating between the
   portal and the lab keeps it; ?ux_quick_wins_v1=0 or closing the tab
   clears it. On every other host, production included, the parameter and
   any stored choice are ignored (owner decision 1, PR #412): only
   SHIPPED_DEFAULT decides there. The host check is not authorization and
   grants nothing; the preview changes presentation only, and
   entitlements, prices, checkout and readiness scoring are never read or
   written here.

   Everything else here is pure (no network, no globals beyond the DOM it
   is handed) so it can be unit-tested in jsdom. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ApexUxQuickWins = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var FLAG = 'ux_quick_wins_v1';
  // The shipped value. Changing this to true is the production switch.
  var SHIPPED_DEFAULT = false;
  var STORAGE_KEY = 'apx_' + FLAG;

  // Hosts where the ?ux_quick_wins_v1 override is honoured: local
  // development and Cloudflare Pages preview deployments (branch aliases
  // and per-commit URLs). The production alias apexadvantage.pages.dev
  // itself and the public domain are deliberately not on the list.
  var PREVIEW_HOST_SUFFIX = '.apexadvantage.pages.dev';
  function isPreviewHost(hostname) {
    var h = String(hostname || '').toLowerCase();
    if (h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1') return true;
    if (h.length > 10 && h.slice(-10) === '.localhost') return true;
    return h.length > PREVIEW_HOST_SUFFIX.length && h.slice(-PREVIEW_HOST_SUFFIX.length) === PREVIEW_HOST_SUFFIX;
  }

  // search: a location.search string. storage: sessionStorage-like or null.
  // hostname: location.hostname; the override only applies on preview hosts.
  function resolveFlag(search, storage, shippedDefault, hostname) {
    var base = typeof shippedDefault === 'boolean' ? shippedDefault : SHIPPED_DEFAULT;
    if (!isPreviewHost(hostname)) return base;
    var param = null;
    try { param = new URLSearchParams(search || '').get(FLAG); } catch (e) { param = null; }
    try {
      if (param === '1' && storage) storage.setItem(STORAGE_KEY, '1');
      if (param === '0' && storage) storage.removeItem(STORAGE_KEY);
    } catch (e) { /* storage blocked: the URL still decides for this load */ }
    if (param === '1') return true;
    if (param === '0') return base;
    try { if (storage && storage.getItem(STORAGE_KEY) === '1') return true; } catch (e) { /* ignore */ }
    return base;
  }

  var cached = null;
  function isEnabled() {
    if (cached !== null) return cached;
    var storage = null;
    try { storage = window.sessionStorage; } catch (e) { storage = null; }
    var loc = typeof location !== 'undefined' ? location : { search: '', hostname: '' };
    cached = resolveFlag(loc.search, storage, SHIPPED_DEFAULT, loc.hostname);
    return cached;
  }

  /* ── F5: a free member's Training Plan ─────────────────────────────
     Only activities a free account can start without paying. The upgrade
     is returned separately (upgrade) so the page can show it as one
     labelled card, never as a task. Input fields are plain facts the
     portal already has:
       qotd      { done }            or null when no question loaded
       challenge { day, title, started } or null when finished
       lab       { title, href, done }   or null when no listed lab
       earlyStage  boolean (self-reported training stage) */
  function freeTrainingPlan(input) {
    var i = input || {};
    var tasks = [];
    if (i.qotd) tasks.push({ id: 'qotd', label: "Answer today's oral exam question", done: !!i.qotd.done });
    if (i.challenge) {
      tasks.push({
        id: 'challenge',
        label: (i.challenge.started ? 'Continue' : 'Start') + ' the free 7-Day Checkride Challenge: Day ' + i.challenge.day + ', ' + i.challenge.title,
        done: false
      });
    }
    if (i.lab) tasks.push({ id: 'lab', label: 'Explore the Systems Lab: ' + i.lab.title, done: !!i.lab.done, href: i.lab.href });
    tasks.push({ id: 'free-resources', label: 'Browse the free study resources', done: false });
    return {
      tasks: tasks,
      whyText: i.earlyStage
        ? "You're early in training. Everything in this plan is free with your account."
        : 'Everything in this plan is free with your account.',
      // Owner decisions 2 and 3 (PR #412): one optional software upgrade,
      // named for what it unlocks, and nothing else in the card. The detail
      // lists only sections the checkride_prep_unlocked entitlement opens
      // (GATED_SECTIONS in portal-stable.js); Study Packs and Private
      // Instruction are sold separately and stay in their own nav items.
      upgrade: {
        eyebrow: 'Optional upgrade',
        label: 'Unlock Checkride Prep',
        detail: "You don't need it to finish today's plan: everything above is free. " +
          'Checkride Prep adds the DPE Question Bank, Scenarios, AI Oral Practice and Readiness tracking.'
      }
    };
  }

  /* ── F3: one weak area, labelled by what it is based on ────────────
     ranking is rankWeakAreas()'s result, the same one the Home Weak
     Areas widget renders, so the plan's focus is always that widget's
     first row. basis 'evidence' = answers (readiness snapshot);
     'coverage' = questions marked studied. An evidence ranking with no
     weak areas means every assessed area is strong: the plan must not
     then fall back to coverage and name a "weak" area Home says is fine. */
  function planWeakArea(ranking) {
    var r = ranking || { basis: 'coverage', areas: [] };
    var a = r.areas && r.areas[0];
    if (!a) return { basis: r.basis, weakest: null };
    return {
      basis: r.basis,
      weakest: { cat: a.cat, label: a.label, pct: a.pct == null ? 0 : a.pct }
    };
  }

  function weakAreaTaskLabel(focus) {
    var w = focus.weakest;
    if (focus.basis === 'evidence') return 'Practice ' + w.label + ' (least evidence of readiness so far)';
    return 'Review ' + w.label + ' (' + Math.round(w.pct * 100) + '% of questions studied)';
  }

  function weakAreaWhyText(focus, checkrideDays) {
    var w = focus.weakest;
    var basisText = focus.basis === 'evidence'
      ? w.label + ' has the least evidence of readiness in your answers'
      : w.label + ' is your least-studied ACS area (based on questions marked studied, not answers)';
    if (checkrideDays !== null && checkrideDays !== undefined && checkrideDays >= 0 && checkrideDays <= 14) {
      return 'Your checkride is ' + checkrideDays + ' day' + (checkrideDays === 1 ? '' : 's') + ' away. ' + basisText + '.';
    }
    return basisText + '.';
  }

  function weakAreaBasisNote(basis) {
    return basis === 'evidence' ? 'Based on your answers' : 'Based on questions marked studied';
  }

  /* ── F7: approved user-facing names (owner decision 4, PR #412) ────
     Labels only. Section ids, hash URLs, ?dest= values, native routes, DB
     enums and analytics event names keep their current values. Applied
     to the sidebar and to each section's product-name heading, and only
     while the flag is on. Each entry: [section id, element selector inside
     #section-<id> or null for the nav item only, approved name]. */
  var GLOSSARY = [
    ['dpe-library', '.portal-header__eyebrow', 'DPE Question Bank'],
    ['ai-dpe-practice', 'h1', 'AI Oral Practice'],
    ['scenarios', '.portal-header__eyebrow', 'Scenarios'],
    ['progress', '.portal-header__eyebrow', 'Readiness'],
    ['study-packs', null, 'Study Packs']
  ];

  // Replaces an element's own label text, keeping icons, badges and
  // screen-reader notes (child elements) as they are.
  function setOwnText(el, text) {
    var done = false;
    Array.prototype.slice.call(el.childNodes).forEach(function (n) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) return;
      if (done) { n.nodeValue = ''; return; }
      var lead = n.nodeValue.match(/^\s*/)[0];
      var trail = n.nodeValue.match(/\s*$/)[0];
      n.nodeValue = lead + text + trail;
      done = true;
    });
    if (!done) el.appendChild(el.ownerDocument.createTextNode(text));
  }

  function applyGlossary(doc) {
    GLOSSARY.forEach(function (g) {
      var navItem = doc.querySelector('.portal-nav__item[data-section="' + g[0] + '"]');
      if (navItem) setOwnText(navItem, g[2]);
      if (!g[1]) return;
      var target = doc.querySelector('#section-' + g[0] + ' ' + g[1]);
      if (target) setOwnText(target, g[2]);
    });
  }

  /* ── F17: navigation semantics ────────────────────────────────────
     Decorative icons hidden from screen readers, the nav named, the
     current section marked, and locked items announced as locked. Safe to
     call repeatedly (after unlock state changes). */
  function enhanceNav(doc, unlocked) {
    var nav = doc.querySelector('.portal-nav');
    if (!nav) return;
    nav.setAttribute('aria-label', 'Portal sections');
    nav.querySelectorAll('.portal-nav__item svg').forEach(function (svg) {
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
    });
    nav.querySelectorAll('.portal-nav__item[data-gated="true"]').forEach(function (item) {
      var note = item.querySelector('.portal-sr-only[data-locked-note]');
      if (!unlocked && !note) {
        note = doc.createElement('span');
        note.className = 'portal-sr-only';
        note.setAttribute('data-locked-note', '');
        note.textContent = ' (locked: part of Checkride Prep)';
        item.appendChild(note);
      } else if (unlocked && note) {
        note.parentNode.removeChild(note);
      }
    });
    markCurrent(doc);
  }

  /* Form controls the QA axe scan found without an accessible name, or
     with an inline outline:none that hides keyboard focus. Names only:
     nothing visible changes until the control has keyboard focus. */
  var UNLABELLED_CONTROLS = [['checkrideDateInput', 'Expected checkride date']];
  function labelControls(doc) {
    UNLABELLED_CONTROLS.forEach(function (c) {
      var el = doc.getElementById(c[0]);
      if (!el) return;
      var labelled = el.hasAttribute('aria-label') || el.hasAttribute('aria-labelledby') ||
        (el.id && doc.querySelector('label[for="' + el.id + '"]'));
      if (!labelled) el.setAttribute('aria-label', c[1]);
      el.classList.add('portal-focus-ring');
    });
  }

  function markCurrent(doc) {
    doc.querySelectorAll('.portal-nav__item[data-section]').forEach(function (item) {
      if (item.classList.contains('active')) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
  }

  // Moves keyboard and screen-reader focus to the new section's heading
  // after an in-app navigation, so the section change is announced.
  function focusSectionHeading(doc, sectionId) {
    var section = doc.getElementById('section-' + sectionId);
    if (!section) return null;
    var heading = section.querySelector('h1') || section.querySelector('h2');
    if (!heading) return null;
    if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
    try { heading.focus({ preventScroll: true }); } catch (e) { heading.focus(); }
    return heading;
  }

  // Training Plan rows are clickable <div>s; make them reachable and
  // operable from the keyboard without changing how they look.
  function makeRowsOperable(container, selector) {
    container.querySelectorAll(selector).forEach(function (row) {
      row.setAttribute('role', 'button');
      row.setAttribute('tabindex', '0');
      if (row.getAttribute('data-kbd') === '1') return;
      row.setAttribute('data-kbd', '1');
      row.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); row.click(); }
      });
    });
  }

  /* ── F14: Systems Lab "Back to Learn" ─────────────────────────────
     #learn is a portal alias: paid members land on ACS Lessons, free
     members on Home (Learn's paid sections would open the unlock modal).
     With the flag off the portal treats #learn as unknown, which already
     falls back to Home, so the link never dead-ends. */
  var LEARN_HREF = '/portal.html#learn';
  function resolveLearnSection(unlocked) {
    return unlocked ? 'checkride-prep' : 'dashboard';
  }

  function showLabBackLink(doc) {
    var link = doc.querySelector('[data-ux-back-to-learn]');
    if (!link) return null;
    link.setAttribute('href', LEARN_HREF);
    link.hidden = false;
    return link;
  }

  return {
    FLAG: FLAG,
    SHIPPED_DEFAULT: SHIPPED_DEFAULT,
    STORAGE_KEY: STORAGE_KEY,
    LEARN_HREF: LEARN_HREF,
    isPreviewHost: isPreviewHost,
    resolveFlag: resolveFlag,
    isEnabled: isEnabled,
    freeTrainingPlan: freeTrainingPlan,
    planWeakArea: planWeakArea,
    weakAreaTaskLabel: weakAreaTaskLabel,
    weakAreaWhyText: weakAreaWhyText,
    weakAreaBasisNote: weakAreaBasisNote,
    GLOSSARY: GLOSSARY,
    applyGlossary: applyGlossary,
    enhanceNav: enhanceNav,
    markCurrent: markCurrent,
    labelControls: labelControls,
    focusSectionHeading: focusSectionHeading,
    makeRowsOperable: makeRowsOperable,
    resolveLearnSection: resolveLearnSection,
    showLabBackLink: showLabBackLink
  };
});
