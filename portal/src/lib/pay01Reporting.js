// PAY01-G — reporting aggregations over PAY01's own tables.
//
// Pure, framework-free, no Supabase client: every function here takes
// already-fetched rows (the exact shape their source table has) and
// returns a summary. The caller is responsible for the query (date
// range, which instructor, which student) -- this module only
// aggregates what it's given, the same "pure function computes, the
// caller fetches" split the rest of PAY01 already follows.
//
// Money in, money out: every *_cents field here is summed from
// already-integer-cents source values (payments.amount_cents etc.) --
// this module introduces no new rounding of its own.

/** Revenue actually collected, from the payments ledger (v180) --
 * `payments` here is a list of rows: { amountCents, stripeFeeCents,
 * netCents, status, paidAt }. Only 'succeeded' rows count toward
 * revenue; 'failed' rows are reported separately so a failed-attempt
 * count is visible without inflating revenue. */
export function summarizeRevenue(payments) {
  const succeeded = payments.filter((p) => p.status === 'succeeded')
  const failed = payments.filter((p) => p.status === 'failed')
  return {
    succeededCount: succeeded.length,
    failedCount: failed.length,
    grossCents: succeeded.reduce((sum, p) => sum + p.amountCents, 0),
    feeCents: succeeded.reduce((sum, p) => sum + (p.stripeFeeCents ?? 0), 0),
    netCents: succeeded.reduce((sum, p) => sum + (p.netCents ?? p.amountCents), 0),
  }
}

/** Money billed but not yet collected -- `invoices` here is a list of
 * { amountCents, invoiceStatus, status }. Only a FINALIZED, unpaid
 * invoice is actually collectible right now; a draft is excluded
 * (nothing to collect on an unreviewed invoice) and a void invoice is
 * excluded (it was withdrawn). This mirrors the RLS policy (v178) that
 * already hides draft/void invoices from the student themselves. */
export function summarizeOutstandingInvoices(invoices) {
  const outstanding = invoices.filter((i) => i.invoiceStatus === 'finalized' && i.status !== 'paid')
  return {
    count: outstanding.length,
    amountCents: outstanding.reduce((sum, i) => sum + i.amountCents, 0),
  }
}

/** Instructor compensation accrued vs. actually paid out --
 * `entries` is a list of instructor_compensation_entries rows:
 * { instructorId, amountCents, billableTenths, status, isZeroCompensation }.
 * Per-instructor so a payroll run can see exactly who is owed what,
 * not just a single combined total. */
export function summarizeInstructorCompensation(entries) {
  const byInstructor = new Map()
  for (const entry of entries) {
    if (!byInstructor.has(entry.instructorId)) {
      byInstructor.set(entry.instructorId, {
        instructorId: entry.instructorId,
        accruedCents: 0,
        paidCents: 0,
        accruedTenths: 0,
        paidTenths: 0,
      })
    }
    const row = byInstructor.get(entry.instructorId)
    if (entry.status === 'paid') {
      row.paidCents += entry.amountCents
      row.paidTenths += entry.billableTenths
    } else {
      row.accruedCents += entry.amountCents
      row.accruedTenths += entry.billableTenths
    }
  }
  return Array.from(byInstructor.values())
}

/** Total instructional hours actually given per instructor, regardless
 * of compensation status or amount -- a founder's $0.00 entries still
 * count their hours here (billableTenths is never discarded, per
 * calculateInstructorCompensation()'s own guarantee), so this is a
 * true utilization figure, not a compensation figure that happens to
 * undercount unpaid instructors. */
export function summarizeInstructorUtilization(entries) {
  const byInstructor = new Map()
  for (const entry of entries) {
    byInstructor.set(entry.instructorId, (byInstructor.get(entry.instructorId) ?? 0) + entry.billableTenths)
  }
  return Array.from(byInstructor.entries()).map(([instructorId, tenths]) => ({ instructorId, hours: tenths / 10 }))
}

// ── PAY01-R2 §8 additions ────────────────────────────────────────
//
// PAY01-R2 explicitly asks the financial dashboard to "clearly
// distinguish earned revenue, billed revenue, collected cash and
// reserved funds." summarizeRevenue() above is the cash-basis figure
// (collected cash); the two functions below are the accrual-basis
// ones, deliberately kept separate rather than folded into one
// "revenue" number:
//   - earned revenue: the value of work done in the period, whether
//     or not it has been formally finalized into a billable invoice
//     yet (a draft invoice is "earned" -- the work happened and was
//     computed -- but not yet "billed").
//   - billed revenue: the subset that actually crossed into
//     'finalized' -- the number that matches what was actually sent
//     to a customer.
// A dispatch/ground session still sitting in billing_outbox with
// status 'pending' (no invoice drafted yet at all) is NOT counted in
// either figure -- there is no persisted, computed amount for it yet,
// and recomputing one here would duplicate invoiceDrafting.js's job.
// The dashboard surfaces that gap separately as a pending-review count,
// not by guessing at an amount.

/** Earned revenue: every invoice that exists for the period and was
 * not voided, draft or finalized alike. `invoices` is a list of
 * { amountCents, invoiceStatus }. */
export function summarizeEarnedRevenue(invoices) {
  const earned = invoices.filter((i) => i.invoiceStatus === 'draft' || i.invoiceStatus === 'finalized')
  return {
    count: earned.length,
    amountCents: earned.reduce((sum, i) => sum + i.amountCents, 0),
  }
}

/** Billed revenue: only the invoices that actually reached
 * 'finalized' in the period -- what was really sent to a customer. */
