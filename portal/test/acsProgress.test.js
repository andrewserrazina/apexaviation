// APEX-ACS-002 Phase C: mastery derivation, rollups, weak areas,
// deficiency-code resolution and practice sessions. Synthetic evidence only.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { buildAcsModel } from '../src/lib/acs/model'
import { buildContentIndex } from '../src/lib/acs/contentIndex'
import { RULES, computeAllMastery, elementMastery, prepareEvidence, summarize, summarizeTask, weakElements } from '../src/lib/acs/mastery'
import { resolveDeficiencyCode, resolveDeficiencyList } from '../src/lib/acs/deficiency'
import { buildPracticeQueue, createSession, readSession, saveSession } from '../src/lib/acs/practice'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const PA = JSON.parse(readFileSync(path.join(ROOT, 'content/checkride-prep/acs/private_airplane.json'), 'utf8'))
const model = buildAcsModel(PA, 'private_airplane')

const NOW = Date.parse('2026-12-22T12:00:00Z')
const daysAgo = (n) => new Date(NOW - n * 86400000).toISOString()
const q = (key, acs, difficulty = 1) => ({ collection: 'questions', key, body: { acs, question: key, difficulty } })
const sc = (key, acs) => ({ collection: 'scenarios', key, body: { acs, title: key, difficulty: 3 } })
const items = [
  q('PPL-Q-1', ['PA.I.B.K3a']),
  q('PPL-Q-2', ['PA.I.B.K3a', 'PA.I.B.R1']),
  q('PPL-Q-3', ['PA.I.B.R1'], 2),
  sc('PPL-S-1', ['PA.I.B.R1', 'PA.I.B.S3']),
  q('PPL-Q-4', ['PA.I.B.S3'], 3),
  q('PPL-Q-5', ['PA.I.C.K1'], 2),
]
const index = buildContentIndex(items, model)
const attempt = (item_key, outcome, days, collection = 'questions') => ({
  item_key, collection, outcome, confidence: 2, created_at: daysAgo(days),
  acs_codes: items.find((i) => i.key === item_key).body.acs,
})
const masteryOf = (code, evidence) =>
  elementMastery(model.elements.get(code), { model, index, prepared: prepareEvidence(evidence), now: NOW })

