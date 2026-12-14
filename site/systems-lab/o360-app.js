// Systems Lab 002: Inside the Engine (Lycoming O-360-A4M), four-stroke candidate (v0.2).
// Modes (docs/systems-lab-v0.2/LEARNING_FRAMEWORK.md): Explore (engine + transport), Learn (shared guided lesson),
// Check (knowledge check), Diagnose (draft scenarios, preview builds only), plus Sources & limits.
import { createCycle, norm720 } from './lib/o360-cycle.js';
import { createGuide, createQuiz } from './lib/lesson.js';
import { createDiagnose } from './lib/diagnose.js';
import { recordLabAttempt, recordLabView, recordScenarioAttempt, lessonSession, nextLessonState, resumePoint,
  loadAllProgress, learningLevels } from './lib/progress.js';
import { requireSession, loadRegistry, labEntry, applyModeGates, animationLoop, webglAvailable, prefersReducedMotion, revealTab } from './lib/shell.js';
import { labTracker } from './lib/track.js';
import { currentContext } from './lib/release.js';

const PKG = '/systems-lab/packages/o360-engine/0.1.1';
const LESSON_URL = '/systems-lab/content/o360-four-stroke-lesson.json';
const COMPONENTS_URL = '/systems-lab/content/o360-four-stroke-components.json';
// "Why it matters" callouts (LAB002-R3): draft, pending instructor acceptance, so shown on preview hosts only and
// not in the release packager's allowlist (content/labs.json). Kept out of the approved lesson file on purpose.
const CALLOUTS_URL = '/systems-lab/content/o360-four-stroke-callouts.json';
const LAB_ID = 'o360-four-stroke';
const LESSON_ID = 'guided';
// Explore opens at 90 degrees of cylinder 1's cycle: mid-intake in the simplified strokes, and in the valve-events
// view the intake valve is near full lift while the exhaust valve is closed (it closes 20 degrees after TDC).
// Verified by test/systems-lab/o360-r3.test.mjs. The transport still reaches every angle of the 720-degree cycle.
export const EXPLORE_START_CRANK = 90;
const BASE_DEG_PER_S = 90;                 // 1x = one 720-degree cycle in 8 s (deliberately slow, not engine rpm)
const $ = (id) => document.getElementById(id);
const reducedMotion = prefersReducedMotion();

const sim = { crank: 0, playing: false, speed: 0.25, lastPhase: null };
const ui = {};
let cycle, view, lesson, manifest, parts, callouts;

function focusCyl() { return view.focus === 'all' ? cycle.model.firing_order[0] : view.focus; }

function render() {
  const state = cycle.engineState(sim.crank);
  view.update(state);
  const cs = state.cylinders.find((c) => c.cylinder === focusCyl());
  const ph = lesson.phases[cs.phase];
  $('crank-out').textContent = `${Math.round(state.crank_deg)}°`;
  $('crank').value = String(Math.round(state.crank_deg));
  $('local-out').textContent = `${Math.round(cs.local_deg)}° of 720°`;
  $('focus-name').textContent = `Cylinder ${cs.cylinder}`;
  $('phase-title').textContent = ph.title;
  $('phase-title').dataset.phase = cs.phase;
  $('phase-card').dataset.phase = cs.phase;
  $('phase-short').textContent = ph.short;
  $('valve-in').textContent = cs.intake_lift > 0 ? 'open' : 'closed';
  $('valve-in').dataset.open = cs.intake_lift > 0;
  $('valve-ex').textContent = cs.exhaust_lift > 0 ? 'open' : 'closed';
  $('valve-ex').dataset.open = cs.exhaust_lift > 0;
  $('piston-dir').textContent = cs.moving_in ? 'toward the crankshaft' : 'toward the cylinder head';
  $('overlap').hidden = !cs.overlap;
  $('sparked').hidden = !cs.burning;
  for (const c of state.cylinders) {
    const cell = $(`all-${c.cylinder}`);
    cell.textContent = lesson.phases[c.phase].title;
    cell.dataset.phase = c.phase;
  }
  const x = (cs.local_deg / 720) * 100;
  $('tl-now').setAttribute('x1', x); $('tl-now').setAttribute('x2', x);
  if (sim.lastPhase !== `${cs.cylinder}:${cs.phase}`) {
    sim.lastPhase = `${cs.cylinder}:${cs.phase}`;
    $('phase-explain').textContent = ph.explain;
    $('phase-source').textContent = `Source: ${ph.source}`;
    const why = callouts?.phases?.[cs.phase];
    $('phase-why').hidden = !why;
    $('phase-why-text').textContent = why || '';
    $('phase-live').textContent = `Cylinder ${cs.cylinder}: ${ph.title} stroke.`;
    cuePhaseChange();
  }
}

