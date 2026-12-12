// PAY01-C billing engine tests -- real imports (plain ES module, no
// Supabase/React/Deno dependency), executed directly. Covers the exact
// acceptance case from the PAY01 brief plus the rounding, negative-
// duration, rate-snapshot, tax-non-invention, and founder-vs-contractor
// compensation requirements it specifies.
import { describe, it, expect } from 'vitest'
import {
  toTenths, tenthsToHours, meterDeltaTenths, centsForTenths, centsForHours,
  buildFlightSessionLineItems, buildStandaloneGroundInstructionLineItem,
  buildFixedFeeLineItem, buildDiscountLineItem, subtotalCents, applyTax,
  calculateInstructorCompensation, resolveEffectiveRate,
} from '../src/lib/billingEngine.js'

describe('toTenths / meterDeltaTenths -- no floating-point drift', () => {
  it('converts a decimal-hour meter reading to exact tenths', () => {
    expect(toTenths(1245.3)).toBe(12453)
    expect(toTenths(1246.8)).toBe(12468)
  })

  it('computes 1246.8 - 1245.3 as exactly 1.5 hours (15 tenths)', () => {
    expect(meterDeltaTenths(1245.3, 1246.8)).toBe(15)
    expect(tenthsToHours(meterDeltaTenths(1245.3, 1246.8))).toBe(1.5)
  })

  it('computes the tach delta from the acceptance case (8821.2 -> 8822.4 = 1.2 hours) -- the classic float-drift failure case', () => {
    // Sanity check the failure mode this module exists to avoid: raw JS
    // float subtraction on these exact values drifts off of 1.2.
    expect(8822.4 - 8821.2).not.toBe(1.2)
    expect(meterDeltaTenths(8821.2, 8822.4)).toBe(12)
    expect(tenthsToHours(meterDeltaTenths(8821.2, 8822.4))).toBe(1.2)
  })

  it('a zero duration (dispatch scrubbed before engine start, taxi-only) is not an error -- returns 0, not a throw', () => {
    expect(meterDeltaTenths(1245.3, 1245.3)).toBe(0)
  })

  it('rejects a negative duration (ending reading before starting reading)', () => {
    expect(() => meterDeltaTenths(1246.8, 1245.3)).toThrow(/must not be less than/)
  })

  it('rejects non-finite input', () => {
    expect(() => toTenths(NaN)).toThrow(TypeError)
    expect(() => toTenths('1245.3')).toThrow(TypeError)
  })
})

describe('centsForTenths / centsForHours -- exact integer-cents arithmetic', () => {
  it('computes $268.50 for 1.5 hours at $179/hour (the acceptance case\'s aircraft rental line)', () => {
    expect(centsForHours(1.5, 17900)).toBe(26850)
  })

  it('computes $97.50 for 1.5 hours of flight instruction at $65/hour', () => {
    expect(centsForHours(1.5, 6500)).toBe(9750)
  })

  it('computes $32.50 for 0.5 hours of ground instruction at $65/hour', () => {
    expect(centsForHours(0.5, 6500)).toBe(3250)
  })

  it('rejects a non-integer rate or quantity', () => {
    expect(() => centsForTenths(15.5, 17900)).toThrow(TypeError)
    expect(() => centsForTenths(15, 179.5)).toThrow(TypeError)
  })

  it('rejects a negative rate or quantity', () => {
    expect(() => centsForTenths(-1, 17900)).toThrow(TypeError)
    expect(() => centsForTenths(15, -100)).toThrow(TypeError)
  })

  it('rounds a genuinely fractional cents result half-up, consistently', () => {
    // 1 tenth-hour at a rate not evenly divisible by 10 -- the one case
    // where rounding policy actually matters.
    expect(centsForTenths(1, 6501)).toBe(650) // 6501/10 = 650.1 -> 650
    expect(centsForTenths(1, 6505)).toBe(651) // 6505/10 = 650.5 -> 651 (half-up)
  })
})

