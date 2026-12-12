// PAY01 operational vertical slice -- invoiceDrafting.js tests. Runs
// the exact PAY01 acceptance case (Hobbs 1245.3 -> 1246.8, tach 8821.2
// -> 8822.4, $179/hr rental + 1.5h flight instruction @ $65 + 0.5h
// ground @ $65 = $398.50 subtotal; contracted CFI comp $70.00; founder
// comp $0.00) all the way from a dispatch-shaped object through to the
// exact create_draft_invoice() payload, proving the whole chain -- not
// just billingEngine.js's own math -- produces the documented numbers.
import { describe, it, expect } from 'vitest'
import { draftInvoiceFromDispatch, draftInvoiceFromGroundInstructionSession } from '../src/lib/invoiceDrafting.js'

const INSTRUCTOR_ID = 'instructor-1'
const rates = [
  { id: 'r-flight-1', rateType: 'flight_instruction', scopeId: INSTRUCTOR_ID, amountCents: 6500, effectiveFrom: '2026-01-01', effectiveTo: null },
  { id: 'r-ground-1', rateType: 'ground_instruction', scopeId: INSTRUCTOR_ID, amountCents: 6500, effectiveFrom: '2026-01-01', effectiveTo: null },
]

const aircraft = { customer_billing_basis: 'hobbs', rental_rate_cents: 17900 }

function returnedDispatch(overrides = {}) {
  return {
    id: 'dispatch-1',
    status: 'returned',
    starting_hobbs: 1245.3,
    ending_hobbs: 1246.8,
    starting_tach: 8821.2,
    ending_tach: 8822.4,
    billable_flight_instruction_hours: 1.5,
    billable_ground_instruction_hours: 0.5,
    instructor_id: INSTRUCTOR_ID,
    dispatched_at: '2026-06-01',
    ...overrides,
  }
}

