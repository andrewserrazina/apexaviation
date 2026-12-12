// Apex Advantage Systems Lab: Pitot-Static (v0.1). Static ES module page; no build step.
// Physics: lib/pitot-static-sim.js (APOS port, parity-tested). Content: content/pitot-static-lesson.json.
// Package (APOS export): packages/pitot-static/<version>/ (manifest, scenarios, GLB).
import { LiveFlight, MODES } from './lib/pitot-static-sim.js';
import { createAsi, createAltimeter, createVsi } from './lib/instruments.js';
import { createDiagram, createPressureBars } from './lib/diagram.js';
import { createGuide, createQuiz } from './lib/lesson.js';
import { recordLabAttempt, recordLabView } from './lib/progress.js';

const PKG = '/systems-lab/packages/pitot-static/0.1.0';
const LESSON_URL = '/systems-lab/content/pitot-static-lesson.json';
const LOGIN_URL = '/portal-login.html?dest=systems-lab-pitot-static';
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const partName = (n) => n.replace(/_L$/, ' (left)').replace(/_R$/, ' (right)').replaceAll('_', ' ').toLowerCase();

// ------------------------------------------------------------------------------------------- sign-in gate
// All signed-in Apex Advantage members (owner decision, v0.1). Same Supabase session as portal.html (same origin).
// localhost / 127.0.0.1 skip the gate so the page can be tested without credentials.
async function requireSession() {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  if (local) return true;
  try {
    const { data } = await window.apexSupabase.auth.getSession();
    if (data?.session) return true;
  } catch { /* fall through to login */ }
  location.replace(LOGIN_URL);
  return false;
}

// ------------------------------------------------------------------------------------------- simulator
let flight = new LiveFlight({ altitudeFt: 3000, kcas: 95 });
let timeScale = 4;
let focus = [];
let lesson;
const ui = {};

function resetFlight({ altitudeFt = 3000, kcas = 95 } = {}) {
  flight = new LiveFlight({ altitudeFt, kcas });
  flight.target.rateFpm = Number($('in-rate').value);
  syncControls();
  render(flight.snapshot());
}

function setMode(mode) {
  flight.setMode(mode);
  const r = document.querySelector(`input[name="mode"][value="${mode}"]`);
  if (r) r.checked = true;
  render(flight.snapshot());
}

function setTarget({ altitudeFt, kcas, rateFpm } = {}) {
  if (altitudeFt != null) flight.target.altitudeFt = altitudeFt;
  if (kcas != null) flight.target.kcas = kcas;
  if (rateFpm != null) { flight.target.rateFpm = rateFpm; $('in-rate').value = String(rateFpm); }
  syncControls();
}

function syncControls() {
  $('in-alt').value = String(flight.target.altitudeFt);
  $('out-alt').textContent = `${fmt(flight.target.altitudeFt)} ft`;
  $('in-kt').value = String(flight.target.kcas);
  $('out-kt').textContent = `${fmt(flight.target.kcas)} kt`;
}

function runActions(actions = []) {
  for (const a of actions) {
    if (a.type === 'reset') resetFlight(a);
    else if (a.type === 'mode') setMode(a.mode);
    else if (a.type === 'target') setTarget(a);
  }
}