describe('PAY01 acceptance case, end to end', () => {
  const aircraftRental = {
    startReading: 1245.3,
    endReading: 1246.8,
    rateCentsPerHour: 17900,
    rateId: 'rate_aircraft_n3939k',
    basisLabel: 'Hobbs',
  }
  const flightInstructionHours = { hours: 1.5, rateCentsPerHour: 6500, rateId: 'rate_flight_instruction' }
  const groundInstructionHours = { hours: 0.5, rateCentsPerHour: 6500, rateId: 'rate_ground_instruction' }

  it('produces exactly the three expected line items with the expected amounts', () => {
    const items = buildFlightSessionLineItems({ aircraftRental, flightInstructionHours, groundInstructionHours })
    expect(items).toHaveLength(3)
    expect(items[0]).toMatchObject({ kind: 'aircraft_rental', quantityTenths: 15, amountCents: 26850 })
    expect(items[1]).toMatchObject({ kind: 'flight_instruction', quantityTenths: 15, amountCents: 9750 })
    expect(items[2]).toMatchObject({ kind: 'ground_instruction', quantityTenths: 5, amountCents: 3250 })
  })

  it('subtotal is exactly $398.50', () => {
    const items = buildFlightSessionLineItems({ aircraftRental, flightInstructionHours, groundInstructionHours })
    expect(subtotalCents(items)).toBe(39850)
  })

  it('a contracted CFI\'s compensation is exactly $70.00 (1.5 + 0.5 hours at $35/hour)', () => {
    const comp = calculateInstructorCompensation({ flightHours: 1.5, groundHours: 0.5, compensationRateCentsPerHour: 3500 })
    expect(comp.amountCents).toBe(7000)
  })

  it('the founder\'s compensation is exactly $0.00 regardless of hours, without affecting customer revenue', () => {
    const comp = calculateInstructorCompensation({ flightHours: 1.5, groundHours: 0.5, compensationRateCentsPerHour: 3500, isZeroCompensation: true })
    expect(comp.amountCents).toBe(0)
    // Customer-facing revenue is unaffected by who the instructor is or their comp flag:
    const items = buildFlightSessionLineItems({ aircraftRental, flightInstructionHours, groundInstructionHours })
    expect(subtotalCents(items)).toBe(39850)
  })

  it('the founder\'s instructional hours are still recorded for utilization/reporting even though compensation is $0.00', () => {
    const comp = calculateInstructorCompensation({ flightHours: 1.5, groundHours: 0.5, compensationRateCentsPerHour: 3500, isZeroCompensation: true })
    expect(comp.amountCents).toBe(0)
    expect(comp.billableTenths).toBe(20) // 1.5h + 0.5h = 2.0h = 20 tenths -- must not be discarded to 0
  })

  it('rejects negative instructional hours even in the zero-compensation (founder) branch, which skips the usual rate/quantity check', () => {
    expect(() => calculateInstructorCompensation({ flightHours: -1, groundHours: 0, compensationRateCentsPerHour: 3500, isZeroCompensation: true }))
      .toThrow(RangeError)
  })

  it('rejects negative instructional hours in the paid-instructor branch too', () => {
    expect(() => calculateInstructorCompensation({ flightHours: 1, groundHours: -0.5, compensationRateCentsPerHour: 3500 }))
      .toThrow(RangeError)
  })

  it('a scrubbed dispatch (zero meter movement) produces no rental line, but a standalone ground-instruction line still bills', () => {
    const items = buildFlightSessionLineItems({
      aircraftRental: { startReading: 1245.3, endReading: 1245.3, rateCentsPerHour: 17900, basisLabel: 'hobbs' },
      flightInstructionHours: null,
      groundInstructionHours: { hours: 0.5, rateCentsPerHour: 6500 },
    })
    expect(items.map((i) => i.kind)).toEqual(['ground_instruction']) // no $0.00 rental line cluttering the invoice
    expect(subtotalCents(items)).toBe(3250)
  })

  it('rejects negative flight-instruction hours instead of silently omitting the line', () => {
    expect(() => buildFlightSessionLineItems({
      aircraftRental: null,
      flightInstructionHours: { hours: -1, rateCentsPerHour: 6500 },
      groundInstructionHours: null,
    })).toThrow(/flightInstructionHours.hours/)
  })

  it('rejects NaN ground-instruction hours instead of silently omitting the line -- a caller bug must surface, not vanish', () => {
    expect(() => buildFlightSessionLineItems({
      aircraftRental: null,
      flightInstructionHours: null,
      groundInstructionHours: { hours: NaN, rateCentsPerHour: 6500 },
    })).toThrow(/groundInstructionHours.hours/)
  })

  it('a no-instructor solo rental produces only the aircraft rental line', () => {
    const items = buildFlightSessionLineItems({ aircraftRental, flightInstructionHours: null, groundInstructionHours: null })
    expect(items).toHaveLength(1)
    expect(items[0].kind).toBe('aircraft_rental')
    expect(subtotalCents(items)).toBe(26850)
  })

  it('instructional hours are never assumed to equal the meter duration -- a 1.5-hour Hobbs block can carry e.g. 1.2 hours of flight instruction', () => {
    const items = buildFlightSessionLineItems({
      aircraftRental,
      flightInstructionHours: { hours: 1.2, rateCentsPerHour: 6500 },
      groundInstructionHours: null,
    })
    expect(items[0].quantityTenths).toBe(15) // meter-based, unchanged
    expect(items[1].quantityTenths).toBe(12) // instructional hours, independently entered
    expect(items[1].amountCents).toBe(7800) // 1.2 * 6500 = 7800
  })
})

