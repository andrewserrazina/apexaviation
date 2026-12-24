// APEX-ACS-002 Phase A: canonical ACS model, identifiers, mappings,
// resources, search, coverage. Uses the real parsed FAA publication files
// and synthetic content items.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { buildAcsModel, codesWithin, leafElements } from '../src/lib/acs/model'
import { compareAcsCodes, normalizeAcsInput, parseAcsCode, splitCodeList, stableElementId } from '../src/lib/acs/identifiers'
import { buildContentIndex, componentsOfItem, contentForElement } from '../src/lib/acs/contentIndex'
import { buildResourceRegistry, elementsForResource, resourceHref, resourcesForElement } from '../src/lib/acs/resources'
import { findByCode, isCodeQuery, searchElements } from '../src/lib/acs/search'
import { coverageReport } from '../src/lib/acs/coverage'
import { PROGRAMS, explorablePrograms, getProgram } from '../src/lib/acs/publications'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'))
const PA = readJson('content/checkride-prep/acs/private_airplane.json')
const IR = readJson('content/checkride-prep/acs/instrument_airplane.json')
const CA = readJson('content/checkride-prep/acs/commercial_airplane.json')
const REGISTRY = readJson('content/acs-resources/private_airplane.json')

const model = buildAcsModel(PA, 'private_airplane')

describe('ACS identifiers', () => {
  it('parses official codes exactly, including sub-elements', () => {
    expect(parseAcsCode('PA.I.B.K3a')).toMatchObject({ prefix: 'PA', area: 'I', task: 'B', type: 'K', number: 3, sub: 'a', level: 'sub_element', parentCode: 'PA.I.B.K3', taskCode: 'PA.I.B' })
    expect(parseAcsCode('PA.I.B.R1')).toMatchObject({ type: 'R', number: 1, sub: null, level: 'element', parentCode: null })
    expect(parseAcsCode('PA.I.B.S3')).toMatchObject({ type: 'S', level: 'element' })
    expect(parseAcsCode('PA.I.B')).toMatchObject({ level: 'task', type: null })
  })

  it('rejects anything not exactly official', () => {
    for (const bad of ['pa.I.B.K3a', 'PA.I.B.K3A', 'PA.I.B.X1', 'PA.1.B.K1', 'PA.I.B.K', 'PA I B K1', '', null, 42]) {
      expect(parseAcsCode(bad)).toBeNull()
    }
  })

  it('normalises typed input but reports every change', () => {
    const r = normalizeAcsInput('  pa.i.b.k3A ')
    expect(r.parsed.code).toBe('PA.I.B.K3a')
    expect(r.changes).toEqual(expect.arrayContaining(['trimmed whitespace', 'corrected letter case']))
    expect(normalizeAcsInput('PA.I.B.K3a').changes).toEqual([])
    expect(normalizeAcsInput('PA-I-B-K3a').parsed.code).toBe('PA.I.B.K3a')
    expect(normalizeAcsInput('hello').parsed).toBeNull()
  })

  it('orders codes as the ACS does (K, R, S; numeric; Roman areas)', () => {
    const codes = ['PA.IX.A.K1', 'PA.I.B.S1', 'PA.I.B.K10', 'PA.I.B.R1', 'PA.I.B.K2', 'PA.IV.A.K1', 'PA.I.B']
    expect([...codes].sort(compareAcsCodes)).toEqual(['PA.I.B', 'PA.I.B.K2', 'PA.I.B.K10', 'PA.I.B.R1', 'PA.I.B.S1', 'PA.IV.A.K1', 'PA.IX.A.K1'])
  })

  it('splits pasted lists', () => {
    expect(splitCodeList('PA.I.B.K3a, PA.I.C.K1;\nPA.II.A.R1  PA.I.B.K3a')).toEqual(['PA.I.B.K3a', 'PA.I.C.K1', 'PA.II.A.R1', 'PA.I.B.K3a'])
  })
})