describe('draftInvoiceFromDispatch: PAY01 acceptance case, end to end', () => {
  it('produces exactly $398.50 across rental + flight + ground instruction', () => {
    const result = draftInvoiceFromDispatch({
      dispatch: returnedDispatch(),
      aircraft,
      rates,
      instructorCompensationRateCentsPerHour: 3500,
    })
    expect(result.subtotalCents).toBe(39850)
    expect(result.totalCents).toBe(39850) // no tax rules configured
    expect(result.lineItemsPayload).toHaveLength(3)
    expect(result.lineItemsPayload.map((i) => i.kind)).toEqual(['aircraft_rental', 'flight_instruction', 'ground_instruction'])
  })

  it('resolves the flight/ground instruction rate in effect as of the dispatch date, not whatever rates holds now', () => {
    const historicalRates = [
      { id: 'old', rateType: 'flight_instruction', scopeId: INSTRUCTOR_ID, amountCents: 6000, effectiveFrom: '2025-01-01', effectiveTo: '2026-01-01' },
      { id: 'new', rateType: 'flight_instruction', scopeId: INSTRUCTOR_ID, amountCents: 7000, effectiveFrom: '2026-01-01', effectiveTo: null },
      { id: 'ground', rateType: 'ground_instruction', scopeId: INSTRUCTOR_ID, amountCents: 6500, effectiveFrom: '2025-01-01', effectiveTo: null },
    ]
    const result = draftInvoiceFromDispatch({
      dispatch: returnedDispatch({ dispatched_at: '2025-06-01' }), // before the rate change
      aircraft,
      rates: historicalRates,
      instructorCompensationRateCentsPerHour: 3500,
    })
    const flightLine = result.lineItemsPayload.find((i) => i.kind === 'flight_instruction')
    expect(flightLine.rateCentsPerHour).toBe(6000)
  })

  it('a contracted CFI\'s compensation is $70.00; the founder\'s is $0.00 with the same hours counted', () => {
    const contracted = draftInvoiceFromDispatch({ dispatch: returnedDispatch(), aircraft, rates, instructorCompensationRateCentsPerHour: 3500 })
    expect(contracted.instructorComp.amountCents).toBe(7000)

    const founder = draftInvoiceFromDispatch({ dispatch: returnedDispatch(), aircraft, rates, instructorCompensationRateCentsPerHour: 3500, isZeroCompensation: true })
    expect(founder.instructorComp.amountCents).toBe(0)
    expect(founder.instructorComp.billableTenths).toBe(20) // still 2.0 hours, not discarded
  })

  it('a scrubbed dispatch (zero meter movement) produces no rental line in the drafted payload', () => {
    const result = draftInvoiceFromDispatch({
      dispatch: returnedDispatch({ starting_hobbs: 1245.3, ending_hobbs: 1245.3, billable_flight_instruction_hours: 0 }),
      aircraft,
      rates,
      instructorCompensationRateCentsPerHour: 3500,
    })
    expect(result.lineItemsPayload.map((i) => i.kind)).toEqual(['ground_instruction'])
  })

  it('applies configured tax rules on top of the subtotal', () => {
    const result = draftInvoiceFromDispatch({
      dispatch: returnedDispatch(),
      aircraft,
      rates,
      instructorCompensationRateCentsPerHour: 3500,
      taxRules: [{ classification: 'aircraft_rental', rateBasisPoints: 825 }],
    })
    expect(result.totalCents).toBeGreaterThan(result.subtotalCents)
    expect(result.lineItemsPayload.some((i) => i.kind === 'tax')).toBe(true)
  })

  it('refuses to draft an invoice for a dispatch that has not been returned yet', () => {
    expect(() => draftInvoiceFromDispatch({
      dispatch: returnedDispatch({ status: 'dispatched' }),
      aircraft, rates, instructorCompensationRateCentsPerHour: 3500,
    })).toThrow(/is "dispatched", not "returned"/)
  })

  it('refuses to draft an invoice with nothing billable', () => {
    expect(() => draftInvoiceFromDispatch({
      dispatch: returnedDispatch({ starting_hobbs: 1245.3, ending_hobbs: 1245.3, billable_flight_instruction_hours: 0, billable_ground_instruction_hours: 0 }),
      aircraft: { customer_billing_basis: 'hobbs', rental_rate_cents: null },
      rates, instructorCompensationRateCentsPerHour: 3500,
    })).toThrow(/produced no billable line items/)
  })

  it('has no instructor compensation when the dispatch has no instructor (solo rental)', () => {
    const result = draftInvoiceFromDispatch({
      dispatch: returnedDispatch({ instructor_id: null, billable_flight_instruction_hours: 0, billable_ground_instruction_hours: 0 }),
      aircraft, rates, instructorCompensationRateCentsPerHour: 3500,
    })
    expect(result.instructorComp).toBeNull()
    expect(result.lineItemsPayload.map((i) => i.kind)).toEqual(['aircraft_rental'])
  })
})

describe('draftInvoiceFromGroundInstructionSession: standalone ground instruction', () => {
  function session(overrides = {}) {
    return { id: 'session-1', instructor_id: INSTRUCTOR_ID, hours: 1.0, occurred_at: '2026-06-01', is_zero_compensation: false, ...overrides }
  }

  it('bills exactly 1.0 hour at $65/hour', () => {
    const result = draftInvoiceFromGroundInstructionSession({ session: session(), rates, instructorCompensationRateCentsPerHour: 3500 })
    expect(result.subtotalCents).toBe(6500)
    expect(result.lineItemsPayload).toHaveLength(1)
    expect(result.lineItemsPayload[0].kind).toBe('ground_instruction')
  })

  it('a founder-given standalone session still bills the customer in full, with $0.00 instructor comp', () => {
    const result = draftInvoiceFromGroundInstructionSession({
      session: session({ is_zero_compensation: true }), rates, instructorCompensationRateCentsPerHour: 3500,
    })
    expect(result.subtotalCents).toBe(6500) // customer charge unaffected
    expect(result.instructorComp.amountCents).toBe(0)
    expect(result.instructorComp.billableTenths).toBe(10)
  })

  it('refuses to draft an invoice for a voided session', () => {
    expect(() => draftInvoiceFromGroundInstructionSession({
      session: session({ voided_at: '2026-06-02' }), rates, instructorCompensationRateCentsPerHour: 3500,
    })).toThrow(/is voided/)
  })
})
