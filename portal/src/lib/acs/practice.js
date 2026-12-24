// Practice session builder. A session is a fixed queue of item keys chosen
// by filters; the queue and results live in sessionStorage so a student can
// open an ACS element mid-session and come back to the same place.

import { compareAcsCodes } from './identifiers.js'
import { MASTERY_LABELS } from './mastery.js'

export const PRACTICE_MODES = {
  mixed: 'Mixed review',
  element: 'Single element',
  task: 'One Task',
  area: 'Area of Operation review',
  weak: 'Weak-area review',
  deficiencies: 'Knowledge test deficiencies',
  scenarios: 'Scenario-based study',
  incorrect: 'Questions I missed',
  bookmarked: 'Bookmarked',
  unpracticed: 'Not yet practiced',
}

export const DEFAULT_PRACTICE_FILTERS = {
  mode: 'mixed',
  types: ['K', 'R', 'S'],
  difficulties: [1, 2, 3],
  collections: ['questions', 'scenarios'],
  area: '',
  taskCode: '',
  elementCode: '',
  limit: 15,
}

function latestOutcomeByItem(attempts) {
  const m = new Map()
  for (const a of [...(attempts ?? [])].sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at))) m.set(a.item_key, a.outcome)
  return m
}

/**
 * @param ctx { model, index, mastery, attempts, bookmarkedCodes, bookmarkedItems, deficiencyCodes, random }
 * @returns { queue: [{ key, collection, primaryCode }], empty reason when nothing matched }
 */
export function buildPracticeQueue(filters, ctx) {
  const f = { ...DEFAULT_PRACTICE_FILTERS, ...filters }
  const { model, index, mastery, attempts = [], bookmarkedCodes = new Set(), bookmarkedItems = new Set(), deficiencyCodes = new Set(), random = Math.random } = ctx
  const last = latestOutcomeByItem(attempts)
  const weakCodes = new Set(
    [...(mastery?.values() ?? [])].filter((m) => m.status === 'needs_review' || m.status === 'practicing').map((m) => m.code),
  )

  const inScope = (codes) => {
    const els = codes.map((c) => model.elements.get(c)).filter(Boolean)
    if (!els.length) return false
    const primary = els[0]
    if (!f.types.includes(primary.type)) return false
    if (f.area && !els.some((e) => e.area === f.area)) return false
    if (f.taskCode && !els.some((e) => e.taskCode === f.taskCode)) return false
    if (f.elementCode && !codes.some((c) => c === f.elementCode || model.elements.get(c)?.parentCode === f.elementCode)) return false
    switch (f.mode) {
      case 'weak':
        return codes.some((c) => weakCodes.has(c))
      case 'deficiencies':
        return codes.some((c) => deficiencyCodes.has(c) || deficiencyCodes.has(model.elements.get(c)?.parentCode))
      default:
        return true
    }
  }

  const collections = f.mode === 'scenarios' ? ['scenarios'] : f.collections
  const candidates = []
  for (const item of index.byKey.values()) {
    if (!collections.includes(item.collection)) continue
    const codes = item.body?.acs ?? []
    if (!inScope(codes)) continue
    if (item.collection === 'questions' && !f.difficulties.includes(item.body.difficulty)) continue
    if (item.collection === 'scenarios' && item.body.difficulty && !f.difficulties.includes(item.body.difficulty)) continue
    if (f.mode === 'incorrect' && !['incorrect', 'partial'].includes(last.get(item.key))) continue
    if (f.mode === 'unpracticed' && last.has(item.key)) continue
    if (f.mode === 'bookmarked' && !bookmarkedItems.has(item.key) && !codes.some((c) => bookmarkedCodes.has(c))) continue
    candidates.push({ key: item.key, collection: item.collection, primaryCode: codes[0] })
  }

  const shuffled = candidates.map((c) => [random(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1])
  const queue = shuffled.slice(0, Math.max(1, f.limit))
  // Present in ACS order within the session so related items sit together.
  queue.sort((a, b) => compareAcsCodes(a.primaryCode, b.primaryCode))
  return { queue, available: candidates.length, emptyReason: candidates.length ? null : emptyReason(f) }
}

function emptyReason(f) {
  if (f.mode === 'incorrect') return 'Nothing to retry: no missed or partly answered items match these filters.'
  if (f.mode === 'unpracticed') return 'Every item that matches these filters has been practiced.'
  if (f.mode === 'bookmarked') return 'No bookmarked elements or items match these filters.'
  if (f.mode === 'weak') return `No elements are currently "${MASTERY_LABELS.needs_review}" or "${MASTERY_LABELS.practicing}".`
  if (f.mode === 'deficiencies') return 'No practice content is mapped to the deficiency codes you entered.'
  return 'No practice content matches these filters.'
}

// ─── Session persistence ────────────────────────────────────────────────
const KEY = (id) => `apex.acs.session.${id}`

export function createSession(storage, programKey, filters, queue, now = Date.now()) {
  const id = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`
  const session = { id, programKey, filters, queue, position: 0, results: {}, createdAt: new Date(now).toISOString() }
  storage.setItem(KEY(id), JSON.stringify(session))
  return session
}

export function readSession(storage, id) {
  if (!id) return null
  try {
    const s = JSON.parse(storage.getItem(KEY(id)) ?? 'null')
    return s && Array.isArray(s.queue) ? s : null
  } catch {
    return null
  }
}

export function saveSession(storage, session) {
  storage.setItem(KEY(session.id), JSON.stringify(session))
  return session
}