// A short fade on the stroke card when the stroke changes, so the change is noticed without reading every line.
function cuePhaseChange() {
  if (reducedMotion) return;
  const card = $('phase-card');
  card.classList.remove('o360-phase--changed');
  void card.offsetWidth;            // restart the animation
  card.classList.add('o360-phase--changed');
}

function setPlaying(on) {
  sim.playing = on;
  $('btn-play').textContent = on ? 'Pause' : 'Play';
  $('btn-play').setAttribute('aria-pressed', String(on));
}

function frame(dt) {
  if (!sim.playing) return;
  sim.crank = norm720(sim.crank + dt * BASE_DEG_PER_S * sim.speed);
  render();
}

function setPressed(groupSel, value, attr) {
  document.querySelectorAll(groupSel).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value))));
}

function runActions(actions = []) {
  for (const a of actions) {
    if ('view' in a) { view.setView(a.view); setPressed('[data-view-mode]', a.view, 'viewMode'); }
    if ('focus' in a) { view.setFocus(a.focus); $('focus').value = String(a.focus); sim.lastPhase = null; }
    if ('timing' in a) { setTiming(a.timing); }
    if ('crank' in a) { sim.crank = norm720(a.crank); }
    if ('speed' in a) { sim.speed = a.speed; $('speed').value = String(a.speed); }
    if ('pause' in a) setPlaying(!a.pause && !reducedMotion);
  }
  render();
}

function setTiming(t) {
  view.setTiming(t);
  $('timeline').dataset.timing = t;
  setPressed('[data-timing]', t, 'timing');
  $('timing-explain').textContent = lesson.timing_modes[t].explain + (lesson.timing_modes[t].source ? ` (${lesson.timing_modes[t].source})` : '');
}

