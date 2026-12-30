// Lesson content and portal wiring checks (no browser). Run: node --test test/systems-lab/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MODES, LiveFlight } from '../../premium/systems-lab/lib/pitot-static-sim.js';
import { scoreQuiz } from '../../premium/systems-lab/lib/lesson.js';

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const lesson = JSON.parse(read('../../premium/systems-lab/content/pitot-static-lesson.json'));

test('lesson declares the package it was written against', () => {
  assert.equal(lesson.schema, 'apex.systems-lab-lesson/1');
  const manifest = JSON.parse(read(`../../premium/systems-lab/packages/${lesson.package}/manifest.json`));
  assert.equal(manifest.package, 'apex.systems.pitot-static');
  assert.match(lesson.disclaimer, /not for flight planning or operational use/i);
});

test('every operating state has student text, and only the four APOS modes exist', () => {
  assert.deepEqual(Object.keys(lesson.states).sort(), Object.keys(MODES).sort());
  for (const [k, s] of Object.entries(lesson.states)) {
    assert.ok(s.title && s.short && s.explain, k);
    for (const w of s.watch) assert.ok(['asi', 'altimeter', 'vsi'].includes(w), `${k} watch ${w}`);
  }
});

test('guided steps use only known actions and modes, and run on the simulator', () => {
  const flight = new LiveFlight();
  for (const step of lesson.guided.steps) {
    assert.ok(step.title && step.body && step.explain, step.id);
    for (const a of step.actions) {
      assert.ok(['reset', 'mode', 'target'].includes(a.type), `${step.id}: ${a.type}`);
      if (a.type === 'mode') { assert.ok(MODES[a.mode], `${step.id}: ${a.mode}`); flight.setMode(a.mode); }
      if (a.type === 'target') {
        if (a.altitudeFt != null) assert.ok(a.altitudeFt >= 1000 && a.altitudeFt <= 9000);
        if (a.kcas != null) assert.ok(a.kcas >= 60 && a.kcas <= 140);
        if (a.rateFpm != null) assert.ok([300, 500, 700, 1000].includes(a.rateFpm), 'rate must be a UI option');
      }
    }
  }
});

test('the guided scenario shows what its text claims (simulated with the lab physics)', () => {
  const f = new LiveFlight({ altitudeFt: 3000, kcas: 95 });
  f.setMode('pitot_and_drain_blocked');
  assert.ok(Math.abs(f.advance(10).indicated.asi_kt - 95) < 0.5, 'level: ASI looks normal');
  f.target = { altitudeFt: 3700, kcas: 95, rateFpm: 700 };
  assert.ok(f.advance(90).indicated.asi_kt > 115, 'climb: ASI reads high');
  f.target.kcas = 75;
  const s = f.advance(20);
  assert.ok(s.actual.kcas < 76 && s.indicated.asi_kt > 115, 'slowing: ASI does not follow');
  f.target = { altitudeFt: 3000, kcas: 75, rateFpm: 700 };
  assert.ok(f.advance(90).indicated.asi_kt < 100, 'descent: ASI falls back');
  const d = new LiveFlight({ altitudeFt: 3000, kcas: 95 });
  d.setMode('pitot_blocked_drain_open');
  assert.ok(d.advance(20).indicated.asi_kt < 1, 'drain open: ASI drops to zero');
  const st = new LiveFlight({ altitudeFt: 3000, kcas: 95 });
  st.setMode('static_blocked');
  st.target = { altitudeFt: 3500, kcas: 95, rateFpm: 700 };
  const x = st.advance(30);
  assert.ok(Math.abs(x.indicated.altimeter_ft - 3000) < 0.5 && Math.abs(x.indicated.vsi_fpm) < 1, 'static: ALT frozen, VSI zero');
  assert.ok(x.indicated.asi_kt < x.actual.kcas - 10, 'static, climbing: ASI reads low');
});

