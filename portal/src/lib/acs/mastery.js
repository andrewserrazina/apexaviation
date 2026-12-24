// Element-level ACS mastery, derived only from recorded evidence.
//
// Four evidence channels are kept separate and shown separately:
//   self_reported  the student's own ratings, bookmarks and remediation notes
//   knowledge      self-graded practice on oral questions against the model answer
//   scenario       self-graded decisions on applied scenarios
//   instructor     assessments recorded by an instructor or admin
//
// No status is a prediction of a checkride result. A skill element can only
// reach "instructor_assessed_proficient" through an instructor assessment;
// knowledge practice never marks a flight maneuver proficient.
// Rules are documented in docs/acs-002/MASTERY_MODEL.md; keep both in sync.

import { contentForElement, itemKeysForCodes } from './contentIndex.js'

export const MASTERY_STATUSES = [
  { key: 'not_started', label: 'Not started' },
  { key: 'studying', label: 'Studying' },
  { key: 'practicing', label: 'Practicing' },
  { key: 'needs_review', label: 'Needs review' },
  { key: 'knowledge_demonstrated', label: 'Knowledge demonstrated' },
  { key: 'instructor_assessment_required', label: 'Instructor assessment required' },
  { key: 'instructor_assessed_proficient', label: 'Instructor assessed proficient' },
]
export const MASTERY_LABELS = Object.fromEntries(MASTERY_STATUSES.map((s) => [s.key, s.label]))

export const RULES = {
  recencyDays: 45,
  recentAttemptsPerItem: 3,
  minAttempts: 2,
  minDistinctItems: 2,
  demonstratedAccuracy: 0.8,
  needsReviewAccuracy: 0.6,
  outcomeScore: { correct: 1, partial: 0.5, incorrect: 0 },
}

const DAY = 86400000
const KNOWLEDGE_COLLECTIONS = new Set(['questions', 'oral_flows'])

/** Groups raw evidence once so per-element lookups are cheap. */
export function prepareEvidence(evidence = {}) {
  const attemptsByCode = new Map()
  for (const a of evidence.attempts ?? []) {
    for (const code of a.acs_codes ?? []) {
      if (!attemptsByCode.has(code)) attemptsByCode.set(code, [])
      attemptsByCode.get(code).push(a)
    }
  }
  for (const list of attemptsByCode.values()) list.sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at))
  const assessmentsByCode = new Map()
  for (const a of evidence.instructorAssessments ?? []) {
    if (!assessmentsByCode.has(a.element_code)) assessmentsByCode.set(a.element_code, [])
    assessmentsByCode.get(a.element_code).push(a)
  }
  for (const list of assessmentsByCode.values()) list.sort((x, y) => Date.parse(x.assessed_at) - Date.parse(y.assessed_at))
  return {
    attemptsByCode,
    assessmentsByCode,
    ratingsByKey: new Map((evidence.selfRatings ?? []).map((r) => [r.item_key, r])),
    deficienciesByCode: groupBy(evidence.deficiencies ?? [], (d) => d.element_code),
    bookmarkedCodes: new Set(evidence.bookmarkedCodes ?? []),
  }
}

function groupBy(list, keyOf) {
  const m = new Map()
  for (const x of list) {
    const k = keyOf(x)
    if (!k) continue
    if (!m.has(k)) m.set(k, [])
    m.get(k).push(x)
  }
  return m
}

function channelSummary(attempts, now) {
  const perItem = new Map()
  for (const a of attempts) {
    if (!perItem.has(a.item_key)) perItem.set(a.item_key, [])
    perItem.get(a.item_key).push(a)
  }
  const recent = [...perItem.values()].flatMap((list) => list.slice(-RULES.recentAttemptsPerItem))
  const score = recent.reduce((s, a) => s + (RULES.outcomeScore[a.outcome] ?? 0), 0)
  const last = attempts.at(-1) ?? null
  const repeatedMiss = [...perItem.values()].some((list) => {
    const tail = list.slice(-2)
    return tail.length === 2 && tail.every((a) => a.outcome === 'incorrect')
  })
  const confidences = recent.map((a) => a.confidence).filter((c) => c != null)
  return {
    attempts: attempts.length,
    distinctItems: perItem.size,
    recentAttempts: recent.length,
    accuracy: recent.length ? score / recent.length : null,
    lastAt: last?.created_at ?? null,
    daysSinceLast: last ? Math.floor((now - Date.parse(last.created_at)) / DAY) : null,
    repeatedMiss,
    correctCount: recent.filter((a) => a.outcome === 'correct').length,
    averageConfidence: confidences.length ? confidences.reduce((s, c) => s + c, 0) / confidences.length : null,
  }
}