function buildTimeline() {
  // 0..100 viewBox units across one 720-degree cycle of the focused cylinder
  const pct = (d) => (d / 720) * 100;
  const svg = $('timeline');
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, attrs) => { const e = document.createElementNS(NS, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  // Stroke names sit in an HTML row above the bars: SVG text would be stretched by preserveAspectRatio="none".
  const labels = $('tl-labels');
  ['intake', 'compression', 'power', 'exhaust'].forEach((p, i) => {
    svg.append(el('rect', { x: pct(i * 180), y: 0, width: pct(180), height: 10, class: `tl-phase tl-phase--${p}` }));
    labels.append(Object.assign(document.createElement('span'), { textContent: lesson.phases[p].title, className: `o360-tl__label o360-tl__label--${p}` }));
  });
  const band = (open, close, y, cls) => {
    if (close >= open) svg.append(el('rect', { x: pct(open), y, width: pct(close - open), height: 4, class: cls }));
    else { svg.append(el('rect', { x: pct(open), y, width: pct(720 - open), height: 4, class: cls }));
      svg.append(el('rect', { x: 0, y, width: pct(close), height: 4, class: cls })); }
  };
  band(...cycle.events.intake, 12, 'tl-valve tl-valve--in');
  band(...cycle.events.exhaust, 17, 'tl-valve tl-valve--ex');
  svg.append(el('line', { x1: pct(cycle.sparkLocal), x2: pct(cycle.sparkLocal), y1: 0, y2: 21, class: 'tl-spark' }));
  for (const d of [0, 180, 360, 540, 720]) svg.append(el('line', { x1: pct(d), x2: pct(d), y1: 0, y2: 21, class: 'tl-dc' }));
  svg.append(el('line', { id: 'tl-now', x1: 0, x2: 0, y1: -1, y2: 22, class: 'tl-now' }));
}

const TAB_MODE = { 't-engine': 'explore', 't-guided': 'learn', 't-check': 'check', 't-diagnose': 'diagnose', 't-about': 'sources' };
function selectTab(id, { user = false } = {}) {
  document.querySelectorAll('.lab-tab').forEach((t) => {
    const on = t.id === id;
    t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  });
  // Narrow screens use this to drop whatever the selected tab does not need (o360.css), so lesson text sits
  // right under the (sticky) engine instead of below the whole control column.
  $('main').dataset.tab = id;
  revealTab($(id));
  if (user) bringWorkspaceIntoView(id);
  if (id === 't-guided' && !ui.guideStarted) { ui.guideStarted = true; startGuide(); }
  if (TAB_MODE[id] !== 'sources') labTracker.once('systems_lab_mode_entered', { lab: LAB_ID, mode: TAB_MODE[id] });
}

// When the student picks a tab, bring that tab's workspace up to just under the (sticky) tab bar, whether they were
// reading the introduction above it or were far down the previous tab.
function bringWorkspaceIntoView(id) {
  const first = ['t-check', 't-about'].includes(id) ? $($(id).getAttribute('aria-controls')) : document.querySelector('.o360-stage');
  const tabs = document.querySelector('.lab-tabs');
  const below = (parseFloat(getComputedStyle(tabs).top) || 0) + tabs.offsetHeight;   // where the bar sits once pinned
  const delta = first.getBoundingClientRect().top - below - 8;
  if (Math.abs(delta) > 2) window.scrollBy({ top: delta, behavior: reducedMotion ? 'instant' : 'smooth' });
}

function wire() {
  document.querySelectorAll('.lab-tab').forEach((t) => t.addEventListener('click', () => selectTab(t.id, { user: true })));
  document.querySelector('.lab-tabs').addEventListener('keydown', (e) => {
    const tabs = [...document.querySelectorAll('.lab-tab')].filter((t) => !t.hidden);
    const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const n = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (n !== null) { e.preventDefault(); selectTab(tabs[n].id, { user: true }); tabs[n].focus({ preventScroll: true }); }
  });
  $('btn-play').addEventListener('click', () => setPlaying(!sim.playing));
  $('btn-back').addEventListener('click', () => { setPlaying(false); sim.crank = norm720(sim.crank - 5); render(); });
  $('btn-fwd').addEventListener('click', () => { setPlaying(false); sim.crank = norm720(sim.crank + 5); render(); });
  $('crank').addEventListener('input', (e) => { setPlaying(false); sim.crank = Number(e.target.value); render(); });
  $('speed').addEventListener('change', (e) => { sim.speed = Number(e.target.value); });
  $('focus').addEventListener('change', (e) => { view.setFocus(e.target.value); sim.lastPhase = null; render(); });
  document.querySelectorAll('[data-view-mode]').forEach((b) => b.addEventListener('click', () => runActions([{ view: b.dataset.viewMode }])));
  document.querySelectorAll('[data-timing]').forEach((b) => b.addEventListener('click', () => runActions([{ timing: b.dataset.timing }])));
  document.querySelectorAll('[data-camera]').forEach((b) => b.addEventListener('click', () => view.frame(b.dataset.camera)));
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => { selectTab(b.dataset.goto, { user: true }); $(b.dataset.goto).focus({ preventScroll: true }); }));
  $('part-select').addEventListener('change', (e) => { if (e.target.value) onSelect({ kind: e.target.value, cylinder: null }); });
}

// Part details: the draft component file (function, relationships, source) on preview builds; otherwise the
// one-line notes from the candidate lesson.
function partInfo(kind) {
  const d = parts?.components?.[kind];
  if (d) return d;
  const text = lesson.components[kind];
  if (!text) return null;
  const desc = text.split(':').slice(1).join(':').trim();
  return { name: text.split(':')[0], function: desc.charAt(0).toUpperCase() + desc.slice(1) };
}

function onSelect(part) {
  const info = partInfo(part.kind);
  if (!info) return;
  $('part-title').textContent = part.cylinder ? `${info.name} (cylinder ${part.cylinder})` : info.name;
  $('part-desc').textContent = info.function;
  $('part-rel').hidden = !info.relationships;
  $('part-rel').textContent = info.relationships || '';
  $('part-src').hidden = !info.source;
  $('part-src').textContent = info.source ? `Source: ${info.source}` : '';
  $('part-select').value = part.kind;
  view.highlight?.(part);
  if (part.cylinder) { view.setFocus(part.cylinder); $('focus').value = String(part.cylinder); sim.lastPhase = null; render(); }
}