describe('Standalone ground instruction (Phase C) -- no aircraft utilization created', () => {
  it('bills ground instruction alone with no aircraft_rental line anywhere in the output', () => {
    const item = buildStandaloneGroundInstructionLineItem({ hours: 1, rateCentsPerHour: 6500 })
    expect(item.kind).toBe('ground_instruction')
    expect(item.amountCents).toBe(6500)
  })

  it('rejects a zero or negative duration', () => {
    expect(() => buildStandaloneGroundInstructionLineItem({ hours: 0, rateCentsPerHour: 6500 })).toThrow(RangeError)
  })
})

describe('Fixed fees and discounts', () => {
  it('a fixed fee carries its amount directly, unmodified', () => {
    const item = buildFixedFeeLineItem({ description: 'Discovery flight', amountCents: 15900 })
    expect(item.amountCents).toBe(15900)
  })

  it('rejects a non-integer fixed amount (no stray dollar floats)', () => {
    expect(() => buildFixedFeeLineItem({ description: 'bad', amountCents: 159.5 })).toThrow(TypeError)
  })

  it('rejects a negative fixed-fee amount -- a credit belongs in buildDiscountLineItem, not a negative fee', () => {
    expect(() => buildFixedFeeLineItem({ description: 'bad', amountCents: -500 })).toThrow(/buildDiscountLineItem/)
  })

  it('a discount is represented as a negative amount from a positive magnitude input', () => {
    const item = buildDiscountLineItem({ description: '10% new-student credit', amountCents: 2000 })
    expect(item.amountCents).toBe(-2000)
  })

  it('a discount reduces the subtotal when summed alongside revenue lines', () => {
    const rental = buildFixedFeeLineItem({ description: 'Discovery flight', amountCents: 15900, kind: 'aircraft_rental' })
    const discount = buildDiscountLineItem({ description: 'Promo', amountCents: 2000 })
    expect(subtotalCents([rental, discount])).toBe(13900)
  })

  it('subtotalCents rejects a line item with a non-integer amountCents slipped in from outside the module', () => {
    expect(() => subtotalCents([{ description: 'tampered', amountCents: 10.5 }])).toThrow(TypeError)
  })
})