/**
 * Evidence codes for an element: itself plus its sub-elements. Content and
 * attempts on a parent element are not counted toward each sub-element,
 * because a broad answer does not show command of every sub-element.
 */
function evidenceCodes(element) {
  return [element.code, ...element.childCodes]
}

export function elementMastery(element, ctx) {
  const { index, prepared, now = Date.now() } = ctx
  const codes = evidenceCodes(element)
  const seen = new Set()
  const attempts = []
  for (const c of codes) {
    for (const a of prepared.attemptsByCode.get(c) ?? []) {
      if (!seen.has(a)) {
        seen.add(a)
        attempts.push(a)
      }
    }
  }
  attempts.sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at))
  const knowledge = channelSummary(attempts.filter((a) => KNOWLEDGE_COLLECTIONS.has(a.collection)), now)
  const scenario = channelSummary(attempts.filter((a) => a.collection === 'scenarios'), now)

  const linkedKeys = index ? itemKeysForCodes(index, codes) : new Set()
  const ratings = [...linkedKeys].map((k) => prepared.ratingsByKey.get(k)).filter(Boolean)
  const deficiencies = codes.flatMap((c) => prepared.deficienciesByCode.get(c) ?? [])
  const openDeficiencies = deficiencies.filter((d) => d.remediation_status !== 'self_reported_complete')
  const bookmarked = codes.some((c) => prepared.bookmarkedCodes.has(c))
  const assessments = codes.flatMap((c) => prepared.assessmentsByCode.get(c) ?? [])
    .sort((x, y) => Date.parse(x.assessed_at) - Date.parse(y.assessed_at))
  const latestAssessment = assessments.at(-1) ?? null

  const linked = index ? contentForElement(index, ctx.model, element.code).filter((l) => l.via !== 'parent') : []
  const linkedScenarios = linked.filter((l) => l.item.collection === 'scenarios').length
  const linkedPractice = linked.filter((l) => ['questions', 'scenarios', 'oral_flows'].includes(l.item.collection)).length

  const channels = {
    selfReported: {
      ratings: ratings.length,
      needsWork: ratings.filter((r) => r.self_rating === 'needs_work').length,
      confident: ratings.filter((r) => r.self_rating === 'confident').length,
      bookmarked,
      openDeficiencies: openDeficiencies.length,
      deficiencies: deficiencies.length,
    },
    knowledge,
    scenario,
    instructor: { assessments: assessments.length, latest: latestAssessment },
  }

  const reasons = []
  const result = (status) => ({ code: element.code, type: element.type, status, label: MASTERY_LABELS[status], reasons, channels, linkedPractice, linkedScenarios })

  if (latestAssessment?.result === 'proficient') {
    reasons.push(`An instructor recorded this element as proficient on ${latestAssessment.assessed_at.slice(0, 10)} (${latestAssessment.method}).`)
    return result('instructor_assessed_proficient')
  }

  const graded = [...attempts]
  const all = channelSummary(graded, now)
  if (!graded.length) {
    if (latestAssessment?.result === 'not_yet') {
      reasons.push('An instructor recorded "not yet proficient". Practice and ask for a new assessment.')
      return result('needs_review')
    }
    if (openDeficiencies.length) {
      reasons.push('Listed on your knowledge test report and not yet practiced.')
      return result('needs_review')
    }
    if (ratings.length || bookmarked || deficiencies.length) {
      reasons.push('Study activity recorded (ratings, bookmark or remediation), but no graded practice yet.')
      return result('studying')
    }
    reasons.push(linkedPractice ? 'No practice recorded yet.' : 'No practice content is mapped to this element yet.')
    return result('not_started')
  }

  if (latestAssessment?.result === 'not_yet') {
    reasons.push(`An instructor recorded "not yet proficient" on ${latestAssessment.assessed_at.slice(0, 10)}.`)
    return result('needs_review')
  }
  if (all.repeatedMiss) {
    reasons.push('The same item was missed on the last two attempts.')
    return result('needs_review')
  }
  if (all.recentAttempts >= RULES.minAttempts && all.accuracy < RULES.needsReviewAccuracy) {
    reasons.push(`Recent self-graded accuracy is ${pct(all.accuracy)}, below ${pct(RULES.needsReviewAccuracy)}.`)
    return result('needs_review')
  }

  const lastDeficiencyAt = Math.max(0, ...openDeficiencies.map((d) => Date.parse(d.created_at)))
  const correctSinceDeficiency = graded.some((a) => a.outcome === 'correct' && Date.parse(a.created_at) > lastDeficiencyAt)
  if (openDeficiencies.length && !correctSinceDeficiency) {
    reasons.push('Listed on your knowledge test report; no correct practice since you added it.')
    return result('needs_review')
  }

  const minDistinct = Math.min(RULES.minDistinctItems, Math.max(1, linkedPractice))
  const enough = all.recentAttempts >= RULES.minAttempts && all.distinctItems >= minDistinct
  const accurate = all.accuracy >= RULES.demonstratedAccuracy
  const recent = all.daysSinceLast !== null && all.daysSinceLast <= RULES.recencyDays
  const scenarioOk = element.type !== 'R' || linkedScenarios === 0 || scenario.correctCount > 0

  if (enough && accurate && !recent) {
    reasons.push(`Demonstrated earlier, but last practiced ${all.daysSinceLast} days ago (more than ${RULES.recencyDays}).`)
    return result('needs_review')
  }
  if (!(enough && accurate && scenarioOk)) {
    if (!enough) reasons.push(`Needs at least ${RULES.minAttempts} graded attempts across ${minDistinct} item(s); has ${all.recentAttempts} across ${all.distinctItems}.`)
    if (enough && !accurate) reasons.push(`Recent self-graded accuracy is ${pct(all.accuracy)}; ${pct(RULES.demonstratedAccuracy)} is the bar.`)
    if (!scenarioOk) reasons.push('Risk management elements also need a correctly handled scenario.')
    return result('practicing')
  }

  reasons.push(`${all.recentAttempts} recent self-graded attempts across ${all.distinctItems} item(s) at ${pct(all.accuracy)}, last ${all.daysSinceLast} day(s) ago.`)
  if (element.type === 'R' && linkedScenarios === 0) reasons.push('No scenarios are mapped to this risk element yet; based on oral questions only.')
  if (element.type === 'S') {
    reasons.push('Related ground knowledge is demonstrated. A skill element must be observed by an instructor before it can be marked proficient.')
    return result('instructor_assessment_required')
  }
  return result('knowledge_demonstrated')
}

