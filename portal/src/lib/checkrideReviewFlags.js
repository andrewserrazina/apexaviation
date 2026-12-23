// Automated checks that order the instructor's review queue. They point at
// what to read first. They never approve, reject or change an item, and a
// clean result does not mean the content is correct.

export const FLAGS = {
  missing_field: { label: 'Missing required text', weight: 100 },
  no_sources: { label: 'No source cited', weight: 80 },
  regulatory_without_cfr: { label: 'Marked regulatory, no 14 CFR cite', weight: 60 },
  duplicate_question: { label: 'Near-duplicate of another draft', weight: 50 },
  duplicate_live: { label: 'Near-duplicate of a live question', weight: 50 },
  revises_live: { label: 'Changes a question customers see', weight: 40 },
  numbers_without_reference: { label: 'States limits, no FAA reference', weight: 40 },
  emergency_or_stall: { label: 'Emergency, stall or system failure', weight: 20 },
  has_caveats: { label: 'Has exceptions or limits to check', weight: 10 },
}

const REQUIRED = ['question', 'model_answer', 'explanation', 'dpe_evaluating', 'real_world']
const PRIMARY = /^(14|49) CFR |^AIM |^FAA-H-|^AC /
const NUMBER_WITH_UNIT = /\b\d[\d,.]*\s?(feet|foot|ft|agl|msl|knots|kt|hours?|days?|months?|years?|miles|nm|sm|percent|%|degrees|inches|psi|gallons|minutes)\b/i

const words = (s) => new Set(String(s ?? '').toLowerCase().match(/[a-z0-9]{3,}/g) || [])
function jaccard(a, b) {
  let shared = 0
  for (const w of a) if (b.has(w)) shared += 1
  return shared / (a.size + b.size - shared || 1)
}
export const DUPLICATE_THRESHOLD = 0.6

function ownFlags(item) {
  const flags = []
  const b = item.body ?? {}
  if (!b.sources?.length) flags.push('no_sources')
  if (item.collection !== 'questions') return flags
  if (REQUIRED.some((f) => !String(b[f] ?? '').trim()) || !b.common_mistakes?.length) flags.push('missing_field')
  const refs = (b.sources ?? []).map((s) => s.ref)
  if (b.requirement_level === 'regulatory' && !refs.some((r) => r.startsWith('14 CFR '))) flags.push('regulatory_without_cfr')
  if (NUMBER_WITH_UNIT.test(b.model_answer ?? '') && !refs.some((r) => PRIMARY.test(r))) flags.push('numbers_without_reference')
  if (b.revises) flags.push('revises_live')
  if (/emergenc|stall|spin|failure|fire|icing/i.test(`${b.question} ${b.category}`)) flags.push('emergency_or_stall')
  if (b.caveats) flags.push('has_caveats')
  return flags
}

/**
 * @param items  checkride_content_items rows of ONE product
 * @param live   [{ id, question }] live questions, to catch re-asked ones
 * @returns items with { flags, related, score, tier }, highest priority first
 */
export function analyzeQueue(items, live = []) {
  const questions = items.filter((i) => i.collection === 'questions')
  const tokens = new Map(questions.map((i) => [i, words(i.body.question)]))
  const related = new Map(questions.map((i) => [i, new Set()]))
  const flags = new Map(items.map((i) => [i, new Set(ownFlags(i))]))

  for (let a = 0; a < questions.length; a += 1) {
    for (let b = a + 1; b < questions.length; b += 1) {
      const x = questions[a]
      const y = questions[b]
      if (x.item_key === y.item_key || jaccard(tokens.get(x), tokens.get(y)) < DUPLICATE_THRESHOLD) continue
      for (const [one, other] of [[x, y], [y, x]]) {
        flags.get(one).add('duplicate_question')
        related.get(one).add(other.item_key)
      }
    }
  }
  const liveTokens = live.map((q) => [q.id, words(q.question)])
  for (const item of questions) {
    for (const [id, set] of liveTokens) {
      if (id === item.body.revises || jaccard(tokens.get(item), set) < DUPLICATE_THRESHOLD) continue
      flags.get(item).add('duplicate_live')
      related.get(item).add(id)
    }
  }

  return items
    .map((item) => {
      const list = [...flags.get(item)].sort((a, b) => FLAGS[b].weight - FLAGS[a].weight)
      const score = list.reduce((sum, f) => sum + FLAGS[f].weight, 0)
      return { ...item, flags: list, related: [...(related.get(item) ?? [])], score, tier: score >= 50 ? 1 : score >= 20 ? 2 : 3 }
    })
    .sort((a, b) => b.score - a.score || a.item_key.localeCompare(b.item_key, 'en', { numeric: true }))
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']

/** Per ACS area: how many items cite it, and how many of those are approved. */
export function areaCoverage(items) {
  const areas = new Map()
  for (const item of items) {
    for (const area of new Set((item.body.acs ?? []).map((c) => c.split('.')[1]))) {
      const row = areas.get(area) ?? { area, total: 0, approved: 0 }
      row.total += 1
      if (item.status === 'approved') row.approved += 1
      areas.set(area, row)
    }
  }
  return [...areas.values()].sort((a, b) => ROMAN.indexOf(a.area) - ROMAN.indexOf(b.area))
}
