# PAY01-R4 — FIN02 v0.6 Reconciliation Requirements

Status: **Preparation only. FIN02 v0.6 has not been supplied to this session or
reviewed.** This document does not reconcile PAY01 against FIN02 — it cannot, without the
workbook — it lists exactly what PAY01 currently computes and exactly what would need to
come from FIN02 before a real reconciliation could be done. No maintenance-reserve rate,
tax assumption, or labor-cost methodology is assumed or inferred here on FIN02's behalf.

This repository contains no copy of FIN02 at any version. Searched the full working tree
and every remote branch's git history for "FIN02"/"FIN01" during PAY01-R2 (#10's
deliverables doc) and again now — still nothing. It is confirmed, per this directive, to
exist outside the repository.

## 1. What PAY01 currently computes (`portal/src/lib/pay01Reporting.js`, rendered by
## `FinancialDashboard.jsx`)

| PAY01's term | What it actually sums | Basis |
|---|---|---|
| Earned revenue | Every invoice not voided (draft + finalized) | Accrual |
| Billed revenue | Only `invoice_status = 'finalized'` invoices | Accrual, post-commitment |
| Collected cash | `payments.status = 'succeeded'`, net of Stripe fees | Cash |
| Accounts receivable | Finalized, unpaid invoices (a balance, not a period total) | Accrual |
| Tax liability | Sum of `invoice_line_items.kind = 'tax'` on finalized invoices | — |
| Lease expense | Returned dispatches' hours on each aircraft's own `lessor_billing_basis` meter × `lease_rate_cents` | — |
| Instructor compensation (accrued/paid) | `instructor_compensation_entries`, split by status | Cash-adjacent (accrued vs. actually paid) |
| Founder hours | `instructor_compensation_entries` where `is_zero_compensation`, summed separately from paid hours | — |
| Normalized labor cost | Actual instructor-compensation cost **plus** an imputed market-rate value for founder hours, at the average rate actually paid to non-founder instructors in the same period | PAY01's own construction — see §2 |
| Contribution margin | Billed revenue − normalized labor cost − lease expense | PAY01's own construction — see §2 |
| Stripe fees | `payments.stripe_fee_cents`, summed | Cash |

Every one of these is defined, with its full reasoning, in doc comments directly above
the function in `pay01Reporting.js` — that file is the actual source of truth for what
each number means today, not this document's table above, which is a summary of it.

## 2. Where PAY01 built its own definition because no FIN02 text was available

Two of the above (normalized labor cost, contribution margin) are **PAY01-R2's own
construction**, built from the PAY01-R2 directive's own wording ("align financial
terminology with FIN02... clearly distinguish earned revenue, billed revenue, collected
cash and reserved funds") when no FIN02 document could be located to align against. They
are explicitly documented, in the dashboard itself, as PAY01's own definitions, not as
something already verified to match FIN02. If FIN02 defines either term differently, the
dashboard's numbers will need to change to match FIN02's methodology, not the other way
around — PAY01's version was a placeholder for an absent document, not a proposal to
supersede it.

**Inspection reserves** and **reserved funds** are rendered as explicit "Not yet
configured" placeholders, not as $0 or any other number. No per-hour maintenance-reserve
rate, no escrow/deposit table, and no accrual methodology for either exists anywhere in
PAY01's schema. This is deliberate: per this directive's explicit instruction, nothing
here fabricates a maintenance-reserve assumption to fill that gap.

## 3. What FIN02 v0.6 needs to supply before reconciliation is possible

For each line below, PAY01 either has no equivalent at all, or has built one whose
correctness against FIN02 is currently unverified:

1. **Earned/billed/collected/reserved-funds definitions.** Does FIN02 define these four
   terms the same way §1 describes, or differently (e.g., does FIN02's "billed revenue"
   include draft invoices, the way PAY01's "earned revenue" currently does)? This is the
   literal thing the PAY01-R2 directive asked PAY01 to align to — unverifiable without
   FIN02's own text.
2. **Inspection/maintenance reserve methodology.** Is it a flat per-flight-hour accrual
   rate, per-aircraft-type, per-aircraft-specific (varying by engine/prop TBO, inspection
   interval), or something else? Is it accrued on the customer-billing meter or the
   lessor-billing meter (PAY01 already distinguishes these two meters per aircraft, v176
   — whichever basis FIN02 uses, that distinction is already represented in the data
   model and ready to receive a real rate)? What table does FIN02 currently keep this
   data in, if any, that PAY01 would need to either read from or be updated to mirror?
3. **Fuel reimbursement.** Does FIN02 treat fuel as a pass-through (zero net effect),
   a cost center, or folded into the rental rate? PAY01's `contribution_margin_cents`
   currently excludes it entirely, by name, in its own doc comment — this needs FIN02's
   answer before that exclusion can be closed.
4. **Labor-cost normalization for founder/unpaid hours.** Does FIN02 impute a market rate
   for unpaid founder instruction the way PAY01's `normalized_labor_cost_cents` does (at
   the average rate paid to non-founder instructors in the same period), or does FIN02
   use a different reference rate (e.g., a fixed CFI market rate rather than this
   school's own actual paid average), or not normalize founder hours into a cost figure
   at all?
5. **Tax liability basis.** FIN02's own tax methodology/rate assumptions, if any, should
   be compared against TAX01's classification/jurisdiction model (v184) — not to activate
   any rate (that stays a separate, explicit owner decision, PAY01-R2 #11), but to confirm
   the two systems would classify the same line items the same way if/when real guidance
   ever does activate a rate.
6. **Lease expense basis.** Confirm FIN02's lease-cost figure (if it tracks one) is
   computed the same way PAY01's is (hours on the lessor-billing meter × the aircraft's
   own `lease_rate_cents`), not, e.g., a flat monthly lease payment independent of
   utilization.
7. **Reconciliation cadence and format.** Is FIN02 a point-in-time workbook snapshot, or
   does it expect a recurring feed/export from PAY01? If the latter, what shape (a CSV
   export of `pay01Reporting.js`'s own aggregate functions would be the natural starting
   point, since those are already the single source of truth for every number above).

## 4. What this document is not

This is a request for the inputs needed to do a real reconciliation, not a reconciliation
itself, and not a claim that PAY01's current terminology already matches FIN02's. Nothing
in `FinancialDashboard.jsx` or `pay01Reporting.js` should be read as FIN02-verified until
someone with access to the actual FIN02 v0.6 workbook confirms §3's answers against it.