const pct = (x) => `${Math.round((x ?? 0) * 100)}%`

/** Mastery for every element in the model, keyed by code. */
export function computeAllMastery(model, index, evidence, now = Date.now()) {
  const prepared = prepareEvidence(evidence)
  const out = new Map()
  for (const el of model.elements.values()) out.set(el.code, elementMastery(el, { model, index, prepared, now }))
  return out
}

/**
 * Counts per status over leaf elements only (elements with sub-elements are
 * summarised through their sub-elements, so nothing is counted twice).
 */
export function summarize(model, masteryMap, predicate = () => true) {
  const counts = Object.fromEntries(MASTERY_STATUSES.map((s) => [s.key, 0]))
  const byType = { K: { ...counts }, R: { ...counts }, S: { ...counts } }
  let total = 0
  for (const el of model.elements.values()) {
    if (el.hasSubElements || !predicate(el)) continue
    const status = masteryMap.get(el.code)?.status ?? 'not_started'
    counts[status] += 1
    byType[el.type][status] += 1
    total += 1
  }
  return { total, counts, byType }
}

export function summarizeTask(model, masteryMap, taskCode) {
  return summarize(model, masteryMap, (e) => e.taskCode === taskCode)
}

export function summarizeArea(model, masteryMap, area) {
  return summarize(model, masteryMap, (e) => e.area === area)
}

const WEAK_ORDER = { needs_review: 0, practicing: 1, studying: 2 }
/** Elements most worth practising next, weakest first. */
export function weakElements(model, masteryMap, limit = 20) {
  return [...masteryMap.values()]
    .filter((m) => m.status in WEAK_ORDER && !model.elements.get(m.code).hasSubElements)
    .sort((a, b) => WEAK_ORDER[a.status] - WEAK_ORDER[b.status] || (a.channels.knowledge.accuracy ?? 1) - (b.channels.knowledge.accuracy ?? 1))
    .slice(0, limit)
}
