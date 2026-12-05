// Content Quality & Organic Growth Initiative: regression coverage for
// the free Weight & Balance Calculator (site/portal-stable.js,
// initWeightBalanceCalculator()). This calculator previously had ZERO
// test coverage despite doing real arithmetic a student might trust --
// this file executes the REAL shipped source (brace-matched extraction,
// same convention as the rest of this suite for classic, non-module
// scripts) against a minimal DOM stub, rather than reimplementing the
// formulas and testing the reimplementation.
//
// Every expected value below was independently cross-checked by
// recalculating the companion apex-weight-balance-worksheet.xlsx with
// LibreOffice headless (`soffice --headless --calc --convert-to xlsx`),
// not just hand-computed -- see docs/content-quality-organic-growth/
// CORRECTION_REGISTER.md for the full verification note.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import WBCalcCore from '../../site/wb-calc-core.js'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SOURCE_PATH = path.join(REPO_ROOT, 'site/portal-stable.js')
const source = readFileSync(SOURCE_PATH, 'utf8')

function extractBlock(src, marker, label = marker) {
  const startIdx = src.indexOf(marker)
  expect(startIdx, `${label} not found`).toBeGreaterThan(-1)
  const braceOpen = src.indexOf('{', startIdx)
  let depth = 0
  let i = braceOpen
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') {
      depth--
      if (depth === 0) break
    }
  }
  return src.slice(startIdx, i + 1)
}

const initSrc = extractBlock(source, 'function initWeightBalanceCalculator()', 'initWeightBalanceCalculator')

// Runs the real initWeightBalanceCalculator() against a minimal,
// auto-vivifying DOM stub and returns the resulting element map so a
// test can read back every computed (setText'd) value by id.
function runCalculator(inputs) {
  const elements = new Map()
  function el(id) {
    if (!elements.has(id)) elements.set(id, { value: '', textContent: '', className: '' })
    return elements.get(id)
  }
  for (const [id, value] of Object.entries(inputs)) el(id).value = String(value)

  const documentStub = {
    getElementById: (id) => el(id),
    querySelectorAll: () => [],
  }

  // eslint-disable-next-line no-new-func
  const factory = new Function('document', 'WBCalcCore', `
    ${initSrc}
    return initWeightBalanceCalculator
  `)
  factory(documentStub, WBCalcCore)()

  const out = {}
  for (const [id, elObj] of elements) out[id] = elObj.textContent
  return out
}

// The calculator's own pre-loaded PA-28-181 example values (site/portal.html),
// used as the baseline scenario for every test below unless overridden.
const BASELINE_INPUTS = {
  'wb-bew-weight': 1645.1, 'wb-bew-moment': 144845.5,
  'wb-front-weight': 160.0, 'wb-front-arm': 80.5,
  'wb-rear-weight': 320.0, 'wb-rear-arm': 118.1,
  'wb-bag-weight': 20.0, 'wb-bag-arm': 142.8,
  'wb-fuel-weight': 288.0, 'wb-fuel-arm': 95.0,
  'wb-taxi-weight': 8.0, 'wb-taxi-arm': 95.0,
  'wb-burn-weight': 171.6, 'wb-burn-arm': 95.0,
  'wb-mgw': 2550,
  'wb-cg-to-fwd': 87.0, 'wb-cg-to-aft': 93.0,
  'wb-cg-ldg-fwd': 87.0, 'wb-cg-ldg-aft': 93.0,
  'wb-altimeter': 29.85, 'wb-field-elev': 17, 'wb-oat': 24,
  'wb-va-max': 113,
}

