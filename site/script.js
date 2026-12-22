// Nav scroll effect
const nav = document.getElementById('nav');
window.addEventListener('scroll', () => {
  nav.classList.toggle('scrolled', window.scrollY > 40);
});

// Mobile hamburger
const hamburger = document.getElementById('hamburger');
const mobileMenu = document.getElementById('mobileMenu');
hamburger.addEventListener('click', () => {
  const open = mobileMenu.classList.toggle('open');
  hamburger.setAttribute('aria-expanded', open);
});
mobileMenu.querySelectorAll('a').forEach(link => {
  link.addEventListener('click', () => {
    mobileMenu.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
  });
});

// Training dropdown
const trainingDropdown = document.getElementById('trainingDropdown');
if (trainingDropdown) {
  const toggle = trainingDropdown.querySelector('.nav__dropdown-toggle');
  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = trainingDropdown.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open);
  });
  document.addEventListener('click', () => {
    trainingDropdown.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  });
}

// Standard lead signal for ad platforms. The custom funnel events below
// (contact_form_submitted, landing_page_lead_submitted, ...) stay as they
// are for reporting continuity; this adds the names Google Ads/GA4
// (generate_lead) and Meta Ads Manager (Lead) can optimize toward.
// Fire only after a successful submit, never on click.
function apexTrackLead(formId) {
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('event', 'generate_lead', { form_id: formId, page_path: window.location.pathname });
    }
    if (window.apexTrackStandard) window.apexTrackStandard('Lead', { content_name: formId });
    else if (typeof window.fbq === 'function') window.fbq('track', 'Lead', { content_name: formId });
  } catch (e) {
    console.error('apexTrackLead failed, continuing anyway', e);
  }
}

async function submitToFormspree(form, successEl, onSuccess) {
  const btn = form.querySelector('[type="submit"]');
  const originalText = btn.textContent;
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    const res = await fetch('https://formspree.io/f/xzdqylpz', {
      method: 'POST',
      headers: { 'Accept': 'application/json' },
      body: new FormData(form),
    });
    if (res.ok) {
      form.style.display = 'none';
      successEl.classList.add('visible');
      if (typeof onSuccess === 'function') onSuccess();
      // Recruitment applications are not student-acquisition leads --
      // skip the standard generate_lead/Meta Lead signal for this form
      // so job applicants never contaminate conversion reporting.
      if (form.id !== 'cfiApplicationForm') apexTrackLead(form.id || 'form');
      // Track successful submissions, never just clicks or invalid forms.
      if ((form.id === 'waitlistForm' || form.id === 'taylorForm' || form.id === 'austinForm') && typeof window.gtag === 'function') {
        window.gtag('event', 'flight_training_interest_submitted', {
          form_id: form.id,
          page_path: window.location.pathname
        });
      }
      if (form.id === 'contactForm' && typeof window.gtag === 'function') {
        window.gtag('event', 'contact_form_submitted', { page_path: window.location.pathname });
      }
      if (form.id === 'cfiApplicationForm' && typeof window.gtag === 'function') {
        window.gtag('event', 'cfi_application_submitted', { page_path: window.location.pathname });
      }
    } else {
      const data = await res.json();
      const msg = data.errors ? data.errors.map(e => e.message).join(', ') : 'Something went wrong. Please email info@apexaviationtx.com directly.';
      alert(msg);
      btn.disabled = false;
      btn.textContent = originalText;
    }
  } catch {
    alert('Network error. Please email info@apexaviationtx.com directly.');
    btn.disabled = false;
    btn.textContent = originalText;
  }
}

// Contact form
const form = document.getElementById('contactForm');
const successMsg = document.getElementById('formSuccess');
if (form) {
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitToFormspree(form, successMsg);
  });
}

// CFI/CFII job application form (Taylor Municipal Airport, T74)
const cfiForm = document.getElementById('cfiApplicationForm');
const cfiSuccessMsg = document.getElementById('cfiApplicationSuccess');
if (cfiForm) {
  cfiForm.addEventListener('submit', (e) => {
    e.preventDefault();
    submitToFormspree(cfiForm, cfiSuccessMsg);
  });
}

