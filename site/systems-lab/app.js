// Apex Advantage Systems Lab: Pitot-Static (v0.2). Static ES module page; no build step.
// Modes (docs/systems-lab-v0.2/LEARNING_FRAMEWORK.md): Explore (Aircraft + Explore tabs), Learn (guided lesson),
// Check (knowledge check), Diagnose (scenarios; draft content, preview builds only until reviewed).
// Physics: lib/pitot-static-sim.js (APOS port, parity-tested). Content: content/pitot-static-lesson.json.
// Package (APOS export): packages/pitot-static/<version>/ (manifest, scenarios, GLB).
import { LiveFlight, MODES } from './lib/pitot-static-sim.js';
import { createAsi, createAltimeter, createVsi } from './lib/instruments.js';
import { createDiagram, createPressureBars } from './lib/diagram.js';
import { createGuide, createQuiz } from './lib/lesson.js';
import { createDiagnose } from './lib/diagnose.js';
import { recordLabAttempt, recordLabView, recordScenarioAttempt, lessonSession, nextLessonState, resumePoint,
  loadAllProgress, learningLevels } from './lib/progress.js';
import { requireSession, loadRegistry, labEntry, applyModeGates, animationLoop, revealTab } from './lib/shell.js';
import { labTracker } from './lib/track.js';

const PKG = '/systems-lab/packages/pitot-static/0.1.0';
const LESSON_URL = '/systems-lab/content/pitot-static-lesson.json';
const LAB_ID = 'pitot-static';
const LESSON_ID = 'guided';
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const partName = (n) => n.replace(/_L$/, ' (left)').replace(/_R$/, ' (right)').replaceAll('_', ' ').toLowerCase();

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
    else if (a.type === 'advance') render(flight.advance(a.seconds));   // diagnose setups: jump ahead in sim time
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

// Runs only while the page is visible; the instruments update only while the workspace is on screen.
function frame(dt) {
  if (!$('workspace').hidden) render(flight.advance(dt * timeScale));
}

// ------------------------------------------------------------------------------------------- tabs
const TABS = ['t-aircraft', 't-lab', 't-guided', 't-check', 't-diagnose'];
const visibleTabs = () => TABS.filter((t) => !$(t).hidden);
const MODE_OF = { 't-aircraft': 'explore', 't-lab': 'explore', 't-guided': 'learn', 't-check': 'check', 't-diagnose': 'diagnose' };
function selectTab(id, { focusTab = false } = {}) {
  for (const t of TABS) {
    const tab = $(t), on = t === id;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !on;
  }
  $('workspace').hidden = !(id === 't-lab' || id === 't-guided' || id === 't-diagnose');
  $('main').dataset.tab = id;
  revealTab($(id));
  if (focusTab) $(id).focus();
  if (id === 't-aircraft') startViewer(); else ui.viewer?.pause();
  if (id === 't-aircraft') ui.viewer?.resume();
  if (id === 't-guided' && !ui.guideStarted) { startGuide(); ui.guideStarted = true; }
  else if (id === 't-guided') ui.guide.show(ui.guide.index);
  if (id === 't-lab' || id === 't-diagnose') focus = [];
  labTracker.once('systems_lab_mode_entered', { lab: LAB_ID, mode: MODE_OF[id] });
  history.replaceState(null, '', `#${HASH_OF[id]}`);
}
function wireTabs() {
  for (const t of TABS) $(t).addEventListener('click', () => selectTab(t));
  document.querySelector('.lab-tabs').addEventListener('keydown', (e) => {
    const tabs = visibleTabs();
    const i = tabs.indexOf(document.activeElement.id);
    if (i < 0) return;
    const j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
    if (j >= 0) { e.preventDefault(); selectTab(tabs[j], { focusTab: true }); }
  });
  document.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => selectTab(b.dataset.goto, { focusTab: true })));
}

