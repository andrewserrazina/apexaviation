// Personalised study recommendations from demonstrated knowledge gaps.
//
// Input is the element-level mastery map (lib/acs/mastery.js), so a
// recommendation exists only where recorded evidence shows a gap: an
// instructor "not yet", a repeated miss, low recent accuracy, a knowledge test
// report deficiency not yet practiced, or practice gone stale. An element with
// no evidence at all is never "weak"; it is simply not started, and is offered
// last and only when asked for.
//
// A recommendation says what to study next and why. It does not score,
// grade or predict a checkride result, and it never marks anything approved.
// Resources come only from the verified registry; nothing is invented.

import { contentForElement } from './contentIndex.js'
import { resourcesForElement } from './resources.js'

export const RECOMMENDATION_DISCLAIMER =
  'Study suggestions based on the practice, ratings and instructor assessments recorded in your account. They are not a score and do not predict a checkride result.'

// Higher = sooner. Instructor and report signals outrank self-graded accuracy.
const PRIORITY = [
  ['instructor_not_yet', 100],
  ['repeated_miss', 80],
  ['deficiency_open', 70],
  ['low_accuracy', 60],
  ['stale', 30],
  ['self_rated_needs_work', 20],
]

export function gapSignals(m) {
  const k = m.channels.knowledge
  const sc = m.channels.scenario
  const own = m.channels.selfReported
  const signals = []
  if (m.reasons.some((r) => /instructor recorded "not yet/i.test(r))) signals.push('instructor_not_yet')
  if (k.repeatedMiss || sc.repeatedMiss) signals.push('repeated_miss')
  if (own.openDeficiencies > 0 && m.status === 'needs_review') signals.push('deficiency_open')
  if (m.status === 'needs_review' && m.reasons.some((r) => /accuracy is/i.test(r))) signals.push('low_accuracy')
  if (m.status === 'needs_review' && m.reasons.some((r) => /last practiced/i.test(r))) signals.push('stale')
  if (own.needsWork > 0 && !signals.length) signals.push('self_rated_needs_work')
  return signals
}

const SIGNAL_TEXT = {
  instructor_not_yet: 'An instructor recorded this as not yet proficient.',
  repeated_miss: 'The same item was missed on the last two attempts.',
  deficiency_open: 'Listed on your knowledge test report and not yet practiced successfully.',
  low_accuracy: 'Recent self-graded accuracy is below the review threshold.',
  stale: 'Previously demonstrated, but not practiced recently.',
  self_rated_needs_work: 'You rated an item for this element as needing work.',
}

/** Ordered, evidence-backed next steps for one element. */
export function stepsForElement(element, ctx) {
  const { model, index, registry } = ctx
  const steps = []
  const linked = index ? contentForElement(index, model, element.code).filter((l) => l.via !== 'parent') : []
  const guide = linked.find((l) => l.item.collection === 'element_guides')
  if (guide) steps.push({ kind: 'element_guide', label: 'Read the element guide', itemKey: guide.item.key })
  for (const { resource, matchLevel } of resourcesForElement(registry, element)) {
    steps.push({ kind: 'resource', label: resource.title, resourceId: resource.id, resourceType: resource.type, matchLevel })
  }
  const practice = linked.filter((l) => ['questions', 'scenarios', 'oral_flows'].includes(l.item.collection))
  if (practice.length) steps.push({ kind: 'practice', label: `Practice ${practice.length} mapped item${practice.length === 1 ? '' : 's'}`, count: practice.length })
  if (element.type === 'S') steps.push({ kind: 'instructor', label: 'Ask an instructor to observe this skill' })
  return steps
}

export function studyRecommendations(model, masteryMap, ctx = {}, { limit = 10 } = {}) {
  const out = []
  for (const m of masteryMap.values()) {
    const element = model.elements.get(m.code)
    if (!element || element.hasSubElements) continue
    const signals = gapSignals(m)
    if (!signals.length) continue
    const priority = Math.max(...signals.map((s) => PRIORITY.find(([k]) => k === s)[1]))
    out.push({
      code: m.code,
      type: element.type,
      status: m.status,
      priority,
      signals,
      why: signals.map((s) => SIGNAL_TEXT[s]),
      evidence: m.reasons,
      steps: stepsForElement(element, { model, ...ctx }),
    })
  }
  // Stable order: priority, then ACS order so ties never shuffle between renders.
  out.sort((a, b) => b.priority - a.priority || a.code.localeCompare(b.code, 'en', { numeric: true }))
  return out.slice(0, limit)
}
