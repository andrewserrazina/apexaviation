// Weak areas: one ranking for every student-facing surface.
//
// Before this change the dashboard Weak Areas widget, the question bank's
// "Suggested for you" strip and Your Week ranked by coverage (% of
// questions marked studied) while the Training Plan ranked by the
// authoritative readiness snapshot (answer evidence), so the same student
// could be told two different weak areas. These tests pin the shared pure
// function rankWeakAreas() and check every surface goes through it.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const source = readFileSync(path.resolve(__dirname, '../../site/portal-stable.js'), 'utf8').replace(/\r\n/g, '\n')

function findMatchingBrace(src, open) {
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') { depth--; if (depth === 0) return i }
  }
  throw new Error('unbalanced')
}
function extractFunction(name) {
  const start = source.indexOf(`function ${name}(`)
  if (start === -1) throw new Error(`missing ${name}`)
  const open = source.indexOf('{', source.indexOf(')', start))
  return source.slice(start, findMatchingBrace(source, open) + 1)
}
function functionBody(name) { const f = extractFunction(name); return f.slice(f.indexOf('{')) }

const RANK = { none: 0, limited: 1, developing: 2, strong: 3 }
// eslint-disable-next-line no-new-func
const rankWeakAreas = new Function('READINESS_SUFFICIENCY_RANK', `${extractFunction('rankWeakAreas')}; return rankWeakAreas;`)(RANK)

const snapshot = {
  category_breakdown: [
    { category: 'weather', label: 'Weather', score: 40, evidence_level: 'developing', ai_dpe_reason_code: null },
    { category: 'airspace', label: 'Airspace', score: 90, evidence_level: 'limited', ai_dpe_reason_code: 'recent_ai_dpe_weak' },
    { category: 'emergency', label: 'Emergency', score: null, evidence_level: 'none', ai_dpe_reason_code: null },
    { category: 'performance', label: 'Performance', score: 20, evidence_level: 'strong', ai_dpe_reason_code: null },
    { category: 'aeromedical', label: 'Aeromedical', score: 60, evidence_level: 'limited', ai_dpe_reason_code: null },
  ],
}
const coverage = [
  { cat: 'weather', label: 'Weather', pct: 0.9 },
  { cat: 'performance', label: 'Performance', pct: 0.1 },
  { cat: 'airspace', label: 'Airspace', pct: 1 },
]

describe('rankWeakAreas()', () => {
  it('uses the readiness snapshot when it has a category breakdown', () => {
    const r = rankWeakAreas(snapshot, coverage, 3)
    expect(r.basis).toBe('evidence')
    // least evidence first, score breaks ties within a tier
    expect(r.areas.map(a => a.cat)).toEqual(['emergency', 'aeromedical', 'airspace'])
  })

  it('never calls a strong-evidence category weak, and matches the Sprint 3 Part F rule', () => {
    const r = rankWeakAreas(snapshot, coverage, 10)
    expect(r.areas.map(a => a.cat)).not.toContain('performance')
    expect(r.areas.map(a => a.cat)).toEqual(['emergency', 'aeromedical', 'airspace', 'weather'])
  })

  it('keeps "no evidence" distinct from a 0% score and carries the AI DPE flag', () => {
    const r = rankWeakAreas(snapshot, coverage, 10)
    expect(r.areas[0]).toMatchObject({ cat: 'emergency', pct: null, evidence: 'none', aiFlagged: false })
    expect(r.areas.find(a => a.cat === 'airspace')).toMatchObject({ pct: 0.9, aiFlagged: true })
  })

  it('returns no weak areas when every assessed category is strong', () => {
    const allStrong = { category_breakdown: [{ category: 'weather', label: 'Weather', score: 95, evidence_level: 'strong' }] }
    expect(rankWeakAreas(allStrong, coverage, 3)).toEqual({ basis: 'evidence', areas: [] })
  })

  it('falls back to coverage, labelled as such, without a snapshot or breakdown', () => {
    for (const snap of [null, {}, { category_breakdown: [] }]) {
      const r = rankWeakAreas(snap, coverage, 3)
      expect(r.basis).toBe('coverage')
      expect(r.areas.map(a => a.cat)).toEqual(['performance', 'weather']) // 100% studied is not weak
    }
  })
})

describe('every weak-area surface uses the shared ranking', () => {
  it('snapshotWeakestCategory() delegates to rankWeakAreas()', () => {
    expect(functionBody('snapshotWeakestCategory')).toContain('rankWeakAreas(latestReadinessSnapshot')
  })
  it('the dashboard widget ranks through rankWeakAreas() and says which basis it shows', () => {
    const body = functionBody('renderWeakAreas')
    expect(body).toContain('rankWeakAreas(latestReadinessSnapshot, coverageWeakAreaRows(), 3)')
    expect(body).not.toMatch(/categoryPct\(/)
    expect(body).toContain('the same evidence as your readiness score')
  })
  it('the question-bank strip and Your Week prefer the evidence ranking', () => {
    expect(functionBody('renderDpeSuggestedStrip')).toContain('snapshotWeakestCategory()')
    expect(functionBody('renderWeeklyProgress')).toContain('snapshotWeakestCategory()')
  })
  it('surfaces re-render when the authoritative snapshot arrives', () => {
    const body = functionBody('applyReadinessSnapshot')
    for (const call of ['renderWeakAreas()', 'renderDpeSuggestedStrip()', 'renderWeeklyProgress()']) expect(body).toContain(call)
  })
})

describe('weak areas link to existing learning resources', () => {
  const body = functionBody('renderWeakAreas')
  it('offers the ACS lesson only when one exists, scenarios only when there are some, and always questions', () => {
    expect(body).toContain("LESSON_LIST.indexOf('lesson-' + c.cat) !== -1")
    expect(body).toMatch(/if \(scenarioCount\)/)
    expect(body).toContain('data-weak-questions')
  })
  it('reuses the existing navigation helpers', () => {
    expect(body).toContain("goToLesson('lesson-' + b.dataset.weakLesson)")
    expect(body).toContain('goToScenarios(b.dataset.weakScenarios)')
    expect(body).toContain('goToCategory(b.dataset.weakQuestions)')
    expect(functionBody('renderScenarios')).toContain('card.dataset.scenarioCat = s.category')
  })
})
