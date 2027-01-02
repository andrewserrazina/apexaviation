// LAB004 candidate: content contracts, claim coverage and production isolation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run, view, initialState, reduce } from '../../premium/systems-lab/lib/ignition-sim.js';
import { scoreQuiz } from '../../premium/systems-lab/lib/lesson.js';
import { validateDiagnoseFile, checkObservation } from '../../premium/systems-lab/lib/diagnose.js';
import { packageSite, premiumBundle } from '../../scripts/systems-lab/package-site.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const content = (n) => JSON.parse(read(`premium/systems-lab/content/${n}.json`));
const lesson = content('ignition-lesson');
const dx = content('ignition-diagnose');
const register = content('ignition-claims');
const claimIds = new Set(register.claims.map((c) => c.id));

test('everything is marked candidate and unreviewed', () => {
  for (const f of [lesson, dx, register]) assert.equal(f.status, 'candidate');
  assert.equal(register.review.reviewed_by, null);
});

test('every claim has a source, locator, applicability and known state', () => {
  for (const c of register.claims) {
    assert.ok(register.sources[c.source] && c.locator && c.applicability && c.text, c.id);
    assert.ok(Object.hasOwn(register.states, c.state), c.id);
    if (c.state === 'register-verified') assert.equal(c.source, 'S2', `${c.id}: only the P-lead register rows were verified`);
  }
});

test('components, events, steps, questions and scenarios all cite known claims', () => {
  const items = [...lesson.components, ...lesson.events, ...lesson.guided.steps, ...lesson.quiz.questions, ...dx.scenarios];
  for (const item of items) {
    assert.ok(item.claims?.length, `${item.id} has no claim`);
    for (const id of item.claims) assert.ok(claimIds.has(id), `${item.id}: unknown claim ${id}`);
  }
});

test('Learn: ten steps whose actions run in the model and watch real parts', () => {
  assert.equal(lesson.guided.steps.length, 10);
  const ids = new Set(lesson.components.map((c) => c.id));
  for (const s of lesson.guided.steps) {
    assert.doesNotThrow(() => run(s.actions), s.id);
    assert.equal(s.actions[0].type, 'reset', `${s.id}: Back and Replay must be deterministic`);
    assert.ok(['system', 'cutaway', 'exterior'].includes(s.view));
    for (const w of s.watch) assert.ok(ids.has(w), `${s.id}: ${w}`);
  }
  const step = (id) => view(run(lesson.guided.steps.find((s) => s.id === id).actions));
  assert.deepEqual(step('dual').cylinders.map((c) => c.sparks), [1, 1, 1, 1]);
  assert.equal(step('dual').engine, 'running');
  assert.equal(step('pleads').sources.L.reason, 'grounded-by-switch');
  assert.equal(step('starting').engine, 'stopped');
  assert.equal(step('check').indication, 'drop');
  assert.equal(step('hot').hotMagneto, true);
});

test('Check: 14 questions, one keyed answer each, sourced and ACS mapped', () => {
  const { questions, pass_score } = lesson.quiz;
  assert.equal(questions.length, 14);
  assert.equal(new Set(questions.map((q) => q.id)).size, 14);
  for (const q of questions) {
    assert.equal(q.choices.filter((c) => c.id === q.answer).length, 1, q.id);
    for (const k of ['feedback', 'source', 'does_not_teach']) assert.ok(q[k], `${q.id}.${k}`);
    assert.ok(lesson.acs.includes(q.acs), q.id);
  }
  const all = Object.fromEntries(questions.map((q) => [q.id, q.answer]));
  assert.equal(scoreQuiz(lesson.quiz, all).score, 14);
  assert.equal(scoreQuiz(lesson.quiz, {}).passed, false);
  assert.ok(pass_score > 7 && pass_score <= 14);
});

test('Diagnose: schema valid and every observation is what the model shows', () => {
  assert.deepEqual(validateDiagnoseFile(dx), []);
  assert.equal(dx.scenarios.length, 6);
  for (const s of dx.scenarios) {
    const v = view(s.setup.reduce(reduce, initialState()));
    for (const o of s.observations) assert.ok(checkObservation(v, o.check), `${s.id}: ${o.text}`);
  }
});

test('no invented operating numbers or hand-propping technique in learner text', () => {
  const text = JSON.stringify([lesson, dx]);
  assert.doesNotMatch(text, /\d+\s*(rpm|°|degrees|psi|volts?|hours?)\b/i);
  assert.doesNotMatch(text, /swing the prop|pull the prop|hand[- ]prop the/i);
});

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
});

test('LAB004 stays out of the registry, public site, production artifact and asset bundle', () => {
  const registry = content('labs');
  assert.ok(!registry.labs.some((l) => l.id === 'ignition-magnetos' || l.number === '004'));
  assert.ok(registry.planned.some((p) => p.number === '004'));
  assert.ok(!JSON.stringify(registry.packaging).includes('ignition'));
  assert.ok(!walk(path.join(ROOT, 'site')).some((f) => /ignition/i.test(f) && f.startsWith('systems-lab')));
  assert.ok(!Object.keys(premiumBundle({ src: path.join(ROOT, 'site') })).some((k) => /ignition/i.test(k)));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-lab004-'));
  try {
    const out = path.join(tmp, 'dist');
    packageSite({ src: path.join(ROOT, 'site'), out, channel: 'production' });
    assert.ok(!walk(path.join(out, 'systems-lab')).some((f) => /ignition/i.test(f)));
    packageSite({ src: path.join(ROOT, 'site'), out, channel: 'preview' });
    assert.ok(fs.existsSync(path.join(out, 'systems-lab/ignition.html')), 'preview carries the candidate');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

test('the page fails closed off preview hosts and requires entitlement before fetching content', () => {
  const app = read('premium/systems-lab/ignition-app.js');
  const gate = app.indexOf('isPreviewHost(location.hostname)');
  const auth = app.indexOf("requireSession('systems-lab', 'systems_lab')");
  assert.ok(gate > 0 && auth > gate && app.indexOf("json('ignition-lesson.json')") > auth);
});
