// APEX-ACS-003: the Private, Instrument and Commercial draft banks all sit on the
// canonical ACS model with exact publication identifiers, codes and prefixes.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { CERTIFICATES, loadCertificate } from '../../scripts/checkride/validate.mjs'
import { buildAcsModel } from '../src/lib/acs/model'
import { buildContentIndex } from '../src/lib/acs/contentIndex'
import { coverageReport } from '../src/lib/acs/coverage'
import { buildCrosswalk, normalizeElementText } from '../src/lib/acs/crosswalk'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const readJson = (p) => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8'))
const FILES = { private_airplane: 'private_airplane', instrument_airplane: 'instrument_airplane', commercial_asel: 'commercial_airplane' }
const REVISIONS = { private_airplane: ['FAA-S-ACS-6C', 'PA'], instrument_airplane: ['FAA-S-ACS-8C', 'IR'], commercial_asel: ['FAA-S-ACS-7B', 'CA'] }

const load = (key) => {
  const model = buildAcsModel(readJson(`content/checkride-prep/acs/${FILES[key]}.json`), key)
  const entries = loadCertificate(key)
  const index = buildContentIndex(entries.map(({ collection, item }) => ({ collection, key: item.id, status: 'draft', body: item })), model)
  let ledger = null
  try { ledger = readJson(`content/acs-mappings/${key}.json`) } catch { /* optional */ }
  const blocked = Object.fromEntries((ledger?.blocked ?? []).map((b) => [b.code, b.reason]))
  return { key, model, entries, report: coverageReport(model, index, { blocked }) }
}
const programs = Object.keys(CERTIFICATES).map(load)

describe.each(programs)('$key on the canonical model', ({ key, model, entries, report }) => {
  const [publication, prefix] = REVISIONS[key]

  it('keeps the exact publication identifier and revision', () => {
    expect(model.publication.id).toBe(publication)
    expect([...model.elements.values()].every((e) => e.publication === publication && e.code.startsWith(`${prefix}.`))).toBe(true)
  })

  it('every item cites only codes of its own publication, with sources', () => {
    for (const { item } of entries) {
      expect(item.sources?.length, item.id).toBeGreaterThan(0)
      for (const c of item.acs) expect(c.startsWith(`${prefix}.`), `${item.id} ${c}`).toBe(true)
    }
    expect(report.orphanMappings).toEqual([])
    expect(report.missingSources).toEqual([])
  })

  it('has no unexplained K/R gap', () => {
    expect(report.withoutPractice).toEqual([])
    for (const e of report.excluded) expect(['archived', 'not_asel', 'blocked']).toContain(e.kind)
  })
})

describe('across programs', () => {
  it('item identifiers are globally unique and never reused', () => {
    const ids = programs.flatMap((p) => p.entries.map((e) => e.item.id))
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('crosswalk', () => {
  it('normalizes enumerators, class markers and punctuation', () => {
    expect(normalizeElementText('a. Wake Turbulence (ASEL, AMEL)')).toBe('wake turbulence')
    expect(normalizeElementText('Right-of-way rules.')).toBe(normalizeElementText('right of way rules'))
  })

  it('pairs only same-type, same-task elements with identical wording, and never an archived one', () => {
    const [pa, ir, ca] = ['private_airplane', 'instrument_airplane', 'commercial_asel'].map((k) => programs.find((p) => p.key === k).model)
    const xw = buildCrosswalk(pa, ca)
    expect(xw.get('PA.III.A.K3')).toEqual(['CA.III.A.K3']) // ATC light signal recognition
    for (const [from, to] of xw) {
      expect(pa.elements.get(from).type).toBe(ca.elements.get(to[0]).type)
      expect(pa.elements.get(from).officialText).not.toMatch(/archived/i)
    }
    expect(xw.has('PA.IX.C.K1a')).toBe(false)
    expect(buildCrosswalk(pa, ir).size).toBeGreaterThan(0)
  })
})