describe('Tax -- never invented, never silently applied (Phase K)', () => {
  const items = [buildFixedFeeLineItem({ description: 'Aircraft rental', amountCents: 26850, kind: 'aircraft_rental' })]

  it('with no tax rules configured, produces zero tax lines (not a $0.00 tax line -- none at all)', () => {
    expect(applyTax(items, [])).toEqual([])
  })

  it('does not throw for unconfigured tax by default (synthetic/dev use)', () => {
    expect(() => applyTax(items, [])).not.toThrow()
  })

  it('throws when requireConfiguredTax is set and no matching rule exists -- blocks live finalization with unconfigured tax treatment', () => {
    expect(() => applyTax(items, [], { requireConfiguredTax: true })).toThrow(/no tax rule configured/)
  })

  it('applies a configured synthetic tax rule correctly, in integer cents', () => {
    const rules = [{ classification: 'aircraft_rental', rateBasisPoints: 825 }] // 8.25%
    const taxLines = applyTax(items, rules)
    expect(taxLines).toHaveLength(1)
    expect(taxLines[0].amountCents).toBe(Math.round(26850 * 825 / 10000))
  })

  it('represents a two-decimal tax rate exactly -- basis points, not permille, which cannot express 8.25%', () => {
    const rules = [{ classification: 'aircraft_rental', rateBasisPoints: 825 }] // 8.25% exactly; permille can only hit 8.2% or 8.3%
    const taxLines = applyTax(items, rules)
    expect(taxLines[0].description).toContain('8.25%')
    expect(taxLines[0].amountCents).toBe(2215) // 26850 * 0.0825 = 2215.125 -> round half-up -> 2215
  })

  it('never taxes a discount line (negative amount) even if a matching rule exists', () => {
    const discount = buildDiscountLineItem({ description: 'Promo', amountCents: 500 })
    const rules = [{ classification: 'discount', rateBasisPoints: 825 }]
    expect(applyTax([discount], rules)).toEqual([])
  })

  it('rejects a malformed tax rule (negative rate) instead of silently computing a negative or nonsensical tax line', () => {
    const rules = [{ classification: 'aircraft_rental', rateBasisPoints: -10 }]
    expect(() => applyTax(items, rules)).toThrow(/invalid rateBasisPoints/)
  })

  it('rejects a tax rule over 100% (10000 basis points) as a data error, not a rate to act on', () => {
    const rules = [{ classification: 'aircraft_rental', rateBasisPoints: 10001 }]
    expect(() => applyTax(items, rules)).toThrow(/invalid rateBasisPoints/)
  })

  it('rejects a non-integer tax rate', () => {
    const rules = [{ classification: 'aircraft_rental', rateBasisPoints: 82.5 }]
    expect(() => applyTax(items, rules)).toThrow(/invalid rateBasisPoints/)
  })
})

describe('resolveEffectiveRate -- rate snapshot / historical versioning policy', () => {
  const rates = [
    { id: 'r1', rateType: 'aircraft_rental', scopeId: 'ac1', amountCents: 17500, effectiveFrom: '2026-01-01', effectiveTo: '2026-06-01' },
    { id: 'r2', rateType: 'aircraft_rental', scopeId: 'ac1', amountCents: 17900, effectiveFrom: '2026-06-01', effectiveTo: null },
  ]

  it('resolves the rate in effect at a given instant, not whatever is current now', () => {
    const resolved = resolveEffectiveRate(rates, { rateType: 'aircraft_rental', scopeId: 'ac1', asOf: '2026-03-15' })
    expect(resolved.id).toBe('r1')
    expect(resolved.amountCents).toBe(17500)
  })

  it('resolves the current open-ended rate when asOf is after every effectiveTo boundary', () => {
    const resolved = resolveEffectiveRate(rates, { rateType: 'aircraft_rental', scopeId: 'ac1', asOf: '2026-12-01' })
    expect(resolved.id).toBe('r2')
  })

  it('a later rate change never retroactively changes a historical resolution -- resolving the same historical instant twice gives the same answer regardless of rates added afterward', () => {
    const futureRates = [...rates, { id: 'r3', rateType: 'aircraft_rental', scopeId: 'ac1', amountCents: 18500, effectiveFrom: '2027-01-01', effectiveTo: null }]
    const resolved = resolveEffectiveRate(futureRates, { rateType: 'aircraft_rental', scopeId: 'ac1', asOf: '2026-03-15' })
    expect(resolved.id).toBe('r1')
    expect(resolved.amountCents).toBe(17500)
  })

  it('throws when no rate covers the requested instant', () => {
    expect(() => resolveEffectiveRate(rates, { rateType: 'aircraft_rental', scopeId: 'ac1', asOf: '2025-01-01' })).toThrow(/no rate found/)
  })

  it('throws on overlapping effective ranges instead of silently picking one', () => {
    const overlapping = [...rates, { id: 'r4', rateType: 'aircraft_rental', scopeId: 'ac1', amountCents: 99900, effectiveFrom: '2026-02-01', effectiveTo: '2026-04-01' }]
    expect(() => resolveEffectiveRate(overlapping, { rateType: 'aircraft_rental', scopeId: 'ac1', asOf: '2026-03-15' })).toThrow(/overlapping rates/)
  })

  it('a rate scoped to a different aircraft never resolves for this one', () => {
    expect(() => resolveEffectiveRate(rates, { rateType: 'aircraft_rental', scopeId: 'ac2', asOf: '2026-03-15' })).toThrow(/no rate found/)
  })
})