describe('element mastery', () => {
  it('is not started with no evidence, and says whether content exists', () => {
    const m = masteryOf('PA.I.B.K3a', {})
    expect(m.status).toBe('not_started')
    expect(m.reasons[0]).toBe('No practice recorded yet.')
    expect(masteryOf('PA.I.B.K3c', {}).reasons[0]).toMatch(/No practice content is mapped/)
  })

  it('treats ratings, bookmarks and remediation as studying, not mastery', () => {
    expect(masteryOf('PA.I.B.K3a', { selfRatings: [{ item_key: 'PPL-Q-1', self_rating: 'confident' }] }).status).toBe('studying')
    expect(masteryOf('PA.I.B.K3a', { bookmarkedCodes: ['PA.I.B.K3a'] }).status).toBe('studying')
  })

  it('needs enough recent, accurate, varied attempts to show knowledge', () => {
    expect(masteryOf('PA.I.B.K3a', { attempts: [attempt('PPL-Q-1', 'correct', 1)] }).status).toBe('practicing')
    const two = masteryOf('PA.I.B.K3a', { attempts: [attempt('PPL-Q-1', 'correct', 2), attempt('PPL-Q-2', 'correct', 1)] })
    expect(two.status).toBe('knowledge_demonstrated')
    expect(two.channels.knowledge).toMatchObject({ attempts: 2, distinctItems: 2, accuracy: 1 })
    expect(two.reasons[0]).toMatch(/2 recent self-graded attempts across 2 item/)
  })

  it('does not treat stale practice as current', () => {
    const m = masteryOf('PA.I.B.K3a', { attempts: [attempt('PPL-Q-1', 'correct', 90), attempt('PPL-Q-2', 'correct', RULES.recencyDays + 1)] })
    expect(m.status).toBe('needs_review')
    expect(m.reasons[0]).toMatch(/last practiced 46 days ago/)
  })

  it('flags repeated deficiencies and low accuracy', () => {
    expect(masteryOf('PA.I.B.K3a', { attempts: [attempt('PPL-Q-1', 'incorrect', 3), attempt('PPL-Q-1', 'incorrect', 1)] }).reasons[0]).toMatch(/missed on the last two attempts/)
    const low = masteryOf('PA.I.B.K3a', { attempts: [attempt('PPL-Q-1', 'partial', 3), attempt('PPL-Q-2', 'incorrect', 1)] })
    expect(low.status).toBe('needs_review')
  })

  it('requires a handled scenario for risk elements when scenarios exist', () => {
    const qOnly = masteryOf('PA.I.B.R1', { attempts: [attempt('PPL-Q-2', 'correct', 2), attempt('PPL-Q-3', 'correct', 1)] })
    expect(qOnly.status).toBe('practicing')
    expect(qOnly.reasons.join(' ')).toMatch(/correctly handled scenario/)
    const withScenario = masteryOf('PA.I.B.R1', {
      attempts: [attempt('PPL-Q-2', 'correct', 2), attempt('PPL-Q-3', 'correct', 1), attempt('PPL-S-1', 'correct', 1, 'scenarios')],
    })
    expect(withScenario.status).toBe('knowledge_demonstrated')
    expect(withScenario.channels.scenario.attempts).toBe(1)
  })

  it('never marks a skill proficient from knowledge practice', () => {
    const m = masteryOf('PA.I.B.S3', { attempts: [attempt('PPL-Q-4', 'correct', 2), attempt('PPL-S-1', 'correct', 1, 'scenarios')] })
    expect(m.status).toBe('instructor_assessment_required')
    expect(m.reasons.join(' ')).toMatch(/must be observed by an instructor/)
  })

  it('marks proficiency only from an instructor assessment, and keeps the channels separate', () => {
    const m = masteryOf('PA.I.B.S3', {
      attempts: [attempt('PPL-Q-4', 'incorrect', 5)],
      instructorAssessments: [{ element_code: 'PA.I.B.S3', result: 'proficient', method: 'flight', assessed_at: daysAgo(1) }],
    })
    expect(m.status).toBe('instructor_assessed_proficient')
    expect(m.channels.knowledge.attempts).toBe(1)
    expect(m.channels.instructor.assessments).toBe(1)
    const notYet = masteryOf('PA.I.B.S3', { instructorAssessments: [{ element_code: 'PA.I.B.S3', result: 'not_yet', method: 'flight', assessed_at: daysAgo(1) }] })
    expect(notYet.status).toBe('needs_review')
  })

  it('keeps open knowledge-test deficiencies in review until practiced correctly afterwards', () => {
    const def = { element_code: 'PA.I.B.K3a', remediation_status: 'open', created_at: daysAgo(2) }
    expect(masteryOf('PA.I.B.K3a', { deficiencies: [def] }).status).toBe('needs_review')
    expect(masteryOf('PA.I.B.K3a', { deficiencies: [def], attempts: [attempt('PPL-Q-1', 'correct', 5), attempt('PPL-Q-2', 'correct', 4)] }).status).toBe('needs_review')
    expect(masteryOf('PA.I.B.K3a', { deficiencies: [def], attempts: [attempt('PPL-Q-1', 'correct', 1), attempt('PPL-Q-2', 'correct', 1)] }).status).toBe('knowledge_demonstrated')
  })

  it('does not credit sub-elements with work done on the parent', () => {
    const parentItems = buildContentIndex([q('PPL-Q-9', ['PA.I.B.K3'])], model)
    const prepared = prepareEvidence({ attempts: [{ item_key: 'PPL-Q-9', collection: 'questions', outcome: 'correct', acs_codes: ['PA.I.B.K3'], created_at: daysAgo(1) }] })
    const sub = elementMastery(model.elements.get('PA.I.B.K3b'), { model, index: parentItems, prepared, now: NOW })
    expect(sub.status).toBe('not_started')
    const parent = elementMastery(model.elements.get('PA.I.B.K3'), { model, index: parentItems, prepared, now: NOW })
    expect(parent.status).toBe('practicing')
  })
})

describe('progress rollups and weak areas', () => {
  const evidence = { attempts: [attempt('PPL-Q-1', 'correct', 2), attempt('PPL-Q-2', 'correct', 1), attempt('PPL-Q-5', 'incorrect', 1), attempt('PPL-Q-5', 'incorrect', 0)] }
  const all = computeAllMastery(model, index, evidence, NOW)

  it('summarises leaf elements at task, area and certificate level without double counting', () => {
    const task = summarizeTask(model, all, 'PA.I.B')
    const leafCount = [...model.elements.values()].filter((e) => e.taskCode === 'PA.I.B' && !e.hasSubElements).length
    expect(task.total).toBe(leafCount)
    expect(task.counts.knowledge_demonstrated).toBe(1)
    const cert = summarize(model, all)
    expect(Object.values(cert.counts).reduce((s, n) => s + n, 0)).toBe(cert.total)
    expect(cert.byType.S.knowledge_demonstrated).toBe(0)
  })

  it('lists the weakest elements first', () => {
    const weak = weakElements(model, all)
    expect(weak[0].code).toBe('PA.I.C.K1')
    expect(weak[0].status).toBe('needs_review')
  })
})

