// Systems Lab 002 lesson content and wiring (no browser). Run: node --test test/systems-lab/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCycle, PHASES } from '../../premium/systems-lab/lib/o360-cycle.js';
import { scoreQuiz } from '../../premium/systems-lab/lib/lesson.js';

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const lesson = JSON.parse(read('../../premium/systems-lab/content/o360-four-stroke-lesson.json'));
const manifest = JSON.parse(read(`../../premium/systems-lab/packages/${lesson.package}/manifest.json`));
const cycle = createCycle(manifest.model);

test('lesson is a released lesson written against the shipped package', () => {
  assert.equal(lesson.schema, 'apex.systems-lab-lesson/1');
  assert.equal(manifest.package, 'apex.systems.o360-engine');
  assert.equal(lesson.status, 'released');
  assert.equal(lesson.review.date, '2026-12-14');
  assert.match(lesson.disclaimer, /not a maintenance, overhaul or operating reference/i);
});

test('every simplified phase has student text and a source', () => {
  assert.deepEqual(Object.keys(lesson.phases).sort(), [...PHASES].sort());
  for (const [k, p] of Object.entries(lesson.phases)) assert.ok(p.title && p.short && p.explain && p.source, k);
});

test('simplified strokes and valve events are both explained, and valve timing is labelled representative', () => {
  assert.deepEqual(Object.keys(lesson.timing_modes).sort(), ['simplified', 'valves']);
  assert.match(lesson.timing_modes.valves.explain, /not Lycoming O-360 camshaft data/);
});

test('guided steps only use known actions and land where their text says', () => {
  const allowed = new Set(['view', 'focus', 'timing', 'crank', 'speed', 'pause']);
  for (const s of lesson.guided.steps) {
    assert.ok(s.title && s.body && s.explain, s.id);
    for (const a of s.actions) for (const k of Object.keys(a)) assert.ok(allowed.has(k), `${s.id} action ${k}`);
  }
  const at = (id) => {
    const s = lesson.guided.steps.find((x) => x.id === id);
    const crank = s.actions.find((a) => 'crank' in a).crank;
    return cycle.cylinderState(crank, 1);
  };
  assert.equal(at('g2').local_deg, 0);
  assert.equal(at('g3').phase, 'intake');
  assert.ok(at('g3').intake_lift > 0);
  assert.equal(at('g4').local_deg, cycle.sparkLocal);
  assert.equal(at('g4').phase, 'compression');
  assert.equal(at('g5').phase, 'power');
  assert.equal(at('g6').phase, 'exhaust');
  assert.ok(at('g6').exhaust_lift > 0);
  assert.ok(at('g7').overlap, 'g7 must land inside valve overlap');
});

test('quiz is answerable, passes at a perfect score, and agrees with the TCDS values in the manifest', () => {
  const q = lesson.quiz;
  assert.ok(q.pass_score <= q.questions.length);
  for (const item of q.questions) assert.ok(item.choices.some((c) => c.id === item.answer), item.id);
  const perfect = Object.fromEntries(q.questions.map((x) => [x.id, x.answer]));
  assert.equal(scoreQuiz(q, perfect).passed, true);
  const q4 = q.questions.find((x) => x.id === 'q4');
  assert.match(q4.choices.find((c) => c.id === q4.answer).text, new RegExp(`^${manifest.spec.spark_timing_btc_deg.value} degrees before`));
  assert.match(lesson.phases.compression.explain, new RegExp(`${manifest.spec.compression_ratio.value}:1`));
});

test('no claim that the engine is installed in AIR-001 or the Apex fleet', () => {
  const text = JSON.stringify(lesson);
  assert.doesNotMatch(text, /AIR-001|PA-28|N3939K|our airplane|Apex fleet/i);
});

test('login sends members back to this lab, and the page uses the same gate', () => {
  const login = read('../../site/portal-login.html');
  assert.match(login, /safeDest === 'systems-lab-o360-engine'[\s\S]{0,80}return 'systems-lab\/o360-engine'/);
  assert.match(read('../../premium/systems-lab/o360-app.js'), /requireSession\('systems-lab-o360-engine'\)/);
});
