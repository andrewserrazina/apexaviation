// Systems Lab v0.2: learning framework, diagnose scenarios, progress/mastery, analytics, release gating, hub.
// Pure-module tests: no browser, no network. Run: node --test "test/systems-lab/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LiveFlight } from '../../premium/systems-lab/lib/pitot-static-sim.js';
import { createCycle } from '../../premium/systems-lab/lib/o360-cycle.js';
import { evaluateScenario, checkObservation, validateDiagnoseFile, readPath } from '../../premium/systems-lab/lib/diagnose.js';
import { isPreviewHost, isBranchPreviewHost, reviewModeFor, labIsLinked, modeIsVisible, visibleModes } from '../../premium/systems-lab/lib/release.js';
import { createTracker, LAB_EVENTS } from '../../premium/systems-lab/lib/track.js';
import { LAB_IDS, attemptRow, scenarioAttemptRow, nextLessonState, resumePoint, lessonRow, learningLevels, newerOf,
  withRetry, isDuplicate, readLocalLesson, writeLocalLesson } from '../../premium/systems-lab/lib/progress.js';
import { disposeScene } from '../../premium/systems-lab/lib/dispose.js';
import { buildHubModel, lessonStatus, checkStatus } from '../../premium/systems-lab/hub.js';

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), 'utf8');
const json = (p) => JSON.parse(read(p));
const SITE = '../../site';
const LAB_ROOT = '../../premium';
const registry = json(`${LAB_ROOT}/systems-lab/content/labs.json`);
const pitotDx = json(`${LAB_ROOT}/systems-lab/content/pitot-static-diagnose.json`);
const o360Dx = json(`${LAB_ROOT}/systems-lab/content/o360-four-stroke-diagnose.json`);
const pitotLesson = json(`${LAB_ROOT}/systems-lab/content/pitot-static-lesson.json`);
const o360Lesson = json(`${LAB_ROOT}/systems-lab/content/o360-four-stroke-lesson.json`);
const o360Manifest = json(`${LAB_ROOT}/systems-lab/packages/o360-engine/0.1.2/manifest.json`);
const o360Parts = json(`${LAB_ROOT}/systems-lab/content/o360-four-stroke-components.json`);
const PROD = { preview: false }, PREVIEW = { preview: true };

// ------------------------------------------------------------------------------------------- registry
test('registry: every lab is a known lab, with consistent modes, objectives, ACS and step counts', () => {
  assert.equal(registry.schema, 'apex.systems-lab-registry/1');
  const lessons = { 'pitot-static': pitotLesson, 'o360-four-stroke': o360Lesson };
  for (const lab of registry.labs) {
    assert.ok(LAB_IDS.includes(lab.id), lab.id);
    assert.ok(['released', 'candidate', 'planned'].includes(lab.status));
    assert.ok(lab.acs.length && lab.acs.every((a) => /^PA\.[IVX]+\.[A-Z]$/.test(a.code)), 'task-level ACS codes only');
    for (const m of ['explore', 'learn', 'check', 'diagnose']) assert.ok(lab.modes[m], `${lab.id} ${m}`);
    assert.ok(lab.modes.learn.objectives.length >= 3);
    assert.equal(lab.modes.learn.steps, lessons[lab.id].guided.steps.length, `${lab.id} step count`);
    assert.ok(fs.existsSync(new URL(`${LAB_ROOT}${lab.modes.diagnose.content}`, import.meta.url)));
    assert.ok(fs.existsSync(new URL(`${LAB_ROOT}${lab.href}.html`, import.meta.url)));
    assert.equal(lab.package, lessons[lab.id].package);
  }
});

