// PAY01-C — Apex Ops custom billing engine.
//
// Pure, framework-free money/quantity math: no Supabase, no React, no
// Stripe. Every authoritative financial amount here is computed in
// integer cents, and every billable duration is quantized to tenths of
// an hour (the real precision Hobbs/tach meters read in) before any
// multiplication happens, so a subtraction like 1246.8 - 1245.3 can
// never silently drift off of 1.5 due to binary floating-point
// representation. This module is the single place invoice line-item
// amounts get computed -- callers (the invoice-creation code, the
// dispatch/return workflow) must never compute or accept a total
// directly from a client.
//
// Rounding policy (documented once, applied everywhere): every
// cents-per-tenth-hour computation rounds to the nearest cent,
// half-up, via Math.round() on a value that is always an exact integer
// division target (tenths * rate is always evenly divisible by 10 when
// rate is itself a whole number of cents, so in practice this code
// path never actually needs to round -- but the explicit round() stays
// in place as a documented policy, not an accident of clean test
// numbers, and covers rate values that aren't whole-cent-per-hour in
// the future, e.g. a prorated promotional rate).

/** Converts a decimal-hour meter/duration reading (e.g. 1245.3) into an
 * exact integer number of tenths of an hour (12453), eliminating
 * binary floating-point representation error before any arithmetic. */
export function toTenths(hours) {
  if (typeof hours !== 'number' || !Number.isFinite(hours)) {
    throw new TypeError(`toTenths: expected a finite number, got ${hours}`)
  }
  return Math.round(hours * 10)
}

/** The inverse of toTenths, for display only -- never for further math. */
export function tenthsToHours(tenths) {
  return tenths / 10
}

/** Computes the billable duration, in tenths of an hour, between a
 * starting and ending meter reading (Hobbs or tach). A dispatch that
 * was opened but never actually flown (scrubbed before engine start,
 * ramp/taxi-only, etc.) legitimately returns with the ending reading
 * equal to the starting one -- zero billable aircraft time, not an
 * error -- so this returns 0 for that case rather than throwing; the
 * caller (buildFlightSessionLineItems) is responsible for omitting
 * the rental line entirely when the delta is 0, the same way it
 * already omits the instruction lines when their hours are 0. Only a
 * DECREASE (ending < starting) throws: that can only mean a meter
 * reset/replacement, which must go through
 * recordMeterReplacement()'s separate, audited path, never be
 * silently computed here as a duration. */
export function meterDeltaTenths(startReading, endReading) {
  const startTenths = toTenths(startReading)
  const endTenths = toTenths(endReading)
  const delta = endTenths - startTenths
  if (delta < 0) {
    throw new RangeError(
      `meterDeltaTenths: ending reading (${endReading}) must not be less than the starting reading (${startReading}). `
      + 'A meter reset or replacement must be recorded through the audited meter-replacement workflow, not computed here.'
    )
  }
  return delta
}

/** Exact cents for a billable duration (in tenths of an hour) at a
 * given whole-cents-per-hour rate. Never uses floating-point division
 * on a dollar amount -- rateCentsPerHour and the result are both
 * integers throughout. */
export function centsForTenths(tenths, rateCentsPerHour) {
  if (!Number.isInteger(tenths) || tenths < 0) {
    throw new TypeError(`centsForTenths: tenths must be a non-negative integer, got ${tenths}`)
  }
  if (!Number.isInteger(rateCentsPerHour) || rateCentsPerHour < 0) {
    throw new TypeError(`centsForTenths: rateCentsPerHour must be a non-negative integer, got ${rateCentsPerHour}`)
  }
  return Math.round((tenths * rateCentsPerHour) / 10)
}

/** Convenience: cents for a plain decimal-hours quantity at a whole
 * cents-per-hour rate -- quantizes to tenths internally. */
export function centsForHours(hours, rateCentsPerHour) {
  return centsForTenths(toTenths(hours), rateCentsPerHour)
}

// ── Line items ──────────────────────────────────────────────────────