describe('canonical ACS model', () => {
  it('builds the hierarchy for Private Pilot with official wording intact', () => {
    expect(model.publication.id).toBe('FAA-S-ACS-6C')
    const k3 = model.elements.get('PA.I.B.K3')
    expect(k3.hasSubElements).toBe(true)
    expect(k3.childCodes).toEqual(['PA.I.B.K3a', 'PA.I.B.K3b', 'PA.I.B.K3c', 'PA.I.B.K3d'])
    const k3a = model.elements.get('PA.I.B.K3a')
    expect(k3a.officialText).toBe(PA.elements.find((e) => e.code === 'PA.I.B.K3a').text)
    expect(k3a).toMatchObject({ parentCode: 'PA.I.B.K3', type: 'K', typeLabel: 'Knowledge', taskTitle: 'Airworthiness Requirements', areaTitle: 'Preflight Preparation', revision: '6C' })
    expect(k3a.id).toBe(stableElementId('FAA-S-ACS-6C', 'PA.I.B.K3a'))
    expect(model.tasks.get('PA.I.B').elementCodes).not.toContain('PA.I.B.K3a')
    expect(model.tasks.get('PA.I.B').references).toMatch(/14 CFR/)
  })

  it('keeps only tasks for the program aircraft class and records what was excluded', () => {
    expect(model.excludedTasks.some((t) => t.code === 'PA.X.A')).toBe(true) // multiengine only
    expect(model.tasks.has('PA.X.A')).toBe(false)
    expect([...model.elements.values()].every((e) => e.aircraftClasses.includes('ASEL'))).toBe(true)
  })

  it('supports publications with different structures without separate code', () => {
    const ir = buildAcsModel(IR, 'instrument_airplane')
    const ca = buildAcsModel(CA, 'commercial_asel')
    expect(ir.areas.length).toBe(8)
    expect(ir.publication.codePrefix).toBe('IR')
    expect(ca.publication.id).toBe('FAA-S-ACS-7B')
    expect(ir.elements.size).toBeGreaterThan(100)
  })

  it('refuses a publication file for the wrong program or revision', () => {
    expect(() => buildAcsModel(IR, 'private_airplane')).toThrow(/Publication mismatch/)
    expect(() => buildAcsModel({ ...PA, document: 'FAA-S-ACS-6B' }, 'private_airplane')).toThrow(/Publication mismatch/)
    expect(() => buildAcsModel(PA, 'flight_instructor_airplane')).toThrow(/no loadable publication/)
  })

  it('collects codes within tasks, areas and parents', () => {
    expect(codesWithin(model, 'PA.I.B.K3')).toEqual(['PA.I.B.K3', 'PA.I.B.K3a', 'PA.I.B.K3b', 'PA.I.B.K3c', 'PA.I.B.K3d'])
    expect(codesWithin(model, 'PA.I.B')).toContain('PA.I.B.S3')
    expect(codesWithin(model, 'PA.I').length).toBeGreaterThan(50)
    expect(leafElements(model).some((e) => e.code === 'PA.I.B.K3')).toBe(false)
  })

  it('lists future programs without asserting a governing publication', () => {
    const planned = PROGRAMS.filter((p) => p.integration === 'planned')
    expect(planned.map((p) => p.key)).toEqual(expect.arrayContaining(['flight_instructor_airplane', 'flight_instructor_instrument', 'multi_engine_instructor', 'commercial_amel']))
    for (const p of planned.filter((x) => x.publication === null)) expect(p.todo).toMatch(/confirm/)
    expect(explorablePrograms().map((p) => p.key)).toEqual(['private_airplane', 'instrument_airplane', 'commercial_asel'])
    expect(getProgram('private_airplane').integration).toBe('integrated')
  })
})

const q = (key, acs, extra = {}) => ({ collection: 'questions', key, version: 1, status: 'draft', body: { id: key, acs, question: `Question ${key}`, difficulty: 1, sources: [{ ref: '14 CFR 91.213' }], ...extra } })
const s = (key, acs) => ({ collection: 'scenarios', key, version: 1, status: 'draft', body: { id: key, acs, title: key, difficulty: 2, decision_points: [], sources: [{ ref: '14 CFR 91.213' }] } })

