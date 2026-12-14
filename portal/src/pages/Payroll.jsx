import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import { PageHeader, StatsRow, Button, Table } from '../components/ui'

// PAY01-R2 §7 -- the rate types set_billing_rate() (v184) accepts for an
// instructor scope. aircraft_rental is scoped by aircraft, not shown here.
const PAY01_RATE_TYPES = [
  { value: 'flight_instruction', label: 'Flight Instruction (billed to student)' },
  { value: 'ground_instruction', label: 'Ground Instruction (billed to student)' },
  { value: 'instructor_compensation', label: 'Instructor Compensation (paid to instructor)' },
]

function money(cents) {
  return `$${((cents ?? 0) / 100).toFixed(2)}`
}

const PERIOD_PRESETS = [
  { label: 'This Month', range: () => [firstOfMonth(), today()] },
  { label: 'Last Month', range: () => { const d = new Date(); d.setDate(1); d.setDate(0); const end = d.toISOString().slice(0, 10); d.setDate(1); return [d.toISOString().slice(0, 10), end] } },
  { label: 'Last 2 Weeks', range: () => { const d = new Date(); d.setDate(d.getDate() - 14); return [d.toISOString().slice(0, 10), today()] } },
]

function toCSV(headers, rows) {
  return [headers, ...rows].map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n')
}

