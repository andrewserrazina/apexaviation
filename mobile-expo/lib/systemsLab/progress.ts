import release from '../../systems-lab/release.json'
import { LargeSecureStore } from '../largeSecureStore'
import { generateReviewIdempotencyKey } from '../reviewIdempotencyKey'
import { supabase } from '../supabase'
import type { Answer } from './bridge'

const store = new LargeSecureStore()
const lesson = 'lab-pitot-static/guided'
const table = 'portal_lesson_progress'
type Position = { step_index: number; completed: boolean; content_version: string; updated_at: string }
type Attempt = { client_attempt_id: string; results: Answer[]; score: number; passed: boolean; lab_version: string }
type Cache = { position?: Position; dirty?: boolean; attempts: Attempt[]; passed: boolean; viewed?: string }
type Milestone = 'hub_viewed' | 'opened' | 'lesson_started' | 'lesson_resumed' | 'lesson_completed' | 'quiz_completed'

export function resume(position?: Position) {
  const step = position?.step_index
  return position?.content_version === release.version && Number.isInteger(step) && step! >= 0 && step! < release.steps ? step! : 0
}

// Match web's newest timestamp and sticky completion. Never add credit for a mismatched step list.
export function merge(local?: Position, remote?: Position) {
  const newest = local && (!remote || Date.parse(local.updated_at) > Date.parse(remote.updated_at)) ? local : remote
  return newest && { ...newest, completed: !!(remote?.completed || local?.completed) }
}

async function verify(user: string) {
  const { data, error } = await supabase.auth.getSession()
  if (error || !user || data.session?.user.id !== user ||
      (data.session.expires_at && data.session.expires_at <= Date.now() / 1000)) throw new Error('Sign in again')
}

export async function track(user: string, event: Milestone) {
  try {
    await verify(user)
    await supabase.from('analytics_events').insert({
      profile_id: user, event_name: 'systems_lab_' + event,
      properties: { lab: release.id, version: release.version, platform: 'native' },
    })
  } catch { /* Analytics is best effort and never blocks study. */ }
}

// Serialize local edits independently of network requests, even across fast route changes.
let writes = Promise.resolve()
function edit(user: string, change: (cache: Cache) => void = () => {}) {
  const key = 'systems-lab-v1-' + user
  const result = writes.then(async () => {
    const raw = await store.getItem(key)
    const cache: Cache = raw ? JSON.parse(raw) : { attempts: [], passed: false }
    change(cache)
    const next = JSON.stringify(cache)
    if (next !== raw) await store.setItem(key, next)
    return cache
  })
  writes = result.then(() => {}, () => {})
  return result
}

export function saveStep(user: string, step: number) {
  return edit(user, cache => {
    const prev = cache.position
    const now = Date.now()
    if (prev && Date.parse(prev.updated_at) > now + 60000) throw new Error('Check device clock')
    cache.position = {
      step_index: step, completed: !!prev?.completed || step === release.steps - 1,
      content_version: release.version,
      updated_at: new Date(Math.max(now, prev ? Date.parse(prev.updated_at) + 1 : 0)).toISOString(),
    }
    cache.dirty = true
  })
}

export function saveQuiz(user: string, results: Answer[]) {
  return edit(user, cache => {
    const score = results.filter(r => r.correct).length
    const passed = score >= release.pass
    cache.passed ||= passed
    cache.attempts.push({ client_attempt_id: generateReviewIdempotencyKey(), results, score, passed, lab_version: release.version })
  })
}

export function saveView(user: string) {
  return edit(user, cache => { cache.viewed = new Date().toISOString() })
}

async function syncLesson(user: string, cache: Cache) {
  const filter = { profile_id: user, lesson_id: lesson }
  await verify(user)
  const { data, error } = await supabase.from(table)
    .select('step_index,completed,content_version,updated_at').match(filter).maybeSingle()
  if (error) throw error
  const remote: Position | undefined = data ?? undefined
  const position = merge(cache.position, remote)
  if (!position) return
  const changed = cache.dirty && (!remote || position.updated_at !== remote.updated_at || position.completed !== remote.completed)
  if (changed) {
    await verify(user)
    const row = { ...position, last_viewed_at: position.updated_at }
    // A concurrent web write must win the race. Retry against a fresh snapshot on conflict.
    const query = remote
      ? supabase.from(table).update(row).match(filter).eq('updated_at', remote.updated_at)
      : supabase.from(table).insert({ ...filter, ...row })
    const saved = await query.select('updated_at').single()
    if (saved.error || !saved.data) throw new Error('Sync conflict')
  }
  await edit(user, latest => {
    if (latest.position?.updated_at === cache.position?.updated_at) {
      latest.position = position
      latest.dirty = false
    } else if (position.completed && latest.position) latest.position.completed = true
  })
}

async function flush(user: string) {
  const cache = await edit(user)
  await syncLesson(user, cache)
  for (const attempt of cache.attempts) {
    await verify(user)
    const { error } = await supabase.from('systems_lab_attempts').insert({
      ...attempt, profile_id: user, lab_id: release.id, attempt_type: 'knowledge_check', total: attempt.results.length,
    })
    if (error && error.code !== '23505') throw error
    await edit(user, latest => {
      latest.attempts = latest.attempts.filter(a => a.client_attempt_id !== attempt.client_attempt_id)
    })
  }
  if (cache.viewed) {
    await verify(user)
    const { error } = await supabase.from(table).upsert({
      profile_id: user, lesson_id: 'lab-' + release.id, last_viewed_at: cache.viewed, updated_at: cache.viewed,
    }, { onConflict: 'profile_id,lesson_id' })
    if (error) throw error
    await edit(user, latest => { if (latest.viewed === cache.viewed) delete latest.viewed })
  }
  if (!cache.passed) {
    await verify(user)
    const { data, error } = await supabase.from('systems_lab_attempts').select('passed')
      .match({ profile_id: user, lab_id: release.id, attempt_type: 'knowledge_check', passed: true }).limit(1)
    if (error) throw error
    if (data?.length) await edit(user, latest => { latest.passed = true })
  }
}

export async function localProgress(user: string) {
  const cache = await edit(user)
  return { step: resume(cache.position), completed: !!cache.position?.completed, passed: cache.passed,
    pending: !!(cache.dirty || cache.attempts.length || cache.viewed) }
}

const running = new Map<string, Promise<void>>()
export async function sync(user: string) {
  // Coalesce bursts. Local edits during upload remain dirty until their own pass.
  const prior = running.get(user)
  if (prior) await prior.catch(() => {})
  let job = running.get(user)
  if (!job) {
    job = flush(user).finally(() => running.delete(user))
    running.set(user, job)
  }
  await job
  return localProgress(user)
}