describe('many-to-many content mapping', () => {
  const items = [
    q('PPL-Q-1', ['PA.I.B.K3a', 'PA.I.B.R1']),
    q('PPL-Q-2', ['PA.I.B.K3a']),
    q('PPL-Q-3', ['PA.I.B.K3']),
    s('PPL-S-1', ['PA.I.B.R1', 'PA.I.B.K3a', 'PA.I.B.S3']),
    q('PPL-Q-4', ['PA.I.Z.K9']),
  ]
  const index = buildContentIndex(items, model)

  it('maps one item to many elements and one element to many items', () => {
    expect(index.byCode.get('PA.I.B.K3a').map((l) => l.item.key)).toEqual(['PPL-Q-1', 'PPL-Q-2', 'PPL-S-1'])
    expect(index.byCode.get('PA.I.B.R1').map((l) => [l.item.key, l.role])).toEqual([['PPL-Q-1', 'supporting'], ['PPL-S-1', 'primary']])
  })

  it('reports orphaned mappings instead of dropping them silently', () => {
    expect(index.orphans).toEqual([{ key: 'PPL-Q-4', code: 'PA.I.Z.K9' }])
  })

  it('separates the K, R and S components a scenario evaluates', () => {
    expect(componentsOfItem(items[3], model).map((c) => [c.code, c.type, c.role])).toEqual([
      ['PA.I.B.R1', 'R', 'primary'], ['PA.I.B.K3a', 'K', 'supporting'], ['PA.I.B.S3', 'S', 'supporting'],
    ])
  })

  it('labels parent and sub-element content as such', () => {
    const forSub = contentForElement(index, model, 'PA.I.B.K3a')
    expect(forSub.find((l) => l.item.key === 'PPL-Q-3').via).toBe('parent')
    expect(forSub.find((l) => l.item.key === 'PPL-Q-2').via).toBe('direct')
    const forParent = contentForElement(index, model, 'PA.I.B.K3')
    expect(forParent.find((l) => l.item.key === 'PPL-Q-2').via).toBe('sub_element')
    expect(forParent.find((l) => l.item.key === 'PPL-Q-3').via).toBe('direct')
  })
})