test('registry statuses match the real approval state (no mode marked released ahead of review)', () => {
  const pitot = registry.labs.find((l) => l.id === 'pitot-static');
  const o360 = registry.labs.find((l) => l.id === 'o360-four-stroke');
  assert.equal(pitotLesson.status, 'instructor-reviewed');
  assert.equal(pitot.status, 'released');
  assert.equal(pitot.modes.diagnose.status, 'draft', 'pitot scenarios are owner-approved but not promoted');
  assert.equal(o360.status, 'released');
  assert.equal(o360Lesson.status, 'released');
  assert.ok(o360Manifest.review.open_gates.includes('instructor_technical_review'));
  // Released O-360 modes are exactly those listed by the owner release records (LAB002-R5 plus SL-001).
  const sl001 = json(`../../docs/systems-lab-v0.2/SL001_RELEASE.json`);
  const r5 = json(`../../docs/systems-lab-v0.2/LAB002_R5_RELEASE.json`);
  assert.deepEqual(visibleModes(o360, PROD), [...r5.modes, ...sl001.modes]);
  // The component text ships only with Diagnose; the superseded 0.2.0 Diagnose file and the Pitot draft stay draft.
  assert.equal(o360Parts.status, o360.modes.diagnose.status);
  for (const f of [pitotDx, o360Dx]) assert.equal(f.status, 'draft');
});

// ------------------------------------------------------------------------------------------- release gating
test('release gating: drafts only on preview hosts; candidate labs never linked from production', () => {
  assert.ok(isPreviewHost('localhost') && isPreviewHost('127.0.0.1') && isPreviewHost('claude-systems-lab-v0-2.apexaviation.pages.dev'));
  assert.ok(!isPreviewHost('apexaviationtx.com') && !isPreviewHost('www.apexaviationtx.com') && !isPreviewHost('pages.dev.evil.com'));
  // The bare project alias serves the production build: not a preview.
  assert.ok(!isPreviewHost('apexaviation.pages.dev') && !isBranchPreviewHost('apexaviation.pages.dev'));
  assert.ok(isBranchPreviewHost('claude-systems-lab-v0-2.apexaviation.pages.dev') && !isBranchPreviewHost('a.b.apexaviation.pages.dev.evil.com'));
  const [pitot, o360] = registry.labs;
  assert.deepEqual(visibleModes(pitot, PROD), ['explore', 'learn', 'check']);
  assert.deepEqual(visibleModes(pitot, PREVIEW), ['explore', 'learn', 'check', 'diagnose']);
  assert.ok(labIsLinked(pitot, PROD) && labIsLinked(o360, PROD) && !labIsLinked({ status: 'candidate' }, PROD) && labIsLinked(o360, PREVIEW));
  assert.ok(!labIsLinked({ status: 'planned' }, PREVIEW));
  assert.ok(!modeIsVisible(undefined, PREVIEW) && !modeIsVisible({ status: 'draft' }, PROD));
});

test('review mode: only on branch previews, opened by ?review or the tab flag, never on production hosts', () => {
  const B = 'claude-systems-lab-v0-2.apexaviation.pages.dev';
  assert.equal(reviewModeFor(B, '?review', null), true);
  assert.equal(reviewModeFor(B, '?utm_source=x&review=1', null), true);
  assert.equal(reviewModeFor(B, '', '1'), true);
  assert.equal(reviewModeFor(B, '', null), false);
  for (const host of ['apexaviationtx.com', 'www.apexaviationtx.com', 'apexaviation.pages.dev', 'localhost', 'lab.apex.test']) {
    assert.equal(reviewModeFor(host, '?review', '1'), false, host);
  }
});

test('review mode drops the Supabase client before any write and marks the page', async () => {
  const saved = { location: globalThis.location, sessionStorage: globalThis.sessionStorage, document: globalThis.document, window: globalThis.window };
  const store = new Map();
  const prepended = [];
  const body = { dataset: {}, prepend: (n) => prepended.push(n) };
  Object.assign(globalThis, {
    location: { hostname: 'claude-systems-lab-v0-2.apexaviation.pages.dev', search: '?review' },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    document: { body, createElement: () => ({ setAttribute() {} }) },
    window: { apexSupabase: { from() { throw new Error('must not be called'); } } },
  });
  try {
    const { enterReviewMode, requireSession } = await import('../../premium/systems-lab/lib/shell.js');
    assert.equal(await requireSession('systems-lab'), 'review');
    assert.equal(globalThis.window.apexSupabase, null);
    assert.equal(store.get('apex-systems-lab-review'), '1');
    assert.equal(body.dataset.reviewMode, 'true');
    assert.match(prepended[0].textContent, /nothing is saved/);
    globalThis.location = { hostname: 'apexaviationtx.com', search: '?review' };
    assert.equal(enterReviewMode(), false);
  } finally { Object.assign(globalThis, saved); }
});

