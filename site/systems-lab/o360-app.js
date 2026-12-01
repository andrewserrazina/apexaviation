// Systems Lab 002: Inside the Engine (Lycoming O-360-A4M), four-stroke prototype.
import { createCycle, norm720 } from './lib/o360-cycle.js';
import { createEngineView } from './lib/engine3d.js';
import { createQuiz } from './lib/lesson.js';
import { recordLabAttempt, recordLabView } from './lib/progress.js';

const PKG = '/systems-lab/packages/o360-engine/0.1.1';
const LESSON_URL = '/systems-lab/content/o360-four-stroke-lesson.json';
const LOGIN_URL = '/portal-login.html?dest=systems-lab-o360-engine';
const BASE_DEG_PER_S = 90;                 // 1x = one 720-degree cycle in 8 s (deliberately slow, not engine rpm)
const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Same gate as the pitot-static lab: any signed-in member (same Supabase session as portal.html); localhost skips it.
async function requireSession() {
  if (['localhost', '127.0.0.1'].includes(location.hostname)) return true;
  try {
    const { data } = await window.apexSupabase.auth.getSession();
    if (data?.session) return true;
  } catch { /* fall through */ }
  location.replace(LOGIN_URL);
  return false;
}

const sim = { crank: 0, playing: false, speed: 0.25, last: 0, lastPhase: null };
let cycle, view, lesson, manifest;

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
    $('phase-live').textContent = `Cylinder ${cs.cylinder}: ${ph.title} stroke.`;
  }
}

function setPlaying(on) {
  sim.playing = on;
  $('btn-play').textContent = on ? 'Pause' : 'Play';
  $('btn-play').setAttribute('aria-pressed', String(on));
  sim.last = performance.now();
}

function loop(now) {
  if (sim.playing) {
    const dt = Math.min((now - sim.last) / 1000, 0.1);
    sim.crank = norm720(sim.crank + dt * BASE_DEG_PER_S * sim.speed);
    render();
  }
  sim.last = now;
  requestAnimationFrame(loop);
}

function setPressed(groupSel, value, attr) {
  document.querySelectorAll(groupSel).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === String(value))));
}

function runActions(actions = []) {
  for (const a of actions) {
    if ('view' in a) { view.setView(a.view); setPressed('[data-view-mode]', a.view, 'viewMode'); }
    if ('focus' in a) { view.setFocus(a.focus); $('focus').value = String(a.focus); }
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
  ['intake', 'compression', 'power', 'exhaust'].forEach((p, i) => {
    svg.append(el('rect', { x: pct(i * 180), y: 0, width: pct(180), height: 10, class: `tl-phase tl-phase--${p}` }));
    const t = el('text', { x: pct(i * 180 + 90), y: 6.8, class: 'tl-label', 'text-anchor': 'middle' });
    t.textContent = lesson.phases[p].title; svg.append(t);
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

function selectTab(id) {
  document.querySelectorAll('.lab-tab').forEach((t) => {
    const on = t.id === id;
    t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
    $(t.getAttribute('aria-controls')).hidden = !on;
  });
  // Narrow screens use this to drop whatever the selected tab does not need (o360.css), so the guided
  // lesson sits right under the engine instead of below the whole control column.
  $('main').dataset.tab = id;
}

function wire() {
  document.querySelectorAll('.lab-tab').forEach((t) => t.addEventListener('click', () => selectTab(t.id)));
  document.querySelector('.lab-tabs').addEventListener('keydown', (e) => {
    const tabs = [...document.querySelectorAll('.lab-tab')];
    const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
    const n = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i - 1 + tabs.length) % tabs.length : null;
    if (n !== null) { selectTab(tabs[n].id); tabs[n].focus(); }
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
  document.querySelectorAll('[data-goto]').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.goto)));
}

function onSelect(part) {
  const text = lesson.components[part.kind];
  if (!text) return;
  $('part-title').textContent = part.cylinder ? `${text.split(':')[0]} (cylinder ${part.cylinder})` : text.split(':')[0];
  const desc = text.split(':').slice(1).join(':').trim();
  $('part-desc').textContent = desc.charAt(0).toUpperCase() + desc.slice(1);
  if (part.cylinder) { view.setFocus(part.cylinder); $('focus').value = String(part.cylinder); sim.lastPhase = null; render(); }
}

function buildGuide() {
  const steps = lesson.guided.steps;
  let i = 0;
  const show = () => {
    const s = steps[i];
    $('g-count').textContent = `Step ${i + 1} of ${steps.length}`;
    $('g-title').textContent = s.title;
    $('g-body').textContent = s.body;
    $('g-explain').textContent = s.explain;
    $('g-prev').disabled = i === 0;
    $('g-next').textContent = i === steps.length - 1 ? 'Go to knowledge check →' : 'Next step →';
    runActions(s.actions);
  };
  $('g-prev').addEventListener('click', () => { if (i > 0) { i--; show(); } });
  $('g-next').addEventListener('click', () => { if (i < steps.length - 1) { i++; show(); } else selectTab('t-check'); });
  $('t-guided').addEventListener('click', show);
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
  $('quiz-heading').textContent = lesson.quiz.title;
}

async function boot() {
  if (!(await requireSession())) return;
  [manifest, lesson] = await Promise.all([fetch(`${PKG}/manifest.json`).then((r) => r.json()), fetch(LESSON_URL).then((r) => r.json())]);
  cycle = createCycle(manifest.model);
  $('lab-gate').hidden = true; $('main').hidden = false;
  fillText();
  view = createEngineView($('engine-canvas'), { manifest, cycle, onSelect, reducedMotion });
  buildTimeline(); wire(); buildGuide();
  createQuiz($('quiz'), lesson.quiz, { onResult: (r) => {
    window.apexTrack?.('systems_lab_quiz_completed', { lab: 'o360-four-stroke', lab_version: manifest.version, score: r.score, total: r.total, passed: r.passed });
    recordLabAttempt('o360-four-stroke', manifest.version, r);   // self-check only, never ACS evidence
  } });
  setTiming('simplified');
  runActions([{ view: 'cutaway' }, { focus: 1 }, { crank: 0 }]);
  $('viewer-status').hidden = true;
  setPlaying(!reducedMotion);
  requestAnimationFrame(loop);
  window.apexTrack?.('systems_lab_opened', { lab: 'o360-four-stroke', version: manifest.version });
  recordLabView('o360-four-stroke');
}

boot().catch((e) => { console.error(e); $('lab-gate').textContent = 'The lab could not load. Please refresh, or return to the portal.'; });
