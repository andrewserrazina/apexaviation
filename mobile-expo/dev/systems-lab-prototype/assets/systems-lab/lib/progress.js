// Systems Lab progress: per-member "viewed" marker and knowledge-check SELF-CHECK results.
//
// Self-checks are scored in the browser, so they are NOT ACS evidence: this module never touches
// task_evidence or readiness (docs/PROGRESS_INTEGRATION_PLAN.md). Every write is best-effort: with no
// signed-in member, no Supabase client (local testing), or before migration v168 is applied, it does
// nothing and the lab keeps working.

export const LAB_IDS = Object.freeze(['pitot-static', 'o360-four-stroke']);

/** Pure: the row a knowledge-check result becomes. Throws on anything the table would reject. */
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

/** Pure: the portal_lesson_progress "viewed" row for a lab (lesson_id lab-<id>; not in the portal's LESSON_LIST). */
export function viewRow(profileId, labId, now = new Date()) {
  if (!LAB_IDS.includes(labId)) throw new Error(`unknown lab ${labId}`);
  const at = now.toISOString();
  return { profile_id: profileId, lesson_id: `lab-${labId}`, last_viewed_at: at, updated_at: at };
}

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
  try {
    const { error } = await c.sb.from('systems_lab_attempts').insert(attemptRow(c.id, labId, labVersion, result));
    if (error) console.warn('Systems Lab: result not saved', error.message);
    return { saved: !error };
  } catch (e) { console.warn('Systems Lab: result not saved', e); return { saved: false }; }
}
