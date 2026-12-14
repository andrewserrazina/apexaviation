// PAY01 operational vertical slice -- orchestration layer between a
// completed flight_dispatches/ground_instruction_sessions row and
// create_draft_invoice(). Still pure, framework-free JS: it takes
// already-fetched rows and rate data as plain objects (no Supabase
// client, no I/O) and returns the exact payload create_draft_invoice()
// expects, built entirely from billingEngine.js's functions -- this
// module never computes a dollar amount itself, it only decides WHICH
// billingEngine inputs apply to a given dispatch/session and resolves
// the rates to use, the same division of labor as the rest of PAY01
// (the pure engine computes; everything else wires it up).
import {
  buildFlightSessionLineItems,
  buildStandaloneGroundInstructionLineItem,
  subtotalCents,
  applyTax,
  calculateInstructorCompensation,
  resolveEffectiveRate,
} from './billingEngine.js'

/** Converts billingEngine.js LineItems into the exact jsonb shape
 * create_draft_invoice() (supabase-portal-schema-v178) persists --
 * the two must stay in lockstep; this is the one place that mapping
 * is written, so a caller never hand-rolls it per call site. */
function toInvoicePayloadLineItems(lineItems) {
  return lineItems.map((li) => ({
    description: li.description,
    amountCents: li.amountCents,
    kind: li.kind,
    quantityTenths: li.quantityTenths || null,
    rateCentsPerHour: li.rateCentsPerHour || null,
    rateId: li.rateId ?? null,
  }))
}

/**
 * Drafts an invoice for a single returned flight_dispatches row.
 * `aircraft` carries the meter basis and rental rate the way v176's
 * aircraft table does (customer_billing_basis: 'hobbs'|'tach',
 * rental_rate_cents); `rates` is the billing_rates-shaped array
 * resolveEffectiveRate expects for flight/ground instruction, scoped
 * by instructor and resolved as of the dispatch date -- an instructor
 * comp rate change next month must never reconstruct what a session
 * last month actually billed at.
 */
export function draftInvoiceFromDispatch({ dispatch, aircraft, rates, instructorCompensationRateCentsPerHour, isZeroCompensation = false, taxRules = [] }) {
  if (dispatch.status !== 'returned') {
    throw new Error(`draftInvoiceFromDispatch: dispatch ${dispatch.id} is "${dispatch.status}", not "returned" -- it has no ending readings to bill from yet`)
  }

  const basis = aircraft.customer_billing_basis === 'tach' ? 'tach' : 'hobbs'
  const startReading = basis === 'tach' ? dispatch.starting_tach : dispatch.starting_hobbs
  const endReading = basis === 'tach' ? dispatch.ending_tach : dispatch.ending_hobbs

  const flightHours = dispatch.billable_flight_instruction_hours || 0
  const groundHours = dispatch.billable_ground_instruction_hours || 0

  const flightInstructionRate = flightHours > 0
    ? resolveEffectiveRate(rates, { rateType: 'flight_instruction', scopeId: dispatch.instructor_id, asOf: dispatch.dispatched_at })
    : null
  const groundInstructionRate = groundHours > 0
    ? resolveEffectiveRate(rates, { rateType: 'ground_instruction', scopeId: dispatch.instructor_id, asOf: dispatch.dispatched_at })
    : null

  const lineItems = buildFlightSessionLineItems({
    aircraftRental: aircraft.rental_rate_cents != null
      ? { startReading, endReading, rateCentsPerHour: aircraft.rental_rate_cents, basisLabel: basis }
      : null,
    flightInstructionHours: flightInstructionRate ? { hours: flightHours, rateCentsPerHour: flightInstructionRate.amountCents, rateId: flightInstructionRate.id } : null,
    groundInstructionHours: groundInstructionRate ? { hours: groundHours, rateCentsPerHour: groundInstructionRate.amountCents, rateId: groundInstructionRate.id } : null,
  })

  if (lineItems.length === 0) {
    throw new Error(`draftInvoiceFromDispatch: dispatch ${dispatch.id} produced no billable line items (no rental rate configured, zero meter delta, and no instructional hours) -- nothing to invoice`)
  }

  const taxLines = applyTax(lineItems, taxRules)
  const subtotal = subtotalCents(lineItems)
  const totalCents = subtotal + subtotalCents(taxLines)

  const instructorComp = dispatch.instructor_id
    ? calculateInstructorCompensation({ flightHours, groundHours, compensationRateCentsPerHour: instructorCompensationRateCentsPerHour, isZeroCompensation })
    : null

  return {
    lineItemsPayload: toInvoicePayloadLineItems([...lineItems, ...taxLines]),
    subtotalCents: subtotal,
    totalCents,
    instructorComp,
    sourceFlightDispatchId: dispatch.id,
  }
}

/**
 * Drafts an invoice for a single ground_instruction_sessions row
 * (v177) -- no aircraft, no meter, just the instructional hours
 * themselves. Mirrors draftInvoiceFromDispatch's structure so a
 * caller handles both the same way (compute, then hand the result to
 * create_draft_invoice via its source_ground_instruction_id param).
 */
export function draftInvoiceFromGroundInstructionSession({ session, rates, instructorCompensationRateCentsPerHour, taxRules = [] }) {
  if (session.voided_at) {
    throw new Error(`draftInvoiceFromGroundInstructionSession: session ${session.id} is voided and cannot be invoiced`)
  }

  const rate = resolveEffectiveRate(rates, { rateType: 'ground_instruction', scopeId: session.instructor_id, asOf: session.occurred_at })
  const lineItem = buildStandaloneGroundInstructionLineItem({ hours: session.hours, rateCentsPerHour: rate.amountCents, rateId: rate.id })

  const taxLines = applyTax([lineItem], taxRules)
  const subtotal = subtotalCents([lineItem])
  const totalCents = subtotal + subtotalCents(taxLines)

  const instructorComp = calculateInstructorCompensation({
    flightHours: 0,
    groundHours: session.hours,
    compensationRateCentsPerHour: instructorCompensationRateCentsPerHour,
    isZeroCompensation: !!session.is_zero_compensation,
  })

  return {
    lineItemsPayload: toInvoicePayloadLineItems([lineItem, ...taxLines]),
    subtotalCents: subtotal,
    totalCents,
    instructorComp,
    sourceGroundInstructionId: session.id,
  }
}
