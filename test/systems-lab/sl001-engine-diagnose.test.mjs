// SL-001 Engine Diagnose v1 (GitHub issue #397): three new DRAFT scenarios for the O-360 lab (preignition,
// detonation, spark plug fouling), the four existing scenarios preserved, conceptual illustrations, release gating.
// Pure-module tests: no browser, no network. Run: node --test "test/systems-lab/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCycle } from '../../premium/systems-lab/lib/o360-cycle.js';
import { evaluateScenario, checkObservation, validateDiagnoseFile, validateIllustration, readPath } from '../../premium/systems-lab/lib/diagnose.js';
import { visibleModes } from '../../premium/systems-lab/lib/release.js';
import { scenarioAttemptRow, learningLevels } from '../../premium/systems-lab/lib/progress.js';
import { packageSite, premiumBundle, productionRegistry } from '../../scripts/systems-lab/package-site.mjs';
import { approvalDigest } from './tools/approval-digest.mjs';
import { approvalProblems, APPROVED_DECISIONS } from './tools/approval-record.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LAB = path.join(ROOT, 'premium/systems-lab');
const json = (rel) => JSON.parse(fs.readFileSync(path.join(LAB, rel), 'utf8'));
const registry = json('content/labs.json');
const engine = registry.labs.find((l) => l.id === 'o360-four-stroke');
const v3 = json('content/o360-engine-diagnose.json');
const approved = json('content/o360-four-stroke-diagnose.json');
const parts = json('content/o360-four-stroke-components.json');
const manifest = json(`packages/${engine.package}/manifest.json`);
const NEW = ['o3-dx-05', 'o3-dx-06', 'o3-dx-07'];
const fresh = v3.scenarios.filter((s) => NEW.includes(s.id));
const textOf = (s) => JSON.stringify(s);

// ------------------------------------------------------------------------------------------- registry and gating
test('promotion: Diagnose released with the SL-001 content; Explore, Learn and Check unchanged', () => {
  assert.equal(engine.modes.diagnose.content, '/systems-lab/content/o360-engine-diagnose.json');
  assert.equal(engine.modes.diagnose.status, 'released');
  for (const m of ['explore', 'learn', 'check']) assert.equal(engine.modes[m].status, 'released', m);
  assert.equal(v3.status, 'released');
  assert.deepEqual(visibleModes(engine, { preview: false }), ['explore', 'learn', 'check', 'diagnose']);
});