/**
 * @typedef {Object} LineItem
 * @property {string} kind - 'aircraft_rental' | 'flight_instruction' | 'ground_instruction' | 'fixed_fee' | 'discount' | 'tax'
 * @property {string} description
 * @property {number} quantityTenths - billable quantity in tenths of an hour (0 for fixed fees)
 * @property {string} unit - 'hour' | 'each'
 * @property {number} rateCentsPerHour - the rate actually used (0 for fixed fees/discounts, which carry their amount directly)
 * @property {string|null} rateId - the billing_rates row this was snapshotted from, or null for a fixed one-off amount
 * @property {number} amountCents - the computed (or fixed) amount; negative for a discount line
 */

function lineItem({ kind, description, quantityTenths = 0, unit = 'hour', rateCentsPerHour = 0, rateId = null, amountCents }) {
  return { kind, description, quantityTenths, unit, rateCentsPerHour, rateId, amountCents }
}

/**
 * Builds the standard flight-session line items: aircraft rental (billed
 * on whichever meter basis the aircraft is configured for -- Hobbs or
 * tach, selected by the caller, never both), flight instruction, and
 * ground instruction. Each is only included if its quantity is > 0,
 * so a no-instructor solo rental naturally produces only the rental
 * line, and a standalone ground lesson (no aircraft) can reuse just
 * the ground-instruction line builder directly.
 */
export function buildFlightSessionLineItems({
  aircraftRental,
  flightInstructionHours,
  groundInstructionHours,
}) {
  const items = []

  if (aircraftRental) {
    const { startReading, endReading, rateCentsPerHour, rateId, basisLabel } = aircraftRental
    const tenths = meterDeltaTenths(startReading, endReading)
    // A dispatch that never actually flew (scrubbed, taxi-only) has a
    // zero meter delta -- zero billable rental time, not a $0.00 line
    // item cluttering the invoice. Instruction lines already follow
    // this same "only if > 0" convention.
    if (tenths > 0) {
      items.push(lineItem({
        kind: 'aircraft_rental',
        description: `Aircraft rental (${basisLabel ?? 'meter'})`,
        quantityTenths: tenths,
        rateCentsPerHour,
        rateId,
        amountCents: centsForTenths(tenths, rateCentsPerHour),
      }))
    }
  }

  // `?.hours > 0` would silently treat NaN or a negative value the
  // same as "not provided" (both make the comparison false), hiding a
  // real caller bug -- a bad read, a broken computation -- behind an
  // invoice that's just quietly missing a line instead of erroring.
  // Only an absent object (null/undefined) means "not provided"; once
  // an hours object is given at all, its hours must be a valid,
  // non-negative number.
  if (flightInstructionHours != null) {
    if (typeof flightInstructionHours.hours !== 'number' || !Number.isFinite(flightInstructionHours.hours) || flightInstructionHours.hours < 0) {
      throw new TypeError(`buildFlightSessionLineItems: flightInstructionHours.hours must be a non-negative finite number, got ${flightInstructionHours.hours}`)
    }
  }
  if (groundInstructionHours != null) {
    if (typeof groundInstructionHours.hours !== 'number' || !Number.isFinite(groundInstructionHours.hours) || groundInstructionHours.hours < 0) {
      throw new TypeError(`buildFlightSessionLineItems: groundInstructionHours.hours must be a non-negative finite number, got ${groundInstructionHours.hours}`)
    }
  }

  if (flightInstructionHours?.hours > 0) {
    const tenths = toTenths(flightInstructionHours.hours)
    items.push(lineItem({
      kind: 'flight_instruction',
      description: 'Flight instruction',
      quantityTenths: tenths,
      rateCentsPerHour: flightInstructionHours.rateCentsPerHour,
      rateId: flightInstructionHours.rateId ?? null,
      amountCents: centsForTenths(tenths, flightInstructionHours.rateCentsPerHour),
    }))
  }

  if (groundInstructionHours?.hours > 0) {
    const tenths = toTenths(groundInstructionHours.hours)
    items.push(lineItem({
      kind: 'ground_instruction',
      description: 'Ground instruction',
      quantityTenths: tenths,
      rateCentsPerHour: groundInstructionHours.rateCentsPerHour,
      rateId: groundInstructionHours.rateId ?? null,
      amountCents: centsForTenths(tenths, groundInstructionHours.rateCentsPerHour),
    }))
  }

  return items
}

/** A single standalone ground-instruction line item (Phase C, no
 * aircraft involved at all) -- the same math as the ground-instruction
 * branch above, exposed directly for GroundInstructionSession billing. */