// Lands the lead in the CRM (leads table). Project Takeoff Phase B,
// B1.3: this is the AUTHORITATIVE persistence path for every
// waitlist-style form on the site -- submitWaitlistForm() below only
// shows the customer-facing success state and fires the
// flight_training_lead_created conversion event once THIS resolves ok,
// not based on Formspree. Retries a bounded number of times with
// backoff before giving up, since a retried request for the same email
// is naturally idempotent server-side (capture-waitlist-lead's own
// dedup-by-email check finds the already-inserted row rather than
// creating a duplicate or re-sending the admin notification).
//
// Shared by every waitlist-style form on the site, not just the
// homepage's -- a form identifies itself via an optional hidden
// `sourceLabel` field (falls back to the original homepage label when
// absent, so that page needs no changes) and may optionally include
// trainingGoal/targetStartMonth/ratesWork/lessonWindow1/lessonWindow2
// fields (added for the Hutto/Taylor landing page's more detailed
// waitlist ask); capture-waitlist-lead appends whichever of those are
// present to the lead's notes, same pattern as zip/services already did.
function leadAttributionSnapshot() {
  const first = window.apexGetFirstTouchUtm ? window.apexGetFirstTouchUtm() : {};
  const firstLanding = window.apexGetFirstTouchLanding ? window.apexGetFirstTouchLanding() : {};
  const firstReferrer = window.apexGetFirstTouchReferrer ? window.apexGetFirstTouchReferrer() : null;
  const firstClickIds = window.apexGetFirstTouchClickIds ? window.apexGetFirstTouchClickIds() : null;
  const current = window.apexGetUtm ? window.apexGetUtm() : {};
  const currentReferrer = window.apexGetReferrer ? window.apexGetReferrer() : null;
  const currentClickIds = window.apexGetClickIds ? window.apexGetClickIds() : null;
  return {
    first_touch_attribution: { ...first, landing_page: firstLanding.landing_page || null, at: firstLanding.at || null, referrer: firstReferrer, click_ids: firstClickIds },
    conversion_touch_attribution: { ...current, landing_page: window.location.href, at: new Date().toISOString(), referrer: currentReferrer, click_ids: currentClickIds },
  };
}

function createWaitlistClientEventId() {
  const uuid = window.crypto && typeof window.crypto.randomUUID === 'function'
    ? window.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return `flight-training-lead:${uuid}`;
}

function waitlistClientEventId(form) {
  if (!form.__waitlistClientEventId) form.__waitlistClientEventId = createWaitlistClientEventId();
  return form.__waitlistClientEventId;
}