function render(s) {
  ui.asi.update(s.indicated.asi_kt);
  ui.alt.update(s.indicated.altimeter_ft, flight.system.setting);
  ui.vsi.update(s.indicated.vsi_fpm);
  ui.diagram.update(s, focus);
  ui.bars.update(s);
  const vs = (v) => (Math.abs(v) < 25 ? 'level' : `${v > 0 ? '+' : '−'}${fmt(Math.abs(v))} fpm`);
  $('r-act-kt').textContent = `${fmt(s.actual.kcas)} kt`;
  $('r-ind-kt').textContent = `${fmt(s.indicated.asi_kt)} kt`;
  $('r-act-alt').textContent = `${fmt(s.actual.altitude_ft)} ft`;
  $('r-ind-alt').textContent = `${fmt(s.indicated.altimeter_ft)} ft`;
  $('r-act-vs').textContent = vs(s.actual.vs_fpm);
  $('r-ind-vs').textContent = vs(s.indicated.vsi_fpm);
  // Flag only discrepancies a blockage causes. Normal VSI lag (calibrated leak) is not a failure and is not flagged.
  const off = (a, b, tol) => Math.abs(a - b) > tol;
  const pitotBad = s.lines.pitot_line !== 'live', staticBad = s.lines.static_line === 'trapped';
  $('r-ind-kt').classList.toggle('readout--off', (pitotBad || staticBad) && off(s.indicated.asi_kt, s.actual.kcas, 3));
  $('r-ind-alt').classList.toggle('readout--off', staticBad && off(s.indicated.altimeter_ft, s.actual.altitude_ft, 30));
  $('r-ind-vs').classList.toggle('readout--off', staticBad && off(s.indicated.vsi_fpm, s.actual.vs_fpm, 200));
  const st = lesson.states[s.mode];
  $('state-pill').textContent = st.title;
  $('state-pill').dataset.mode = s.mode;
  $('state-short').textContent = st.short;
  $('state-explain').textContent = st.explain + (st.source ? ` (${st.source})` : '');
  $('time-badge').textContent = timeScale > 1 ? `Time ×${timeScale}` : '';
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.1, (now - last) / 1000);     // clamp after background tabs
  last = now;
  if (!$('workspace').hidden) render(flight.advance(dt * timeScale));
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------------------------------------- tabs
const TABS = ['t-aircraft', 't-lab', 't-guided', 't-check'];
function selectTab(id, { focusTab = false } = {}) {
  for (const t of TABS) {
    const tab = $(t), on = t === id;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !on;
  }
  $('workspace').hidden = !(id === 't-lab' || id === 't-guided');
  if (focusTab) $(id).focus();
  if (id === 't-aircraft') startViewer(); else ui.viewer?.pause();
  if (id === 't-aircraft') ui.viewer?.resume();
  if (id === 't-guided' && !ui.guideStarted) { ui.guide.show(0); ui.guideStarted = true; }
  if (id === 't-lab') focus = [];
  if (id === 't-guided') ui.guide.show(ui.guide.index);
  history.replaceState(null, '', `#${id.slice(2)}`);
}
function wireTabs() {
  for (const t of TABS) $(t).addEventListener('click', () => selectTab(t));
  document.querySelector('.lab-tabs').addEventListener('keydown', (e) => {
    const i = TABS.indexOf(document.activeElement.id);
    if (i < 0) return;
    const j = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1;
    if (j >= 0) { e.preventDefault(); selectTab(TABS[j], { focusTab: true }); }
  });
  document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => selectTab(b.dataset.goto, { focusTab: true })));
}

// ------------------------------------------------------------------------------------------- 3-D aircraft (lazy)
function startViewer() {
  if (ui.viewerStarted) return;
  ui.viewerStarted = true;
  const status = $('viewer-status');
  const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  if (!gl) { status.textContent = '3-D view needs WebGL, which this browser has turned off. The system lab still works.'; return; }
  import('./lib/viewer3d.js').then(({ createAircraftViewer }) => {
    ui.viewer = createAircraftViewer({
      canvas: $('viewer-canvas'), glbUrl: `${PKG}/model/pa28-140.glb`,
      onReady: () => {
        status.hidden = true;
        const sel = $('part-select');
        for (const n of ui.viewer.components()) sel.append(new Option(partName(n), n));
      },
      onError: () => { status.textContent = 'The aircraft model could not load. The system lab still works.'; },
      onSelect: (info) => {
        // Lesson notes are written for students; the GLB description (model provenance) is the fallback.
        const note = info && lesson.components[info.name];
        $('info-title').textContent = info ? partName(info.name) : 'Tap a part';
        $('info-desc').textContent = info ? (note || info.description || '') : 'Drag to orbit, pinch to zoom.';
        $('info-note').hidden = !(info && note);
        $('info-note').textContent = info && note ? 'Model note: position and size are educational, not measured.' : '';
        $('part-select').value = info ? info.name : '';
      },
    });
  }).catch(() => { status.textContent = 'The 3-D view could not start. The system lab still works.'; });
}