test('promotion: production package ships the SL-001 content and illustration stylesheet, not the superseded 0.2.0 file', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-sl001-'));
  const report = packageSite({ src: path.join(ROOT, 'site'), out: path.join(tmp, 'prod'), channel: 'production' });
  const delivered = Object.keys(premiumBundle({ src: path.join(ROOT, 'site') }));
  assert.ok(delivered.includes('content/o360-engine-diagnose.json'));
  assert.ok(delivered.includes('lib/diagnose-illustration.css'));
  assert.ok(report.excluded.includes('systems-lab/content/o360-four-stroke-diagnose.json'));
  const prodEngine = productionRegistry(registry).labs.find((l) => l.id === engine.id);
  assert.equal(prodEngine.modes.diagnose.status, 'released');
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('the registry change touches no approved student-facing text (approval digest unchanged)', () => {
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/instructor-approval-record.json'), 'utf8'));
  const pin = record.content.find((c) => c.file.endsWith('content/labs.json'));
  assert.equal(approvalDigest(pin.file, registry), pin.content_sha256);
});

// ------------------------------------------------------------------------------------------- preservation
test('the four existing scenarios are carried over unchanged, and the approved 0.2.0 file is untouched', () => {
  assert.deepEqual(v3.scenarios.slice(0, 4), approved.scenarios);
  assert.deepEqual(v3.review.carried_over.scenarios, approved.scenarios.map((s) => s.id));
  assert.equal(approved.version, '0.2.0');
  assert.equal(approved.package, 'o360-engine/0.1.1', 'approved file keeps its approved package reference');
  assert.equal(v3.package, engine.package, 'the new file references the released engine package');
  assert.deepEqual(v3.scenarios.map((s) => s.id), ['o3-dx-01', 'o3-dx-02', 'o3-dx-03', 'o3-dx-04', ...NEW]);
});

// ------------------------------------------------------------------------------------------- schema
test('content schema: valid file, unique ids, exactly one best choice per step, feedback for every choice', () => {
  assert.deepEqual(validateDiagnoseFile(v3, { componentIds: parts.components?.map?.((c) => c.id) ?? [] }), []);
  for (const s of fresh) {
    assert.ok(s.steps.length >= 2 && s.steps.length <= 3, `${s.id}: 2-3 reasoning decisions`);
    for (const st of s.steps) {
      assert.equal(st.choices.filter((c) => c.verdict === 'best').length, 1, `${s.id}/${st.id}`);
      assert.equal(new Set(st.choices.map((c) => c.id)).size, st.choices.length, `${s.id}/${st.id}: unique choice ids`);
      for (const c of st.choices) assert.ok(c.feedback.length > 60, `${s.id}/${st.id}/${c.id}: explained`);
    }
    assert.ok(s.steps.some((st) => st.choices.some((c) => c.verdict === 'plausible')), `${s.id}: has a plausible distractor`);
    for (const k of ['distinguish', 'safety', 'procedures']) assert.ok(s.debrief[k]?.length > 40, `${s.id}: debrief.${k}`);
  }
});

test('new scenarios are described, not simulated, and say so; they never claim simulated engine physics', () => {
  for (const s of fresh) {
    assert.equal(s.simulated, false, s.id);
    assert.match(s.configuration, /described, not simulated/, s.id);
    assert.ok(s.limitations.some((l) => /described, not simulated/.test(l)), `${s.id}: limitation states it`);
    assert.ok(s.observations.filter((o) => !o.check).every((o) => /^Described, not simulated:/.test(o.text)),
      `${s.id}: every fault observation is labelled as described`);
    assert.ok(s.observations.filter((o) => o.check).every((o) => /^In the lab model/.test(o.text)),
      `${s.id}: machine-checked observations are about the normal lab model`);
  }
});

test('conceptual illustrations: debrief only, labelled conceptual and not simulated, with a text equivalent', () => {
  for (const s of fresh) {
    const ill = s.debrief.illustration;
    assert.ok(ill, `${s.id}: has an illustration`);
    assert.deepEqual(validateIllustration(ill), [], s.id);
    assert.match(ill.label, /not to scale|no instrument values/i, s.id);
    assert.ok(!('illustration' in s) && !s.observations.some((o) => 'illustration' in o), `${s.id}: never shown before the answer`);
  }
  // The validator refuses an unlabelled picture and a malformed one.
  const good = fresh[0].debrief.illustration;
  assert.ok(validateIllustration({ ...good, label: 'Combustion timeline' }).length > 0, 'must say conceptual / not simulated');
  assert.ok(validateIllustration({ ...good, rows: [{ label: 'x', events: [{ at: 2, text: 'y', tone: 'spark' }] }] }).length > 0);
  assert.ok(validateIllustration({ ...good, kind: 'animation' }).length > 0, 'no other kinds (e.g. animated combustion)');
  assert.ok(validateIllustration({ ...fresh[2].debrief.illustration, rows: [['only one cell']] }).length > 0);
});

// ------------------------------------------------------------------------------------------- instructional framing
test('no cockpit symptom is presented as uniquely diagnosing a fault', () => {
  for (const s of fresh) {
    const best = s.steps.flatMap((st) => st.choices.filter((c) => c.verdict === 'best').map((c) => c.text)).join(' ');
    assert.ok(!/\b(proves?|confirms?|definitely|certainly|always means)\b/i.test(best.replace(/not a confirmed/gi, '')), `${s.id}: ${best}`);
    assert.match(s.debrief.distinguish + s.limitations.join(' '), /(do not|does not|not to one cause|not prove|on its own)/i, s.id);
  }
  // Answers that over-claim a diagnosis are never "best".
  for (const s of fresh) for (const st of s.steps) for (const c of st.choices) {
    if (/(is confirmed|prove|is fouled$|only likely cause)/i.test(c.text)) assert.notEqual(c.verdict, 'best', `${s.id}/${st.id}/${c.id}`);
  }
});

test('responses defer to the POH/AFM and never teach pilot-performed repair', () => {
  for (const s of fresh) {
    assert.match(s.debrief.procedures, /POH\/AFM/, s.id);
    assert.ok(s.sources.some((x) => /POH\/AFM/.test(x)), `${s.id}: POH/AFM framing in sources`);
    assert.ok(!/\b(remove|clean|regap|gap|replace|adjust)\b[^.]{0,30}\b(plug|magneto|timing)/i.test(textOf(s)), `${s.id}: no repair instructions`);
  }
  const fouling = fresh.find((s) => s.id === 'o3-dx-07');
  const decide = fouling.steps.find((st) => st.id === 'decide');
  const best = decide.choices.find((c) => c.verdict === 'best');
  assert.match(best.text, /does not fly until the problem is corrected/);
  assert.equal(decide.choices.find((c) => /Take off/.test(c.text)).verdict, 'incorrect');
});

test('o3-dx-07 grading: a safe return for maintenance is never penalized (owner correction, PR #398)', () => {
  const fouling = fresh.find((s) => s.id === 'o3-dx-07');
  const decide = fouling.steps.find((st) => st.id === 'decide');
  const best = decide.choices.find((c) => c.verdict === 'best');
  assert.match(best.text, /Returning for maintenance is always an acceptable choice/);
  assert.match(best.feedback, /never wrong/);
  // No choice that proposes a no-go / return for maintenance is graded below best, in any step of the scenario.
  for (const st of fouling.steps) for (const c of st.choices) {
    if (/(taxi back|return(ing)? for maintenance|have maintenance)/i.test(c.text)) assert.equal(c.verdict, 'best', `${st.id}/${c.id}: ${c.text}`);
  }
  // Every non-best choice in the decision step is a decision to fly with the check unresolved.
  for (const c of decide.choices.filter((x) => x.verdict !== 'best')) assert.match(c.text, /take off/i, c.id);
});

test('preignition and detonation are distinguished by timing and mechanism', () => {
  const pre = fresh.find((s) => s.id === 'o3-dx-05');
  const det = fresh.find((s) => s.id === 'o3-dx-06');
  assert.equal(pre.steps[0].choices.find((c) => c.text === 'Detonation').verdict, 'incorrect');
  assert.equal(det.steps[0].choices.find((c) => /before the spark plug fires/.test(c.text)).verdict, 'incorrect', 'ignition before the spark is preignition, not detonation');
  for (const s of [pre, det]) assert.match(s.debrief.distinguish, /before the scheduled spark/, s.id);
  const rows = pre.debrief.illustration.rows;
  const at = (label, tone) => rows.find((r) => r.label === label).events.find((e) => e.tone === tone).at;
  assert.ok(at('Preignition', 'hotspot') < at('Preignition', 'spark'), 'preignition happens before the scheduled spark');
  assert.ok(at('Detonation', 'abnormal') > at('Detonation', 'spark'), 'detonation follows normal ignition');
  assert.ok(at('Normal', 'spark') < 0.5, 'the scheduled spark is before top centre (25 degrees BTC, TCDS)');
});

test('no rpm, power, temperature, pressure or POH limit values are invented', () => {
  for (const s of fresh) {
    const t = textOf(s);
    assert.ok(!/\b\d{2,5}\s*(rpm|hp|psi|°|degrees? ?[CF]|inHg|"Hg|percent|%)/i.test(t.replace(/25 degrees BTC/g, '')), s.id);
    assert.ok(!/\b\d{3,5}\b/.test(t.replace(/E-286|8083-\d+C|2009-08-10|1988-01-19|SSP-112-15|\b20\d\d\b|\b3[0-9]0\b|336|370/g, '')), `${s.id}: stray number`);
  }
});

test('sources carry editions or revision dates; ACS mapped at task level to real FAA-S-ACS-6C tasks', () => {
  const ACS_TASKS = { 'PA.I.G': 'Operation of Systems', 'PA.II.F': 'Before Takeoff Check', 'PA.IX.C': 'Systems and Equipment Malfunctions' };
  for (const s of fresh) {
    for (const src of s.sources.filter((x) => !/POH\/AFM/.test(x))) assert.match(src, /\((19|20)\d\d(-\d\d-\d\d)?[);]|Rev \d+ \(\d{4}-\d\d-\d\d\)/, `${s.id}: ${src}`);
    assert.ok(s.sources.some((x) => /FAA-H-8083-25C/.test(x)), `${s.id}: PHAK`);
    for (const code of s.acs) assert.ok(code in ACS_TASKS, `${s.id}: ${code} is a verified task`);
    assert.ok(!s.acs.some((c) => /\.K\d|\.R\d|\.S\d/.test(c)), `${s.id}: no element-level codes shown to students`);
  }
  assert.deepEqual(fresh.find((s) => s.id === 'o3-dx-07').acs, ['PA.II.F', 'PA.I.G']);
  // Lycoming primary source read and verified 2026-12-18 (see SL001 doc section 4).
  assert.ok(fresh.find((s) => s.id === 'o3-dx-07').sources.some((x) => /Lycoming Service Letter L192B/.test(x)));
});

// ------------------------------------------------------------------------------------------- model agreement
test('every machine-checked observation in the new scenarios matches the normal cycle model', () => {
  const cycle = createCycle(manifest.model);
  let checked = 0;
  for (const s of v3.scenarios) {
    const crank = s.setup.find((a) => 'crank' in a).crank;
    const state = { crank, cyl: Object.fromEntries(cycle.engineState(crank).cylinders.map((c) => [c.cylinder, c])) };
    for (const c of [...s.observations, ...s.steps.flatMap((st) => st.choices)].filter((x) => x.check)) {
      assert.ok(checkObservation(state, c.check), `${s.id}: ${JSON.stringify(c.check)} = ${readPath(state, c.check.metric)}`);
      checked++;
    }
  }
  assert.ok(checked >= 12, `checked ${checked}`);
  assert.equal(cycle.sparkLocal, 335, 'scheduled spark 25 degrees before top centre of the compression stroke');
});

// ------------------------------------------------------------------------------------------- scoring and progress
test('scoring: answers required before feedback; only best passes; retries are independent', () => {
  for (const s of fresh) {
    assert.equal(evaluateScenario(s, {}).complete, false, 'no result without an answer to every step');
    const best = Object.fromEntries(s.steps.map((st) => [st.id, st.choices.find((c) => c.verdict === 'best').id]));
    assert.equal(evaluateScenario(s, best).passed, true);
    const firstWrong = s.steps[0].choices.find((c) => c.verdict !== 'best').id;
    const retry = evaluateScenario(s, { ...best, [s.steps[0].id]: firstWrong });
    assert.equal(retry.passed, false);
    assert.equal(evaluateScenario(s, best).passed, true, 'a later attempt is graded on its own');
  }
});

test('progress: attempts are self-checks keyed by scenario id, idempotent by client id, and isolated per profile and lab', () => {
  const s = fresh[0];
  const best = Object.fromEntries(s.steps.map((st) => [st.id, st.choices.find((c) => c.verdict === 'best').id]));
  const row = scenarioAttemptRow('11111111-1111-4111-8111-111111111111', engine.id, v3.version, s.id, evaluateScenario(s, best),
    '22222222-2222-4222-8222-222222222222');
  assert.equal(row.attempt_type, 'diagnostic_scenario');
  assert.equal(row.item_id, 'o3-dx-05');
  assert.equal(row.lab_version, v3.version);
  assert.equal(row.client_attempt_id, '22222222-2222-4222-8222-222222222222');
  assert.ok(!Object.keys(row).some((k) => /readiness|evidence|acs/i.test(k)), 'no ACS evidence or readiness fields');
  const ids = v3.scenarios.map((x) => x.id);
  const attempts = [
    { lab_id: engine.id, attempt_type: 'diagnostic_scenario', item_id: 'o3-dx-01', passed: true, completed_at: '2026-12-10T10:00:00Z' },   // from 0.2.0
    { lab_id: engine.id, attempt_type: 'diagnostic_scenario', item_id: 'o3-dx-05', passed: false, completed_at: '2026-12-18T10:00:00Z' },
    { lab_id: engine.id, attempt_type: 'diagnostic_scenario', item_id: 'o3-dx-05', passed: false, completed_at: '2026-12-18T10:01:00Z' },   // retry
    { lab_id: 'pitot-static', attempt_type: 'diagnostic_scenario', item_id: 'o3-dx-06', passed: true, completed_at: '2026-12-18T10:02:00Z' },
  ];
  const l = learningLevels({ labId: engine.id, lessonId: 'four-stroke', scenarioIds: ids }, { attempts });
  assert.deepEqual(l.application, { available: 7, attempted: 2, interpreted: 1 });
  assert.equal(l.scenarioStatus['o3-dx-01'], 'passed', 'progress on carried-over scenarios survives the content version change');
  assert.equal(l.scenarioStatus['o3-dx-05'], 'attempted', 'repeated failed attempts count once');
  assert.equal(l.scenarioStatus['o3-dx-06'], null, 'another lab\'s attempt is not counted here');
  assert.deepEqual(l.knowledge, { attempts: 0, passed: false }, 'diagnose attempts never count as the knowledge check');
});

// ------------------------------------------------------------------------------------------- offline queue (gate 5)
import { recordScenarioAttempt, flushScenarioQueue, readScenarioQueue, enqueueScenarioAttempt, SCENARIO_QUEUE_MAX }
  from '../../premium/systems-lab/lib/progress.js';

const PROFILE_A = '00000000-0000-4000-8000-00000000000a';   // synthetic
const PROFILE_B = '00000000-0000-4000-8000-00000000000b';
function memStore() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}
// Fake Supabase with a server-side unique index on client_attempt_id and RLS "members insert own".
function fakeServer(profileId) {
  const server = { rows: [], online: false, session: profileId };
  const sb = {
    auth: { getSession: async () => ({ data: { session: server.session ? { user: { id: server.session } } : null } }) },
    from: () => ({ insert: async (row) => {
      if (!server.online) return { error: { message: 'TypeError: Failed to fetch' } };
      if (row.profile_id !== server.session) return { error: { code: '42501', message: 'new row violates row-level security policy' } };
      if (server.rows.some((r) => r.client_attempt_id === row.client_attempt_id)) return { error: { code: '23505', message: 'duplicate key' } };
      server.rows.push(row); return { data: null };
    } }),
  };
  return { server, sb };
}
const passResult = { score: 3, total: 3, passed: true, results: [{ id: 'a', correct: true, answered: true, verdict: 'best' }] };
const noSleep = { sleep: async () => {} };

test('offline: a scenario attempt is queued under its owner and sent once on reconnect (idempotent)', async () => {
  const { server, sb } = fakeServer(PROFILE_A); globalThis.window = { apexSupabase: sb };
  const store = memStore();
  const id = '11111111-1111-4111-8111-111111111111';
  const r1 = await recordScenarioAttempt('o360-four-stroke', v3.version, 'o3-dx-07', passResult, id, { store, ...noSleep });
  assert.deepEqual(r1, { saved: false, queued: true });
  assert.equal(readScenarioQueue(PROFILE_A, store).length, 1);
  assert.equal(readScenarioQueue(PROFILE_B, store).length, 0, 'never stored under another profile');
  // Same attempt retried while still offline does not duplicate the queue entry.
  await recordScenarioAttempt('o360-four-stroke', v3.version, 'o3-dx-07', passResult, id, { store, ...noSleep });
  assert.equal(readScenarioQueue(PROFILE_A, store).length, 1);
  server.online = true;
  assert.deepEqual(await flushScenarioQueue({ store }), { sent: 1, left: 0 });
  assert.equal(server.rows.length, 1); assert.equal(server.rows[0].client_attempt_id, id);
  assert.equal(server.rows[0].attempt_type, 'diagnostic_scenario');
  // A resend of a row the server already has is a duplicate and counts as saved: no second row.
  enqueueScenarioAttempt(server.rows[0], store);
  assert.deepEqual(await flushScenarioQueue({ store }), { sent: 1, left: 0 });
  assert.equal(server.rows.length, 1);
  assert.equal(store._m.size, 0, 'queue key removed when empty');
});

test('offline: the next submit sends older queued attempts first; a different signed-in member never sends them', async () => {
  const { server, sb } = fakeServer(PROFILE_A); globalThis.window = { apexSupabase: sb };
  const store = memStore();
  await recordScenarioAttempt('o360-four-stroke', v3.version, 'o3-dx-05', passResult, '22222222-2222-4222-8222-222222222222', { store, ...noSleep });
  // Member B signs in on the same device while online: A's queue is not touched or sent.
  server.online = true; server.session = PROFILE_B;
  await recordScenarioAttempt('o360-four-stroke', v3.version, 'o3-dx-06', passResult, '33333333-3333-4333-8333-333333333333', { store, ...noSleep });
  assert.deepEqual(server.rows.map((r) => [r.profile_id, r.item_id]), [[PROFILE_B, 'o3-dx-06']]);
  assert.equal(readScenarioQueue(PROFILE_A, store).length, 1);
  // A signs back in: the queued attempt goes first, then the new one.
  server.session = PROFILE_A;
  await recordScenarioAttempt('o360-four-stroke', v3.version, 'o3-dx-07', passResult, '44444444-4444-4444-8444-444444444444', { store, ...noSleep });
  assert.deepEqual(server.rows.slice(1).map((r) => r.item_id), ['o3-dx-05', 'o3-dx-07']);
  assert.equal(readScenarioQueue(PROFILE_A, store).length, 0);
});

test('offline: tampered or foreign rows in a queue are never sent; permanent errors drop the row; queue is capped', async () => {
  const { server, sb } = fakeServer(PROFILE_A); globalThis.window = { apexSupabase: sb };
  const store = memStore();
  const row = (n, profile = PROFILE_A) => ({ profile_id: profile, lab_id: 'o360-four-stroke', lab_version: v3.version, attempt_type: 'diagnostic_scenario',
    item_id: 'o3-dx-07', client_attempt_id: `55555555-5555-4555-8555-${String(n).padStart(12, '0')}`, results: [], score: 1, total: 1, passed: true });
  store.setItem('apex.systemsLab.scenarioQueue.v1.profile.' + PROFILE_A, JSON.stringify([{ row: row(1, PROFILE_B), queued_at: new Date().toISOString() },
    { row: row(2), queued_at: '2000-01-01T00:00:00Z' }, { row: row(3), queued_at: new Date().toISOString() }]));
  server.online = true;
  assert.deepEqual(await flushScenarioQueue({ store }), { sent: 1, left: 0 });
  assert.deepEqual(server.rows.map((r) => r.client_attempt_id.slice(-1)), ['3'], 'foreign-owner row and expired row skipped');
  for (let i = 0; i < SCENARIO_QUEUE_MAX + 5; i++) enqueueScenarioAttempt(row(100 + i), store);
  assert.equal(readScenarioQueue(PROFILE_A, store).length, SCENARIO_QUEUE_MAX);
  assert.throws(() => enqueueScenarioAttempt({ ...row(9), attempt_type: 'knowledge_check' }, store), /not a scenario/);
});

test('offline queue never touches readiness or ACS evidence tables', () => {
  const src = fs.readFileSync(new URL('../../premium/systems-lab/lib/progress.js', import.meta.url), 'utf8');
  for (const t of ['task_evidence', 'readiness', 'acs_']) assert.ok(!new RegExp(`from\\(['"][^'"]*${t}`).test(src), t);
  assert.ok(!/from\(['"](?!systems_lab_attempts|portal_lesson_progress)/.test(src), 'only the two Systems Lab tables are written');
});

// ------------------------------------------------------------------------------------------- release gate (approval evidence)
test('release gate: O-360 Diagnose can be released only with a completed SL-001 approval record matching the exact content', () => {
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/SL001_APPROVAL_RECORD.json'), 'utf8'));
  const reg = JSON.parse(fs.readFileSync(path.join(ROOT, 'premium/systems-lab/content/labs.json'), 'utf8'));
  const mode = reg.labs.find((l) => l.id === 'o360-four-stroke').modes.diagnose;
  const file = path.join(ROOT, 'premium', mode.content.replace(/^\//, ''));
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  // The record keeps the path the file had when it was approved.
  assert.equal(record.content.file.replace(/^site\//, 'premium/'), path.relative(ROOT, file).replace(/\\/g, '/'));
  assert.match(record.prepared_by, /did not perform.*human technical review/);
  if (APPROVED_DECISIONS.has(record.decision)) {
    // Approval must name the exact content, and every gate must carry a human decision or an eligible,
    // fully documented owner exception (test/systems-lab/tools/approval-record.mjs).
    assert.deepEqual(approvalProblems(record, approvalDigest(record.content.file, json)), []);
  } else {
    assert.equal(record.decision, 'pending');
    assert.notEqual(mode.status, 'released', 'Diagnose cannot be released while the SL-001 approval record is pending');
    assert.notEqual(json.status, 'released');
  }
});

test('release gate: an owner exception cannot cover instructor review, claim passes, or go unacknowledged', () => {
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/SL001_APPROVAL_RECORD.json'), 'utf8'));
  if (record.decision !== 'approve_with_owner_exception') return; // only meaningful once an exception is recorded
  const digest = record.content.content_sha256;
  const mutate = (fn) => { const r = structuredClone(record); fn(r); return approvalProblems(r, digest); };
  assert.deepEqual(mutate(() => {}), []);
  const has = (problems, re) => assert.ok(problems.some((x) => re.test(x)), problems.join('; '));
  has(mutate((r) => { r.gates.technical_instructor_review.status = 'owner_exception'; }), /technical_instructor_review cannot be excepted/);
  has(mutate((r) => { r.gates.grading_correction.status = 'owner_exception'; }), /grading_correction cannot be excepted/);
  has(mutate((r) => { r.gates.physical_device_accessibility.results = { D1: 'pass' }; }), /must not carry test results/);
  has(mutate((r) => { r.owner_signoff.exceptions_accepted = []; }), /name exactly the excepted gates/);
  has(mutate((r) => { r.gates.physical_device_accessibility.exception.coverage.TalkBack = 'verified'; r.gates.physical_device_accessibility.exception.coverage['physical Android in Chrome'] = 'verified'; r.gates.physical_device_accessibility.exception.unverified = []; }), /nothing unverified|unverified missing/);
  has(mutate((r) => { delete r.gates.physical_device_accessibility.exception.coverage.TalkBack; }), /"TalkBack" not classified/);
  has(mutate((r) => { r.gates.physical_device_accessibility.exception.not_a_pass = ''; }), /not a pass/);
  has(mutate((r) => { r.decision = 'approve'; }), /decision does not match/);
  has(mutate((r) => { r.content.content_sha256 = '0'.repeat(64); }), /content changed/);
  if (record.gates.production_draft_exclusion?.status === 'owner_exception') {
    has(mutate((r) => { r.gates.production_draft_exclusion.exception.not_met = []; }), /missing from not_met/);
    has(mutate((r) => { r.owner_signoff.exceptions_accepted = ['physical_device_accessibility']; }), /name exactly the excepted gates/);
    has(mutate((r) => { r.gates.ci_packaging_rollback.status = 'owner_exception'; }), /ci_packaging_rollback cannot be excepted/);
  }
});
