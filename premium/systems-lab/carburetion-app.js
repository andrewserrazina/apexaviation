// Systems Lab 003: Carburetion (review candidate). Explore, Learn, Check and Diagnose over one shared model.
// Page wiring only: the model is lib/carb-sim.js, the drawings are lib/carb-diagram.js and lib/carb3d.js, Learn and
// Check use lib/lesson.js, Diagnose uses lib/diagnose.js, and lab-specific words come from content/.
// The candidate writes nothing: no progress, no analytics, no readiness.
import { DEFAULT_INPUTS, initialState, advance, applyActions, derive } from './lib/carb-sim.js';
import { carbSvg } from './lib/carb-diagram.js';
import { createCarbView } from './lib/carb3d.js';
import { createGuide, createQuiz } from './lib/lesson.js';
import { createDiagnose } from './lib/diagnose.js';
import { requireSession, applyModeGates, animationLoop, webglAvailable, prefersReducedMotion, revealTab } from './lib/shell.js';

const CONTENT_URL = '/systems-lab/content/carburetion.json';
const CANDIDATES_URL = '/systems-lab/content/candidates.json';
const LAB_ID = 'carburetion';
const READOUTS = ['airflow', 'venturiDrop', 'fuelFlow', 'needle', 'mixtureBand', 'airPath', 'heatSupply', 'ice', 'rpmTrend', 'engine'];
const BARS = { airflow: 'airflow', venturiDrop: 'venturiDrop', fuelFlow: 'fuelFlow', needle: 'needleOpening', heatSupply: 'heatSupply', ice: 'ice' };
const $ = (id) => document.getElementById(id);
const reducedMotion = prefersReducedMotion();

let content, lesson;
let inputs = { ...DEFAULT_INPUTS };
let state = initialState(inputs);
let three = null;
// paused: the student stopped time. held: a lesson step or scenario holds the model still; flow animation goes on.
const ui = { tab: 't-explore', mode: 'cutaway', render: 'diagram', selected: null, paused: false, held: false, drawn: '', hud: '', message: '', dash: 0, acc: 0 };
const HUD = ['engine', 'rpmTrend', 'ice', 'mixtureBand'];

const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
const json = async (url) => { const r = await fetch(url); if (!r.ok) throw new Error(`${url} ${r.status}`); return r.json(); };

const partName = (id) => `${content.components[id].number}. ${content.components[id].name}`;

// The strip under the drawing repeats the key readings where they stay in sight on a phone.
// It is hidden from screen readers: the same words are in the readings list.
function renderHud(view) {
  const chips = HUD.map((k) => `${content.readouts[k].label}: ${content.readouts[k].values[view.words[k]]}`);
  const key = chips.join('|');
  if (key === ui.hud) return;
  ui.hud = key;
  $('hud').replaceChildren(...chips.map((textContent) => Object.assign(document.createElement('span'), { textContent, className: 'carb-chip' })));
}

function render(dt = 0) {
  const view = derive(state, inputs);
  renderHud(view);
  for (const k of READOUTS) {
    text($(`r-${k}`), content.readouts[k].values[view.words[k]]);
    if (BARS[k]) $(`b-${k}`).style.width = `${Math.round(view.index[BARS[k]] * 100)}%`;
  }
  if (ui.message !== view.message) { ui.message = view.message; $('carb-message').textContent = content.messages[view.message]; }
  const risk = content.iceRisk[view.iceRisk];
  text($('ice-risk'), `${content.ui.iceRiskLabel}: ${risk.label}. ${risk.text}`);
  if (ui.render === '3d') { three.update(view, dt); return; }
  // Redraw only when something visible changed, so a tap is not lost to a rebuilt element.
  const key = [ui.mode, ui.selected, view.level.toFixed(2), view.ice.toFixed(2), inputs.throttle, inputs.mixture, inputs.carbHeat, view.engine].join('|');
  if (key !== ui.drawn) { ui.drawn = key; $('carb-diagram').innerHTML = carbSvg(view, content, { mode: ui.mode, selected: ui.selected }); }
  if (!reducedMotion && dt > 0) {
    ui.dash = (ui.dash + dt * (20 + view.airflow * 60)) % 24;
    for (const p of $('carb-diagram').querySelectorAll('.carb-flow')) p.style.strokeDashoffset = String(-ui.dash);
  }
}