// ------------------------------------------------------------------------------------------- diagnose content
test('diagnose files are structurally valid (objective, configuration, sources, limitations, explained choices)', () => {
  assert.deepEqual(validateDiagnoseFile(pitotDx), []);
  assert.deepEqual(validateDiagnoseFile(o360Dx), []);
  assert.ok(pitotDx.scenarios.length >= 6 && o360Dx.scenarios.length >= 4);
  assert.ok(validateDiagnoseFile({ schema: 'x', scenarios: [] }).length > 0, 'validator rejects junk');
});

test('pitot scenarios cover the directive list, and only the four APOS modes are simulated', () => {
  const modes = new Set(pitotDx.scenarios.flatMap((s) => (s.setup || []).filter((a) => a.type === 'mode').map((a) => a.mode)));
  assert.deepEqual([...modes].sort(), ['pitot_and_drain_blocked', 'pitot_blocked_drain_open', 'static_blocked']);
  const alt = pitotDx.scenarios.find((s) => /alternate static/i.test(s.title));
  assert.ok(alt && alt.simulated === false, 'alternate static is described, never simulated');
  assert.ok(alt.limitations.join(' ').match(/no aircraft-specific/i));
  // never claims the unsupported combined pitot+static case is simulated
  for (const s of pitotDx.scenarios) assert.ok(!(s.simulated && /both.*pitot.*static|pitot and static (are )?blocked/i.test(s.configuration)), s.id);
});

// Same action semantics as app.js runActions (reset / mode / target / advance).
function runPitot(actions) {
  let f = null;
  for (const a of actions) {
    if (a.type === 'reset') { f = new LiveFlight({ altitudeFt: a.altitudeFt, kcas: a.kcas }); f.target.rateFpm = 700; }
    else if (a.type === 'mode') f.setMode(a.mode);
    else if (a.type === 'target') { for (const k of ['altitudeFt', 'kcas', 'rateFpm']) if (a[k] != null) f.target[k] = a[k]; }
    else if (a.type === 'advance') f.advance(a.seconds);
  }
  return f.snapshot();
}

test('every machine-checked pitot observation is what the APOS-parity simulator actually shows', () => {
  let checked = 0;
  for (const s of pitotDx.scenarios.filter((x) => x.simulated)) {
    const state = runPitot(s.setup);
    for (const o of s.observations.filter((x) => x.check)) {
      assert.ok(checkObservation(state, o.check), `${s.id}: "${o.text}" ${JSON.stringify(o.check)} vs ${JSON.stringify({ act: state.actual, ind: state.indicated })}`);
      checked++;
    }
  }
  assert.ok(checked >= 15, `checked ${checked}`);
});

test('every machine-checked engine observation (and checked answer) matches the cycle model', () => {
  const cycle = createCycle(o360Manifest.model);
  let checked = 0;
  for (const s of o360Dx.scenarios) {
    const crank = s.setup.find((a) => 'crank' in a).crank;
    const state = { crank, cyl: Object.fromEntries(cycle.engineState(crank).cylinders.map((c) => [c.cylinder, c])) };
    const checks = [...s.observations, ...s.steps.flatMap((st) => st.choices)].filter((x) => x.check);
    for (const c of checks) { assert.ok(checkObservation(state, c.check), `${s.id}: ${JSON.stringify(c.check)} = ${readPath(state, c.check.metric)}`); checked++; }
  }
  assert.ok(checked >= 8);
  // the firing-order scenario agrees with the verified spec
  assert.deepEqual(o360Manifest.model.firing_order, [1, 3, 2, 4]);
});

