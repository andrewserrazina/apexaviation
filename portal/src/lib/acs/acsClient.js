// Persistence for ACS practice evidence (V196 tables) plus the existing
// V195 self-ratings. RLS enforces ownership, release and entitlement; the
// profile id is passed only so queries are explicit.
import { supabase } from '../supabase'
import { invokeCheckridePrep } from '../checkridePrepClient'

const MISSING_TABLE = '42P01'

/**
 * Content for a program. Entitled students (and admins previewing) get the
 * full served content; anyone else falls back to the free explorer sample.
 * Returns mode: 'full' | 'preview' | 'sample' | 'unavailable'.
 */
export async function loadProgramContent(programKey, invoke = invokeCheckridePrep) {
  try {
    const content = await invoke('content', { certificateKey: programKey })
    return { mode: content.preview ? 'preview' : 'full', items: content.items }
  } catch (e) {
    if (e.status !== 403 && e.status !== 404) throw e
  }
  try {
    const sample = await invoke('explorer_samples', { certificateKey: programKey })
    return { mode: 'sample', items: sample.items }
  } catch (e) {
    if (e.status === 404) return { mode: 'unavailable', items: [] }
    throw e
  }
}

export async function loadAcsRecords(profileId, programKey, client = supabase) {
  const q = (table, cols, ownerCol = 'profile_id', order = null) => {
    let query = client.from(table).select(cols).eq(ownerCol, profileId).eq('certificate_key', programKey)
    if (order) query = query.order(order, { ascending: true })
    return query
  }
  const [ratings, attempts, bookmarks, deficiencies, assessments] = await Promise.all([
    q('checkride_item_progress', 'item_key, self_rating, times_practiced, updated_at'),
    q('acs_practice_attempts', 'id, item_key, item_version, collection, acs_codes, outcome, confidence, session_id, created_at', 'profile_id', 'created_at').limit(5000),
    q('acs_bookmarks', 'target_type, target_key, created_at'),
    q('acs_deficiency_entries', 'id, acs_document, raw_code, element_code, resolution_status, remediation_status, created_at, updated_at', 'profile_id', 'created_at'),
    q('acs_instructor_assessments', 'id, element_code, result, method, notes, assessed_at', 'student_id', 'assessed_at'),
  ])
  if (ratings.error) throw ratings.error
  const v196 = [attempts, bookmarks, deficiencies, assessments]
  // V196 is unapplied until owner approval; the explorer still works without it.
  if (v196.some((r) => r.error?.code === MISSING_TABLE)) {
    return { available: false, selfRatings: ratings.data ?? [], attempts: [], bookmarks: [], deficiencies: [], instructorAssessments: [] }
  }
  for (const r of v196) if (r.error) throw r.error
  return {
    available: true,
    selfRatings: ratings.data ?? [],
    attempts: attempts.data ?? [],
    bookmarks: bookmarks.data ?? [],
    deficiencies: deficiencies.data ?? [],
    instructorAssessments: assessments.data ?? [],
  }
}

export async function recordAttempt(profileId, programKey, item, { outcome, confidence = null, sessionId = null }, client = supabase) {
  const row = {
    profile_id: profileId,
    certificate_key: programKey,
    item_key: item.key,
    item_version: item.version ?? null,
    collection: item.collection,
    acs_codes: item.body.acs,
    outcome,
    confidence,
    session_id: sessionId,
  }
  const { data, error } = await client.from('acs_practice_attempts').insert(row).select().single()
  if (error) throw error
  return data
}

export async function setBookmark(profileId, programKey, targetType, targetKey, on, client = supabase) {
  const key = { profile_id: profileId, certificate_key: programKey, target_type: targetType, target_key: targetKey }
  const { error } = on
    ? await client.from('acs_bookmarks').upsert(key)
    : await client.from('acs_bookmarks').delete().match(key)
  if (error) throw error
}

export async function addDeficiency(profileId, programKey, publicationId, resolution, client = supabase) {
  const { data, error } = await client.from('acs_deficiency_entries').insert({
    profile_id: profileId,
    certificate_key: programKey,
    acs_document: publicationId,
    raw_code: resolution.input,
    element_code: resolution.element?.code ?? null,
    resolution_status: resolution.status,
  }).select().single()
  if (error) throw error
  return data
}

export async function updateDeficiency(id, patch, client = supabase) {
  const { data, error } = await client.from('acs_deficiency_entries').update(patch).eq('id', id).select().single()
  if (error) throw error
  return data
}

export async function deleteDeficiency(id, client = supabase) {
  const { error } = await client.from('acs_deficiency_entries').delete().eq('id', id)
  if (error) throw error
}

/** Staff only (RLS). The database sets assessor and time. */
export async function recordInstructorAssessment(studentId, programKey, publicationId, elementCode, { result, method, notes }, client = supabase) {
  const { data, error } = await client.from('acs_instructor_assessments').insert({
    student_id: studentId,
    certificate_key: programKey,
    acs_document: publicationId,
    element_code: elementCode,
    result,
    method,
    notes: notes || null,
  }).select().single()
  if (error) throw error
  return data
}
