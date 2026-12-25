import { supabase } from './supabase'

// Every call goes through the same Edge Function the mobile app uses.
export async function invokeCheckridePrep(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke('checkride-prep', { body: { action, ...payload } })
  if (error) {
    let message = error.message
    let code
    try {
      const payload = await error.context.json()
      message = payload.error || message
      code = payload.code
    } catch { /* keep the generic message */ }
    // status/code let callers tell "not entitled" from "not released" (APEX-ACS-002).
    throw Object.assign(new Error(message), { status: error.context?.status, code })
  }
  return data
}

export async function loadStudentRecords(profileId, certificateKey) {
  const [progress, binder] = await Promise.all([
    supabase.from('checkride_item_progress').select('item_key, self_rating, times_practiced')
      .eq('profile_id', profileId).eq('certificate_key', certificateKey),
    supabase.from('checkride_binder_entries').select('section_key, entry_key, value')
      .eq('profile_id', profileId).eq('certificate_key', certificateKey),
  ])
  if (progress.error) throw progress.error
  if (binder.error) throw binder.error
  return { progress: progress.data, binder: binder.data }
}

export async function saveRating(profileId, certificateKey, itemKey, selfRating, timesPracticed) {
  const { error } = await supabase.from('checkride_item_progress').upsert({
    profile_id: profileId, certificate_key: certificateKey, item_key: itemKey,
    self_rating: selfRating, times_practiced: timesPracticed, updated_at: new Date().toISOString(),
  })
  if (error) throw error
}

export async function saveBinderEntry(profileId, certificateKey, sectionKey, entryKey, value) {
  const { error } = await supabase.from('checkride_binder_entries').upsert({
    profile_id: profileId, certificate_key: certificateKey, section_key: sectionKey,
    entry_key: entryKey, value, updated_at: new Date().toISOString(),
  })
  if (error) throw error
}