export function summarizeBilledRevenue(invoices) {
  const billed = invoices.filter((i) => i.invoiceStatus === 'finalized')
  return {
    count: billed.length,
    amountCents: billed.reduce((sum, i) => sum + i.amountCents, 0),
  }
}

/** Tax liability for the period -- amounts collected on behalf of a
 * taxing authority, never school revenue. `lineItems` is every
 * invoice_line_item of a finalized invoice in the period; only
 * kind === 'tax' rows count. PAY01-R2 §11: this number is for
 * liability tracking only -- it is never itself evidence that a tax
 * classification is approved for production activation. */
export function summarizeTaxLiability(lineItems) {
  const taxLines = lineItems.filter((li) => li.kind === 'tax')
  return {
    count: taxLines.length,
    amountCents: taxLines.reduce((sum, li) => sum + li.amountCents, 0),
  }
}

/** Lease expense: what Apex owes an aircraft's lessor for the period,
 * computed on each aircraft's own lessorBillingBasis meter (v176) --
 * independently configurable from what the customer is billed on, so
 * this is never assumed equal to customer-facing aircraft-rental
 * revenue. `dispatches` is every returned flight_dispatches row in
 * the period (camelCase: aircraftId, startingHobbs, endingHobbs,
 * startingTach, endingTach); `aircraftById` maps aircraftId to
 * { leaseRateCentsPerHour, lessorBillingBasis }. An aircraft with no
 * lease rate configured (school-owned, not leased) contributes 0, not
 * an error. */
export function summarizeLeaseExpense(dispatches, aircraftById) {
  let amountCents = 0
  for (const d of dispatches) {
    const ac = aircraftById.get(d.aircraftId)
    if (!ac || !ac.leaseRateCentsPerHour) continue
    const basis = ac.lessorBillingBasis === 'hobbs' ? 'hobbs' : 'tach'
    const start = basis === 'hobbs' ? d.startingHobbs : d.startingTach
    const end = basis === 'hobbs' ? d.endingHobbs : d.endingTach
    if (start == null || end == null) continue
    const deltaTenths = Math.round((end - start) * 10)
    if (deltaTenths <= 0) continue
    amountCents += Math.round((deltaTenths * ac.leaseRateCentsPerHour) / 10)
  }
  return amountCents
}

/** Founder (zero-compensation) hours for the period, separate from
 * total instructor utilization (summarizeInstructorUtilization) --
 * PAY01-R2 §8 lists "founder hours" as its own figure specifically
 * because it is unpaid labor that still delivered billable revenue,
 * the exact thing normalizedLaborCostCents below exists to surface. */
export function summarizeFounderHours(entries) {
  const founderTenths = entries.filter((e) => e.isZeroCompensation).reduce((sum, e) => sum + e.billableTenths, 0)
  return founderTenths / 10
}

/** Normalized labor cost: actual instructor-compensation cost (every
 * entry, accrued or paid -- both are a real cost the school has
 * already incurred, whether or not a check has been cut yet) PLUS an
 * imputed market-rate value for founder (zero-compensation) hours, at
 * the average rate actually paid to non-founder instructors in the
 * same period. This is deliberately not "actual cash cost" (that is
 * summarizeInstructorCompensation()'s own totals) -- it exists so
 * leadership can see the true cost of operating the school if founder
 * hours had to be replaced with paid instruction, the standard
 * owner-operator cost-accounting adjustment. Returns null, not 0,
 * when there are founder hours to impute but no paid-instructor rate
 * in the same period to impute them at -- nothing honest to show,
 * rather than silently treating founder hours as free. */
export function normalizedLaborCostCents(entries) {
  const actualCostCents = entries.reduce((sum, e) => sum + e.amountCents, 0)
  const founderTenths = entries.filter((e) => e.isZeroCompensation).reduce((sum, e) => sum + e.billableTenths, 0)
  if (founderTenths === 0) return actualCostCents
  const paidEntries = entries.filter((e) => !e.isZeroCompensation && e.billableTenths > 0)
  const paidTenths = paidEntries.reduce((sum, e) => sum + e.billableTenths, 0)
  if (paidTenths === 0) return null
  const paidCents = paidEntries.reduce((sum, e) => sum + e.amountCents, 0)
  const averageRateCentsPerTenth = paidCents / paidTenths
  const imputedFounderCostCents = Math.round(averageRateCentsPerTenth * founderTenths)
  return actualCostCents + imputedFounderCostCents
}

/** Contribution margin: billed revenue minus normalized labor cost
 * and lease expense -- the two variable costs PAY01's own tables can
 * compute today. Deliberately excludes fuel reimbursement and
 * maintenance-reserve accrual ("inspection reserves" below), neither
 * of which has a configured per-hour rate anywhere in this schema yet
 * -- returns null when normalizedLaborCost itself is null (nothing
 * honest to show), and the caller must disclose the fuel/reserve
 * exclusion rather than let this figure imply it already accounts for
 * them. */
export function contributionMarginCents(billedRevenueCents, laborCostCents, leaseExpenseCents) {
  if (laborCostCents == null) return null
  return billedRevenueCents - laborCostCents - leaseExpenseCents
}

/** A simple cents formatter for report display -- $1,234.50. Kept
 * here rather than duplicated per call site, same reasoning as every
 * other small formatter in billingEngine.js/invoiceDocument.js. */
export function formatCents(cents) {
  const sign = cents < 0 ? '-' : ''
  return `${sign}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