function frame(dt) {
  if (!ui.paused && !ui.held) {
    ui.acc += dt * 1000;                                  // whole milliseconds only, the remainder is kept
    const ms = Math.floor(ui.acc);
    ui.acc -= ms;
    state = advance(state, inputs, ms);
  }
  render(ui.paused ? 0 : dt);
}

function set(change) {
  inputs = { ...inputs, ...change };
  syncControls();
  render();
}

function reset() {
  inputs = { ...DEFAULT_INPUTS };
  state = initialState(inputs);
  ui.acc = 0;
  syncControls();
  render();
}

/** Guided steps and scenarios: the model part is pure (applyActions), the rest is presentation. */
function runActions(actions = []) {
  ({ inputs, state } = applyActions({ inputs, state }, actions));
  for (const a of actions) {
    if (a.view) setMode(a.view);
    if (a.part) select(a.part);
    if ('pause' in a) ui.held = a.pause;
  }
  syncControls();
  render();
}

function syncControls() {
  $('throttle').value = String(Math.round(inputs.throttle * 100));
  $('mixture').value = String(Math.round(inputs.mixture * 100));
  const words = content.controls;
  const ends = (v, c) => (v <= 0.05 ? c.low : v >= 0.99 ? c.high : `${Math.round(v * 100)}% of travel`);
  text($('o-throttle'), ends(inputs.throttle, words.throttle));
  text($('o-mixture'), ends(inputs.mixture, words.mixture));
  $('carbHeat').setAttribute('aria-pressed', String(inputs.carbHeat));
  text($('carbHeat'), inputs.carbHeat ? words.carbHeat.on : words.carbHeat.off);
  $('altitude').value = inputs.altitude;
  $('condition').value = inputs.condition;
}

function select(id) {
  const c = content.components[id];
  if (!c) return;
  ui.selected = id;
  $('selected-name').textContent = `${content.ui.selectedLabel}: ${partName(id)}`;
  $('selected-about').textContent = `. ${c.function}`;              // heard, not shown: the card below has it in full
  // A part that cannot be seen from outside opens the cutaway.
  if (c.internal && ui.mode === 'exterior') setMode('cutaway');
  $('part-title').textContent = `${c.number}. ${c.name}`;
  $('part-desc').textContent = c.function;
  $('part-watch').hidden = false;
  $('part-watch').textContent = `${content.ui.watchLabel}: ${c.watch}`;
  $('part-src').hidden = false;
  $('part-src').textContent = `${content.ui.sourceLabel}: ${content.sources.find((s) => s.id === c.source).title}`;
  for (const b of $('part-list').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.part === id));
  three?.highlight(id);
  render();
}

const press = (group, value) => { for (const b of $(group).children) b.setAttribute('aria-pressed', String(b.dataset.value === value)); };
function setMode(mode) { ui.mode = mode; press('seg-view', mode); three?.setMode(mode); render(); }
function setRender(kind) {
  ui.render = kind === '3d' && three ? '3d' : 'diagram';
  press('seg-render', ui.render);
  $('carb-canvas').hidden = ui.render !== '3d';
  $('carb-labels').hidden = ui.render !== '3d';
  $('carb-diagram').hidden = ui.render !== 'diagram';
  $('btn-view').hidden = ui.render !== '3d';
  $('gesture-hint').textContent = ui.render === '3d' ? content.ui.gestureHint : content.ui.diagramHint;
  ui.drawn = '';
  render();
}

function selectTab(id) {
  const leaving = ui.tab;
  ui.tab = id;
  for (const t of document.querySelectorAll('.lab-tab')) {
    const on = t.id === id;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  }
  $('carb-grid').hidden = id === 't-check' || id === 't-about';
  revealTab($(id));
  // A scenario's observations describe its own setup, so leaving Diagnose returns to the scenario list.
  if (leaving === 't-diagnose' && id !== leaving) ui.diagnose?.close();
  if (id === 't-explore') ui.held = false;
  if (id === 't-learn') ui.guide?.show(ui.guide.index);     // re-applies the step, so the model matches the text
  ui.drawn = '';
  render();
  // Every mode starts from its top: if the student has scrolled past where it begins, go back there.
  const start = $(id === 't-check' || id === 't-about' ? $(id).getAttribute('aria-controls') : 'carb-grid');
  if (id !== leaving && start.getBoundingClientRect().top < 64) start.scrollIntoView({ block: 'start' });
}

