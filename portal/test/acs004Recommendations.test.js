// APEX-ACS-004: study recommendations and the instructor review desk helpers.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { buildAcsModel } from '../src/lib/acs/model'
import { buildContentIndex } from '../src/lib/acs/contentIndex'
import { buildResourceRegistry } from '../src/lib/acs/resources'
import { computeAllMastery } from '../src/lib/acs/mastery'
import { studyRecommendations, RECOMMENDATION_DISCLAIMER, gapSignals } from '../src/lib/acs/recommendations'
import { buildReviewRows, filterRows, sortByPriority, indexResolutions, DEFAULT_FILTERS, changedFields, sourceKind } from '../src/lib/acs/reviewDesk'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'))
const model = buildAcsModel(readJson('content/checkride-prep/acs/private_airplane.json'), 'private_airplane')
const registry = buildResourceRegistry(readJson('content/acs-resources/private_airplane.json'), model)
const resolutions = readJson('content/acs-sources/resolutions.json')

const NOW = Date.parse('2026-12-22T12:00:00Z')
const daysAgo = (n) => new Date(NOW - n * 86400000).toISOString()
const items = [
  { collection: 'questions', key: 'PPL-Q-1', body: { acs: ['PA.I.B.K3a'], question: 'q1' } },
  { collection: 'questions', key: 'PPL-Q-2', body: { acs: ['PA.I.B.K3a'], question: 'q2' } },
  { collection: 'element_guides', key: 'PPL-G-1', body: { acs: ['PA.I.B.K3a'] } },
  { collection: 'questions', key: 'PPL-Q-3', body: { acs: ['PA.I.C.K1'], question: 'q3' } },
]
const index = buildContentIndex(items, model)
const miss = (key, code, days) => ({ item_key: key, collection: 'questions', outcome: 'incorrect', confidence: 2, created_at: daysAgo(days), acs_codes: [code] })

describe('study recommendations', () => {
  it('recommends nothing without evidence and never from absence alone', () => {
    const mastery = computeAllMastery(model, index, {}, NOW)
    expect(studyRecommendations(model, mastery, { index, registry })).toEqual([])
  })

  it('turns a repeated miss into an evidence-backed, ordered plan from verified resources only', () => {
    const evidence = { attempts: [miss('PPL-Q-1', 'PA.I.B.K3a', 5), miss('PPL-Q-1', 'PA.I.B.K3a', 2)] }
    const mastery = computeAllMastery(model, index, evidence, NOW)
    const [rec] = studyRecommendations(model, mastery, { index, registry })
    expect(rec.code).toBe('PA.I.B.K3a')
    expect(rec.signals).toContain('repeated_miss')
    expect(rec.why[0]).toMatch(/missed on the last two attempts/)
    const kinds = rec.steps.map((s) => s.kind)
    expect(kinds[0]).toBe('element_guide')
    expect(kinds).toContain('practice')
    for (const s of rec.steps.filter((x) => x.kind === 'resource')) expect(registry.byId.has(s.resourceId)).toBe(true)
  })

  it('ranks instructor and report signals above stale practice, deterministically', () => {
    const evidence = {
      attempts: [miss('PPL-Q-1', 'PA.I.B.K3a', 5), miss('PPL-Q-1', 'PA.I.B.K3a', 2)],
      instructorAssessments: [{ element_code: 'PA.I.C.K1', result: 'not_yet', method: 'oral', assessed_at: daysAgo(3) }],
    }
    const mastery = computeAllMastery(model, index, evidence, NOW)
    const recs = studyRecommendations(model, mastery, { index, registry })
    expect(recs[0].code).toBe('PA.I.C.K1')
    expect(recs.map((r) => r.code)).toEqual(studyRecommendations(model, mastery, { index, registry }).map((r) => r.code))
  })

  it('sends skill elements to an instructor and never predicts a result', () => {
    const skill = [...model.elements.values()].find((e) => e.type === 'S' && !e.hasSubElements)
    const mastery = computeAllMastery(model, index, { instructorAssessments: [{ element_code: skill.code, result: 'not_yet', method: 'flight', assessed_at: daysAgo(1) }] }, NOW)
    const [rec] = studyRecommendations(model, mastery, { index, registry })
    expect(rec.steps.some((s) => s.kind === 'instructor')).toBe(true)
    expect(JSON.stringify(rec)).not.toMatch(/pass|predict|likely to/i)
    expect(RECOMMENDATION_DISCLAIMER).toMatch(/do not predict a checkride result/)
    expect(gapSignals(mastery.get(skill.code))).toContain('instructor_not_yet')
  })
})

// Conflict handling is tested against a fixed ledger: the live one empties
// as an instructor decides each conflict.
const openConflicts = {
  ...resolutions,
  textConflicts: ['CAS-Q-I-B-006', 'PPL-Q-I-A-001'].map((item) => ({ item, field: 'caveats', issue: 'fixture', proposal: 'fixture' })),
}

const row = (over) => ({ id: over.item_key + '-v' + (over.version ?? 1), version: 1, status: 'draft', collection: 'questions', review_notes: null, body: { acs: ['PA.I.B.K2'], sources: [{ ref: '14 CFR 43.3(g)' }] }, ...over })

