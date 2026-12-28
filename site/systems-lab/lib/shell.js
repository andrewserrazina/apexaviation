// Shared page plumbing for the Systems Lab hub and every lab page: sign-in gate, registry, mode gating,
// analytics context, WebGL detection and battery-friendly animation. Framework-free.
import { currentContext, modeIsVisible, reviewModeFor, REVIEW_FLAG } from './release.js';
import { labTracker } from './track.js';

export const REGISTRY_URL = '/systems-lab/content/labs.json';

/** Branch-preview review mode: drops the Supabase client before anything can be saved, so progress stays in this
 *  browser and no analytics row is written. Returns true when active. */
export function enterReviewMode() {
  let stored = null;
  try { stored = sessionStorage.getItem(REVIEW_FLAG); } catch { /* storage blocked */ }
  if (!reviewModeFor(location.hostname, location.search, stored)) return false;
  try { sessionStorage.setItem(REVIEW_FLAG, '1'); } catch { /* still on for this page */ }
  window.apexSupabase = null;
  const note = document.createElement('p');
  note.className = 'lab-review-mode';
  note.setAttribute('role', 'status');
  note.textContent = 'Review mode (preview only): nothing is saved to any account and no analytics are recorded.';
  document.body.prepend(note);
  document.body.dataset.reviewMode = 'true';
  return true;
}

/** Same gate as v0.1: any signed-in member (same Supabase session as portal.html). localhost skips it so the
 *  page can be tested without credentials. Returns the member id (or 'local'), or null after redirecting. */
export async function requireSession(loginDest, resourceKey = null) {
  resourceKey = resourceKey || (String(loginDest).startsWith('systems-lab') ? 'systems_lab' : null);
  if (['localhost', '127.0.0.1'].includes(location.hostname)) return 'local';
  if (enterReviewMode()) return 'review';
  try {
    const { data } = await window.apexSupabase.auth.getSession();
    const id = data?.session?.user?.id;
    if (id) {
      if (resourceKey) {
        const { data: allowed, error } = await window.apexSupabase.rpc('systems_lab_can_access', { p_profile_id: id });
        if (error || allowed !== true) {
          document.documentElement.hidden = false;
          const gate = document.querySelector('#lab-gate');
          if (gate) {
            gate.textContent = 'Systems Lab is included with Apex Advantage All-Access at $19.99/month. Your saved progress is preserved.';
            gate.classList.add('lab-gate--locked');
          }
          return null;
        }
      }
      // Discard the old document (including the active guide and tracker)
      // on sign-out or account replacement, including changes in other tabs.
      window.apexSupabase.auth.onAuthStateChange?.((_event, session) => {
        if (session?.user?.id === id) return;
        document.documentElement.hidden = true;
        location.reload();
      });
      labTracker.setContext({ profile_id: id });
      return id;
    }
  } catch { /* fall through to login */ }
  location.replace(`/portal-login.html?dest=${encodeURIComponent(loginDest)}`);
  return null;
}

export async function loadRegistry() {
  const r = await fetch(REGISTRY_URL);
  if (!r.ok) throw new Error(`registry ${r.status}`);
  return r.json();
}

export const labEntry = (registry, id) => registry.labs.find((l) => l.id === id);

/** Shows or hides each tab whose data-mode is gated by the registry. Returns the visible mode names. */
export function applyModeGates(lab, ctx = currentContext()) {
  const visible = [];
  document.querySelectorAll('.lab-tab[data-mode]').forEach((tab) => {
    const on = modeIsVisible(lab.modes[tab.dataset.mode], ctx);
    tab.hidden = !on;
    if (on) visible.push(tab.dataset.mode);
  });
  return visible;
}

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

/** requestAnimationFrame loop that stops while the tab is hidden (battery and thermals on phones). */
export function animationLoop(frame) {
  let id = 0;
  let last = performance.now();
  const tick = (now) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; frame(dt, now); id = requestAnimationFrame(tick); };
  const start = () => { if (!id) { last = performance.now(); id = requestAnimationFrame(tick); } };
  const stop = () => { cancelAnimationFrame(id); id = 0; };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  start();
  return { stop, start, get running() { return !!id; } };
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Keeps the selected tab visible in a horizontally scrolling tab bar (phones), without moving the page. */
export function revealTab(tab) {
  const bar = tab?.parentElement;
  if (!bar) return;
  const adjust = () => {
    if (bar.scrollWidth <= bar.clientWidth || tab.getAttribute('aria-selected') !== 'true') return;
    const t = tab.getBoundingClientRect(), b = bar.getBoundingClientRect();
    if (t.left < b.left) bar.scrollLeft -= b.left - t.left + 8;
    else if (t.right > b.right) bar.scrollLeft += t.right - b.right + 8;
  };
  adjust();
  // Web fonts can swap in after the first layout and widen the tabs: adjust again once they are ready.
  document.fonts?.ready.then(adjust);
}
