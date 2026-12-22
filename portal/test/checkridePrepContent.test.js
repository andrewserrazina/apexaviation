// The shipped content must satisfy its contract: real ACS codes, unique
// certificate-scoped ids, verifiable citations, loadable only as draft.
import { describe, it, expect } from 'vitest'
import { validateAll, coverage, verifySource, validateItems } from '../../scripts/checkride/validate.mjs'
import { generateSeed } from '../../scripts/checkride/generate_seed.mjs'

const results = validateAll()

describe('checkride content', () => {
  it.each(Object.keys(results))('%s has no contract violations', (key) => {
    expect(results[key].errors).toEqual([])
  })

  it('cites no ACS code from another certificate', () => {
    for (const [key, { entries, acs }] of Object.entries(results)) {
      for (const { item } of entries) for (const code of item.acs) expect(code.startsWith(`${acs.prefix}.`), `${key} ${item.id}`).toBe(true)
    }
  })

  it('has ids that are unique across every certificate', () => {
    const ids = Object.values(results).flatMap((r) => r.entries.map((e) => e.item.id))
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('seeds nothing with a review status', () => {
    const sql = generateSeed()
    expect(sql).not.toMatch(/insert into public\.checkride_content_items \([^)]*status/)
    expect(sql).not.toContain('update public.')
  })

  it('rejects fabricated citations, foreign ACS codes and marketing claims', () => {
    const { acs } = results.instrument_airplane
    const index = { cfr: { '14 CFR 91.175': 'x' }, aim: {}, handbooks: {}, advisory_circulars_cited_by_acs: [] }
    expect(verifySource('14 CFR 91.175(c)', index, 'instrument_airplane')).toBe(true)
    expect(verifySource('14 CFR 91.999', index, 'instrument_airplane')).toBe(false)
    expect(verifySource('AIM 99-9-9', index, 'instrument_airplane')).toBe(false)
    expect(verifySource('FAA-S-ACS-7B', index, 'instrument_airplane')).toBe(false)
    const bad = { collection: 'readiness', item: { id: 'IRA-C-X', acs: ['CA.I.A.K1'], area: 'I', title: 'Pass guarantee', ready_when: ['a'], not_ready_signs: ['b'], sources: [{ ref: 'AIM 99-9-9' }] } }
    expect(validateItems([bad], 'instrument_airplane', index, acs)).toHaveLength(3)
  })

  it('reports coverage from the ACS, not from the content', () => {
    const { acs } = results.commercial_asel
    expect(coverage([], acs).every((r) => r.items.length === 0)).toBe(true)
    expect(coverage([], acs).length).toBeGreaterThan(500)
  })
})