describe('shared resource registry', () => {
  const registry = buildResourceRegistry(REGISTRY, model)

  it('loads every resource with known ACS codes and no orphans', () => {
    expect(registry.resources.length).toBeGreaterThan(10)
    expect(registry.orphans).toEqual([])
    for (const r of registry.resources) expect(r.mappingSource).toBeTruthy()
  })

  it('navigates element -> resource and resource -> element', () => {
    const el = model.elements.get('PA.I.G.K1')
    const found = resourcesForElement(registry, el)
    expect(found.map((f) => f.resource.id)).toEqual(expect.arrayContaining(['systems-lab:pitot-static', 'ground-school:PPL-M03']))
    expect(found.every((f) => f.matchLevel === 'task')).toBe(true)
    const back = elementsForResource(registry, model, 'systems-lab:pitot-static')
    expect(back.tasks.map((t) => t.code)).toEqual(['PA.I.G', 'PA.IX.C'])
    expect(elementsForResource(registry, model, 'nope')).toBeNull()
  })

  it('only links to destinations that exist in the repository', () => {
    const labs = readJson('site/systems-lab/content/labs.json').labs
    for (const r of registry.resources) {
      if (r.type === 'systems_lab_module') expect(labs.find((l) => l.id === r.labId && l.status === 'released')?.href).toBe(r.href)
      if (r.type === 'ground_school_lesson') expect(r.href).toBe('/portal.html#ground-school')
      expect(resourceHref(r)).toMatch(/^https:\/\/apexaviationtx\.com\//)
    }
  })

  it('reports orphaned resource codes', () => {
    const r = buildResourceRegistry({ resources: [{ id: 'x', acs: ['PA.I.B', 'PA.XX.Z'] }] }, model)
    expect(r.orphans).toEqual([{ resourceId: 'x', code: 'PA.XX.Z' }])
  })
})

describe('search and filters', () => {
  it('finds by identifier, with or without the prefix and in any case', () => {
    expect(isCodeQuery('PA.I.B')).toBe(true)
    expect(isCodeQuery('weather')).toBe(false)
    expect(searchElements(model, { query: 'PA.I.B.K3a' }).map((e) => e.code)).toEqual(['PA.I.B.K3', 'PA.I.B.K3a'])
    expect(searchElements(model, { query: 'i.b.k3A' }).map((e) => e.code)).toEqual(['PA.I.B.K3', 'PA.I.B.K3a'])
    expect(searchElements(model, { query: 'PA.I.B' }).length).toBe(codesWithin(model, 'PA.I.B').length)
    expect(findByCode(model, 'pa.i.b.r1').code).toBe('PA.I.B.R1')
    expect(findByCode(model, 'PA.I.B').title).toBe('Airworthiness Requirements')
  })

  it('finds by keyword across official wording and titles', () => {
    const r = searchElements(model, { query: 'minimum equipment list' })
    expect(r.map((e) => e.code)).toContain('PA.I.B.K3b')
    expect(r.map((e) => e.code)).toContain('PA.I.B.K3') // parent kept for navigation
  })

  it('filters by K/R/S, area, bookmarks and mastery', () => {
    const risk = searchElements(model, { types: ['R'], area: 'I' })
    expect(risk.length).toBeGreaterThan(0)
    expect(risk.every((e) => e.type === 'R' && e.area === 'I')).toBe(true)
    const bm = searchElements(model, { bookmarkedOnly: true }, { bookmarkedCodes: new Set(['PA.I.B.R1']) })
    expect(bm.map((e) => e.code)).toEqual(['PA.I.B.R1'])
    const mastery = new Map([['PA.I.B.R1', { status: 'needs_review' }]])
    expect(searchElements(model, { statuses: ['needs_review'] }, { mastery }).map((e) => e.code)).toEqual(['PA.I.B.R1'])
    expect(searchElements(model, { query: 'zzzz-no-match' })).toEqual([])
  })
})

describe('coverage report', () => {
  const items = [
    q('PPL-Q-1', ['PA.I.B.K3a', 'PA.I.B.R1']),
    { ...q('PPL-Q-2', ['PA.I.B.S3']), body: { ...q('PPL-Q-2', ['PA.I.B.S3']).body, question: 'Question PPL-Q-1 duplicate wording here' } },
    q('PPL-Q-3', ['PA.I.B.K3']),
    { ...q('PPL-Q-5', ['PA.I.B.K1a'], { revises: 'airw-3' }), status: 'approved' },
    { collection: 'questions', key: 'PPL-Q-6', status: 'draft', body: { acs: ['PA.I.A.K1', 'PA.III.A.K1', 'PA.VI.A.K1', 'PA.IX.A.K1'], question: 'x', sources: [] } },
  ]
  const index = buildContentIndex(items, model)
  const report = coverageReport(model, index, { registry: buildResourceRegistry(REGISTRY, model) })

  it('counts coverage by type, area and status without calling it approval', () => {
    expect(report.byType.K.withPractice).toBeGreaterThan(0)
    expect(report.statusByCollection.questions.draft).toBe(4)
    expect(report.statusByCollection.questions.approved).toBe(1)
    expect(report.byArea[0].tasks.find((t) => t.taskCode === 'PA.I.B').K.withPractice).toBe(2)
  })

  it('flags elements without practice and with low diversity', () => {
    expect(report.withoutPractice).toContain('PA.I.B.K3c')
    expect(report.withoutPractice).not.toContain('PA.I.B.S1') // skills are not an oral coverage target
    expect(report.lowDiversity.map((r) => r.code)).toContain('PA.I.B.K3a')
  })

  it('flags potentially incorrect mappings, missing sources and the legacy crosswalk', () => {
    const reasons = report.flagged.map((f) => `${f.key} ${f.reason}`).join('\n')
    expect(reasons).toMatch(/PPL-Q-2 Oral question has a skill element/)
    expect(reasons).toMatch(/PPL-Q-3 Maps to PA.I.B.K3, which has sub-elements/)
    expect(reasons).toMatch(/PPL-Q-6 Maps to 4 different Areas/)
    expect(report.missingSources).toEqual(['PPL-Q-6'])
    expect(report.legacyCrosswalk).toEqual([{ legacyId: 'airw-3', revisedBy: 'PPL-Q-5', proposedCodes: ['PA.I.B.K1a'], status: 'approved' }])
  })
})