test('o360 scenarios never claim rpm, power or temperature values', () => {
  const text = JSON.stringify(o360Dx);
  assert.ok(!/\b\d{3,4}\s*rpm\b/i.test(text) && !/\b\d+\s*(hp|°F|degrees F|psi)\b/i.test(text));
});

test('evaluateScenario: only "best" passes a step; plausible and incorrect do not; unanswered is incomplete', () => {
  const s = pitotDx.scenarios[0];
  const best = Object.fromEntries(s.steps.map((st) => [st.id, st.choices.find((c) => c.verdict === 'best').id]));
  assert.deepEqual(evaluateScenario(s, best).passed, true);
  const plaus = { ...best, [s.steps[0].id]: s.steps[0].choices.find((c) => c.verdict === 'plausible').id };
  const r = evaluateScenario(s, plaus);
  assert.equal(r.passed, false); assert.equal(r.score, s.steps.length - 1); assert.equal(r.results[0].verdict, 'plausible');
  assert.equal(evaluateScenario(s, {}).complete, false);
  assert.throws(() => checkObservation({ a: 1 }, { metric: 'a', op: '?', value: 1 }));
});

// ------------------------------------------------------------------------------------------- progress + mastery
const UID = '11111111-1111-4111-8111-111111111111';
test('lesson position: completion is sticky (idempotent), steps validated, versions respected on resume', () => {
  let st = nextLessonState(null, { stepIndex: 3, stepCount: 8, contentVersion: '0.1.0' });
  assert.deepEqual(st, { step_index: 3, completed: false, content_version: '0.1.0' });
  st = nextLessonState(st, { stepIndex: 7, stepCount: 8, contentVersion: '0.1.0' });
  assert.equal(st.completed, true);
  st = nextLessonState(st, { stepIndex: 1, stepCount: 8, contentVersion: '0.1.0' });
  assert.equal(st.completed, true, 'revisiting step 2 never un-completes');
  assert.throws(() => nextLessonState(null, { stepIndex: 8, stepCount: 8, contentVersion: 'x' }));
  assert.deepEqual(resumePoint(null, { stepCount: 8, contentVersion: '0.1.0' }), { stepIndex: 0, resumed: false, completed: false });
  assert.deepEqual(resumePoint({ step_index: 4, content_version: '0.1.0' }, { stepCount: 8, contentVersion: '0.1.0' }), { stepIndex: 4, resumed: true, completed: false });
  assert.equal(resumePoint({ step_index: 4, content_version: '0.0.9', completed: true }, { stepCount: 8, contentVersion: '0.1.0' }).stepIndex, 0, 'changed content restarts');
  assert.equal(resumePoint({ step_index: 4, content_version: '0.0.9', completed: true }, { stepCount: 8, contentVersion: '0.1.0' }).completed, true);
  assert.equal(resumePoint({ step_index: 12, content_version: '0.1.0' }, { stepCount: 8, contentVersion: '0.1.0' }).stepIndex, 0);
  const row = lessonRow(UID, 'pitot-static', 'guided', st, new Date('2026-12-05T00:00:00Z'));
  assert.equal(row.lesson_id, 'lab-pitot-static/guided');
  assert.ok(!['lesson-', 'framework'].some((p) => row.lesson_id.startsWith(p)), 'never collides with ACS lesson ids');
});

test('newerOf picks the most recent of server and local copies', () => {
  const a = { updated_at: '2026-12-01T00:00:00Z', step_index: 1 }, b = { updated_at: '2026-12-02T00:00:00Z', step_index: 5 };
  assert.equal(newerOf(a, b), b); assert.equal(newerOf(null, a), a); assert.equal(newerOf(a, null), a); assert.equal(newerOf(null, null), null);
});