// ------------------------------------------------------------------------------------------- Learn (shared guide)
async function startGuide() {
  const saved = await ui.progress.load();
  if (saved === undefined) return; // The account changed while loading.
  const r = resumePoint(saved, { stepCount: ui.guide.count, contentVersion: lesson.version });
  ui.lessonState = saved && saved.content_version === lesson.version ? saved : (saved ? { completed: saved.completed } : null);
  if (r.resumed) {
    $('guide-resume').hidden = false;
    $('guide-resume').textContent = `Welcome back: resuming at step ${r.stepIndex + 1} of ${ui.guide.count}.`;
    const obj = $('guide').querySelector('.guide__objectives');
    if (obj) obj.open = false;      // returning students already saw the objectives: lead with the step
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
    setup: async (s) => runActions(s.setup),
    onStart: (s) => { if (!s.simulated && s.setup) runActions(s.setup); labTracker.once('systems_lab_scenario_started', { lab: LAB_ID, scenario: s.id }); },
    onComplete: (s, r) => {
      labTracker.always('systems_lab_scenario_completed', { lab: LAB_ID, scenario: s.id, content_version: file.version, score: r.score, total: r.total, passed: r.passed });
      progress.attempts.unshift({ lab_id: LAB_ID, attempt_type: 'diagnostic_scenario', item_id: s.id, passed: r.passed, completed_at: new Date().toISOString() });
      recordScenarioAttempt(LAB_ID, file.version, s.id, r);   // self-check only, never ACS evidence
    },
  });
}

function fillText() {
  $('lab-title').textContent = lesson.title;
  $('lab-subtitle').textContent = lesson.subtitle;
  $('lab-disclaimer').textContent = lesson.disclaimer;
  $('candidate').textContent = `${manifest.review.asset_label} · ${manifest.review.status}`;
  $('approx-list').replaceChildren(...manifest.approximations.map((t) => Object.assign(document.createElement('li'), { textContent: t })));
  const conf = Object.entries(manifest.spec).filter(([, v]) => v.status === 'confirmed');
  const pend = Object.entries(manifest.spec).filter(([, v]) => v.status === 'pending');
  const SPEC_LABELS = { type: 'Type', bore_in: 'Bore (in)', stroke_in: 'Stroke (in)', displacement_cuin: 'Displacement (cu in)',
    compression_ratio: 'Compression ratio (:1)', rated_power: 'Rated power', spark_timing_btc_deg: 'Spark timing (degrees before top centre)',
    ignition: 'Ignition', carburetor: 'Carburetor', dry_weight_lb: 'Dry weight (lb)', a4m_variant: 'The -A4M variant',
    rotation: 'Crankshaft rotation', firing_order: 'Firing order', cylinder_numbering: 'Cylinder numbering' };
  const row = ([k, v]) => { const li = document.createElement('li'); li.innerHTML = `<strong></strong> <span></span> <em></em>`;
    li.querySelector('strong').textContent = (SPEC_LABELS[k] || k.replaceAll('_', ' ')) + ':'; li.querySelector('span').textContent = Array.isArray(v.value) ? v.value.join('-') : String(v.value);
    li.querySelector('em').textContent = `(${v.source})`; return li; };
  $('spec-confirmed').replaceChildren(...conf.map(row));
  // When every engine fact is verified, show the release steps still open instead of an empty list.
  const GATE_TEXT = { tcds_latest_compared: 'Comparison with the latest FAA type certificate data sheet (E-286 Revision 21).',
    instructor_technical_review: 'Instructor technical review of the whole lab.' };
  const gates = (manifest.review.open_gates || []).map((g) => { const li = document.createElement('li'); li.textContent = GATE_TEXT[g] || g; return li; });
  $('spec-pending').replaceChildren(...(pend.length ? pend.map(row) : gates));
  $('guided-heading').textContent = lesson.guided.title;
  $('timeline-why').hidden = !callouts?.timeline;
  $('timeline-why-text').textContent = callouts?.timeline || '';
  $('hero-steps').textContent = `${lesson.guided.steps.length} short steps, then a ${lesson.quiz.questions.length}-question check`;
  $('quiz-heading').textContent = lesson.quiz.title;
  const sel = $('part-select');
  for (const kind of Object.keys(lesson.components)) sel.append(new Option(partInfo(kind).name, kind));
}