describe('knowledge test deficiency codes', () => {
  it('resolves valid element and sub-element codes', () => {
    const r = resolveDeficiencyCode('PA.I.B.K3a', model)
    expect(r.status).toBe('resolved')
    expect(r.element.officialText).toMatch(/inoperative equipment/)
    expect(resolveDeficiencyCode('PA.I.B.K3', model)).toMatchObject({ status: 'resolved_parent', candidates: ['PA.I.B.K3a', 'PA.I.B.K3b', 'PA.I.B.K3c', 'PA.I.B.K3d'] })
  })

  it('reports normalisation rather than applying it silently', () => {
    const r = resolveDeficiencyCode('pa.i.b.k3A', model)
    expect(r.status).toBe('resolved')
    expect(r.normalized).toBe('PA.I.B.K3a')
    expect(r.changes).toContain('corrected letter case')
  })

  it('handles invalid, legacy, superseded, task-level and other-publication codes without guessing', () => {
    expect(resolveDeficiencyCode('banana', model).status).toBe('invalid')
    expect(resolveDeficiencyCode('PLT058', model).status).toBe('legacy_format')
    const missing = resolveDeficiencyCode('PA.I.B.K9', model)
    expect(missing.status).toBe('not_in_publication')
    expect(missing.element).toBeNull()
    expect(missing.message).toMatch(/different revision/)
    expect(resolveDeficiencyCode('PA.I.B', model).status).toBe('task_level')
    expect(resolveDeficiencyCode('IR.I.A.K1', model)).toMatchObject({ status: 'other_publication', otherPublication: 'FAA-S-ACS-8C', element: null })
    expect(resolveDeficiencyCode('ZZ.I.A.K1', model).status).toBe('unknown_publication')
    expect(resolveDeficiencyCode('PA.X.A.K1', model)).toMatchObject({ status: 'outside_program_scope', element: null }) // multiengine task
  })

  it('collapses duplicates in a pasted list', () => {
    const list = resolveDeficiencyList('PA.I.B.K3a, pa.i.b.k3a\nPLT058', model)
    expect(list.map((r) => r.status)).toEqual(['resolved', 'legacy_format'])
  })
})

describe('practice sessions', () => {
  const ctx = { model, index, mastery: computeAllMastery(model, index, {}, NOW), random: () => 0.5 }

  it('filters by element type, difficulty, area and element', () => {
    expect(buildPracticeQueue({ types: ['R'] }, ctx).queue.map((x) => x.key).sort()).toEqual(['PPL-Q-3', 'PPL-S-1'])
    expect(buildPracticeQueue({ difficulties: [2], collections: ['questions'] }, ctx).queue.map((x) => x.key).sort()).toEqual(['PPL-Q-3', 'PPL-Q-5'])
    expect(buildPracticeQueue({ area: 'I', elementCode: 'PA.I.B.K3' }, ctx).queue.map((x) => x.key).sort()).toEqual(['PPL-Q-1', 'PPL-Q-2'])
  })

  it('supports missed, unpracticed, bookmarked, weak, deficiency and scenario modes', () => {
    const attempts = [attempt('PPL-Q-1', 'incorrect', 1), attempt('PPL-Q-2', 'correct', 1)]
    expect(buildPracticeQueue({ mode: 'incorrect' }, { ...ctx, attempts }).queue.map((x) => x.key)).toEqual(['PPL-Q-1'])
    expect(buildPracticeQueue({ mode: 'unpracticed' }, { ...ctx, attempts }).queue.map((x) => x.key)).not.toContain('PPL-Q-1')
    expect(buildPracticeQueue({ mode: 'bookmarked' }, { ...ctx, bookmarkedItems: new Set(['PPL-Q-5']) }).queue.map((x) => x.key)).toEqual(['PPL-Q-5'])
    expect(buildPracticeQueue({ mode: 'deficiencies' }, { ...ctx, deficiencyCodes: new Set(['PA.I.C.K1']) }).queue.map((x) => x.key)).toEqual(['PPL-Q-5'])
    expect(buildPracticeQueue({ mode: 'scenarios' }, ctx).queue.map((x) => x.key)).toEqual(['PPL-S-1'])
    const empty = buildPracticeQueue({ mode: 'weak' }, ctx)
    expect(empty.queue).toEqual([])
    expect(empty.emptyReason).toMatch(/No elements are currently/)
  })

  it('persists a session so a student can leave and return to it', () => {
    const store = new Map()
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
    const { queue } = buildPracticeQueue({}, ctx)
    const s = createSession(storage, 'private_airplane', {}, queue, NOW)
    saveSession(storage, { ...s, position: 2, results: { 'PPL-Q-1': 'correct' } })
    expect(readSession(storage, s.id)).toMatchObject({ position: 2, results: { 'PPL-Q-1': 'correct' }, programKey: 'private_airplane' })
    expect(readSession(storage, 'missing')).toBeNull()
    store.set('apex.acs.session.bad', '{not json')
    expect(readSession(storage, 'bad')).toBeNull()
  })
})