function captureWaitlistLead(form, attempt = 1, clientEventId = waitlistClientEventId(form)) {
  const MAX_ATTEMPTS = 3;
  const data = new FormData(form);
  const attribution = typeof leadAttributionSnapshot === 'function'
    ? leadAttributionSnapshot()
    : { first_touch_attribution: {}, conversion_touch_attribution: {} };
  return fetch('https://wqzfhcjsfzwrimvsudxy.supabase.co/functions/v1/capture-waitlist-lead', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': 'sb_publishable_8mFbiW9M0dkIv9K2fcwDxQ_oRJnlBUo',
      'Authorization': 'Bearer sb_publishable_8mFbiW9M0dkIv9K2fcwDxQ_oRJnlBUo',
    },
    body: JSON.stringify({
      firstName: data.get('firstName') || '',
      lastName: data.get('lastName') || '',
      fullName: data.get('fullName') || '',
      email: data.get('email') || '',
      preferredArea: data.get('preferredArea') || '',
      zip: data.get('zip') || '',
      services: data.getAll('services'),
      source: data.get('sourceLabel') || 'Website Waitlist (homepage)',
      trainingGoal: data.get('trainingGoal') || '',
      targetStartMonth: data.get('targetStartMonth') || '',
      ratesWork: data.get('ratesWork') || '',
      lessonWindow1: data.get('lessonWindow1') || '',
      lessonWindow2: data.get('lessonWindow2') || '',
      first_touch_attribution: attribution.first_touch_attribution,
      conversion_touch_attribution: attribution.conversion_touch_attribution,
    }),
  }).then(async (response) => {
    if (!response.ok) throw new Error('capture-waitlist-lead returned ' + response.status);
    // capture-waitlist-lead/index.ts's own contract: a genuinely new
    // lead returns exactly {ok:true}; an existing-email update returns
    // {ok:true, duplicate:true}. The HTTP 200 status alone is still
    // trusted as proof the request was persisted (unchanged from
    // before this remediation -- the customer-facing success state
    // depends only on that), but whether it was SPECIFICALLY a new,
    // unique lead is only ever trusted when the body itself positively
    // confirms it with `ok: true` in a parsed object -- a release
    // acceptance check (FT01 Final Conversion Integrity Remediation,
    // narrow acceptance pass) requires that a malformed, empty, or
    // otherwise unexpected successful body can NEVER be read as
    // confirmation of a new lead. `duplicate` therefore resolves to one
    // of three states, not two: `false` (positively confirmed new),
    // `true` (positively confirmed duplicate/update), or `null`
    // (persisted, but new-vs-duplicate could not be positively
    // established from this body). Callers must require a STRICT
    // `duplicate === false` before firing any advertising-conversion
    // signal -- both `true` and `null` suppress it, per "prefer
    // suppressing conversion signals when unique lead creation cannot
    // be positively established."
    let body = null;
    try { body = await response.json(); } catch { /* leave body null -- unparseable */ }
    const bodyConfirmsOk = !!(body && typeof body === 'object' && body.ok === true);
    const duplicate = bodyConfirmsOk ? (body.duplicate === true) : null;
    return { ok: true, duplicate, ...(bodyConfirmsOk && body.lead_id ? { lead_id: body.lead_id } : {}) };
  }).catch((err) => {
    if (attempt < MAX_ATTEMPTS) {
      const delayMs = attempt * 600;
      return new Promise((resolve) => setTimeout(resolve, delayMs)).then(() => captureWaitlistLead(form, attempt + 1, clientEventId));
    }
    console.error('CRM lead capture failed after ' + MAX_ATTEMPTS + ' attempts; Formspree record (if any) was still submitted independently.', err);
    return { ok: false, duplicate: null };
  });
}

// Fires once per form, on the visitor's first interaction with any of
// its fields -- "waitlist form started" (Project Takeoff Phase B,
// B2.1), distinct from "submitted" below.
function wireWaitlistFormStarted(form, landingPage) {
  if (!form) return;
  form.addEventListener('focusin', () => {
    if (window.apexTrack) window.apexTrack('waitlist_form_started', { landing_page: landingPage });
  }, { once: true });
}

