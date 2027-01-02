// Systems Lab 003: Carburetion, Explore (review candidate). Page wiring only: the model is lib/carb-sim.js, the
// drawings are lib/carb-diagram.js and lib/carb3d.js, and every student-facing word is content/carburetion.json.
// The candidate writes nothing: no progress, no analytics, no readiness.
import { DEFAULT_INPUTS, initialState, advance, derive } from './lib/carb-sim.js';
import { carbSvg } from './lib/carb-diagram.js';
import { createCarbView } from './lib/carb3d.js';
import { requireSession, animationLoop, webglAvailable, prefersReducedMotion } from './lib/shell.js';

const CONTENT_URL = '/systems-lab/content/carburetion.json';
const READOUTS = ['airflow', 'venturiDrop', 'fuelFlow', 'needle', 'mixtureBand', 'airPath', 'ice', 'rpmTrend', 'engine'];
const $ = (id) => document.getElementById(id);
const reducedMotion = prefersReducedMotion();

let content;
let inputs = { ...DEFAULT_INPUTS };
let state = initialState(inputs);
let three = null;
const ui = { mode: 'cutaway', render: 'diagram', selected: null, paused: false, drawn: '', message: '', dash: 0 };

const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };

function render(dt = 0) {
  const view = derive(state, inputs);
  for (const k of READOUTS) text($(`r-${k}`), content.readouts[k].values[view.words[k]]);
  if (ui.message !== view.message) { ui.message = view.message; $('carb-message').textContent = content.messages[view.message]; }
  const risk = content.iceRisk[view.iceRisk];
  text($('ice-risk'), `${content.ui.iceRiskLabel}: ${risk.label}. ${risk.text}`);
  if (ui.render === '3d') { three.update(view, dt); return; }
  // Redraw only when something visible changed, so a tap is not lost to a rebuilt element.
  const key = [ui.mode, ui.selected, view.level.toFixed(2), view.needle.toFixed(1), view.ice.toFixed(2),
    inputs.throttle, inputs.mixture, inputs.carbHeat, view.engine].join('|');
  if (key !== ui.drawn) { ui.drawn = key; $('carb-diagram').innerHTML = carbSvg(view, content, { mode: ui.mode, selected: ui.selected }); }
  if (!reducedMotion && !ui.paused) {
    ui.dash = (ui.dash + dt * (20 + view.airflow * 60)) % 24;
    for (const p of $('carb-diagram').querySelectorAll('.carb-flow')) p.style.strokeDashoffset = String(-ui.dash);
  }
}

function frame(dt) {
  if (!ui.paused) state = advance(state, inputs, dt * 1000);
  render(ui.paused ? 0 : dt);
}

function set(change) {
  inputs = { ...inputs, ...change };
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
  $('carb-diagram').hidden = ui.render !== 'diagram';
  ui.drawn = '';
  render();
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
  $('part-title').textContent = u.partsHeading;
  $('part-desc').textContent = u.partsHint;
  $('approx-list').replaceChildren(...content.approximations.map(item));
  $('source-list').replaceChildren(...content.sources.map((s) => item(s.title)));
  $('review-status').textContent = content.review.status;
  $('readouts').replaceChildren(...READOUTS.map((k) => {
    const box = document.createElement('div');
    box.append(Object.assign(document.createElement('dt'), { textContent: content.readouts[k].label }),
      Object.assign(document.createElement('dd'), { id: `r-${k}` }));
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

  const pauseLabel = () => { $('btn-pause').textContent = ui.paused ? u.resume : u.pause; $('btn-pause').setAttribute('aria-pressed', String(ui.paused)); };
  pauseLabel();
  $('btn-pause').addEventListener('click', () => { ui.paused = !ui.paused; pauseLabel(); });
  $('btn-skip').textContent = u.skip;
  $('btn-skip').addEventListener('click', () => { state = advance(state, inputs, 10000); render(); });
  $('btn-reset').textContent = u.reset;
  $('btn-reset').addEventListener('click', () => { inputs = { ...DEFAULT_INPUTS }; state = initialState(inputs); syncControls(); render(); });
}

async function startThree() {
  if (!webglAvailable()) return null;
  try {
    return await createCarbView($('carb-canvas'), { onSelect: select, reducedMotion });
  } catch (e) { console.warn('3-D carburetor unavailable', e); return null; }
}

async function boot() {
  if (!(await requireSession('systems-lab-carburetion'))) return;
  const res = await fetch(CONTENT_URL);
  if (!res.ok) throw new Error(`content ${res.status}`);
  content = await res.json();
  $('lab-gate').hidden = true;
  $('main').hidden = false;
  build();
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
  const loop = animationLoop(frame);
  window.addEventListener('pagehide', () => { loop.stop(); three?.dispose(); });
  document.body.dataset.ready = 'true';
}

// Test and automation hooks: read-only state plus the same actions the controls use.
window.APEX_CARB = {
  get ready() { return document.body.dataset.ready === 'true'; },
  view: () => derive(state, inputs),
  set, select, setMode, setRender,
  skip: (ms) => { state = advance(state, inputs, ms); render(); },
};

boot().catch((e) => { console.error(e); $('lab-gate').hidden = false; $('lab-gate').textContent = 'The lab could not load. Please refresh, or return to the portal.'; });