test('local lesson fallback round-trips and survives a broken store', () => {
  const mem = new Map(); const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  writeLocalLesson('o360-four-stroke', 'guided', { step_index: 2 }, store);
  assert.deepEqual(readLocalLesson('o360-four-stroke', 'guided', store), { step_index: 2 });
  assert.equal(readLocalLesson('pitot-static', 'guided', store), null);
  const broken = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.equal(readLocalLesson('pitot-static', 'guided', broken), null);
  writeLocalLesson('pitot-static', 'guided', {}, broken);
});

test('scenario attempt rows: validated, idempotency key required, knowledge-check row shape unchanged (v168-compatible)', () => {
  const r = { score: 2, total: 2, passed: true, results: [{ id: 'cause', correct: true, answered: true, verdict: 'best' }, { id: 'action', correct: true, answered: true, verdict: 'best' }] };
  const row = scenarioAttemptRow(UID, 'pitot-static', '0.2.0', 'ps-dx-01', r, '22222222-2222-4222-8222-222222222222');
  assert.equal(row.attempt_type, 'diagnostic_scenario'); assert.equal(row.item_id, 'ps-dx-01'); assert.equal(row.results[0].verdict, 'best');
  assert.throws(() => scenarioAttemptRow(UID, 'pitot-static', '0.2.0', 'ps-dx-01', r, 'not-a-uuid'));
  assert.throws(() => scenarioAttemptRow(UID, 'pitot-static', '0.2.0', "x'; drop", r, '22222222-2222-4222-8222-222222222222'));
  assert.throws(() => scenarioAttemptRow(UID, 'carb', '0.2.0', 'ps-dx-01', r, '22222222-2222-4222-8222-222222222222'));
  const kc = attemptRow(UID, 'pitot-static', '0.1.0', { score: 5, total: 6, passed: true, results: [] });
  assert.deepEqual(Object.keys(kc).sort(), ['attempt_type', 'lab_id', 'lab_version', 'passed', 'profile_id', 'results', 'score', 'total']);
});

test('withRetry retries transient failures only; a duplicate key counts as already saved', async () => {
  let n = 0;
  const flaky = async () => (++n < 3 ? { error: { message: 'Failed to fetch' } } : { data: 1 });
  assert.deepEqual(await withRetry(flaky, { sleep: async () => {} }), { data: 1 }); assert.equal(n, 3);
  let m = 0;
  const denied = async () => { m++; return { error: { code: '42501', status: 403, message: 'permission denied' } }; };
  assert.ok((await withRetry(denied, { sleep: async () => {} })).error); assert.equal(m, 1, 'no retry on RLS denial');
  assert.ok(isDuplicate({ code: '23505' }) && !isDuplicate({ code: '42501' }));
});