// ------------------------------------------------------------------------------------------- 3-D aircraft (lazy)
function startViewer() {
  if (ui.viewerStarted) return;
  ui.viewerStarted = true;
  const status = $('viewer-status');
  const gl = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } })();
  if (!gl) { showViewerFallback('3-D view needs WebGL, which this browser has turned off.'); return; }
  import('./lib/viewer3d.js').then(({ createAircraftViewer }) => {
    ui.viewer = createAircraftViewer({
      canvas: $('viewer-canvas'), glbUrl: `${PKG}/model/pa28-140.glb`,
      onReady: () => {
        status.hidden = true;
        const sel = $('part-select');
        for (const n of ui.viewer.components()) sel.append(new Option(partName(n), n));
      },
      onError: () => { showViewerFallback('The aircraft model could not load.'); },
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
  }).catch(() => { showViewerFallback('The 3-D view could not start.'); });
}

// Text alternative when 3-D is unavailable: the essential facts the model would show, from the reviewed lesson.
function showViewerFallback(reason) {
  const status = $('viewer-status');
  status.hidden = false;
  status.classList.add('viewer__status--fallback');
  status.replaceChildren();
  const p = document.createElement('p');
  p.textContent = `${reason} Everything else in the lab still works. What the model shows:`;
  const ul = document.createElement('ul');
  for (const note of Object.values(lesson.components)) ul.append(Object.assign(document.createElement('li'), { textContent: note }));
  status.append(p, ul);
  document.body.dataset.webgl = 'unavailable';
}

// ------------------------------------------------------------------------------------------- Learn: resume
async function startGuide() {
  const saved = await ui.progress.load();
  if (saved === undefined) return; // The account changed while loading.
  const r = resumePoint(saved, { stepCount: ui.guide.count, contentVersion: lesson.version });
  ui.lessonState = saved && saved.content_version === lesson.version ? saved : (saved ? { completed: saved.completed } : null);
  if (r.resumed) {
    $('guide-resume').hidden = false;
    $('guide-resume').textContent = `Welcome back: resuming at step ${r.stepIndex + 1} of ${ui.guide.count}.`;
    labTracker.once('systems_lab_lesson_resumed', { lab: LAB_ID, lesson: LESSON_ID, step: r.stepIndex + 1 });
  } else {
    labTracker.once('systems_lab_lesson_started', { lab: LAB_ID, lesson: LESSON_ID });
  }
  ui.guide.show(r.stepIndex);
  ui.guideReady = true;
}

function onGuideStep(i) {
  if (!ui.guideReady) return;
  const state = nextLessonState(ui.lessonState, { stepIndex: i, stepCount: ui.guide.count, contentVersion: lesson.version });
  if (state.completed && !ui.lessonState?.completed) labTracker.once('systems_lab_lesson_completed', { lab: LAB_ID, lesson: LESSON_ID });
  ui.lessonState = state;
  ui.progress.save(state);
}

// ------------------------------------------------------------------------------------------- Diagnose
async function startDiagnose(lab) {
  const file = await fetch(lab.modes.diagnose.content).then((r) => r.json());
  const progress = await loadAllProgress();
  const levels = () => learningLevels({ labId: LAB_ID, lessonId: LESSON_ID, scenarioIds: file.scenarios.map((s) => s.id) }, progress);
  ui.diagnose = createDiagnose($('diagnose'), file, {
    status: (id) => levels().scenarioStatus[id],
    setup: async (s) => { setTimeScale(1); runActions(s.setup); focus = s.watch || ['asi', 'altimeter', 'vsi']; },
    onStart: (s) => labTracker.once('systems_lab_scenario_started', { lab: LAB_ID, scenario: s.id }),
    onComplete: (s, r) => {
      labTracker.always('systems_lab_scenario_completed', { lab: LAB_ID, scenario: s.id, content_version: file.version, score: r.score, total: r.total, passed: r.passed });
      progress.attempts.unshift({ lab_id: LAB_ID, attempt_type: 'diagnostic_scenario', item_id: s.id, passed: r.passed, completed_at: new Date().toISOString() });
      recordScenarioAttempt(LAB_ID, file.version, s.id, r);   // self-check only, never ACS evidence
    },
  });
}

function setTimeScale(k) {
  timeScale = k;
  const r = document.querySelector(`input[name="tscale"][value="${k}"]`);
  if (r) r.checked = true;
}

const HASH_OF = { 't-aircraft': 'aircraft', 't-lab': 'explore', 't-guided': 'learn', 't-check': 'check', 't-diagnose': 'diagnose' };
// v0.1 hashes (#lab, #guided) still open the same tabs.
const TAB_OF_HASH = { aircraft: 't-aircraft', explore: 't-lab', lab: 't-lab', learn: 't-guided', guided: 't-guided', check: 't-check', diagnose: 't-diagnose' };

// ------------------------------------------------------------------------------------------- boot
async function boot() {
  const owner = await requireSession('systems-lab-pitot-static', 'systems_lab');
  if (!owner) return;
  ui.progress = lessonSession(LAB_ID, LESSON_ID, owner);
  window.addEventListener('online', () => ui.progress.retry());
  const [lessonRes, manifestRes, registry] = await Promise.all([fetch(LESSON_URL), fetch(`${PKG}/manifest.json`), loadRegistry()]);
  lesson = await lessonRes.json();
  const manifest = await manifestRes.json();
  const lab = labEntry(registry, LAB_ID);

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

  ui.guide = createGuide($('guide'), lesson.guided, { runActions, setFocus: (keys) => { focus = keys; },
    objectives: lab.modes.learn.objectives, onStep: onGuideStep });
  $('guide').addEventListener('guide-done', () => selectTab('t-check', { focusTab: true }));
  createQuiz($('quiz'), lesson.quiz, { onResult: (r) => {
    labTracker.always('systems_lab_quiz_completed', { lab: LAB_ID, lab_version: manifest.version, score: r.score, total: r.total, passed: r.passed });
    recordLabAttempt('pitot-static', manifest.version, r);   // self-check only, never ACS evidence
  } });
  recordLabView(LAB_ID);
  const shownModes = applyModeGates(lab);
  if (shownModes.includes('diagnose')) startDiagnose(lab).catch((e) => { console.warn('Diagnose unavailable', e); $('t-diagnose').hidden = true; });

  $('btn-find-pitot').addEventListener('click', () => { startViewer(); ui.viewer?.ready && ui.viewer.focusComponent('PITOT_MAST_L'); });
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => ui.viewer?.setView(b.dataset.view)));
  $('part-select').addEventListener('change', (e) => (e.target.value ? ui.viewer?.focusComponent(e.target.value) : ui.viewer?.select(null)));

  wireTabs();
  syncControls();
  render(flight.snapshot());
  $('lab-gate').remove();
  $('main').hidden = false;
  const wanted = TAB_OF_HASH[location.hash.slice(1)];
  selectTab(wanted && !$(wanted).hidden ? wanted : 't-aircraft');
  ui.loop = animationLoop(frame);
  labTracker.once('systems_lab_opened', { lab: LAB_ID, version: manifest.version });
  document.body.dataset.ready = 'true';
}

// Test and automation hooks (read-only state + the same actions the UI uses).
window.APEX_LAB = {
  get ready() { return document.body.dataset.ready === 'true'; },
  snapshot: () => flight.snapshot(),
  setTimeScale,
  advance: (s) => render(flight.advance(s)),
  runActions, selectTab,
  viewer: () => ui.viewer,
  diagnose: () => ui.diagnose,
};

// Release WebGL and stop the loop when leaving the page (back/forward cache or navigation to another lab).
window.addEventListener('pagehide', () => { ui.loop?.stop(); ui.viewer?.dispose?.(); });

boot().catch((err) => {
  console.error(err);
  const g = $('lab-gate');
  if (g) g.textContent = 'The Systems Lab could not load. Please refresh, or go back to the portal.';
});