// ------------------------------------------------------------------------------------------- boot
async function boot() {
  if (!(await requireSession())) return;
  const [lessonRes, manifestRes] = await Promise.all([fetch(LESSON_URL), fetch(`${PKG}/manifest.json`)]);
  lesson = await lessonRes.json();
  const manifest = await manifestRes.json();

  $('lab-title').textContent = lesson.title;
  $('lab-subtitle').textContent = lesson.subtitle;
  $('lab-disclaimer').textContent = lesson.disclaimer;
  $('guide-heading').textContent = lesson.guided.title;
  $('quiz-heading').textContent = lesson.quiz.title;
  for (const f of manifest.facts.sourced) $('facts-sourced').append(Object.assign(document.createElement('li'), { textContent: `${f.claim} (${f.source})` }));
  for (const s of manifest.facts.educational_simplifications) $('facts-simplified').append(Object.assign(document.createElement('li'), { textContent: s }));
  $('lab-version').textContent = `Lab ${lesson.version} · physics package ${manifest.version} (APOS ${manifest.source.commit.slice(0, 7)}) · aircraft ${manifest.aircraft.id} ${manifest.aircraft.type}: ${manifest.aircraft.status}`;

  ui.asi = createAsi($('g-asi'));
  ui.alt = createAltimeter($('g-alt'));
  ui.vsi = createVsi($('g-vsi'));
  ui.diagram = createDiagram($('diagram'));
  ui.bars = createPressureBars($('pbars'));

  const modes = $('mode-options');
  for (const m of Object.keys(MODES)) {
    const st = lesson.states[m];
    const lab = document.createElement('label');
    lab.className = 'mode-option';
    lab.innerHTML = `<input type="radio" name="mode" value="${m}"${m === 'normal' ? ' checked' : ''} /><span><strong></strong><small></small></span>`;
    lab.querySelector('strong').textContent = st.title;
    lab.querySelector('small').textContent = st.short;
    lab.querySelector('input').addEventListener('change', () => setMode(m));
    modes.append(lab);
  }
  $('in-alt').addEventListener('input', (e) => setTarget({ altitudeFt: Number(e.target.value) }));
  $('in-kt').addEventListener('input', (e) => setTarget({ kcas: Number(e.target.value) }));
  $('in-rate').addEventListener('change', (e) => setTarget({ rateFpm: Number(e.target.value) }));
  document.querySelectorAll('[data-alt]').forEach(b => b.addEventListener('click', () =>
    setTarget({ altitudeFt: Math.max(1000, Math.min(9000, flight.target.altitudeFt + Number(b.dataset.alt))) })));
  document.querySelectorAll('input[name="tscale"]').forEach(r => r.addEventListener('change', () => { timeScale = Number(r.value); }));
  $('btn-reset').addEventListener('click', () => { resetFlight(); setMode('normal'); });

  ui.guide = createGuide($('guide'), lesson.guided, { runActions, setFocus: (keys) => { focus = keys; } });
  $('guide').addEventListener('guide-done', () => selectTab('t-check', { focusTab: true }));
  createQuiz($('quiz'), lesson.quiz, { onResult: (r) => {
    window.apexTrack?.('systems_lab_quiz_completed', { lab: 'pitot-static', lab_version: manifest.version, score: r.score, total: r.total, passed: r.passed });
    recordLabAttempt('pitot-static', manifest.version, r);   // self-check only, never ACS evidence
  } });
  recordLabView('pitot-static');

  $('btn-find-pitot').addEventListener('click', () => { startViewer(); ui.viewer?.ready && ui.viewer.focusComponent('PITOT_MAST_L'); });
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => ui.viewer?.setView(b.dataset.view)));
  $('part-select').addEventListener('change', (e) => (e.target.value ? ui.viewer?.focusComponent(e.target.value) : ui.viewer?.select(null)));

  wireTabs();
  syncControls();
  render(flight.snapshot());
  $('lab-gate').remove();
  $('main').hidden = false;
  const start = { aircraft: 't-aircraft', lab: 't-lab', guided: 't-guided', check: 't-check' }[location.hash.slice(1)] || 't-aircraft';
  selectTab(start);
  requestAnimationFrame((t) => { last = t; loop(t); });
  document.body.dataset.ready = 'true';
}

// Test and automation hooks (read-only state + the same actions the UI uses).
window.APEX_LAB = {
  get ready() { return document.body.dataset.ready === 'true'; },
  snapshot: () => flight.snapshot(),
  setTimeScale: (k) => { timeScale = k; },
  advance: (s) => render(flight.advance(s)),
  runActions, selectTab,
  viewer: () => ui.viewer,
};

boot().catch((err) => {
  console.error(err);
  const g = $('lab-gate');
  if (g) g.textContent = 'The Systems Lab could not load. Please refresh, or go back to the portal.';
});
