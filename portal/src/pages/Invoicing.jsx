// PAY01-R2 §5 — Invoicing: admin/office-manager view of the PAY01
// custom invoice lifecycle (draft/finalized/void, v178) and the
// payments ledger (v180/v185) -- separate from the legacy Billing.jsx
// page, which keeps serving the original student-created-manually
// invoice flow and the Apex Advantage Checkout/subscription world
// untouched. Only invoices with invoice_status set (created through
// create_draft_invoice()) ever appear here.
//
// Financial collection (recording an external payment) and voiding a
// draft are admin-only actions, per PAY01-R2 §2's "financial
// collection and refunds remain admin-only initially" -- an
// office-manager can see everything on this page but the action
// buttons that move money or change an invoice's lifecycle simply
// aren't rendered for them.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { config } from '../lib/config'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import { PageHeader, StatsRow, Table } from '../components/ui'
import { toOne } from '../lib/postgrestEmbed'

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'draft', label: 'Draft' },
  { value: 'finalized_unpaid', label: 'Outstanding' },
  { value: 'finalized_paid', label: 'Paid' },
  { value: 'void', label: 'Void' },
]

const EXTERNAL_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'check', label: 'Check' },
  { value: 'external_ach', label: 'ACH (handled outside Stripe)' },
  { value: 'other', label: 'Other' },
]

function money(cents) {
  return `$${((cents ?? 0) / 100).toFixed(2)}`
}

function formatInvoiceNumber(n) {
  return n == null ? null : `INV-${String(n).padStart(6, '0')}`
}

function lifecycleBadge(inv) {
  if (inv.invoice_status === 'draft') return <span className="badge">Draft</span>
  if (inv.invoice_status === 'void') return <span className="badge badge--red">Void</span>
  if (inv.status === 'paid') return <span className="badge badge--green">Paid</span>
  return <span className="badge badge--yellow">Outstanding</span>
}

function sourceLabel(inv) {
  if (inv.source_flight_dispatch_id) return `Flight Dispatch #${inv.source_flight_dispatch_id.slice(0, 8).toUpperCase()}`
  if (inv.source_ground_instruction_id) return `Ground Instruction #${inv.source_ground_instruction_id.slice(0, 8).toUpperCase()}`
  return '—'
}

// Same res.data.error / res.error.context.json() shape every
// supabase.functions.invoke() caller in this codebase handles.
function extractInvokeError(res) {
  if (res.data && res.data.error) return Promise.resolve(res.data.error)
  const fallback = (res.error && res.error.message) || 'Request failed. Please try again.'
  if (res.error && res.error.context && typeof res.error.context.json === 'function') {
    return res.error.context.json().then(body => (body && body.error) || fallback).catch(() => fallback)
  }
  return Promise.resolve(fallback)
}

