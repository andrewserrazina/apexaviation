// Systems Lab progress: per-member exposure, guided-lesson position, knowledge-check and diagnostic SELF-CHECKS.
//
// Self-checks are scored in the browser, so they are NOT ACS evidence: this module never touches task_evidence or
// readiness (docs/PROGRESS_INTEGRATION_PLAN.md, docs/systems-lab-v0.2/PROGRESS_AND_MASTERY_DESIGN.md).
// Every write is best-effort: with no signed-in member, no Supabase client (local testing), or before a migration
// is applied, it does nothing (or keeps a local copy) and the lab keeps working.
//
// Tables:
//   portal_lesson_progress  lesson_id 'lab-<lab>'           exposure (last_viewed_at)            [existing]
//                           lesson_id 'lab-<lab>/<lesson>'  guided lesson: completed, step_index,
//                                                           content_version                      [v172 columns]
//   systems_lab_attempts    attempt_type 'knowledge_check'                                        [v168]
//                           attempt_type 'diagnostic_scenario', item_id, client_attempt_id        [v172]

export const LAB_IDS = Object.freeze(['pitot-static', 'o360-four-stroke']);
const LOCAL_KEY = 'apex.systemsLab.lessons.v1';

/** Pure: the row a knowledge-check result becomes. Throws on anything the table would reject. Shape unchanged
 *  since v168 so it keeps saving whether or not v172 has been applied. */
export function attemptRow(profileId, labId, labVersion, result) {
  if (!profileId) throw new Error('profileId required');
  if (!LAB_IDS.includes(labId)) throw new Error(`unknown lab ${labId}`);
  const { score, total, passed, results = [] } = result;
  if (!Number.isInteger(score) || !Number.isInteger(total) || total <= 0 || score < 0 || score > total) throw new Error('bad score');
  return {
    profile_id: profileId,
    lab_id: labId,
    lab_version: String(labVersion).slice(0, 32),
    attempt_type: 'knowledge_check',
    results: results.map(({ id, correct, answered }) => ({ id, correct: !!correct, answered: !!answered })),
    score, total, passed: !!passed,
  };
}

/** Pure: a diagnostic scenario attempt (needs v172). `clientAttemptId` makes retries idempotent. */
export function scenarioAttemptRow(profileId, labId, contentVersion, scenarioId, result, clientAttemptId) {
  const base = attemptRow(profileId, labId, contentVersion, result);
  if (!/^[a-z0-9][a-z0-9-]{1,63}$/.test(scenarioId || '')) throw new Error('bad scenario id');
  if (!/^[0-9a-f-]{36}$/i.test(clientAttemptId || '')) throw new Error('client attempt id must be a uuid');
  return {
    ...base,
    attempt_type: 'diagnostic_scenario',
    item_id: scenarioId,
    client_attempt_id: clientAttemptId,
    results: result.results.map(({ id, correct, answered, verdict }) => ({ id, correct: !!correct, answered: !!answered, verdict: verdict || null })),
  };
}

/** Pure: the portal_lesson_progress "viewed" row for a lab (lesson_id lab-<id>; not in the portal's LESSON_LIST). */
export function viewRow(profileId, labId, now = new Date()) {
  if (!LAB_IDS.includes(labId)) throw new Error(`unknown lab ${labId}`);
  const at = now.toISOString();
  return { profile_id: profileId, lesson_id: `lab-${labId}`, last_viewed_at: at, updated_at: at };
}

export const lessonKey = (labId, lessonId) => `lab-${labId}/${lessonId}`;

/** Pure: merge a step change into the stored lesson position. Completion is sticky: once a member has completed
 *  a lesson, revisiting an earlier step never un-completes it (idempotent completion writes). */
export function nextLessonState(prev, { stepIndex, stepCount, contentVersion }) {
  if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex >= stepCount) throw new Error('bad step');
  const reachedEnd = stepIndex === stepCount - 1;
  return {
    step_index: stepIndex,
    completed: !!(prev?.completed) || reachedEnd,
    content_version: String(contentVersion).slice(0, 32),
  };
}