// Shared orchestrator for every waitlist-style form. Formspree still
// receives the same submission, in parallel, as an independent backup
// destination (its autoresponder/inbox record retains its own value),
// but its outcome no longer gates the UI or any conversion event --
// only captureWaitlistLead's (the CRM write) does, per B1.3. If the
// CRM write fails even after its own internal retries, the customer is
// told honestly rather than shown a false success state; their
// submission is not lost regardless (Formspree likely still has it,
// and capture-waitlist-lead's own best-effort failure log preserves it
// server-side either way -- see supabase-portal-schema-v169).
function submitWaitlistForm(form, successEl, landingPage) {
  const btn = form.querySelector('[type="submit"]');
  const originalText = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

  if (window.apexTrack) window.apexTrack('landing_page_lead_submitted', { landing_page: landingPage });
  else if (window.gtag) window.gtag('event', 'landing_page_lead_submitted', { landing_page: landingPage });

  fetch('https://formspree.io/f/xzdqylpz', {
    method: 'POST',
    headers: { 'Accept': 'application/json' },
    body: new FormData(form),
  }).catch(() => { /* independent backup channel -- its own failure doesn't affect the CRM path below */ });

  return captureWaitlistLead(form).then((result) => {
    if (btn) { btn.disabled = false; btn.textContent = originalText; }

    if (result.ok) {
      form.style.display = 'none';
      successEl.classList.add('visible');
      // "Successful persistence" fires regardless of duplicate status,
      // carried on the payload (true/false/null -- see
      // captureWaitlistLead's own comment for what each means); the
      // advertising-platform-facing signals below only fire when
      // duplicate is STRICTLY false (positively confirmed new), so
      // neither a repeat/duplicate submission nor an unconfirmed
      // (malformed-response) outcome can ever inflate a unique lead
      // conversion count (FT01 Conversion Integrity Remediation).
      const eventProps = {
        landing_page: landingPage,
        duplicate: result.duplicate,
        client_event_id: waitlistClientEventId(form),
      };
      if (window.apexTrack) window.apexTrack('flight_training_lead_created', eventProps);
      if (result.duplicate === false) {
        apexTrackLead(form.id || 'form');
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'flight_training_interest_submitted', { form_id: form.id, page_path: window.location.pathname });
        }
      }
    } else {
      alert("We couldn't save your information just now. Please try again in a moment, or email info@apexaviationtx.com directly so we don't lose your spot.");
    }
    return result.ok;
  });
}

// Same pattern as submitWaitlistForm() above (Formspree is an
// independent, non-gating backup; captureWaitlistLead's CRM write is
// the only thing that gates the success UI and advertising-conversion
// signals), adapted for the exit-intent popup's own success/failure DOM
// (plain style.display toggling, not the .visible class the page-level
// waitlist forms use) so its existing CSS/markup needs no change.
// Extracted into its own named, top-level function (previously inline
// in the exit-popup IIFE below) so it's independently testable the same
// way submitWaitlistForm is.
//
// FT01 Conversion Integrity Remediation: previously, this handler fired
// the advertising-platform Lead/generate_lead signal as soon as
// Formspree accepted the submission, without ever awaiting or checking
// captureWaitlistLead's own result -- a CRM write that ultimately
// failed (even after its own internal retries) could still report a
// successful ad conversion. Also previously missing entirely: any
// first-party apexTrack() call, so exit-popup leads never appeared in
// flight_training_lead_created at all, unlike every other waitlist
// entry point. Both are fixed here, using the exact same gating as
// submitWaitlistForm().
function submitExitPopupForm(form, successEl, dismissFn) {
  const btn = form.querySelector('[type="submit"]');
  const originalText = btn ? btn.textContent : '';
  if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }

  if (window.apexTrack) window.apexTrack('landing_page_lead_submitted', { landing_page: 'exit_popup' });
  else if (window.gtag) window.gtag('event', 'landing_page_lead_submitted', { landing_page: 'exit_popup' });

  // Independent backup destination, parallel, non-gating -- never
  // awaited, its own failure must never affect the CRM path below.
  fetch('https://formspree.io/f/xzdqylpz', {
    method: 'POST',
    headers: { 'Accept': 'application/json' },
    body: new FormData(form),
  }).catch(() => { /* independent backup channel */ });

  return captureWaitlistLead(form).then((result) => {
    if (btn) { btn.disabled = false; btn.textContent = originalText; }

    if (result.ok) {
      form.style.display = 'none';
      if (successEl) successEl.style.display = 'block';
      // See submitWaitlistForm()'s identical comment: duplicate is
      // true/false/null, and only a strict `false` may fire an
      // advertising conversion.
      const eventProps = {
        landing_page: 'exit_popup',
        duplicate: result.duplicate,
        client_event_id: waitlistClientEventId(form),
      };
      if (window.apexTrack) window.apexTrack('flight_training_lead_created', eventProps);
      if (result.duplicate === false) {
        apexTrackLead('exitPopupForm');
        if (typeof window.gtag === 'function') {
          window.gtag('event', 'flight_training_interest_submitted', { form_id: 'exitPopupForm', page_path: window.location.pathname });
        }
      }
      if (typeof dismissFn === 'function') setTimeout(dismissFn, 2800);
    } else {
      alert("We couldn't save your information just now. Please try again in a moment, or email info@apexaviationtx.com directly so we don't lose your spot.");
    }
    return result.ok;
  });
}