export default function Invoicing() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'

  const [loading, setLoading] = useState(true)
  const [invoices, setInvoices] = useState([])
  const [payments, setPayments] = useState([])
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [detail, setDetail] = useState(null) // { invoice, lineItems, payments, ...action state }

  async function load() {
    setLoading(true)
    const [{ data: invData }, { data: payData }] = await Promise.all([
      supabase.from('invoices')
        .select('*, student:profiles!student_id(full_name), invoice_line_items(id, description, amount_cents, sort_order, kind)')
        .not('invoice_status', 'is', null)
        .order('issued_at', { ascending: false }),
      supabase.from('payments')
        .select('*, invoice:invoice_id(invoice_number, student_id, student:profiles!student_id(full_name))')
        .order('created_at', { ascending: false })
        .limit(100),
    ])
    setInvoices((invData ?? []).map(inv => ({ ...inv, student: toOne(inv.student) })))
    setPayments((payData ?? []).map(p => ({ ...p, invoice: toOne(p.invoice) && { ...toOne(p.invoice), student: toOne(toOne(p.invoice)?.student) } })))
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filteredInvoices = useMemo(() => {
    return invoices.filter(inv => {
      if (statusFilter === 'draft' && inv.invoice_status !== 'draft') return false
      if (statusFilter === 'finalized_unpaid' && !(inv.invoice_status === 'finalized' && inv.status !== 'paid')) return false
      if (statusFilter === 'finalized_paid' && !(inv.invoice_status === 'finalized' && inv.status === 'paid')) return false
      if (statusFilter === 'void' && inv.invoice_status !== 'void') return false
      if (search) {
        const haystack = `${inv.student?.full_name ?? ''} ${formatInvoiceNumber(inv.invoice_number) ?? ''}`.toLowerCase()
        if (!haystack.includes(search.toLowerCase())) return false
      }
      return true
    })
  }, [invoices, statusFilter, search])

  const outstandingCents = invoices.filter(i => i.invoice_status === 'finalized' && i.status !== 'paid').reduce((s, i) => s + i.amount_cents, 0)
  const collectedCents = invoices.filter(i => i.invoice_status === 'finalized' && i.status === 'paid').reduce((s, i) => s + i.amount_cents, 0)
  const draftCount = invoices.filter(i => i.invoice_status === 'draft').length
  const failedPayments = payments.filter(p => p.status === 'failed')
  const unreconciled = payments.filter(p => p.method === 'stripe' && p.status === 'succeeded' && p.stripe_fee_cents == null)

  async function openDetail(inv) {
    const { data: lineItems } = await supabase.from('invoice_line_items').select('*').eq('invoice_id', inv.id).order('sort_order')
    const { data: pays } = await supabase.from('payments').select('*').eq('invoice_id', inv.id).order('created_at', { ascending: false })
    setDetail({ invoice: inv, lineItems: lineItems ?? [], payments: pays ?? [], saving: false, error: '', voidReason: '', extForm: { amount: (inv.amount_cents / 100).toFixed(2), method: 'cash', reference: '', note: '' } })
  }

  async function finalizeFromDetail() {
    setDetail(f => ({ ...f, saving: true, error: '' }))
    const { data: { session } } = await supabase.auth.getSession()
    const res = await supabase.functions.invoke('finalize-invoice', {
      body: { invoice_id: detail.invoice.id },
      headers: { Authorization: `Bearer ${session?.access_token}` },
    })
    if (res.error) {
      const message = await extractInvokeError(res)
      setDetail(f => ({ ...f, saving: false, error: message }))
      return
    }
    setDetail(null)
    load()
  }

  async function voidFromDetail() {
    if (!detail.voidReason.trim()) { setDetail(f => ({ ...f, error: 'A void reason is required.' })); return }
    setDetail(f => ({ ...f, saving: true, error: '' }))
    const { error } = await supabase.rpc('void_invoice', { p_invoice_id: detail.invoice.id, p_void_reason: detail.voidReason })
    if (error) { setDetail(f => ({ ...f, saving: false, error: error.message })); return }
    setDetail(null)
    load()
  }

  async function recordExternalPayment() {
    const { extForm } = detail
    setDetail(f => ({ ...f, saving: true, error: '' }))
    const { error } = await supabase.rpc('record_external_invoice_payment', {
      p_invoice_id: detail.invoice.id,
      p_amount_cents: Math.round(parseFloat(extForm.amount) * 100),
      p_method: extForm.method,
      p_external_reference: extForm.reference,
      p_note: extForm.note || null,
    })
    if (error) { setDetail(f => ({ ...f, saving: false, error: error.message })); return }
    setDetail(null)
    load()
  }

  async function downloadPdf(invoiceId, kind = 'invoice') {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch(`${config.supabaseUrl}/functions/v1/get-invoice-pdf?invoice_id=${invoiceId}&kind=${kind}`, {
      headers: { Authorization: `Bearer ${session?.access_token}`, apikey: config.supabaseAnonKey },
    })
    if (!res.ok) {
      const body = await res.json().catch(() => null)
      alert(body?.error ?? 'Could not retrieve the PDF.')
      return
    }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank')
    setTimeout(() => URL.revokeObjectURL(url), 60000)
  }

  return (
    <Layout>
      <PageHeader
        eyebrow="Apex Operations"
        title="Invoicing"
        description="Custom Apex-owned invoice lifecycle and payment reconciliation — flight school operations."
      />

      <div className="status-badge status-badge--warning" style={{ display: 'block', padding: '10px 14px', marginBottom: 20, fontSize: 13 }}>
        PAY01 payment collection is feature-flagged (<code>PAY01_PAYMENTS_ENABLED</code>) and not yet activated in production. Every Stripe payment recorded here is expected to be in Stripe <strong>test mode</strong> until that flag and Stripe's live key are both explicitly authorized. An external (cash/check/ACH) payment is always real money a staff member personally confirmed, regardless of this flag.
      </div>

      {loading ? <p className="empty-state">Loading…</p> : (
        <>
          <StatsRow
            size="sm"
            stats={[
              { label: 'Outstanding Receivables', value: money(outstandingCents) },
              { label: 'Collected (Finalized)', value: money(collectedCents) },
              { label: 'Draft Invoices', value: draftCount },
              { label: 'Failed Payments', value: failedPayments.length },
              { label: 'Unreconciled Stripe Payments', value: unreconciled.length, sub: 'missing fee data' },
            ]}
          />

          <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', margin: '20px 0' }}>
            <input className="search-input" type="text" placeholder="Search student or invoice #…" value={search} onChange={e => setSearch(e.target.value)} />
            <select className="select-input" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
              {STATUS_FILTERS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>

          <Table>
            <thead><tr><th>Invoice #</th><th>Student</th><th>Source</th><th>Issued</th><th>Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr><td colSpan={7} className="empty-state">No invoices match.</td></tr>
              ) : filteredInvoices.map(inv => (
                <tr key={inv.id}>
                  <td>{formatInvoiceNumber(inv.invoice_number) ?? `#${inv.id.slice(0, 8).toUpperCase()}`}</td>
                  <td>{inv.student?.full_name ?? '—'}</td>
                  <td style={{ fontSize: 12, color: 'var(--muted)' }}>{sourceLabel(inv)}</td>
                  <td>{new Date(inv.issued_at).toLocaleDateString()}</td>
                  <td>{money(inv.amount_cents)}</td>
                  <td>{lifecycleBadge(inv)}</td>
                  <td><button className="btn-link" onClick={() => openDetail(inv)}>Review</button></td>
                </tr>
              ))}
            </tbody>
          </Table>

          <h3 style={{ marginTop: 28 }}>Recent Payments</h3>
          {payments.length === 0 ? <p className="empty-state">No payments recorded yet.</p> : (
            <Table>
              <thead><tr><th>Invoice #</th><th>Student</th><th>Method</th><th>Amount</th><th>Fee</th><th>Status</th><th>Reconciliation</th></tr></thead>
              <tbody>
                {payments.map(p => (
                  <tr key={p.id}>
                    <td>{p.invoice ? formatInvoiceNumber(p.invoice.invoice_number) ?? '—' : '—'}</td>
                    <td>{p.invoice?.student?.full_name ?? '—'}</td>
                    <td style={{ textTransform: 'capitalize' }}>{p.method}{p.method !== 'stripe' ? ` (${p.external_reference})` : ''}</td>
                    <td>{money(p.amount_cents)}</td>
                    <td>{p.stripe_fee_cents != null ? money(p.stripe_fee_cents) : '—'}</td>
                    <td><span className={p.status === 'succeeded' ? 'badge badge--green' : p.status === 'failed' ? 'badge badge--red' : 'badge'}>{p.status}</span></td>
                    <td>{p.method === 'stripe' && p.status === 'succeeded' && p.stripe_fee_cents == null ? <span className="badge badge--yellow">Needs fee reconciliation</span> : p.status === 'failed' ? <span className="badge badge--red">{p.failure_reason ?? 'Failed'}</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </>
      )}

      {detail && (
        <Modal title={`Invoice ${formatInvoiceNumber(detail.invoice.invoice_number) ?? `#${detail.invoice.id.slice(0, 8).toUpperCase()}`}`} onClose={() => setDetail(null)} wide>
          {detail.error && <div className="form-error">{detail.error}</div>}
          <p className="activity-row__sub" style={{ marginBottom: 12 }}>
            {detail.invoice.student?.full_name ?? '—'} · {sourceLabel(detail.invoice)} · {lifecycleBadge(detail.invoice)}
          </p>
          <div className="agenda-list">
            {detail.lineItems.map(li => (
              <div key={li.id} className={`agenda-row${li.kind === 'tax' ? '' : ''}`} style={{ borderLeftColor: 'var(--gold)' }}>
                <span>{li.description}</span>
                <span style={{ fontWeight: 700, color: li.amount_cents < 0 ? 'var(--tone-success, #4ade80)' : undefined }}>{money(li.amount_cents)}</span>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12, fontSize: 16, fontWeight: 700 }}>
            Total: {money(detail.invoice.amount_cents)}
          </div>

          {detail.payments.length > 0 && (
            <>
              <h4 style={{ marginTop: 20, marginBottom: 8 }}>Payment History</h4>
              <Table>
                <thead><tr><th>Date</th><th>Method</th><th>Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {detail.payments.map(p => (
                    <tr key={p.id}>
                      <td>{p.paid_at ? new Date(p.paid_at).toLocaleString() : new Date(p.created_at).toLocaleString()}</td>
                      <td style={{ textTransform: 'capitalize' }}>{p.method}{p.external_reference ? ` (${p.external_reference})` : ''}</td>
                      <td>{money(p.amount_cents)}</td>
                      <td><span className={p.status === 'succeeded' ? 'badge badge--green' : 'badge badge--red'}>{p.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            </>
          )}

          {isAdmin && detail.invoice.invoice_status === 'finalized' && detail.invoice.status !== 'paid' && (
            <div style={{ marginTop: 20, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <h4 style={{ marginBottom: 8 }}>Record External Payment</h4>
              <div className="form-row">
                <div className="form-group">
                  <label>Amount ($)</label>
                  <input type="number" step="0.01" value={detail.extForm.amount} onChange={e => setDetail(f => ({ ...f, extForm: { ...f.extForm, amount: e.target.value } }))} />
                </div>
                <div className="form-group">
                  <label>Method</label>
                  <select value={detail.extForm.method} onChange={e => setDetail(f => ({ ...f, extForm: { ...f.extForm, method: e.target.value } }))}>
                    {EXTERNAL_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Reference (check #, receipt #)</label>
                  <input type="text" value={detail.extForm.reference} onChange={e => setDetail(f => ({ ...f, extForm: { ...f.extForm, reference: e.target.value } }))} />
                </div>
              </div>
              <div className="form-group">
                <label>Note (optional)</label>
                <input type="text" value={detail.extForm.note} onChange={e => setDetail(f => ({ ...f, extForm: { ...f.extForm, note: e.target.value } }))} />
              </div>
              <button type="button" className="btn-primary-sm" disabled={detail.saving || !detail.extForm.reference.trim()} onClick={recordExternalPayment}>
                {detail.saving ? 'Recording…' : 'Record Payment'}
              </button>
            </div>
          )}

          {isAdmin && detail.invoice.invoice_status === 'draft' && (
            <div style={{ marginTop: 20, borderTop: '1px solid var(--border)', paddingTop: 16 }}>
              <label>Void Reason (only needed to void instead of finalize)</label>
              <input type="text" value={detail.voidReason} onChange={e => setDetail(f => ({ ...f, voidReason: e.target.value }))} style={{ marginBottom: 8 }} />
            </div>
          )}

          <div className="modal-form__actions">
            {isAdmin && detail.invoice.invoice_status === 'draft' && (
              <button type="button" className="btn-danger" disabled={detail.saving} onClick={voidFromDetail}>Void Invoice</button>
            )}
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
              <button type="button" className="btn-secondary" onClick={() => setDetail(null)}>Close</button>
              {detail.invoice.invoice_status === 'finalized' && (
                <button type="button" className="btn-secondary" onClick={() => downloadPdf(detail.invoice.id, 'invoice')}>Download PDF</button>
              )}
              {isAdmin && detail.invoice.invoice_status === 'draft' && (
                <button type="button" className="btn-primary-sm" disabled={detail.saving} onClick={finalizeFromDetail}>
                  {detail.saving ? 'Finalizing…' : 'Finalize & Generate PDF'}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </Layout>
  )
}