/** Pure: the row a lesson position becomes (needs v172 for step_index / content_version). */
export function lessonRow(profileId, labId, lessonId, state, now = new Date()) {
  if (!LAB_IDS.includes(labId)) throw new Error(`unknown lab ${labId}`);
  const at = now.toISOString();
  return { profile_id: profileId, lesson_id: lessonKey(labId, lessonId), completed: !!state.completed,
    step_index: state.step_index, content_version: state.content_version, last_viewed_at: at, updated_at: at };
}

/** Pure: where to resume. A saved position from another content version restarts at step 0 (the steps may have
 *  changed), but completion is kept. Newest of server and local wins. */
export function resumePoint(saved, { stepCount, contentVersion }) {
  if (!saved) return { stepIndex: 0, resumed: false, completed: false };
  const sameVersion = saved.content_version === contentVersion;
  const idx = sameVersion && Number.isInteger(saved.step_index) && saved.step_index < stepCount ? saved.step_index : 0;
  return { stepIndex: idx, resumed: idx > 0, completed: !!saved.completed };
}

export function newerOf(a, b) {
  if (!a) return b || null;
  if (!b) return a;
  return new Date(a.updated_at).getTime() >= new Date(b.updated_at).getTime() ? a : b;
}

/**
 * Pure: the four learning levels for one lab, from real saved data only.
 *   exposure     opened the lab                               (portal_lesson_progress lab-<id>)
 *   completion   reached the end of the guided lesson          (lab-<id>/<lesson>.completed)
 *   knowledge    passed the knowledge check for this lab       (systems_lab_attempts knowledge_check)
 *   application  interpreted diagnostic scenarios              (systems_lab_attempts diagnostic_scenario)
 * None of these is ACS evidence or "mastery" in the readiness sense; the UI calls them self-checks.
 */
export function learningLevels({ labId, lessonId, scenarioIds = [] }, { lessonRows = [], attempts = [] }) {
  const mine = attempts.filter((a) => a.lab_id === labId);
  const kc = mine.filter((a) => (a.attempt_type || 'knowledge_check') === 'knowledge_check');
  const dx = mine.filter((a) => a.attempt_type === 'diagnostic_scenario');
  const passedIds = new Set(dx.filter((a) => a.passed).map((a) => a.item_id));
  const attemptedIds = new Set(dx.map((a) => a.item_id));
  const view = lessonRows.find((r) => r.lesson_id === `lab-${labId}`);
  const lesson = lessonRows.find((r) => r.lesson_id === lessonKey(labId, lessonId));
  const times = [view?.last_viewed_at, lesson?.updated_at, ...mine.map((a) => a.completed_at)].filter(Boolean).map((t) => new Date(t).getTime());
  return {
    exposure: !!(view || lesson || mine.length),
    completion: !!lesson?.completed,
    lessonStep: Number.isInteger(lesson?.step_index) ? lesson.step_index : null,
    knowledge: { attempts: kc.length, passed: kc.some((a) => a.passed) },
    application: {
      available: scenarioIds.length,
      attempted: scenarioIds.filter((id) => attemptedIds.has(id)).length,
      interpreted: scenarioIds.filter((id) => passedIds.has(id)).length,
    },
    scenarioStatus: Object.fromEntries(scenarioIds.map((id) => [id, passedIds.has(id) ? 'passed' : attemptedIds.has(id) ? 'attempted' : null])),
    lastActivity: times.length ? new Date(Math.max(...times)).toISOString() : null,
  };
}

// ------------------------------------------------------------------------------------------- local fallback
// Keeps the lesson position on this device when the member is offline or before v172 is applied. Cross-device
// resume needs the server row.
function localStore() {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
}
export function readLocalLesson(labId, lessonId, store = localStore()) {
  try { return JSON.parse(store?.getItem(LOCAL_KEY) || '{}')[lessonKey(labId, lessonId)] || null; } catch { return null; }
}
export function writeLocalLesson(labId, lessonId, row, store = localStore()) {
  try {
    const all = JSON.parse(store?.getItem(LOCAL_KEY) || '{}');
    all[lessonKey(labId, lessonId)] = row;
    store?.setItem(LOCAL_KEY, JSON.stringify(all));
  } catch { /* private mode or full: ignore */ }
}