function segment(id, label, options, onPick) {
  const group = $(id);
  group.setAttribute('aria-label', label);
  group.replaceChildren(...options.map(([value, name]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    b.dataset.value = value;
    b.addEventListener('click', () => onPick(value));
    return b;
  }));
}

const item = (textContent) => Object.assign(document.createElement('li'), { textContent });

function buildTabs(entry) {
  for (const t of document.querySelectorAll('.lab-tab')) {
    t.textContent = t.dataset.mode ? entry.modes[t.dataset.mode].label : content.ui.modes.sources;
    t.addEventListener('click', () => selectTab(t.id));
  }
  applyModeGates(entry);
  document.querySelector('.lab-tabs').addEventListener('keydown', (e) => {
    const tabs = [...document.querySelectorAll('.lab-tab')].filter((t) => !t.hidden);
    const i = tabs.findIndex((t) => t.id === ui.tab);
    const n = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
    if (n !== null) { e.preventDefault(); selectTab(tabs[n].id); tabs[n].focus(); }
  });
}

function build() {
  const u = content.ui;
  $('lab-title').textContent = content.title;
  $('lab-subtitle').textContent = content.subtitle;
  $('lab-disclaimer').textContent = content.disclaimer;
  $('candidate-banner').textContent = u.candidateBanner;
  $('h-status').textContent = u.statusHeading;
  $('h-parts').textContent = u.partsHeading;
  $('h-approx').textContent = u.approximationsHeading;
  $('h-sources').textContent = u.sourcesHeading;
  $('index-note').textContent = u.indexNote;
  $('check-intro').textContent = u.checkIntro;
  $('part-title').textContent = u.partsHeading;
  $('part-desc').textContent = u.partsHint;
  $('approx-list').replaceChildren(...content.approximations.map(item));
  $('source-list').replaceChildren(...content.sources.map((s) => item(s.title)));
  $('review-status').textContent = content.review.status;
  $('readouts').replaceChildren(...READOUTS.map((k) => {
    const box = document.createElement('div');
    box.append(Object.assign(document.createElement('dt'), { textContent: content.readouts[k].label }),
      Object.assign(document.createElement('dd'), { id: `r-${k}` }));
    if (BARS[k]) {
      const bar = Object.assign(document.createElement('span'), { className: 'carb-bar' });
      bar.setAttribute('aria-hidden', 'true');                  // the word beside it carries the reading
      bar.append(Object.assign(document.createElement('i'), { id: `b-${k}` }));
      box.append(bar);
    }
    return box;
  }));
  for (const k of ['throttle', 'mixture', 'carbHeat', 'altitude', 'condition']) $(`l-${k}`).textContent = content.controls[k].label;
  for (const k of ['altitude', 'condition']) {
    $(k).replaceChildren(...Object.entries(content.controls[k].options).map(([v, name]) => new Option(name, v)));
    $(k).addEventListener('change', (e) => set({ [k]: e.target.value }));
  }
  for (const k of ['throttle', 'mixture']) $(k).addEventListener('input', (e) => set({ [k]: Number(e.target.value) / 100 }));
  $('carbHeat').addEventListener('click', () => set({ carbHeat: !inputs.carbHeat }));

  const parts = Object.entries(content.components).sort((a, b) => a[1].number - b[1].number);
  $('part-list').replaceChildren(...parts.map(([id, c]) => {
    const b = Object.assign(document.createElement('button'), { type: 'button' });
    b.dataset.part = id;
    b.setAttribute('aria-pressed', 'false');
    b.append(Object.assign(document.createElement('b'), { textContent: String(c.number) }), ` ${c.name}`);
    b.addEventListener('click', () => select(id));
    const li = document.createElement('li');
    li.append(b);
    return li;
  }));
  $('carb-diagram').addEventListener('click', (e) => { const p = e.target.closest('[data-part]'); if (p) select(p.dataset.part); });

  segment('seg-view', u.view.label, [['exterior', u.view.exterior], ['cutaway', u.view.cutaway]], setMode);
  segment('seg-render', u.view.label, [['3d', u.view.three], ['diagram', u.view.diagram]], setRender);
  press('seg-view', ui.mode);
  $('selected-name').textContent = u.noSelection;
  $('btn-view').textContent = u.resetView;
  $('btn-view').addEventListener('click', () => three?.resetView());

  const pauseLabel = () => { $('btn-pause').textContent = ui.paused ? u.resume : u.pause; $('btn-pause').setAttribute('aria-pressed', String(ui.paused)); };
  pauseLabel();
  $('btn-pause').addEventListener('click', () => { ui.paused = !ui.paused; pauseLabel(); });
  $('btn-skip').textContent = u.skip;
  $('btn-skip').addEventListener('click', () => { state = advance(state, inputs, 10000); render(); });
  $('btn-reset').textContent = u.reset;
  $('btn-reset').addEventListener('click', reset);
}