test('physics-based quiz answers agree with the lab simulator', () => {
  const q = Object.fromEntries(lesson.quiz.questions.map(x => [x.id, x]));
  const ans = (id) => q[id].choices.find(c => c.id === q[id].answer).text;
  const drain = new LiveFlight({ altitudeFt: 3000, kcas: 95 }); drain.setMode('pitot_blocked_drain_open');
  assert.ok(drain.advance(20).indicated.asi_kt < 1); assert.match(ans('q2'), /zero/i);
  const climb = new LiveFlight({ altitudeFt: 3000, kcas: 95 }); climb.setMode('pitot_and_drain_blocked');
  climb.target = { altitudeFt: 3700, kcas: 95, rateFpm: 700 };
  const c = climb.advance(60); assert.ok(c.indicated.asi_kt > c.actual.kcas); assert.match(ans('q3'), /^Higher/);
  const st = new LiveFlight({ altitudeFt: 3000, kcas: 95 }); st.setMode('static_blocked');
  st.target = { altitudeFt: 2500, kcas: 95, rateFpm: 700 };
  const d = st.advance(60);
  assert.ok(Math.abs(d.indicated.altimeter_ft - 3000) < 0.5 && Math.abs(d.indicated.vsi_fpm) < 1); assert.match(ans('q4'), /frozen, VSI reads zero/);
  assert.ok(d.indicated.asi_kt > d.actual.kcas); assert.match(ans('q5'), /^Higher/);
});

test('terminology: no "true airspeed" or "real airspeed" claims, and no propeller-airflow placement claim', () => {
  const text = JSON.stringify(lesson);
  assert.doesNotMatch(text, /true airspeed|real airspeed|propeller/i);
  assert.match(lesson.states.normal.explain, /VSI normally lags/);
});

test('quiz answers exist, ids are unique, and scoring works', () => {
  const ids = new Set();
  for (const q of lesson.quiz.questions) {
    assert.ok(!ids.has(q.id)); ids.add(q.id);
    assert.ok(q.choices.some(c => c.id === q.answer), `${q.id} answer`);
    assert.ok(q.feedback && q.source, `${q.id} feedback/source`);
  }
  const all = Object.fromEntries(lesson.quiz.questions.map(q => [q.id, q.answer]));
  assert.deepEqual(scoreQuiz(lesson.quiz, all).score, lesson.quiz.questions.length);
  assert.equal(scoreQuiz(lesson.quiz, {}).passed, false);
  assert.ok(lesson.quiz.pass_score <= lesson.quiz.questions.length);
});

test('portal wiring: Systems Lab link (to the v0.2 hub) is a plain link the section router ignores; login returns to the lab', () => {
  const portal = read('../../site/portal.html');
  const m = portal.match(/<a class="portal-nav__item" href="\/systems-lab\/"[^>]*>/);
  assert.ok(m, 'nav link present');
  assert.ok(!/data-section/.test(m[0]), 'no data-section (portal-stable.js only routes [data-section])');
  assert.match(read('../../site/portal-stable.js'), /querySelectorAll\('\.portal-nav__item\[data-section\]'\)/);
  const login = read('../../site/portal-login.html');
  assert.match(login, /safeDest === 'systems-lab-pitot-static'[\s\S]{0,80}return 'systems-lab\/pitot-static'/);
  assert.match(login, /safeDest === 'systems-lab'\)[\s\S]{0,80}return 'systems-lab\/'/);
  // v0.2: every page uses the shared gate in lib/shell.js with its own login destination.
  assert.match(read('../../premium/systems-lab/lib/shell.js'), /location\.replace\(`\/portal-login\.html\?dest=\$\{encodeURIComponent\(loginDest\)\}`\)/);
  assert.match(read('../../premium/systems-lab/app.js'), /requireSession\('systems-lab-pitot-static'\)/);
  assert.match(read('../../premium/systems-lab/hub.js'), /requireSession\('systems-lab'\)/);
});