test('learning levels separate exposure, completion, knowledge and application, from saved rows only', () => {
  const none = learningLevels({ labId: 'pitot-static', lessonId: 'guided', scenarioIds: ['ps-dx-01', 'ps-dx-02'] }, { lessonRows: [], attempts: [] });
  assert.deepEqual([none.exposure, none.completion, none.knowledge.passed, none.application.interpreted, none.lastActivity], [false, false, false, 0, null]);
  const lessonRows = [{ lesson_id: 'lab-pitot-static', last_viewed_at: '2026-12-01T10:00:00Z' },
    { lesson_id: 'lab-pitot-static/guided', completed: false, step_index: 3, updated_at: '2026-12-02T10:00:00Z' },
    { lesson_id: 'lab-o360-four-stroke/guided', completed: true, step_index: 7, updated_at: '2026-12-03T10:00:00Z' }];
  const attempts = [
    { lab_id: 'pitot-static', attempt_type: 'knowledge_check', passed: false, completed_at: '2026-12-02T11:00:00Z' },
    { lab_id: 'pitot-static', passed: true, completed_at: '2026-12-02T12:00:00Z' },   // v168 rows have no attempt_type in some selects
    { lab_id: 'pitot-static', attempt_type: 'diagnostic_scenario', item_id: 'ps-dx-01', passed: false, completed_at: '2026-12-04T09:00:00Z' },
    { lab_id: 'pitot-static', attempt_type: 'diagnostic_scenario', item_id: 'ps-dx-02', passed: true, completed_at: '2026-12-04T10:00:00Z' },
    { lab_id: 'pitot-static', attempt_type: 'diagnostic_scenario', item_id: 'retired-id', passed: true, completed_at: '2026-12-04T10:00:00Z' }];
  const l = learningLevels({ labId: 'pitot-static', lessonId: 'guided', scenarioIds: ['ps-dx-01', 'ps-dx-02', 'ps-dx-03'] }, { lessonRows, attempts });
  assert.equal(l.exposure, true); assert.equal(l.completion, false); assert.equal(l.lessonStep, 3);
  assert.deepEqual(l.knowledge, { attempts: 2, passed: true });
  assert.deepEqual(l.application, { available: 3, attempted: 2, interpreted: 1 }, 'retired scenario ids are not counted');
  assert.deepEqual(l.scenarioStatus, { 'ps-dx-01': 'attempted', 'ps-dx-02': 'passed', 'ps-dx-03': null });
  assert.equal(l.lastActivity, '2026-12-04T10:00:00.000Z');
});

// ------------------------------------------------------------------------------------------- readiness isolation
test('Systems Lab code never writes ACS evidence or touches readiness', () => {
  for (const f of ['lib/progress.js', 'lib/diagnose.js', 'lib/track.js', 'app.js', 'o360-app.js', 'hub.js']) {
    const src = read(`${LAB_ROOT}/systems-lab/${f}`).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const bad of ['task_evidence', 'record_task_evidence', 'readiness_snapshot', 'compute_readiness', 'portal_question_progress', 'portal_scenario_progress', 'entitlement']) {
      assert.ok(!src.includes(bad), `${f} references ${bad}`);
    }
  }
});

// ------------------------------------------------------------------------------------------- analytics
test('tracker: milestone events deduped per page load, unknown names rejected, profile context merged', () => {
  const sent = [];
  const t = createTracker((n, p) => sent.push([n, p]));
  t.setContext({ profile_id: UID });
  assert.equal(t.once('systems_lab_mode_entered', { lab: 'pitot-static', mode: 'learn' }), true);
  assert.equal(t.once('systems_lab_mode_entered', { lab: 'pitot-static', mode: 'learn' }), false);
  assert.equal(t.once('systems_lab_mode_entered', { lab: 'pitot-static', mode: 'check' }), true);
  t.always('systems_lab_quiz_completed', { lab: 'pitot-static', score: 5 });
  t.always('systems_lab_quiz_completed', { lab: 'pitot-static', score: 6 });
  assert.equal(sent.length, 4); assert.equal(sent[0][1].profile_id, UID);
  assert.throws(() => t.always('systems_lab_slider_moved', {}));
  const broken = createTracker(() => { throw new Error('offline'); });
  assert.equal(broken.always('systems_lab_opened', {}), false, 'analytics failure never breaks the lab');
});