// Text-and-diagram mode when WebGL is unavailable: the transport, stroke panel, timeline and cylinder table all
// work without 3-D, so the lesson, check and scenarios stay usable.
function textOnlyView() {
  let focus = 1;
  return { update() {}, setView() {}, setTiming() {}, frame() {}, highlight() {}, dispose() {},
    setFocus(f) { focus = f === 'all' ? 'all' : Number(f); }, get focus() { return focus; } };
}

async function engineView(lab) {
  if (!webglAvailable()) return null;
  try {
    const { createEngineView } = await import('./lib/engine3d.js');
    return createEngineView($('engine-canvas'), { manifest, cycle, onSelect, reducedMotion });
  } catch (e) { console.warn('3-D engine unavailable', e); return null; }
}

async function boot() {
  const owner = await requireSession('systems-lab-o360-engine');
  if (!owner) return;
  ui.progress = lessonSession(LAB_ID, LESSON_ID, owner);
  window.addEventListener('online', () => ui.progress.retry());
  const registry = await loadRegistry();
  const lab = labEntry(registry, LAB_ID);
  const showDraft = applyModeGates(lab);
  [manifest, lesson, parts, callouts] = await Promise.all([
    fetch(`${PKG}/manifest.json`).then((r) => r.json()),
    fetch(LESSON_URL).then((r) => r.json()),
    // Draft part details follow the same gate as the other draft content.
    (showDraft.includes('diagnose') ? fetch(COMPONENTS_URL).then((r) => r.json()).catch(() => null) : Promise.resolve(null)),
    (currentContext().preview ? fetch(CALLOUTS_URL).then((r) => (r.ok ? r.json() : null)).catch(() => null) : Promise.resolve(null)),
  ]);
  cycle = createCycle(manifest.model);
  $('lab-gate').hidden = true; $('main').hidden = false;
  fillText();
  view = await engineView(lab);
  if (!view) {
    view = textOnlyView();
    document.body.dataset.webgl = 'unavailable';
    $('engine-canvas').hidden = true;
    $('viewer-status').textContent = '3-D view unavailable in this browser. The crankshaft controls, stroke panel, timeline and cylinder table below show the same cycle.';
    $('viewer-status').classList.add('viewer__status--fallback');
  } else {
    $('viewer-status').hidden = true;
  }
  buildTimeline(); wire();
  ui.guide = createGuide($('guide'), lesson.guided, { runActions, objectives: lab.modes.learn.objectives, onStep: onGuideStep,
    finishLabel: 'Go to the knowledge check' });
  // Phones: objectives start collapsed (one tap to open) so the first step is visible under the pinned engine.
  if (window.matchMedia('(max-width: 979px)').matches) { const obj = $('guide').querySelector('.guide__objectives'); if (obj) obj.open = false; }
  $('guide').addEventListener('guide-done', () => { selectTab('t-check', { user: true }); $('t-check').focus({ preventScroll: true }); });
  createQuiz($('quiz'), lesson.quiz, { onResult: (r) => {
    labTracker.always('systems_lab_quiz_completed', { lab: LAB_ID, lab_version: manifest.version, score: r.score, total: r.total, passed: r.passed });
    recordLabAttempt(LAB_ID, manifest.version, r);   // self-check only, never ACS evidence
  } });
  if (showDraft.includes('diagnose')) startDiagnose(lab).catch((e) => { console.warn('Diagnose unavailable', e); $('t-diagnose').hidden = true; });
  setTiming('simplified');
  runActions([{ view: 'cutaway' }, { focus: 1 }, { crank: EXPLORE_START_CRANK }]);
  setPlaying(!reducedMotion);
  ui.loop = animationLoop(frame);
  selectTab('t-engine');
  labTracker.once('systems_lab_opened', { lab: LAB_ID, version: manifest.version });
  recordLabView(LAB_ID);
  document.body.dataset.ready = 'true';
}

// Test and automation hooks (read-only state + the same actions the UI uses).
window.APEX_O360 = {
  get ready() { return document.body.dataset.ready === 'true'; },
  state: () => cycle.engineState(sim.crank),
  runActions, selectTab,
  diagnose: () => ui.diagnose,
  renderInfo: () => view?.info ?? null,
};

window.addEventListener('pagehide', () => { ui.loop?.stop(); view?.dispose?.(); });

boot().catch((e) => { console.error(e); $('lab-gate').hidden = false; $('lab-gate').textContent = 'The lab could not load. Please refresh, or return to the portal.'; });