function buildLearning(entry) {
  $('guided-heading').textContent = lesson.guided.title;
  ui.guide = createGuide($('guide'), lesson.guided, { runActions, objectives: entry.modes.learn.objectives });
  $('guide').addEventListener('guide-done', () => { selectTab('t-check'); $('t-check').focus(); });
  $('quiz-heading').textContent = lesson.quiz.title;
  createQuiz($('quiz'), lesson.quiz);                          // self-check only: nothing is recorded
}

async function buildDiagnose(entry) {
  try {
    const file = await json(entry.modes.diagnose.content);
    ui.diagnose = createDiagnose($('diagnose'), file, { setup: async (s) => runActions(s.setup) });
  } catch (e) {
    console.warn('Diagnose unavailable', e);
    $('diagnose').textContent = content.ui.diagnoseUnavailable;
  }
}

async function startThree() {
  if (!webglAvailable()) return null;
  try {
    const words = { ...content.ui.diagramLabels, ice: content.readouts.ice.label, part: partName };
    return await createCarbView($('carb-canvas'), { onSelect: select, reducedMotion, layer: $('carb-labels'), text: words });
  } catch (e) { console.warn('3-D carburetor unavailable', e); return null; }
}

async function boot() {
  if (!(await requireSession('systems-lab-carburetion'))) return;
  const [words, candidates] = await Promise.all([json(CONTENT_URL), json(CANDIDATES_URL)]);
  content = words;
  const entry = candidates.candidates.find((c) => c.id === LAB_ID);
  lesson = await json(entry.modes.learn.content);
  $('lab-gate').hidden = true;
  $('main').hidden = false;
  build();
  buildTabs(entry);
  syncControls();
  setRender('diagram');
  $('carb-canvas').hidden = false;                 // the canvas needs a size before the renderer measures it
  three = await startThree();
  if (three) {
    setRender('3d');
  } else {
    document.body.dataset.webgl = 'unavailable';
    $('viewer-status').hidden = false;
    $('viewer-status').textContent = content.ui.fallback;
    $('seg-render').hidden = true;
    setRender('diagram');
  }
  buildLearning(entry);                            // the first step is applied when the Learn tab is opened
  await buildDiagnose(entry);
  const loop = animationLoop(frame);
  window.addEventListener('pagehide', () => { loop.stop(); three?.dispose(); });
  document.body.dataset.ready = 'true';
}

// Test and automation hooks: read-only state plus the same actions the controls use.
window.APEX_CARB = {
  get ready() { return document.body.dataset.ready === 'true'; },
  view: () => derive(state, inputs),
  set, select, setMode, setRender, selectTab, runActions,
  diagnose: () => ui.diagnose,
  skip: (ms) => { state = advance(state, inputs, ms); render(); },
};

boot().catch((e) => { console.error(e); $('lab-gate').hidden = false; $('lab-gate').textContent = 'The lab could not load. Please refresh, or return to the portal.'; });