test('every Systems Lab event is in the portal allowlist, and every lab page loads analytics-events.js', () => {
  const allow = read(`${SITE}/analytics-events.js`);
  for (const e of LAB_EVENTS) assert.ok(allow.includes(`'${e}'`), e);
  for (const page of ['index.html', 'pitot-static.html', 'o360-engine.html']) {
    const html = read(`${LAB_ROOT}/systems-lab/${page}`);
    assert.ok(html.indexOf('portal-supabase.js') < html.indexOf('analytics-events.js'), `${page}: analytics after supabase`);
  }
  // no per-frame or per-input events: only once()/always() call sites, none inside frame/render/input handlers
  for (const f of ['app.js', 'o360-app.js']) {
    const src = read(`${LAB_ROOT}/systems-lab/${f}`);
    const body = (name) => (src.match(new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n\\}`)) || [''])[0];
    for (const fn of ['frame', 'render']) assert.ok(!/labTracker|apexTrack/.test(body(fn)), `${f} ${fn}() must not track`);
  }
});

// ------------------------------------------------------------------------------------------- hub
test('hub model: real progress only, both labs linked in production, continue-learning from saved data', () => {
  const ids = { 'pitot-static': pitotDx.scenarios.map((s) => s.id), 'o360-four-stroke': o360Dx.scenarios.map((s) => s.id) };
  const empty = buildHubModel(registry, { lessonRows: [], attempts: [] }, PROD, ids);
  assert.deepEqual(empty.labs.map((l) => l.lab.id), ['pitot-static', 'o360-four-stroke']);
  assert.deepEqual(empty.unlisted, []);
  assert.equal(empty.next, null, 'no invented "continue" when there is no activity');
  assert.deepEqual(empty.challenges.map((l) => l.lab.id), ['o360-four-stroke'], 'production challenges: only the released O-360 Diagnose');
  assert.equal(lessonStatus(empty.labs[0]), 'Not started');
  assert.equal(checkStatus(empty.labs[0].levels.knowledge), 'Not taken');
  const progress = { lessonRows: [{ lesson_id: 'lab-pitot-static/guided', step_index: 2, completed: false, updated_at: '2026-12-04T00:00:00Z' }], attempts: [] };
  const p = buildHubModel(registry, progress, PREVIEW, ids);
  assert.equal(p.labs.length, 2); assert.equal(p.challenges.length, 2);
  assert.equal(p.next.mode, 'learn'); assert.match(p.next.text, /step 3 of 8/);
  const done = buildHubModel(registry, { lessonRows: [{ lesson_id: 'lab-pitot-static/guided', step_index: 7, completed: true, updated_at: '2026-12-04T00:00:00Z' }], attempts: [] }, PROD, ids);
  assert.equal(done.next.mode, 'check');
  assert.equal(checkStatus({ attempts: 1, passed: false }), 'Attempted (1 try)');
  assert.ok(!/%/.test(read(`${LAB_ROOT}/systems-lab/hub.js`).replace(/\/\/.*$/gm, '')), 'no percentages anywhere in the hub');
});

// ------------------------------------------------------------------------------------------- components + disposal
test('engine part details cover every selectable part, with function, relationships and a source', () => {
  assert.deepEqual(Object.keys(o360Parts.components).sort(), Object.keys(o360Lesson.components).sort());
  for (const [k, c] of Object.entries(o360Parts.components)) for (const f of ['name', 'function', 'relationships', 'source']) assert.ok(c[f]?.length > 3, `${k}.${f}`);
});

test('disposeScene frees each geometry, material and texture exactly once', () => {
  let n = 0; const d = () => ({ dispose: () => n++ });
  const tex = Object.assign(d(), { isTexture: true });
  const sharedMat = Object.assign(d(), { map: tex });
  const objs = [{ geometry: d(), material: sharedMat }, { geometry: d(), material: [sharedMat, d()] }, {}];
  const freed = disposeScene({ traverse: (fn) => objs.forEach(fn) });
  assert.equal(freed, 5); assert.equal(n, 5);
});

test('lab pages load no third-party analytics or advertising tags (lab events stay first-party)', () => {
  const dir = new URL('../../premium/systems-lab/', import.meta.url);
  const files = ['index.html', 'pitot-static.html', 'o360-engine.html', 'app.js', 'hub.js', 'o360-app.js',
    ...fs.readdirSync(new URL('lib/', dir)).map((f) => `lib/${f}`)];
  const thirdParty = /googletagmanager|gtag\/js|\bgtag\(|connect\.facebook|\bfbq\(|clarity\.ms|analytics\.tiktok|\bttq\.|snap\.licdn|doubleclick/;
  for (const f of files) {
    const src = fs.readFileSync(new URL(f, dir), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    assert.ok(!thirdParty.test(src), `${f} loads or calls a third-party tag`);
  }
});