// ------------------------------------------------------------------------------------------- retry
const TRANSIENT = (err) => !err || err.status >= 500 || /fetch|network|timeout/i.test(err.message || '');
/** Retries transient failures (network, 5xx) with backoff; constraint or permission errors are final. */
export async function withRetry(fn, { tries = 3, delayMs = 400, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    let res;
    try { res = await fn(); } catch (e) { res = { error: e }; }
    if (!res.error) return res;
    last = res;
    if (!TRANSIENT(res.error) || i === tries - 1) break;
    await sleep(delayMs * 2 ** i);
  }
  return last;
}

/** A unique violation on client_attempt_id means an earlier try already saved this attempt. */
export const isDuplicate = (err) => err?.code === '23505';

// ------------------------------------------------------------------------------------------- Supabase I/O
async function client() {
  const sb = typeof window !== 'undefined' ? window.apexSupabase : null;
  if (!sb || typeof sb.from !== 'function') return null;
  try {
    const { data } = await sb.auth.getSession();
    const id = data?.session?.user?.id;
    return id ? { sb, id } : null;
  } catch { return null; }
}

export async function recordLabView(labId) {
  const c = await client();
  if (!c) return { saved: false };
  try {
    const { error } = await c.sb.from('portal_lesson_progress').upsert(viewRow(c.id, labId), { onConflict: 'profile_id,lesson_id' });
    if (error) console.warn('Systems Lab: view not saved', error.message);
    return { saved: !error };
  } catch (e) { console.warn('Systems Lab: view not saved', e); return { saved: false }; }
}

export async function recordLabAttempt(labId, labVersion, result) {
  const c = await client();
  if (!c) return { saved: false };
  const res = await withRetry(() => c.sb.from('systems_lab_attempts').insert(attemptRow(c.id, labId, labVersion, result)));
  if (res.error) console.warn('Systems Lab: result not saved', res.error.message);
  return { saved: !res.error };
}

export async function recordScenarioAttempt(labId, contentVersion, scenarioId, result, clientAttemptId = crypto.randomUUID()) {
  const c = await client();
  if (!c) return { saved: false };
  const row = scenarioAttemptRow(c.id, labId, contentVersion, scenarioId, result, clientAttemptId);
  const res = await withRetry(() => c.sb.from('systems_lab_attempts').insert(row));
  const saved = !res.error || isDuplicate(res.error);
  if (!saved) console.warn('Systems Lab: scenario result not saved (v172 applied?)', res.error.message);
  return { saved };
}

/** Load this member's saved lesson position (server, else local). */
export async function loadLesson(labId, lessonId) {
  const local = readLocalLesson(labId, lessonId);
  const c = await client();
  if (!c) return local;
  try {
    const { data, error } = await c.sb.from('portal_lesson_progress')
      .select('lesson_id, completed, step_index, content_version, updated_at')
      .eq('profile_id', c.id).eq('lesson_id', lessonKey(labId, lessonId)).maybeSingle();
    if (error) return local;            // e.g. v172 not applied (unknown column): local copy only
    return newerOf(data, local);
  } catch { return local; }
}

/** Save a lesson position. Always keeps a local copy; the server row needs v172. */
export async function saveLesson(labId, lessonId, state) {
  const now = new Date();
  writeLocalLesson(labId, lessonId, { ...state, updated_at: now.toISOString() });
  const c = await client();
  if (!c) return { saved: false, local: true };
  const res = await withRetry(() => c.sb.from('portal_lesson_progress')
    .upsert(lessonRow(c.id, labId, lessonId, state, now), { onConflict: 'profile_id,lesson_id' }));
  return { saved: !res.error, local: true };
}

/** Everything the hub and the lab badges need, for the signed-in member. */
export async function loadAllProgress() {
  const c = await client();
  if (!c) return { signedIn: false, lessonRows: [], attempts: [] };
  const [lessons, attempts] = await Promise.all([
    c.sb.from('portal_lesson_progress').select('*').eq('profile_id', c.id).like('lesson_id', 'lab-%'),
    c.sb.from('systems_lab_attempts').select('*').eq('profile_id', c.id).order('completed_at', { ascending: false }).limit(500),
  ].map((p) => Promise.resolve(p).catch((e) => ({ error: e }))));
  return {
    signedIn: true,
    lessonRows: lessons.error ? [] : lessons.data || [],
    attempts: attempts.error ? [] : attempts.data || [],
    errors: [lessons.error, attempts.error].filter(Boolean).map((e) => e.message || String(e)),
  };
}
