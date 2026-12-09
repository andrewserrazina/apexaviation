// MOB03A feasibility prototype — minimal, versioned native<->WebView bridge.
//
// Scope is deliberately narrow (per the MOB03A directive): lab-ready,
// lab-init-failure, lesson navigation / progress notification, and a
// native-close request. Nothing here passes an auth token into the
// WebView, executes an arbitrary native command, trusts a WebView-reported
// score as authoritative, writes to production, or implements
// billing/entitlement. Progress is mock/in-memory only (see
// SystemsLabPrototypeScreen.tsx).
//
// The only known app lab id this prototype allows is 'pitot-static' (the
// one released, authoritative package it embeds). Any other id is rejected
// by validateMessage rather than silently accepted.

export const BRIDGE_VERSION = 1 as const

export const KNOWN_LAB_IDS = ['pitot-static'] as const
export type KnownLabId = (typeof KNOWN_LAB_IDS)[number]

export const LESSON_TABS = ['t-aircraft', 't-lab', 't-guided', 't-check'] as const
export type LessonTab = (typeof LESSON_TABS)[number]

export type LabMessage =
  | { v: 1; type: 'lab_ready'; labId: KnownLabId }
  | { v: 1; type: 'lab_init_failed'; labId: KnownLabId; message: string }
  | { v: 1; type: 'lesson_navigation'; labId: KnownLabId; tab: LessonTab }
  | {
      v: 1
      type: 'progress_notification'
      labId: KnownLabId
      // Mock/local only -- never forwarded to a production table. See
      // SystemsLabPrototypeScreen's mockProgress state.
      event: 'quiz_completed'
      score: number
      total: number
      passed: boolean
    }
  | { v: 1; type: 'native_close_request'; labId: KnownLabId }

const ALLOWED_TYPES: ReadonlySet<LabMessage['type']> = new Set([
  'lab_ready',
  'lab_init_failed',
  'lesson_navigation',
  'progress_notification',
  'native_close_request',
])

/**
 * Strict, allowlist-based validation of a raw WebView postMessage payload.
 * Returns null (never throws) for anything that doesn't match the exact
 * known shape -- malformed JSON, an unknown type, an unsupported bridge
 * version, an unknown lab id, an out-of-range score, etc. Callers must
 * treat null as "ignore this message", not as an error to surface to the
 * user.
 */
export function validateMessage(raw: string): LabMessage | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof parsed !== 'object' || parsed === null) return null
  const msg = parsed as Record<string, unknown>

  if (msg.v !== BRIDGE_VERSION) return null
  if (typeof msg.type !== 'string' || !ALLOWED_TYPES.has(msg.type as LabMessage['type'])) return null
  if (typeof msg.labId !== 'string' || !KNOWN_LAB_IDS.includes(msg.labId as KnownLabId)) return null

  const labId = msg.labId as KnownLabId

  switch (msg.type) {
    case 'lab_ready':
    case 'native_close_request':
      return { v: 1, type: msg.type, labId }

    case 'lab_init_failed':
      if (typeof msg.message !== 'string' || msg.message.length === 0 || msg.message.length > 500) return null
      return { v: 1, type: 'lab_init_failed', labId, message: msg.message }

    case 'lesson_navigation':
      if (typeof msg.tab !== 'string' || !LESSON_TABS.includes(msg.tab as LessonTab)) return null
      return { v: 1, type: 'lesson_navigation', labId, tab: msg.tab as LessonTab }

    case 'progress_notification':
      if (msg.event !== 'quiz_completed') return null
      if (!Number.isFinite(msg.score) || !Number.isFinite(msg.total)) return null
      if (typeof msg.score !== 'number' || typeof msg.total !== 'number') return null
      if (msg.total <= 0 || msg.score < 0 || msg.score > msg.total) return null
      if (typeof msg.passed !== 'boolean') return null
      return {
        v: 1,
        type: 'progress_notification',
        labId,
        event: 'quiz_completed',
        score: msg.score,
        total: msg.total,
        passed: msg.passed,
      }

    default:
      return null
  }
}

// Injected before the page's own scripts run. It does three things, all
// additive and all reusing the lab's OWN already-shipped extension points
// -- it adds no new bypass and changes no simulation/instrument code:
//
//  1. Defines a minimal mock `window.apexSupabase` whose `auth.getSession()`
//     resolves a truthy session. This satisfies app.js's existing
//     `requireSession()` (so it doesn't redirect to the login page, which
//     wouldn't resolve inside a bundled WebView anyway) via the *existing*
//     no-auth-available short-circuit that function already has. Critically
//     the mock has no `.from()` method, so lib/progress.js's own existing
//     `client()` check (`typeof sb.from !== 'function'`) continues to treat
//     this as "no Supabase client" and no-ops -- exactly its documented,
//     already-shipped local-testing behavior. No production call is made,
//     no token of any kind is involved.
//  2. Defines `window.apexTrack`, which app.js already calls optionally
//     (`window.apexTrack?.(...)`) on quiz completion -- forwarding that one
//     call into a validated bridge message instead of a new hook.
//  3. Observes `document.body.dataset.ready` (app.js's own existing ready
//     flag, also used by its `window.APEX_LAB.ready` test hook) and the
//     `#lab-gate` element's error text (app.js's own existing failure path)
//     to emit lab_ready / lab_init_failed, and listens for clicks on the
//     page's own tab buttons to emit lesson_navigation.
export const INJECTED_BRIDGE_JS = `
(function () {
  if (window.__apexBridgeInstalled) return;
  window.__apexBridgeInstalled = true;
  var LAB_ID = 'pitot-static';
  function post(msg) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify(Object.assign({ v: 1, labId: LAB_ID }, msg)));
    }
  }

  window.apexSupabase = { auth: { getSession: function () {
    return Promise.resolve({ data: { session: { mock: true } } });
  } } };

  window.apexTrack = function (name, payload) {
    if (name === 'systems_lab_quiz_completed' && payload) {
      post({ type: 'progress_notification', event: 'quiz_completed', score: payload.score, total: payload.total, passed: !!payload.passed });
    }
  };

  var readyPosted = false;
  var failTimeoutMs = 20000;
  var start = Date.now();
  var poll = setInterval(function () {
    if (!document.body) return; // injectedJavaScriptBeforeContentLoaded can fire before <body> parses
    if (document.body.dataset.ready === 'true') {
      if (!readyPosted) { readyPosted = true; post({ type: 'lab_ready' }); }
      clearInterval(poll);
      return;
    }
    var gate = document.getElementById('lab-gate');
    var gateText = gate ? gate.textContent || '' : '';
    if (gate && gateText.indexOf('could not load') !== -1) {
      clearInterval(poll);
      post({ type: 'lab_init_failed', message: gateText.slice(0, 500) });
      return;
    }
    if (Date.now() - start > failTimeoutMs && !readyPosted) {
      clearInterval(poll);
      post({ type: 'lab_init_failed', message: 'Timed out waiting for the lab to become ready.' });
    }
  }, 200);

  document.addEventListener('click', function (e) {
    var tab = e.target && e.target.closest ? e.target.closest('.lab-tab') : null;
    if (tab && tab.id) post({ type: 'lesson_navigation', tab: tab.id });
  }, true);
  true;
})();
`
