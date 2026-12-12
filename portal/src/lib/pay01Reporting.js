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

/** A simple cents formatter for report display -- $1,234.50. Kept
 * here rather than duplicated per call site, same reasoning as every
 * other small formatter in billingEngine.js/invoiceDocument.js. */
export function formatCents(cents) {
  const sign = cents < 0 ? '-' : ''
  return `${sign}$${(Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