function downloadCSV(filename, csv) {
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

function firstOfMonth() {
  const d = new Date()
  d.setDate(1)
  return d.toISOString().slice(0, 10)
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

export default function Payroll() {
  const [instructors, setInstructors] = useState([])
  const [logbook, setLogbook] = useState([])
  const [scheduledClasses, setScheduledClasses] = useState([])
  const [legacySessions, setLegacySessions] = useState([])
  const [adjustments, setAdjustments] = useState([])
  const [loading, setLoading] = useState(true)
  const [periodStart, setPeriodStart] = useState(firstOfMonth())
  const [periodEnd, setPeriodEnd] = useState(today())

  const [rateModal, setRateModal] = useState(null) // { instructor }
  const [rateForm, setRateForm] = useState({ hourly_rate: '', ground_school_rate: '' })
  const [rateSaving, setRateSaving] = useState(false)

  const [adjModal, setAdjModal] = useState(null) // { instructor }
  const [adjForm, setAdjForm] = useState({ description: '', amount: '' })
  const [adjSaving, setAdjSaving] = useState(false)

  const [classesModal, setClassesModal] = useState(null) // { instructor }

  // PAY01-R2 §7 -- a separate ledger from everything above. These
  // entries come from record_instructor_compensation() (v181), which
  // persists what calculateInstructorCompensation() (billingEngine.js)
  // computed for an actual flight_dispatches/ground_instruction_
  // sessions row -- never derived from logbook_entries/scheduled_ground_
  // classes the way the legacy table above is. Kept in its own section
  // throughout this page specifically so the two are never summed
  // together into one "Total Pay" figure.
  const [payComp, setPayComp] = useState([])
  const [billingRates, setBillingRates] = useState([])
  const [payoutModal, setPayoutModal] = useState(null) // { instructor, entries, reference, saving, error }
  const [pay01RateModal, setPay01RateModal] = useState(null) // { instructor, flight_instruction, ground_instruction, instructor_compensation, saving, error }

  useEffect(() => { load() }, [periodStart, periodEnd])

  async function load() {
    setLoading(true)
    const [
      { data: instructorData },
      { data: logbookData },
      { data: classData },
      { data: sessionData },
      { data: adjData },
      { data: payCompData },
      { data: rateData },
    ] = await Promise.all([
      supabase.from('profiles').select('id, full_name, email, hourly_rate, ground_school_rate').eq('role', 'instructor').order('full_name'),
      supabase.from('logbook_entries').select('instructor_id, duration_hours, date').gte('date', periodStart).lte('date', periodEnd),
      supabase.from('scheduled_ground_classes').select('instructor_id, title, class_date, start_time, end_time, status, actual_start_time, actual_end_time').gte('class_date', periodStart).lte('class_date', periodEnd),
      supabase.from('ground_sessions').select('instructor_id, scheduled_at, duration_minutes'),
      supabase.from('payroll_adjustments').select('*, instructor:instructor_id(full_name)').gte('created_at', periodStart).lte('created_at', `${periodEnd}T23:59:59`),
      supabase.from('instructor_compensation_entries').select('*').gte('created_at', periodStart).lte('created_at', `${periodEnd}T23:59:59`).order('created_at', { ascending: false }),
      supabase.from('billing_rates').select('*').in('rate_type', ['flight_instruction', 'ground_instruction', 'instructor_compensation']).is('effective_to', null),
    ])
    setInstructors(instructorData ?? [])
    setLogbook(logbookData ?? [])
    setScheduledClasses((classData ?? []).filter(c => c.status !== 'canceled'))
    setLegacySessions((sessionData ?? []).filter(s => {
      const d = s.scheduled_at?.slice(0, 10)
      return d && d >= periodStart && d <= periodEnd
    }))
    setAdjustments(adjData ?? [])
    setPayComp(payCompData ?? [])
    setBillingRates(rateData ?? [])
    setLoading(false)
  }

  function flightHoursFor(instructorId) {
    return logbook.filter(l => l.instructor_id === instructorId).reduce((s, l) => s + (l.duration_hours ?? 0), 0)
  }

  // Only counts a scheduled_ground_classes row toward pay once it's
  // actually been clocked complete (actual_end_time set via "Finish
  // Class") -- a class merely being scheduled/published no longer means
  // it was taught. Legacy ground_sessions predates that tracking, so it
  // still counts on scheduling alone (see supabase-portal-schema-v60.sql).
  function completedClassesFor(instructorId) {
    return scheduledClasses.filter(c => c.instructor_id === instructorId && c.actual_end_time)
  }

  function classesFor(instructorId) {
    const scheduled = completedClassesFor(instructorId).length
    const legacy = legacySessions.filter(s => s.instructor_id === instructorId).length
    return scheduled + legacy
  }

  function classDurationVarianceMinutes(row) {
    if (!row.actual_start_time || !row.actual_end_time || !row.class_date || !row.start_time || !row.end_time) return null
    const scheduledMinutes = (new Date(`${row.class_date}T${row.end_time}`) - new Date(`${row.class_date}T${row.start_time}`)) / 60000
    const actualMinutes = (new Date(row.actual_end_time) - new Date(row.actual_start_time)) / 60000
    return Math.round(actualMinutes - scheduledMinutes)
  }

  function adjustmentsFor(instructorId) {
    return adjustments.filter(a => a.instructor_id === instructorId).reduce((s, a) => s + (a.amount ?? 0), 0)
  }

  function payFor(inst) {
    const flightPay = flightHoursFor(inst.id) * (inst.hourly_rate ?? 0)
    const groundPay = classesFor(inst.id) * (inst.ground_school_rate ?? 0)
    return flightPay + groundPay + adjustmentsFor(inst.id)
  }

  function openRateModal(inst) {
    setRateForm({ hourly_rate: inst.hourly_rate ?? '', ground_school_rate: inst.ground_school_rate ?? '' })
    setRateModal({ instructor: inst })
  }

  async function saveRates(e) {
    e.preventDefault()
    setRateSaving(true)
    await supabase.from('profiles').update({
      hourly_rate: rateForm.hourly_rate === '' ? null : parseFloat(rateForm.hourly_rate),
      ground_school_rate: rateForm.ground_school_rate === '' ? null : parseFloat(rateForm.ground_school_rate),
    }).eq('id', rateModal.instructor.id)
    setRateSaving(false)
    setRateModal(null)
    load()
  }

  function openAdjModal(inst) {
    setAdjForm({ description: '', amount: '' })
    setAdjModal({ instructor: inst })
  }

  async function saveAdjustment(e) {
    e.preventDefault()
    setAdjSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    await supabase.from('payroll_adjustments').insert({
      instructor_id: adjModal.instructor.id,
      description: adjForm.description,
      amount: parseFloat(adjForm.amount),
      created_by: user?.id ?? null,
    })
    setAdjSaving(false)
    setAdjModal(null)
    load()
  }

  function exportCSV() {
    const csv = toCSV(
      ['Instructor', 'Flight Hours', 'Hourly Rate', 'Classes Taught', 'Ground Rate', 'Adjustments ($)', 'Total Pay ($)'],
      instructors.map(inst => [
        inst.full_name,
        flightHoursFor(inst.id).toFixed(1),
        (inst.hourly_rate ?? 0).toFixed(2),
        classesFor(inst.id),
        (inst.ground_school_rate ?? 0).toFixed(2),
        adjustmentsFor(inst.id).toFixed(2),
        payFor(inst).toFixed(2),
      ])
    )
    downloadCSV(`apex_payroll_${periodStart}_to_${periodEnd}.csv`, csv)
  }

  // ── PAY01 operational compensation (v181) -- intentionally a
  // separate set of helpers from everything above, never combined
  // into the legacy payFor() total. ──────────────────────────────
  function payCompFor(instructorId) {
    return payComp.filter(e => e.instructor_id === instructorId)
  }
  function accruedCentsFor(instructorId) {
    return payCompFor(instructorId).filter(e => e.status === 'accrued').reduce((s, e) => s + e.amount_cents, 0)
  }
  function paidCentsFor(instructorId) {
    return payCompFor(instructorId).filter(e => e.status === 'paid').reduce((s, e) => s + e.amount_cents, 0)
  }
  function currentRate(instructorId, rateType) {
    const r = billingRates.find(r => r.rate_type === rateType && r.scope_id === instructorId)
    return r ? r.amount_cents : null
  }

  function openPayoutModal(inst) {
    const entries = payCompFor(inst.id).filter(e => e.status === 'accrued')
    setPayoutModal({ instructor: inst, entries, reference: '', saving: false, error: '' })
  }

  async function submitPayout(e) {
    e.preventDefault()
    setPayoutModal(f => ({ ...f, saving: true, error: '' }))
    const { error } = await supabase.rpc('record_instructor_payout', {
      p_entry_ids: payoutModal.entries.map(en => en.id),
      p_payout_reference: payoutModal.reference,
    })
    if (error) { setPayoutModal(f => ({ ...f, saving: false, error: error.message })); return }
    setPayoutModal(null)
    load()
  }

  function openPay01RateModal(inst) {
    setPay01RateModal({
      instructor: inst,
      flight_instruction: currentRate(inst.id, 'flight_instruction') != null ? (currentRate(inst.id, 'flight_instruction') / 100).toFixed(2) : '',
      ground_instruction: currentRate(inst.id, 'ground_instruction') != null ? (currentRate(inst.id, 'ground_instruction') / 100).toFixed(2) : '',
      instructor_compensation: currentRate(inst.id, 'instructor_compensation') != null ? (currentRate(inst.id, 'instructor_compensation') / 100).toFixed(2) : '',
      saving: false,
      error: '',
    })
  }

  async function submitPay01Rates(e) {
    e.preventDefault()
    setPay01RateModal(f => ({ ...f, saving: true, error: '' }))
    for (const rateType of ['flight_instruction', 'ground_instruction', 'instructor_compensation']) {
      const value = pay01RateModal[rateType]
      if (value === '') continue
      const cents = Math.round(parseFloat(value) * 100)
      if (cents === currentRate(pay01RateModal.instructor.id, rateType)) continue // unchanged -- don't churn a new effective-dated row for nothing
      const { error } = await supabase.rpc('set_billing_rate', { p_rate_type: rateType, p_scope_id: pay01RateModal.instructor.id, p_amount_cents: cents })
      if (error) { setPay01RateModal(f => ({ ...f, saving: false, error: error.message })); return }
    }
    setPay01RateModal(null)
    load()
  }

  function exportPay01CSV() {
    const csv = toCSV(
      ['Instructor', 'Accrued ($)', 'Paid ($)', 'Entries'],
      instructors.map(inst => [
        inst.full_name,
        (accruedCentsFor(inst.id) / 100).toFixed(2),
        (paidCentsFor(inst.id) / 100).toFixed(2),
        payCompFor(inst.id).length,
      ])
    )
    downloadCSV(`apex_pay01_instructor_compensation_${periodStart}_to_${periodEnd}.csv`, csv)
  }

  return (
    <Layout>
      <PageHeader
        eyebrow="Apex Operations"
        title="Payroll"
        description="Instructor hours & pay by period."
        actions={(
          <div style={{ display: 'flex', gap: 10 }}>
            <Button onClick={exportCSV}>⬇ Export CSV</Button>
            <Button onClick={exportPay01CSV}>⬇ Export PAY01 Compensation CSV</Button>
          </div>
        )}
      />

      <div className="pill-bar" style={{ marginBottom: 12 }}>
        {PERIOD_PRESETS.map(p => (
          <button
            key={p.label}
            type="button"
            className="pill-btn"
            onClick={() => { const [start, end] = p.range(); setPeriodStart(start); setPeriodEnd(end) }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end', marginBottom: 20 }}>
        <div className="form-group">
          <label>Period Start</label>
          <input type="date" value={periodStart} onChange={e => setPeriodStart(e.target.value)} />
        </div>
        <div className="form-group">
          <label>Period End</label>
          <input type="date" value={periodEnd} onChange={e => setPeriodEnd(e.target.value)} />
        </div>
      </div>

      {!loading && instructors.length > 0 && (
        <StatsRow
          size="sm"
          stats={[
            { label: 'Flight Hours', value: instructors.reduce((s, i) => s + flightHoursFor(i.id), 0).toFixed(1) },
            { label: 'Classes Taught', value: instructors.reduce((s, i) => s + classesFor(i.id), 0) },
            { label: 'Total Pay', value: `$${instructors.reduce((s, i) => s + payFor(i), 0).toFixed(2)}` },
          ]}
        />
      )}

      {loading ? <p className="empty-state">Loading…</p> : instructors.length === 0 ? (
        <p className="empty-state">No instructors found.</p>
      ) : (
        <Table>
            <thead>
              <tr>
                <th>Instructor</th>
                <th>Flight Hours</th>
                <th>Hourly Rate</th>
                <th>Classes Taught</th>
                <th>Ground Rate</th>
                <th>Adjustments</th>
                <th>Total Pay</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {instructors.map(inst => (
                <tr key={inst.id}>
                  <td style={{ fontWeight: 600 }}>{inst.full_name}</td>
                  <td>{flightHoursFor(inst.id).toFixed(1)}</td>
                  <td>{inst.hourly_rate != null ? `$${inst.hourly_rate.toFixed(2)}/hr` : '—'}</td>
                  <td>{classesFor(inst.id)}</td>
                  <td>{inst.ground_school_rate != null ? `$${inst.ground_school_rate.toFixed(2)}/class` : '—'}</td>
                  <td style={{ color: adjustmentsFor(inst.id) < 0 ? '#f87171' : adjustmentsFor(inst.id) > 0 ? '#4ade80' : 'var(--muted)' }}>
                    {adjustmentsFor(inst.id) !== 0 ? `$${adjustmentsFor(inst.id).toFixed(2)}` : '—'}
                  </td>
                  <td style={{ fontWeight: 700, color: '#4ade80' }}>${payFor(inst).toFixed(2)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 10 }}>
                      <button className="btn-link" style={{ fontSize: 12 }} onClick={() => openRateModal(inst)}>Rates</button>
                      <button className="btn-link" style={{ fontSize: 12 }} onClick={() => openAdjModal(inst)}>+ Adjustment</button>
                      {completedClassesFor(inst.id).length > 0 && (
                        <button className="btn-link" style={{ fontSize: 12 }} onClick={() => setClassesModal({ instructor: inst })}>Classes</button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              <tr style={{ fontWeight: 700, borderTop: '2px solid var(--border)' }}>
                <td>Total</td>
                <td>{instructors.reduce((s, i) => s + flightHoursFor(i.id), 0).toFixed(1)}</td>
                <td></td>
                <td>{instructors.reduce((s, i) => s + classesFor(i.id), 0)}</td>
                <td></td>
                <td></td>
                <td style={{ color: '#4ade80' }}>${instructors.reduce((s, i) => s + payFor(i), 0).toFixed(2)}</td>
                <td></td>
              </tr>
            </tbody>
        </Table>
      )}

      {rateModal && (
        <Modal title={`Pay Rates — ${rateModal.instructor.full_name}`} onClose={() => setRateModal(null)}>
          <form onSubmit={saveRates} className="modal-form">
            <div className="form-group">
              <label>Hourly Rate (flight instruction, $/hr)</label>
              <input type="number" step="0.01" min="0" value={rateForm.hourly_rate} onChange={e => setRateForm(f => ({ ...f, hourly_rate: e.target.value }))} placeholder="35.00" />
            </div>
            <div className="form-group">
              <label>Ground School Rate ($/class)</label>
              <input type="number" step="0.01" min="0" value={rateForm.ground_school_rate} onChange={e => setRateForm(f => ({ ...f, ground_school_rate: e.target.value }))} placeholder="75.00" />
            </div>
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setRateModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={rateSaving}>{rateSaving ? 'Saving…' : 'Save Rates'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {adjModal && (
        <Modal title={`Add Adjustment — ${adjModal.instructor.full_name}`} onClose={() => setAdjModal(null)}>
          <form onSubmit={saveAdjustment} className="modal-form">
            <div className="form-group">
              <label>Description</label>
              <input type="text" value={adjForm.description} onChange={e => setAdjForm(f => ({ ...f, description: e.target.value }))} required placeholder="Signing bonus, mock oral session, etc." />
            </div>
            <div className="form-group">
              <label>Amount ($, use negative for a deduction)</label>
              <input type="number" step="0.01" value={adjForm.amount} onChange={e => setAdjForm(f => ({ ...f, amount: e.target.value }))} required placeholder="100.00" />
            </div>
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setAdjModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={adjSaving}>{adjSaving ? 'Saving…' : 'Add Adjustment'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      <h3 style={{ marginTop: 32 }}>PAY01 Operational Compensation</h3>
      <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 16, maxWidth: 760 }}>
        Accrued from actual flight dispatches and ground-instruction sessions (Dispatch Center), via <code>record_instructor_compensation()</code> -- a separate ledger from the scheduling-based hours above. These two totals are never added together; adding them would double-count an instructor who is tracked both ways during the PAY01 rollout.
      </p>
      {instructors.length === 0 ? <p className="empty-state">No instructors found.</p> : (
        <Table>
          <thead>
            <tr>
              <th>Instructor</th>
              <th>Flight Rate</th>
              <th>Ground Rate</th>
              <th>Comp Rate</th>
              <th>Accrued (Unpaid)</th>
              <th>Paid</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {instructors.map(inst => (
              <tr key={inst.id}>
                <td style={{ fontWeight: 600 }}>{inst.full_name}</td>
                <td>{currentRate(inst.id, 'flight_instruction') != null ? `${money(currentRate(inst.id, 'flight_instruction'))}/hr` : '—'}</td>
                <td>{currentRate(inst.id, 'ground_instruction') != null ? `${money(currentRate(inst.id, 'ground_instruction'))}/hr` : '—'}</td>
                <td>{currentRate(inst.id, 'instructor_compensation') != null ? `${money(currentRate(inst.id, 'instructor_compensation'))}/hr` : '—'}</td>
                <td style={{ fontWeight: 700 }}>{money(accruedCentsFor(inst.id))}</td>
                <td style={{ color: 'var(--muted)' }}>{money(paidCentsFor(inst.id))}</td>
                <td>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <button className="btn-link" style={{ fontSize: 12 }} onClick={() => openPay01RateModal(inst)}>Rates</button>
                    {accruedCentsFor(inst.id) > 0 && (
                      <button className="btn-link" style={{ fontSize: 12 }} onClick={() => openPayoutModal(inst)}>Record Payout</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      {payoutModal && (
        <Modal title={`Record Payout — ${payoutModal.instructor.full_name}`} onClose={() => setPayoutModal(null)}>
          <form onSubmit={submitPayout} className="modal-form">
            {payoutModal.error && <div className="form-error">{payoutModal.error}</div>}
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              This records that a payout for {payoutModal.entries.length} accrued {payoutModal.entries.length === 1 ? 'entry' : 'entries'} totaling {money(payoutModal.entries.reduce((s, e) => s + e.amount_cents, 0))} already happened some other way (check, manual ACH). It does not send any money.
            </p>
            <div className="form-group">
              <label>Payout Reference (check #, transfer reference)</label>
              <input type="text" value={payoutModal.reference} onChange={e => setPayoutModal(f => ({ ...f, reference: e.target.value }))} required placeholder="Check #1042" />
            </div>
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setPayoutModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={payoutModal.saving}>{payoutModal.saving ? 'Recording…' : 'Record Payout'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {pay01RateModal && (
        <Modal title={`PAY01 Rates — ${pay01RateModal.instructor.full_name}`} onClose={() => setPay01RateModal(null)}>
          <form onSubmit={submitPay01Rates} className="modal-form">
            {pay01RateModal.error && <div className="form-error">{pay01RateModal.error}</div>}
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              Setting a new rate here closes the current one and opens a new one, effective now -- it never rewrites what a past dispatch or session actually billed/paid at.
            </p>
            {PAY01_RATE_TYPES.map(rt => (
              <div className="form-group" key={rt.value}>
                <label>{rt.label} ($/hr)</label>
                <input type="number" step="0.01" min="0" value={pay01RateModal[rt.value]} onChange={e => setPay01RateModal(f => ({ ...f, [rt.value]: e.target.value }))} placeholder="60.00" />
              </div>
            ))}
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setPay01RateModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={pay01RateModal.saving}>{pay01RateModal.saving ? 'Saving…' : 'Save Rates'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {classesModal && (
        <Modal title={`Classes Taught — ${classesModal.instructor.full_name}`} onClose={() => setClassesModal(null)} wide>
          <p style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 16 }}>
            Only classes clocked complete (Start Class / Finish Class in Ground School Bidding) count toward pay. Variance beyond 10 minutes from the scheduled time is flagged.
          </p>
          <div className="table-scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Scheduled</th>
                  <th>Actual</th>
                  <th>Variance</th>
                </tr>
              </thead>
              <tbody>
                {completedClassesFor(classesModal.instructor.id).map((row, i) => {
                  const variance = classDurationVarianceMinutes(row)
                  return (
                    <tr key={i}>
                      <td><strong>{row.title}</strong><br /><span style={{ color: 'var(--muted)', fontSize: 12 }}>{row.class_date}</span></td>
                      <td>{row.start_time?.slice(0, 5)}–{row.end_time?.slice(0, 5)}</td>
                      <td>{new Date(row.actual_start_time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}–{new Date(row.actual_end_time).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</td>
                      <td style={{ color: variance !== null && Math.abs(variance) >= 10 ? '#f87171' : 'var(--muted)' }}>
                        {variance === null ? '—' : variance > 0 ? `+${variance} min` : `${variance} min`}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="modal-form__actions">
            <button type="button" className="btn-secondary" onClick={() => setClassesModal(null)}>Close</button>
          </div>
        </Modal>
      )}
    </Layout>
  )
}