export function buildStandaloneGroundInstructionLineItem({ hours, rateCentsPerHour, rateId = null, description = 'Ground instruction' }) {
  const tenths = toTenths(hours)
  if (tenths <= 0) throw new RangeError('buildStandaloneGroundInstructionLineItem: hours must be greater than zero')
  return lineItem({
    kind: 'ground_instruction',
    description,
    quantityTenths: tenths,
    rateCentsPerHour,
    rateId,
    amountCents: centsForTenths(tenths, rateCentsPerHour),
  })
}

/** A fixed-price line item (discovery flight, misc fee, membership
 * package, etc.) -- amountCents is authored directly, not computed
 * from a rate, but is still always an integer. */
export function buildFixedFeeLineItem({ description, amountCents, kind = 'fixed_fee' }) {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new TypeError(`buildFixedFeeLineItem: amountCents must be a non-negative integer, got ${amountCents}. A credit/reduction belongs in buildDiscountLineItem, which keeps the sign convention and the invoice's discount accounting in one place.`)
  }
  return lineItem({ kind, description, amountCents })
}

/** An authorized discount/credit line -- always represented as a
 * negative amountCents so a flat sum of all line items (including this
 * one) gives the correct subtotal; never a special-cased subtraction
 * elsewhere. `amountCents` is given as a positive magnitude here (the
 * size of the discount) and negated internally, so callers don't have
 * to remember the sign convention. */
export function buildDiscountLineItem({ description, amountCents }) {
  if (!Number.isInteger(amountCents) || amountCents < 0) {
    throw new TypeError(`buildDiscountLineItem: amountCents must be a non-negative integer magnitude, got ${amountCents}`)
  }
  return lineItem({ kind: 'discount', description, amountCents: -amountCents })
}

/** Sums line items into a subtotal (before tax). Throws if any item's
 * amountCents is not an integer -- a defensive check against a caller
 * accidentally passing a dollar float in from outside this module. */
export function subtotalCents(lineItems) {
  return lineItems.reduce((sum, item) => {
    if (!Number.isInteger(item.amountCents)) {
      throw new TypeError(`subtotalCents: line item "${item.description}" has a non-integer amountCents (${item.amountCents})`)
    }
    return sum + item.amountCents
  }, 0)
}

// ── Tax ─────────────────────────────────────────────────────────────

/**
 * Applies a set of authorized, explicit tax rules to a subtotal.
 * `taxRules` is a list of { classification, rateBasisPoints } (rate
 * given in basis points -- hundredths of a percent, as an integer --
 * to avoid a fractional percentage ever touching floating point; e.g.
 * 8.25% is rateBasisPoints: 825, i.e. 825/10000). Basis points, not
 * permille: real US sales/aviation tax rates routinely carry two
 * decimal places (8.25%, 6.125%), which permille (one decimal place,
 * increments of 0.1%) cannot represent exactly -- 8.25% would have had
 * to round to 82 or 83 permille (8.2% or 8.3%), a real precision loss
 * on every such invoice, not just a rounding nicety. Per PAY01 Phase K: no tax rule is
 * invented or assumed here -- an empty `taxRules` array (the default
 * for every environment until an owner activates real rules) produces
 * $0.00 tax and a line item kind 'tax' is never added at all, so a live
 * invoice with no configured tax is visibly untaxed, not silently
 * zero-taxed. `requireConfiguredTax` throws instead of defaulting to
 * $0 when turned on -- the live-finalization code path must pass this
 * as true so an invoice can never finalize with an unconfigured tax
 * classification it was supposed to have.
 */