describe('review desk', () => {
  it('classifies sources and separates text-checked from index-only', () => {
    expect(sourceKind('14 CFR 91.213')).toBe('regulation')
    const [r] = buildReviewRows([row({ item_key: 'CAS-Q-I-B-006', body: { acs: ['CA.I.B.K2'], sources: [{ ref: '14 CFR 43.3(g)' }, { ref: 'POH/AFM' }] } })], openConflicts)
    expect(r.checks.find((c) => c.ref === '14 CFR 43.3(g)').state).toBe('text_checked')
    expect(r.checks.find((c) => c.ref === 'POH/AFM').state).toBe('index_only')
    expect(r.conflicts.length).toBeGreaterThan(0)
    expect(r.program).toBe('commercial_asel')
  })

  it('prioritises conflicts and unresolved gaps, and orders ties by key', () => {
    const rows = buildReviewRows([
      row({ item_key: 'PPL-Q-Z' }),
      row({ item_key: 'PPL-Q-I-A-001', body: { acs: ['PA.I.A.K4'], sources: [{ ref: '14 CFR 61.51(i)' }] } }),
      row({ item_key: 'PPL-Q-A' }),
    ], openConflicts)
    const sorted = sortByPriority(rows).map((r) => r.item_key)
    expect(sorted[0]).toBe('PPL-Q-I-A-001')
    expect(sorted.slice(1)).toEqual(['PPL-Q-A', 'PPL-Q-Z'])
    expect(rows.find((r) => r.item_key === 'PPL-Q-I-A-001').priority.reasons).toContain('Known text conflict with a source')
  })

  it('never prioritises approved or retired items', () => {
    const [a] = buildReviewRows([row({ item_key: 'PPL-Q-I-A-001', status: 'approved' })], openConflicts)
    expect(a.priority.score).toBe(0)
  })

  it('tracks revisions: changed fields, and a draft that follows an approved version', () => {
    const rows = buildReviewRows([
      row({ item_key: 'PPL-Q-X', version: 1, status: 'approved', body: { acs: ['PA.I.B.K2'], question: 'a', sources: [{ ref: 'X' }] } }),
      row({ item_key: 'PPL-Q-X', version: 2, status: 'draft', body: { acs: ['PA.I.B.K2'], question: 'b', sources: [{ ref: 'X' }] } }),
    ], openConflicts)
    const v2 = rows.find((r) => r.version === 2)
    expect(v2.revision.changed).toEqual(['question'])
    expect(v2.priority.reasons).toContain('Changed since an approved version')
    expect(changedFields({ a: 1 }, { a: 1 })).toEqual([])
  })

  it('filters by status, flag, program, area and text', () => {
    const rows = buildReviewRows([
      row({ item_key: 'PPL-Q-I-A-001', body: { acs: ['PA.I.A.K4'], question: 'documents', sources: [{ ref: '14 CFR 61.3' }] } }),
      row({ item_key: 'IRA-Q-1', collection: 'scenarios', body: { acs: ['IR.VI.D.R3'], title: 'circling', sources: [{ ref: 'AIM 5-4-21' }] } }),
      row({ item_key: 'PPL-Q-OLD', status: 'approved' }),
    ], openConflicts)
    expect(filterRows(rows).map((r) => r.item_key).sort()).toEqual(['IRA-Q-1', 'PPL-Q-I-A-001'])
    expect(filterRows(rows, { ...DEFAULT_FILTERS, status: 'approved' }).map((r) => r.item_key)).toEqual(['PPL-Q-OLD'])
    expect(filterRows(rows, { ...DEFAULT_FILTERS, flag: 'conflict' }).map((r) => r.item_key)).toEqual(['PPL-Q-I-A-001'])
    expect(filterRows(rows, { ...DEFAULT_FILTERS, program: 'instrument_airplane' }).map((r) => r.item_key)).toEqual(['IRA-Q-1'])
    expect(filterRows(rows, { ...DEFAULT_FILTERS, area: 'VI' }).map((r) => r.item_key)).toEqual(['IRA-Q-1'])
    expect(filterRows(rows, { ...DEFAULT_FILTERS, q: 'circling' }).length).toBe(1)
  })

  it('keeps every checked source when an item has more than one ledger row', () => {
    const v = indexResolutions(resolutions).verified.get('CAS-R-01')
    expect(v.refs.has('14 CFR 91.146') && v.refs.has('14 CFR 5.1')).toBe(true)
  })

  it('every ledger row targets a real item with sources that exist in the content', () => {
    expect(indexResolutions(resolutions).verified.size).toBe(new Set(resolutions.rows.map((r) => r.item)).size)
  })
})

describe('ACS-004 source gaps', () => {
  const idx = readJson('content/checkride-prep/sources/index.json')
  it('records provenance for the non-CFR sources and indexes parts 5 and 110', () => {
    const pub = idx.faa_publications['FAA Aeromedical Advisory: Hypothermia and Hyperthermia']
    expect(pub.url).toMatch(/^https:\/\/www\.faa\.gov\//)
    expect(pub.textSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(idx.additional_advisory_circulars['AC 120-76E'].status).toMatch(/not a regulation/)
    expect(idx.cfr['14 CFR 110.2']).toBe('Definitions')
    expect(idx.additional_advisory_circulars['AC 120-12A'].textSha256).toMatch(/^[0-9a-f]{64}$/)
    expect(Object.keys(idx.faa_legal_interpretations)).toHaveLength(1)
    expect(idx.cfr['14 CFR 5.1']).toBe('Applicability')
  })
  it('keeps the unresolved list explicit and narrow', () => {
    expect(resolutions.unresolved.map((u) => u.target)).toEqual(['CAS-Q-I-A-004, CAS-Q-I-A-005'])
    expect(resolutions.resolvedGaps.map((g) => g.status)).toEqual(['resolved', 'resolved', 'resolved', 'partly_resolved'])
    expect(resolutions.textConflicts).toEqual([])
    // Owner CFI/CFII decisions on the eight former conflicts.
    expect(resolutions.reviewedConflicts.map((c) => c.decision)).toEqual(['rejected', ...Array(7).fill('accepted')])
  })
})