const waitlistForm = document.getElementById('waitlistForm');
const waitlistSuccess = document.getElementById('waitlistSuccess');
const waitlistServiceError = document.getElementById('waitlistServiceError');
const waitlistSuccessMsg = document.getElementById('waitlistSuccessMsg');
if (waitlistForm) {
  wireWaitlistFormStarted(waitlistForm, 'home');
  waitlistForm.addEventListener('submit', (e) => {
    e.preventDefault();
    // Checkbox inputs (Taylor page) or a single <select name="services">
    // (homepage); a selected <option> carries the same data-segment.
    const checkedServices = [...waitlistForm.querySelectorAll('input[name="services"]:checked, select[name="services"] option:checked')]
      .filter((el) => el.value);
    if (!checkedServices.length) {
      if (waitlistServiceError) waitlistServiceError.hidden = false;
      return;
    }
    if (waitlistServiceError) waitlistServiceError.hidden = true;

    // Tailor the confirmation copy to what they actually checked --
    // in-person-only, virtual-only, or both -- same segment distinction
    // capture-waitlist-lead computes server-side for the CRM, kept here
    // purely for a friendlier success message (not sent to the server;
    // the function re-derives it from the service labels themselves).
    if (waitlistSuccessMsg) {
      const segments = new Set(checkedServices.map((el) => el.dataset.segment));
      const wantsInPerson = segments.has('in_person');
      const wantsVirtual = segments.has('virtual');
      if (wantsInPerson && !wantsVirtual) {
        waitlistSuccessMsg.textContent = "Welcome to Apex Aviation. We'll be in touch before our targeted March 2027 Austin launch with priority access details.";
      } else if (wantsVirtual && !wantsInPerson) {
        waitlistSuccessMsg.textContent = "Welcome to Apex Aviation. Our virtual services are live today -- keep an eye on your inbox, we'll follow up shortly.";
      } else {
        waitlistSuccessMsg.textContent = "Welcome to Apex Aviation. We'll follow up about getting started virtually now, plus priority access before our targeted March 2027 Austin launch.";
      }
    }

    submitWaitlistForm(waitlistForm, waitlistSuccess, 'home');
  });
}

// Scroll-in animations
const revealTargets = document.querySelectorAll('.program-card, .fleet-card, .instructor-card, .pricing-card');
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

if (revealTargets.length && !prefersReducedMotion && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });

  revealTargets.forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(24px)';
    el.style.transition = 'opacity 0.5s ease, transform 0.5s ease';
    observer.observe(el);
  });

  // Safety net: an anchor-jump straight to a section (e.g. the hero's own
  // CTAs), a very fast scroll, or a render pipeline that doesn't simulate
  // real scrolling at all (crawlers, link-preview bots, full-page
  // screenshot tools) can land on this content before the observer ever
  // fires. Force everything visible after a short delay so nothing stays
  // invisible longer than a brief fade-in, regardless of how it was reached.
  setTimeout(() => {
    revealTargets.forEach(el => {
      el.style.opacity = '1';
      el.style.transform = 'translateY(0)';
    });
    observer.disconnect();
  }, 800);
}

// FAQ accordion (sitewide)
document.querySelectorAll('.faq-item__question').forEach(btn => {
  btn.addEventListener('click', () => {
    const item = btn.closest('.faq-item');
    const isOpen = item.classList.contains('open');
    document.querySelectorAll('.faq-item').forEach(i => {
      i.classList.remove('open');
      i.querySelector('.faq-item__question').setAttribute('aria-expanded', 'false');
    });
    if (!isOpen) {
      item.classList.add('open');
      btn.setAttribute('aria-expanded', 'true');
    }
  });
});

