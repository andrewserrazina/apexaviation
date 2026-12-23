// APEX-ACS-003: coverage classification, mapping ledger integrity and draft-only
// guarantees for the content added on top of ACS-002. Reads committed content only.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { loadCertificate } from '../../scripts/checkride/validate.mjs'
import { buildAcsModel } from '../src/lib/acs/model'
import { buildContentIndex } from '../src/lib/acs/contentIndex'
import { coverageReport, elementApplicability } from '../src/lib/acs/coverage'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'))
const LEDGER = readJson('content/acs-mappings/private_airplane.json')
const model = buildAcsModel(readJson('content/checkride-prep/acs/private_airplane.json'), 'private_airplane')
const entries = loadCertificate('private_airplane')
const drafts = entries.map(({ collection, item }) => ({ collection, key: item.id, status: 'draft', body: item }))
const blocked = Object.fromEntries(LEDGER.blocked.map((b) => [b.code, b.reason]))
const report = coverageReport(model, buildContentIndex(drafts, model), { blocked })
const itemById = new Map(entries.map((e) => [e.item.id, e.item]))

describe('elementApplicability', () => {
  it('reads only the FAA wording', () => {
    expect(elementApplicability({ officialText: 'a. [Archived]' })).toBe('archived')
    expect(elementApplicability({ officialText: 'k. Water rudders (ASES, AMES)' })).toBe('not_asel')
    expect(elementApplicability({ officialText: 'Equipment (ASEL, ASES)' })).toBeNull()
    expect(elementApplicability({ officialText: 'Wake turbulence.' })).toBeNull()
    expect(elementApplicability(undefined)).toBeNull()
  })
})

describe('Private Pilot K/R gaps after APEX-ACS-003', () => {
  it('has no actionable gap; the remaining unpracticed elements are classified, not hidden', () => {
    expect(report.withoutPractice).toEqual([])
    expect(report.excluded.map((e) => e.kind).sort()).toEqual(['archived', 'archived', 'archived', 'archived', 'archived', 'archived', 'archived', 'archived', 'blocked', 'blocked', 'not_asel'])
    for (const e of report.excluded.filter((x) => x.kind === 'blocked')) expect(e.reason).toMatch(/source/i)
  })

  it('never counts an archived or non-ASEL element as practiced by accident', () => {
    for (const e of report.excluded) expect(model.elements.has(e.code)).toBe(true)
  })

  it('does not fake skill coverage', () => {
    expect(report.byType.S.withPractice).toBe(0)
  })
})

describe('mapping ledger integrity', () => {
  it('every applied reuse code is on the item and exists in the ACS model', () => {
    for (const row of LEDGER.reuse) {
      const item = itemById.get(row.item)
      expect(item, row.item).toBeTruthy()
      expect(row.rationale.length).toBeGreaterThan(20)
      for (const code of row.add) {
        expect(item.acs, `${row.item} ${code}`).toContain(code)
        expect(model.elements.has(code), code).toBe(true)
      }
    }
  })

  it('ambiguous candidates are never applied, so they cannot inflate coverage', () => {
    const applied = new Set(LEDGER.reuse.flatMap((r) => r.add.map((c) => `${r.item}|${c}`)))
    for (const row of LEDGER.ambiguous) {
      const item = itemById.get(row.item)
      expect(item, row.item).toBeTruthy()
      expect(row.reason.length).toBeGreaterThan(15)
      for (const code of row.candidates) {
        expect(model.elements.has(code), code).toBe(true)
        if (!applied.has(`${row.item}|${code}`)) expect(item.acs, `${row.item} ${code} must stay unapplied`).not.toContain(code)
      }
    }
  })

  it('records where each adapted question came from', () => {
    const all = new Map([...loadCertificate('instrument_airplane'), ...loadCertificate('commercial_asel')].map((e) => [e.item.id, e.item]))
    for (const [id, sources] of Object.entries(LEDGER.adaptedFrom)) {
      expect(itemById.has(id), id).toBe(true)
      for (const s of sources) expect(all.has(s), s).toBe(true)
    }
  })
})

describe('draft-only guarantees', () => {
  const added = entries.filter((e) => /-A3-/.test(e.item.id))

  it('adds new questions, scenarios and an oral flow, all of them with sources', () => {
    expect(added.filter((e) => e.collection === 'questions').length).toBeGreaterThanOrEqual(39)
    expect(added.filter((e) => e.collection === 'scenarios').length).toBeGreaterThanOrEqual(9)
    expect(added.filter((e) => e.collection === 'oral_flows').length).toBeGreaterThanOrEqual(1)
    for (const { item } of added) expect(item.sources.length).toBeGreaterThan(0)
  })

  it('no content file asserts a review state', () => {
    for (const { item } of entries) {
      for (const f of ['status', 'approved', 'approved_by', 'reviewed_by', 'reviewed_at', 'published']) expect(f in item).toBe(false)
    }
  })

  it('does not introduce an aircraft value: new items carry no invented N-numbers or model data', () => {
    for (const { item } of added) expect(JSON.stringify(item)).not.toMatch(/\bN\d{2,5}[A-Z]{0,2}\b/)
  })
})

describe('source audit of the new content', async () => {
  const { auditProgram } = await import('../../scripts/acs/source_audit.mjs')

  it('new Private items lean only on rules they cite, apart from one flagged Part 47 caveat', () => {
    const findings = auditProgram('private_airplane').filter((f) => /-A3-/.test(f.id))
    expect(findings.map((f) => `${f.id}:${f.kind}`)).toEqual(['PPL-Q-A3-CERT-01:unindexed_part'])
  })
})
