// Explorer search and filters. Searches the official wording and the
// task/area titles; identifier queries match codes by prefix so "PA.I.B"
// lists the whole task and "I.B.K3" works without the publication prefix.

import { compareAcsCodes } from './identifiers.js'

const CODE_LIKE = /^([A-Za-z]{2}\.)?[IVXLivxl]+(\.[A-Za-z](\.[KRSkrs]\d{0,2}[a-zA-Z]?)?)?\.?$/

function normalizeCodeQuery(q, prefix) {
  const s = q.replace(/\s+/g, '').replace(/\.$/, '')
  const parts = s.split('.')
  const withPrefix = parts[0].length === 2 && /^[A-Za-z]{2}$/.test(parts[0]) && !/^[IVXL]+$/i.test(parts[0]) ? parts : [prefix, ...parts]
  const [p, area, task, el] = withPrefix
  const element = el ? el.replace(/^([krs])(\d*)([a-z]?)$/i, (_, t, n, sub) => `${t.toUpperCase()}${n}${sub.toLowerCase()}`) : undefined
  return [p.toUpperCase(), area?.toUpperCase(), task?.toUpperCase(), element].filter(Boolean).join('.')
}

export function isCodeQuery(q) {
  const s = String(q ?? '').trim()
  return s.includes('.') && CODE_LIKE.test(s)
}

function tokens(q) {
  return String(q ?? '').toLowerCase().match(/[a-z0-9]+/g) ?? []
}

export const DEFAULT_FILTERS = { query: '', types: ['K', 'R', 'S'], statuses: [], area: '', bookmarkedOnly: false, withPracticeOnly: false }

/**
 * @returns elements matching every filter, in ACS order. Parent elements
 * match when any sub-element matches so the hierarchy stays navigable.
 */
export function searchElements(model, filters = DEFAULT_FILTERS, ctx = {}) {
  const { mastery, bookmarkedCodes = new Set(), practiceCount = () => 0 } = ctx
  const f = { ...DEFAULT_FILTERS, ...filters }
  const q = f.query.trim()
  const codeQuery = q && isCodeQuery(q) ? normalizeCodeQuery(q, model.publication.codePrefix) : null
  const words = codeQuery ? [] : tokens(q)

  const matches = (el) => {
    if (!f.types.includes(el.type)) return false
    if (f.area && el.area !== f.area) return false
    if (f.bookmarkedOnly && !bookmarkedCodes.has(el.code)) return false
    if (f.withPracticeOnly && practiceCount(el.code) === 0) return false
    if (f.statuses.length && !f.statuses.includes(mastery?.get(el.code)?.status ?? 'not_started')) return false
    if (codeQuery) return el.code === codeQuery || el.code.startsWith(`${codeQuery}.`) || el.code.startsWith(codeQuery)
    if (!words.length) return true
    const hay = `${el.officialText} ${el.taskTitle} ${el.areaTitle}`.toLowerCase()
    return words.every((w) => hay.includes(w))
  }

  const hit = new Set()
  for (const el of model.elements.values()) {
    if (matches(el)) {
      hit.add(el.code)
      if (el.parentCode) hit.add(el.parentCode)
    }
  }
  return [...hit].sort(compareAcsCodes).map((c) => model.elements.get(c))
}

/** Exact code lookup for deep links and the "go to code" box. */
export function findByCode(model, raw) {
  const q = normalizeCodeQuery(String(raw ?? '').trim(), model.publication.codePrefix)
  return model.elements.get(q) ?? model.tasks.get(q) ?? null
}

/** Group a flat element list by area then task for display. */
export function groupByTask(model, elements) {
  const out = []
  for (const area of model.areas) {
    const tasks = []
    for (const taskCode of area.taskCodes) {
      const list = elements.filter((e) => e.taskCode === taskCode)
      if (list.length) tasks.push({ task: model.tasks.get(taskCode), elements: list })
    }
    if (tasks.length) out.push({ area, tasks })
  }
  return out
}
