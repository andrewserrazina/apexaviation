// PAY01-R2 §8 -- Financial Dashboard: renders pay01Reporting.js's
// aggregations over PAY01's own tables for a selected period.
//
// PAY01-R2 explicitly calls for keeping "earned revenue, billed
// revenue, collected cash and reserved funds" visibly distinct rather
// than folded into one "revenue" number -- see the first stat row.
// No FIN02 terminology document exists anywhere in this repository
// (searched the full working tree and every remote branch's git
// history) -- the definitions used here are this dashboard's own,
// built from the directive's own explicit wording, and are called
// out as such below rather than presented as an external standard.
import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import Layout from '../components/Layout'
import { PageHeader, StatsRow, Table, LoadingState } from '../components/ui'
import {
  summarizeRevenue, summarizeOutstandingInvoices, summarizeEarnedRevenue,
  summarizeBilledRevenue, summarizeTaxLiability, summarizeLeaseExpense,
  summarizeFounderHours, summarizeInstructorCompensation, summarizeInstructorUtilization,
  normalizedLaborCostCents, contributionMarginCents, formatCents,
} from '../lib/pay01Reporting'

function firstOfMonth() {
  const d = new Date()
  d.setDate(1)
  return d.toISOString().slice(0, 10)
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

export default function FinancialDashboard() {
  const [loading, setLoading] = useState(true)
  const [periodStart, setPeriodStart] = useState(firstOfMonth())
  const [periodEnd, setPeriodEnd] = useState(today())
  const [invoices, setInvoices] = useState([])
  const [payments, setPayments] = useState([])
  const [compEntries, setCompEntries] = useState([])
  const [dispatches, setDispatches] = useState([])
  const [aircraft, setAircraft] = useState([])
  const [instructors, setInstructors] = useState([])

  useEffect(() => { load() }, [periodStart, periodEnd])

  async function load() {
    setLoading(true)
    const periodEndTs = `${periodEnd}T23:59:59`
    const [invRes, payRes, compRes, dispRes, acRes, instRes] = await Promise.all([
      supabase.from('invoices')
        .select('*, invoice_line_items(id, amount_cents, kind)')
        .gte('issued_at', periodStart).lte('issued_at', periodEndTs),
      supabase.from('payments').select('*').gte('created_at', periodStart).lte('created_at', periodEndTs),
      supabase.from('instructor_compensation_entries').select('*')
        .gte('created_at', periodStart).lte('created_at', periodEndTs),
      supabase.from('flight_dispatches').select('aircraft_id, starting_hobbs, ending_hobbs, starting_tach, ending_tach')
        .not('ending_hobbs', 'is', null).gte('returned_at', periodStart).lte('returned_at', periodEndTs),
      supabase.from('aircraft').select('id, lease_rate_cents, lessor_billing_basis'),
      supabase.from('profiles').select('id, full_name').eq('role', 'instructor'),
    ])
    setInvoices(invRes.data ?? [])
    setPayments(payRes.data ?? [])
    setCompEntries(compRes.data ?? [])
    setDispatches(dispRes.data ?? [])
    setAircraft(acRes.data ?? [])
    setInstructors(instRes.data ?? [])
    setLoading(false)
  }

  if (loading) return <Layout><LoadingState /></Layout>

  // Map raw snake_case rows to the camelCase shape pay01Reporting.js's
  // functions expect -- this module is deliberately framework/DB-free,
  // so this mapping is this page's own job, not duplicated inside it.
  const invoicesCamel = invoices.map(i => ({ amountCents: i.amount_cents, invoiceStatus: i.invoice_status, status: i.status }))
  const lineItemsCamel = invoices.flatMap(i => (i.invoice_status === 'finalized' ? i.invoice_line_items : [])
    .map(li => ({ kind: li.kind, amountCents: li.amount_cents })))
  const paymentsCamel = payments.map(p => ({ amountCents: p.amount_cents, stripeFeeCents: p.stripe_fee_cents, netCents: p.net_cents, status: p.status }))
  const compCamel = compEntries.map(e => ({
    instructorId: e.instructor_id, amountCents: e.amount_cents, billableTenths: e.billable_tenths,
    status: e.status, isZeroCompensation: e.is_zero_compensation,
  }))
  const dispatchesCamel = dispatches.map(d => ({
    aircraftId: d.aircraft_id, startingHobbs: d.starting_hobbs, endingHobbs: d.ending_hobbs,
    startingTach: d.starting_tach, endingTach: d.ending_tach,
  }))
  const aircraftById = new Map(aircraft.map(a => [a.id, { leaseRateCentsPerHour: a.lease_rate_cents, lessorBillingBasis: a.lessor_billing_basis }]))
  const instructorName = (id) => instructors.find(i => i.id === id)?.full_name ?? id

  const earned = summarizeEarnedRevenue(invoicesCamel)
  const billed = summarizeBilledRevenue(invoicesCamel)
  const collected = summarizeRevenue(paymentsCamel)
  const outstanding = summarizeOutstandingInvoices(invoicesCamel)
  const taxLiability = summarizeTaxLiability(lineItemsCamel)
  const leaseExpenseCents = summarizeLeaseExpense(dispatchesCamel, aircraftById)
  const founderHours = summarizeFounderHours(compCamel)
  const laborCostCents = normalizedLaborCostCents(compCamel)
  const marginCents = contributionMarginCents(billed.amountCents, laborCostCents, leaseExpenseCents)
  const compByInstructor = summarizeInstructorCompensation(compCamel)
  const utilByInstructor = summarizeInstructorUtilization(compCamel)

  return (
    <Layout>
      <PageHeader
        eyebrow="PAY01"
        title="Financial Dashboard"
        description="Earned, billed, collected and outstanding are kept separate on purpose -- they answer different questions and are never added together."
        actions={
          <div className="form-row" style={{ gap: '0.5rem' }}>
            <input type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)} />
            <span>to</span>
            <input type="date" value={periodEnd} onChange={e => setPeriodEnd(e.target.value)} />
          </div>
        }
      />

      <h2>Revenue (accrual vs. cash)</h2>
      <StatsRow stats={[
        { label: 'Earned Revenue', value: formatCents(earned.amountCents), sub: `${earned.count} invoice${earned.count === 1 ? '' : 's'} (draft + finalized)` },
        { label: 'Billed Revenue', value: formatCents(billed.amountCents), sub: `${billed.count} finalized` },
        { label: 'Collected Cash (net)', value: formatCents(collected.netCents), sub: `${collected.succeededCount} succeeded, ${collected.failedCount} failed` },
        { label: 'Reserved Funds', value: 'Not yet configured', sub: 'No escrow/deposit table exists in this schema' },
      ]} />

      <h2>Liabilities &amp; Receivables</h2>
      <StatsRow stats={[
        { label: 'Tax Liability', value: formatCents(taxLiability.amountCents), sub: `${taxLiability.count} tax line item${taxLiability.count === 1 ? '' : 's'} -- owed to the taxing authority, never Apex revenue` },
        { label: 'Accounts Receivable', value: formatCents(outstanding.amountCents), sub: `${outstanding.count} finalized, unpaid invoice${outstanding.count === 1 ? '' : 's'} (balance, not a period total)` },
        { label: 'Stripe Fees', value: formatCents(collected.feeCents), sub: 'Deducted from gross to reach net collected cash' },
      ]} />

      <h2>Labor &amp; Utilization</h2>
      <StatsRow stats={[
        { label: 'Founder Hours (unpaid)', value: founderHours.toFixed(1), sub: 'Billable hours flown/taught at $0 compensation' },
        { label: 'Normalized Labor Cost', value: laborCostCents == null ? '—' : formatCents(laborCostCents), sub: laborCostCents == null ? 'No paid-instructor rate this period to impute founder hours at' : 'Actual comp cost + imputed market-rate value of founder hours' },
        { label: 'Lease Expense', value: formatCents(leaseExpenseCents), sub: "Owed to aircraft lessors, on each aircraft's own lessor-billing meter" },
      ]} />

      <h2>Contribution Margin</h2>
      <StatsRow stats={[
        { label: 'Contribution Margin', value: marginCents == null ? '—' : formatCents(marginCents), sub: 'Billed revenue minus normalized labor cost and lease expense' },
        { label: 'Inspection Reserves', value: 'Not yet configured', sub: 'No per-hour maintenance-reserve rate exists in this schema' },
      ]} />
      <p className="form-hint" style={{ marginTop: '-0.5rem' }}>
        Contribution margin deliberately excludes fuel reimbursement and inspection/maintenance-reserve
        accrual -- neither has a configured per-hour rate anywhere in PAY01's data model yet, so this
        figure must not be read as a full operating-margin number.
      </p>

      <h2>Instructor Compensation &amp; Utilization</h2>
      <Table>
        <thead>
          <tr>
            <th>Instructor</th>
            <th>Hours (utilization)</th>
            <th>Accrued</th>
            <th>Paid</th>
          </tr>
        </thead>
        <tbody>
          {utilByInstructor.map(u => {
            const comp = compByInstructor.find(c => c.instructorId === u.instructorId)
            return (
              <tr key={u.instructorId}>
                <td>{instructorName(u.instructorId)}</td>
                <td>{u.hours.toFixed(1)}</td>
                <td>{formatCents(comp?.accruedCents ?? 0)}</td>
                <td>{formatCents(comp?.paidCents ?? 0)}</td>
              </tr>
            )
          })}
          {utilByInstructor.length === 0 && (
            <tr><td colSpan={4}>No instructor activity in this period.</td></tr>
          )}
        </tbody>
      </Table>
    </Layout>
  )
}
