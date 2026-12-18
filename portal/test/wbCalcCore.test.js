// Content Quality & Organic Growth Initiative, §19: unit coverage for
// site/wb-calc-core.js, the shared pure-math module used by both the
// full member-portal calculator (portal-stable.js) and the public,
// no-login demo (weight-balance.html) -- so a regression here is
// caught once, for both consumers, instead of twice.
import { describe, it, expect } from 'vitest'
import WBCalcCore from '../../site/wb-calc-core.js'

describe('WBCalcCore.moment()', () => {
  it('computes weight x arm', () => {
    expect(WBCalcCore.moment(160, 80.5)).toBeCloseTo(12880, 5)
  })
  it('handles zero weight', () => {
    expect(WBCalcCore.moment(0, 80.5)).toBe(0)
  })
})

describe('WBCalcCore.arm()', () => {
  it('computes total moment / total weight', () => {
    expect(WBCalcCore.arm(144845.5, 1645.1)).toBeCloseTo(88.0466233, 5)
  })
  it('guards against division by zero', () => {
    expect(WBCalcCore.arm(0, 0)).toBe(0)
    expect(WBCalcCore.arm(500, 0)).toBe(0)
  })
})

describe('WBCalcCore.pressureAltitude()', () => {
  it('computes PA = 1000*(29.92-altimeter)+fieldElev', () => {
    expect(WBCalcCore.pressureAltitude(29.85, 17)).toBeCloseTo(87, 5)
  })
  it('handles a standard-pressure day (PA = field elevation)', () => {
    expect(WBCalcCore.pressureAltitude(29.92, 600)).toBeCloseTo(600, 5)
  })
})

describe('WBCalcCore.isaTempAtPressureAltitude()', () => {
  it('returns 15C at sea level pressure altitude', () => {
    expect(WBCalcCore.isaTempAtPressureAltitude(0)).toBe(15)
  })
  it('drops ~2C per 1,000 ft of pressure altitude (not a flat 15C)', () => {
    expect(WBCalcCore.isaTempAtPressureAltitude(5000)).toBe(5)
    expect(WBCalcCore.isaTempAtPressureAltitude(87)).toBeCloseTo(14.826, 3)
  })
})

describe('WBCalcCore.densityAltitude()', () => {
  it('matches the LibreOffice-recalculated worksheet value for the baseline example', () => {
    // PA=87, OAT=24 -> ISA temp at PA = 14.826 -> DA = 87 + 120*(24-14.826) = 1187.88
    expect(WBCalcCore.densityAltitude(87, 24)).toBeCloseTo(1187.88, 1)
  })
  it('equals pressure altitude when OAT matches ISA temp at that altitude', () => {
    expect(WBCalcCore.densityAltitude(5000, 5)).toBeCloseTo(5000, 5)
  })
})

describe('WBCalcCore.vaAtWeight()', () => {
  it('computes Va at weight = Va at max gross x sqrt(weight/max gross)', () => {
    expect(WBCalcCore.vaAtWeight(113, 2425.1, 2550)).toBeCloseTo(110.2, 1)
  })
  it('guards against a zero or missing max gross weight', () => {
    expect(WBCalcCore.vaAtWeight(113, 2425.1, 0)).toBe(0)
  })
  it('guards against a zero or negative weight', () => {
    expect(WBCalcCore.vaAtWeight(113, 0, 2550)).toBe(0)
  })
})