export function applyTax(lineItemsSubject, taxRules, { requireConfiguredTax = false } = {}) {
  const taxable = lineItemsSubject.filter(i => i.amountCents > 0) // never tax a discount line itself
  const taxLines = []
  for (const item of taxable) {
    const rule = taxRules.find(r => r.classification === item.kind)
    if (!rule) {
      if (requireConfiguredTax) {
        throw new Error(`applyTax: no tax rule configured for line-item classification "${item.kind}" -- cannot finalize a live invoice with unconfigured tax treatment.`)
      }
      continue
    }
    // A malformed rate here is not a hypothetical -- it is the actual
    // dollar amount charged to a real customer, so it is validated the
    // same as any other financial input, not trusted as configuration.
    // The upper bound (100%) is a sanity ceiling, not a business rule:
    // no real sales/use tax rate reaches 100%, so one that does is a
    // data-entry error, not a tax rate this engine should silently act on.
    if (!Number.isInteger(rule.rateBasisPoints) || rule.rateBasisPoints < 0 || rule.rateBasisPoints > 10000) {
      throw new TypeError(`applyTax: tax rule for "${rule.classification}" has an invalid rateBasisPoints (${rule.rateBasisPoints}) -- must be an integer from 0 to 10000 (0% to 100%)`)
    }
    const taxCents = Math.round((item.amountCents * rule.rateBasisPoints) / 10000)
    if (taxCents > 0) {
      taxLines.push(lineItem({
        kind: 'tax',
        description: `${rule.classification} tax (${(rule.rateBasisPoints / 100).toFixed(2)}%)`,
        amountCents: taxCents,
      }))
    }
  }
  return taxLines
}

// ── Instructor compensation ─────────────────────────────────────────

/**
 * Computes instructor compensation for a session, independent of what
 * the customer was billed. `isZeroCompensation` covers the founder
 * case (§7/§12: founder-provided instruction supports zero separate
 * compensation without eliminating the customer-facing instructional
 * revenue computed above by buildFlightSessionLineItems -- the two are
 * intentionally decoupled, never derived from one another). The hours
 * themselves are always computed and returned via `billableTenths`
 * even when compensation is zero -- a founder-instructed session is
 * still a real instructional session for utilization/logbook/reporting
 * purposes, and must not disappear from those totals just because no
 * dollar amount is owed for it.
 */
export function calculateInstructorCompensation({ flightHours = 0, groundHours = 0, compensationRateCentsPerHour, isZeroCompensation = false }) {
  if (flightHours < 0 || groundHours < 0) {
    throw new RangeError(`calculateInstructorCompensation: flightHours and groundHours must not be negative, got flightHours=${flightHours} groundHours=${groundHours}`)
  }
  const tenths = toTenths(flightHours) + toTenths(groundHours)
  // The isZeroCompensation branch never reaches centsForTenths, which
  // is where rate/quantity validation normally happens -- the explicit
  // check above is what catches bad input for the founder case too,
  // not just the paid-instructor case below.
  if (isZeroCompensation) return { amountCents: 0, billableTenths: tenths }
  return { amountCents: centsForTenths(tenths, compensationRateCentsPerHour), billableTenths: tenths }
}

// ── Rate snapshot resolution (effective-dated rates) ────────────────

/**
 * @typedef {Object} RateRow
 * @property {string} id
 * @property {string} rateType
 * @property {string|null} scopeId - e.g. an aircraft_id or instructor_id, or null for a global rate
 * @property {number} amountCents
 * @property {string} effectiveFrom - ISO date/datetime
 * @property {string|null} effectiveTo - ISO date/datetime, or null meaning still current
 */

/**
 * Resolves the single rate row in effect for (rateType, scopeId) at a
 * given instant -- the rate-snapshot policy PAY01 requires: an invoice
 * line item must capture the rate that was actually in effect at the
 * time of service, via this function's result, not whatever the rate
 * table says *now*. Throws if zero or more than one candidate rate is
 * found (an overlapping-effective-range data error must never resolve
 * silently to "whichever row sorts first").
 */
export function resolveEffectiveRate(rates, { rateType, scopeId = null, asOf }) {
  const asOfTime = new Date(asOf).getTime()
  const candidates = rates.filter(r => {
    if (r.rateType !== rateType) return false
    if ((r.scopeId ?? null) !== (scopeId ?? null)) return false
    const fromTime = new Date(r.effectiveFrom).getTime()
    const toTime = r.effectiveTo ? new Date(r.effectiveTo).getTime() : Infinity
    return asOfTime >= fromTime && asOfTime < toTime
  })
  if (candidates.length === 0) {
    throw new Error(`resolveEffectiveRate: no rate found for rateType="${rateType}" scopeId=${scopeId} asOf=${asOf}`)
  }
  if (candidates.length > 1) {
    throw new Error(`resolveEffectiveRate: ${candidates.length} overlapping rates found for rateType="${rateType}" scopeId=${scopeId} asOf=${asOf} -- this is a data integrity error in billing_rates, not a resolvable ambiguity.`)
  }
  return candidates[0]
}