// Exit-intent popup
(function() {
  const STORAGE_KEY = 'apex_exit_popup_dismissed';
  // Purchase pages (Private Instruction, Mock Oral, Checkride Prep) set
  // window.APEX_EXIT_POPUP = false: a visitor scrolling back up to the
  // booking button is not leaving, and a 2027 waitlist pitch there pulls
  // buyers away from something they can book today.
  if (window.APEX_EXIT_POPUP === false) return;
  if (sessionStorage.getItem(STORAGE_KEY)) return;

  // Pages can override the popup with window.APEX_EXIT_POPUP before script.js loads,
  // e.g. { mode: 'cta', eyebrow, heading, body, ctaText, ctaHref } to point the
  // exit save at whatever that page is actually selling, or { mode: 'form' }
  // for the Austin waitlist form. The default is the free DPE guide: it's
  // available today and captures the email through the free account.
  const pageCfg = window.APEX_EXIT_POPUP || {};
  const mode = pageCfg.mode || 'cta';
  const guideDefaults = mode === 'cta' ? {
    eyebrow: 'Free — No Credit Card',
    heading: 'Before you go — grab the free DPE guide.',
    body: 'Get “10 Questions DPEs Love to Ask” plus your own training dashboard. Free forever.',
    ctaText: 'Get the Free Guide',
    ctaHref: 'portal-login.html?view=signup&dest=dpe-questions',
  } : {};
  const cfg = Object.assign({ mode }, guideDefaults, pageCfg);

  // Inject popup HTML
  const overlay = document.createElement('div');
  overlay.className = 'exit-popup-overlay';
  overlay.id = 'exitPopup';

  const formModeHtml = `
      <form class="contact__form" id="exitPopupForm">
        <input type="hidden" name="_source" value="exit-intent-popup" />
        <input type="hidden" name="sourceLabel" value="Website Waitlist (exit popup)" />
        <div class="form-row">
          <div class="form-group">
            <label for="epEmail">Email</label>
            <input type="email" id="epEmail" name="email" placeholder="your@email.com" required autocomplete="email" />
          </div>
          <div class="form-group">
            <label for="epZip">Zip Code</label>
            <input type="text" id="epZip" name="zip" placeholder="78666" maxlength="10" autocomplete="postal-code" />
          </div>
        </div>
        <div class="form-group">
          <label>I'm interested in</label>
          <div class="checkbox-grid" style="grid-template-columns:repeat(3,1fr);gap:8px">
            <label class="checkbox-item"><input type="checkbox" name="services" value="Private Pilot Training" /><span>Private Pilot</span></label>
            <label class="checkbox-item"><input type="checkbox" name="services" value="Instrument Rating" /><span>Instrument Rating</span></label>
            <label class="checkbox-item"><input type="checkbox" name="services" value="Commercial Pilot" /><span>Commercial Pilot</span></label>
            <label class="checkbox-item"><input type="checkbox" name="services" value="Apex Advantage Ground" /><span>Apex Advantage</span></label>
            <label class="checkbox-item"><input type="checkbox" name="services" value="IPC / BFR / Currency" /><span>IPC / BFR</span></label>
            <label class="checkbox-item"><input type="checkbox" name="services" value="Mock Oral Exam" /><span>Mock Oral</span></label>
          </div>
        </div>
        <button type="submit" class="btn btn--primary btn--full">Join the Waitlist</button>
        <p class="form__note" style="text-align:center;margin-top:10px">No spam. Unsubscribe anytime.</p>
      </form>`;

  const ctaModeHtml = `
      <a href="${cfg.ctaHref || 'portal-login.html?view=signup'}" class="btn btn--primary btn--full" style="text-align:center">${cfg.ctaText || 'Create Your Free Account'}</a>
      <p class="form__note" style="text-align:center;margin-top:10px">${cfg.ctaNote || 'Free forever. No credit card required.'}</p>`;

  overlay.innerHTML = `
    <div class="exit-popup" role="dialog" aria-modal="true" aria-labelledby="exitPopupHeading">
      <button class="exit-popup__close" id="exitPopupClose" aria-label="Close">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none"><path d="M18 6L6 18M6 6l12 12" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>
      </button>
      <div class="exit-popup__eyebrow">${cfg.eyebrow || 'Founding Member Waitlist'}</div>
      <h2 id="exitPopupHeading">${cfg.heading || 'Before you go — secure your spot.'}</h2>
      <p>${cfg.body || 'Limited founding member slots for our Austin flight training, targeting March 2027. Join the waitlist for locked-in pricing and priority scheduling.'}</p>
      ${cfg.mode === 'cta' ? ctaModeHtml : `${formModeHtml}
      <div class="form__success" id="exitPopupSuccess" style="display:none;text-align:center;padding:24px 0">
        <svg width="48" height="48" viewBox="0 0 56 56" fill="none" style="margin-bottom:12px"><circle cx="28" cy="28" r="28" fill="#F4B400" fill-opacity=".1"/><path d="M18 28l8 8 14-16" stroke="#F4B400" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <h3 style="color:var(--navy);margin-bottom:8px">You're on the list.</h3>
        <p style="color:var(--gray)">We'll be in touch before our targeted March 2027 Austin launch.</p>
      </div>`}
    </div>`;
  document.body.appendChild(overlay);

  let lastFocused = null;
  function openPopup() {
    lastFocused = document.activeElement;
    overlay.classList.add('active');
    const closeBtn = document.getElementById('exitPopupClose');
    if (closeBtn) closeBtn.focus();
  }

  function dismiss() {
    overlay.classList.remove('active');
    sessionStorage.setItem(STORAGE_KEY, '1');
    if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
  }

  document.getElementById('exitPopupClose').addEventListener('click', dismiss);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) dismiss(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') dismiss(); });

  // Submit (form mode only)
  const epForm = document.getElementById('exitPopupForm');
  const epSuccess = document.getElementById('exitPopupSuccess');
  if (epForm) {
    epForm.addEventListener('submit', (e) => {
      e.preventDefault();
      submitExitPopupForm(epForm, epSuccess, dismiss);
    });
  }
  if (cfg.mode === 'cta') {
    const ctaLink = overlay.querySelector('.exit-popup a.btn');
    if (ctaLink) ctaLink.addEventListener('click', dismiss);
  }

  // Trigger: mouse leaves viewport toward top (desktop)
  let triggered = false;
  document.addEventListener('mouseleave', (e) => {
    if (triggered || e.clientY > 20) return;
    triggered = true;
    openPopup();
  });

  // Trigger: mobile — user scrolls back up to the very top after engaging
  // deeply with the page. Previously fired on ANY 300px scroll-up after
  // passing 600px down (cur < maxScroll - 300) -- on any page long enough
  // to pass 600px in one swipe (most of them), that's indistinguishable
  // from someone just scrolling up to re-read something, so it was
  // ambushing normal readers with a full-screen modal, not catching real
  // exit intent. Requiring a real return to near the top is the standard
  // mobile proxy for "about to leave" (reaching for the tab bar / back
  // button), not "scrolled up a bit."
  let maxScroll = 0;
  let mobileTriggered = false;
  window.addEventListener('scroll', () => {
    const cur = window.scrollY;
    if (cur > maxScroll) maxScroll = cur;
    if (!mobileTriggered && maxScroll > 800 && cur < 150) {
      mobileTriggered = true;
      triggered = true;
      openPopup();
    }
  }, { passive: true });
})();

// Only tagged editorial links participate. Registration, payment and lead
// completion stay with their existing success handlers.
document.querySelectorAll('a[data-study-link]').forEach(link => {
  link.addEventListener('click', () => {
    if (typeof window.gtag !== 'function') return;
    const destination = link.dataset.studyLink;
    const event = destination === 'app_store' ? 'app_store_click'
      : destination === 'systems_lab' ? 'systems_lab_cta_click'
      : 'study_resource_click';
    window.gtag('event', event, { destination });
  });
});