describe('Weight & Balance Calculator (real shipped source, executed) -- baseline PA-28-181 example', () => {
  const out = runCalculator(BASELINE_INPUTS)

  it('computes zero fuel weight as BEW + front + rear + baggage', () => {
    expect(out['wb-zfw-weight']).toBe('2,145.1') // 1645.1 + 160 + 320 + 20
  })

  it('computes ramp weight as ZFW + fuel', () => {
    expect(out['wb-ramp-weight']).toBe('2,433.1') // 2145.1 + 288
  })

  it('computes takeoff weight as ramp weight minus taxi fuel', () => {
    expect(out['wb-to-weight']).toBe('2,425.1') // 2433.1 - 8
  })

  it('computes landing weight as takeoff weight minus fuel burned enroute', () => {
    expect(out['wb-ldg-weight']).toBe('2,253.5') // 2425.1 - 171.6
  })

  it('computes moment as weight x arm for a simple station', () => {
    expect(out['wb-front-moment']).toBe('12,880') // 160 x 80.5
  })

  it('computes CG (arm) as total moment / total weight, matching LibreOffice recalculation', () => {
    // Cross-checked by recalculating the companion .xlsx with LibreOffice
    // headless: D18 (takeoff arm) = 92.7687518040493, D14 (ZFW arm) = 92.4775068761363.
    expect(out['wb-to-arm']).toBe('92.8')
    expect(out['wb-zfw-arm']).toBe('92.5')
  })

  it('passes the CG envelope check at both takeoff and landing for the baseline example', () => {
    expect(out['wb-cg-to-status']).toBe('PASS')
    expect(out['wb-cg-ldg-status']).toBe('PASS')
  })

  it('computes pressure altitude from altimeter setting and field elevation', () => {
    // PA = 1000 x (29.92 - 29.85) + 17 = 70 + 17 = 87
    expect(out['wb-pa']).toBe('87')
  })

  it('computes ISA standard temperature AT the pressure altitude, not a flat sea-level 15C', () => {
    // Content Quality & Organic Growth Initiative correction: ISA temp
    // drops ~2C per 1,000 ft of pressure altitude. At PA=87ft that's a
    // tiny adjustment (15 - 2*0.087 = 14.826), but the formula itself
    // must track pressure altitude, not assert a constant -- this is
    // the regression test for that fix. Cross-checked via LibreOffice:
    // I13 recalculates to 14.826 for this exact scenario.
    expect(out['wb-isa-temp']).toBe('14.8')
  })

  it('computes density altitude using the pressure-altitude-adjusted ISA temp', () => {
    // DA = PA + 120*(OAT - ISA_temp_at_PA) = 87 + 120*(24-14.826) = 1187.88
    // Cross-checked via LibreOffice recalculation: I15 = 1187.88.
    expect(out['wb-da']).toBe('1,188')
  })

  it('computes Va at weight using the standard sqrt(weight/max gross weight) formula', () => {
    // Va(takeoff) = 113 * sqrt(2425.1/2550) = 110.21...
    expect(out['wb-va-to']).toBe('110.2')
  })
})

describe('Weight & Balance Calculator -- boundary and invalid-input handling', () => {
  it('treats every blank/unfilled input as zero rather than throwing or showing NaN', () => {
    const out = runCalculator({})
    expect(out['wb-zfw-weight']).toBe('0.0')
    expect(out['wb-to-weight']).toBe('0.0')
    expect(out['wb-pa']).not.toMatch(/NaN/)
    expect(out['wb-da']).not.toMatch(/NaN/)
  })

  it('guards every weight-based division against a zero denominator (no NaN/Infinity arm)', () => {
    const out = runCalculator({ 'wb-bew-weight': 0, 'wb-bew-moment': 0 })
    expect(out['wb-bew-arm']).toBe('')
    expect(out['wb-zfw-arm']).toBe('')
  })

  it('flags an out-of-envelope CG as CHECK, not PASS', () => {
    const out = runCalculator({
      ...BASELINE_INPUTS,
      'wb-bag-weight': 120, 'wb-bag-arm': 142.8, // max baggage, shifts CG aft
      'wb-cg-to-fwd': 87.0, 'wb-cg-to-aft': 90.0, // tightened aft limit for this test
    })
    expect(out['wb-cg-to-status']).toBe('CHECK')
  })
})
