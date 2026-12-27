// PAY01-R2 §4 — Dispatch Center: the operational home for dispatching
// an aircraft, returning it, recording standalone ground instruction,
// and reviewing what's ready to be invoiced. Every write here goes
// through the PAY01 RPCs (create_flight_dispatch / return_flight_
// dispatch / record_ground_instruction_session / create_draft_invoice /
// record_instructor_compensation, v176-v184) -- this page never
// computes a dollar amount itself; billingEngine.js/invoiceDrafting.js
// do, exactly as their own headers require.
//
// Aircraft return is deliberately its own action, independent of
// invoicing: returnDispatch() below does nothing but call
// return_flight_dispatch() and close the modal. Drafting/finalizing an
// invoice for that return happens later, from the separate "Needs
// Invoice Review" list, never as a required step of the return itself
// -- so a billing-engine problem can never block getting an aircraft
// back on the line.
import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import { PageHeader, StatsRow, Button, Table } from '../components/ui'
import { toOne } from '../lib/postgrestEmbed'
import { draftInvoiceFromDispatch, draftInvoiceFromGroundInstructionSession } from '../lib/invoiceDrafting'
import { lessonClientName, lessonDispatchBlockReason } from '../lib/independentClients'
import { isAircraftDispatchSelectable } from '../lib/aircraftAvailability'

const ACTIVITY_TYPES = [
  'dual_instruction', 'student_solo', 'rental', 'discovery_flight',
  'checkout', 'instructor_proficiency', 'maintenance_flight',
  'ferry_repositioning', 'other_non_revenue',
]

function activityLabel(t) {
  return t.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}

function money(cents) {
  return `$${(Math.abs(cents) / 100).toFixed(2)}${cents < 0 ? ' credit' : ''}`
}

function toRateRows(rows) {
  return (rows ?? []).map(r => ({
    id: r.id,
    rateType: r.rate_type,
    scopeId: r.scope_id,
    amountCents: r.amount_cents,
    effectiveFrom: r.effective_from,
    effectiveTo: r.effective_to,
  }))
}

function toTaxRuleRows(rows) {
  return (rows ?? []).map(r => ({ classification: r.classification, rateBasisPoints: r.rate_basis_points }))
}

// Same res.data.error / res.error.context.json() shape every
// supabase.functions.invoke() caller in this codebase handles
// (Billing.jsx, GroundSchedule.jsx).
function extractInvokeError(res) {
  if (res.data && res.data.error) return Promise.resolve(res.data.error)
  const fallback = (res.error && res.error.message) || 'Request failed. Please try again.'
  if (res.error && res.error.context && typeof res.error.context.json === 'function') {
    return res.error.context.json().then(body => (body && body.error) || fallback).catch(() => fallback)
  }
  return Promise.resolve(fallback)
}

function todayRange() {
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const end = new Date(start.getTime() + 86400000)
  return [start.toISOString(), end.toISOString()]
}

export default function DispatchCenter() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'

  const [loading, setLoading] = useState(true)
  const [aircraftList, setAircraftList] = useState([])
  const [students, setStudents] = useState([])
  const [instructors, setInstructors] = useState([])
  const [activeDispatches, setActiveDispatches] = useState([])
  const [todaysLessons, setTodaysLessons] = useState([])
  const [outboxDispatches, setOutboxDispatches] = useState([]) // { outbox, dispatch }
  const [outboxSessions, setOutboxSessions] = useState([]) // { outbox, session }
  const [recentReturns, setRecentReturns] = useState([])
  const [billingRates, setBillingRates] = useState([])
  const [taxRules, setTaxRules] = useState([])

  const [dispatchModal, setDispatchModal] = useState(null)
  const [returnModal, setReturnModal] = useState(null)
  const [groundModal, setGroundModal] = useState(null)
  const [reviewModal, setReviewModal] = useState(null)

  async function load() {
    setLoading(true)
    const [todayStart, todayEnd] = todayRange()
    const [
      { data: acData },
      { data: studentData },
      { data: instructorData },
      { data: dispatchData },
      { data: lessonData },
      { data: outboxData },
      { data: returnedData },
      { data: rateData },
      { data: taxData },
    ] = await Promise.all([
      supabase.from('aircraft').select('id, tail_number, status, grounded_until, grounded_reason, current_hobbs, current_tach, customer_billing_basis, rental_rate_cents, maintenance_due_hours, maintenance_due_basis').order('tail_number'),
      supabase.from('profiles').select('id, full_name').eq('role', 'student').order('full_name'),
      supabase.from('profiles').select('id, full_name').eq('role', 'instructor').order('full_name'),
      supabase.from('flight_dispatches').select('*, aircraft:aircraft_id(tail_number), student:profiles!student_id(full_name), instructor:profiles!instructor_id(full_name)').eq('status', 'dispatched').order('dispatched_at'),
      supabase.from('lessons').select('id, starts_at, student_id, independent_client_id, instructor_id, aircraft_id, student:profiles!student_id(full_name), independent_client:independent_clients(full_name), instructor:profiles!instructor_id(full_name)').gte('starts_at', todayStart).lt('starts_at', todayEnd).order('starts_at'),
      supabase.from('billing_outbox').select('*').in('status', ['pending', 'failed']).order('created_at'),
      supabase.from('flight_dispatches').select('*, aircraft:aircraft_id(tail_number), student:profiles!student_id(full_name)').eq('status', 'returned').order('returned_at', { ascending: false }).limit(10),
      supabase.from('billing_rates').select('*'),
      supabase.from('tax_rules').select('*').eq('is_active', true),
    ])

    setAircraftList(acData ?? [])
    setStudents(studentData ?? [])
    setInstructors(instructorData ?? [])
    setActiveDispatches((dispatchData ?? []).map(d => ({ ...d, aircraft: toOne(d.aircraft), student: toOne(d.student), instructor: toOne(d.instructor) })))
    setTodaysLessons((lessonData ?? []).map(l => ({ ...l, student: toOne(l.student), instructor: toOne(l.instructor) })))
    setRecentReturns((returnedData ?? []).map(d => ({ ...d, aircraft: toOne(d.aircraft), student: toOne(d.student) })))
    setBillingRates(toRateRows(rateData))
    setTaxRules(toTaxRuleRows(taxData))

    const pendingDispatchIds = (outboxData ?? []).filter(o => o.source_type === 'flight_dispatch').map(o => o.source_id)
    const pendingSessionIds = (outboxData ?? []).filter(o => o.source_type === 'ground_instruction_session').map(o => o.source_id)
    const [{ data: outboxDispatchRows }, { data: outboxSessionRows }] = await Promise.all([
      pendingDispatchIds.length > 0
        ? supabase.from('flight_dispatches').select('*, aircraft:aircraft_id(tail_number), student:profiles!student_id(full_name), instructor:profiles!instructor_id(full_name)').in('id', pendingDispatchIds)
        : Promise.resolve({ data: [] }),
      pendingSessionIds.length > 0
        ? supabase.from('ground_instruction_sessions').select('*, student:profiles!student_id(full_name), instructor:profiles!instructor_id(full_name)').in('id', pendingSessionIds)
        : Promise.resolve({ data: [] }),
    ])
    const dispatchById = new Map((outboxDispatchRows ?? []).map(d => [d.id, { ...d, aircraft: toOne(d.aircraft), student: toOne(d.student), instructor: toOne(d.instructor) }]))
    const sessionById = new Map((outboxSessionRows ?? []).map(s => [s.id, { ...s, student: toOne(s.student), instructor: toOne(s.instructor) }]))
    setOutboxDispatches((outboxData ?? []).filter(o => o.source_type === 'flight_dispatch' && dispatchById.has(o.source_id)).map(o => ({ outbox: o, dispatch: dispatchById.get(o.source_id) })))
    setOutboxSessions((outboxData ?? []).filter(o => o.source_type === 'ground_instruction_session' && sessionById.has(o.source_id)).map(o => ({ outbox: o, session: sessionById.get(o.source_id) })))

    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const dispatchedAircraftIds = useMemo(() => new Set(activeDispatches.map(d => d.aircraft_id)), [activeDispatches])
  const availableAircraft = aircraftList.filter(ac => isAircraftDispatchSelectable(ac) && !dispatchedAircraftIds.has(ac.id))
  const groundedAircraft = aircraftList.filter(ac => ac.status !== 'available' || (ac.grounded_until && new Date(ac.grounded_until) > new Date()))
  const maintenanceDueAircraft = aircraftList.filter(ac => {
    if (ac.maintenance_due_hours == null) return false
    const reading = ac.maintenance_due_basis === 'tach' ? ac.current_tach : ac.current_hobbs
    return reading != null && reading >= ac.maintenance_due_hours
  })
  const lessonsWithoutDispatch = todaysLessons.filter(l => !activeDispatches.some(d => d.lesson_id === l.id) && !recentReturns.some(d => d.lesson_id === l.id))

  function openDispatchModal(prefill = {}) {
    // A pre-selected aircraft (e.g. dispatching straight from a
    // reservation row) must prefill its current readings too, exactly
    // like picking it from the dropdown does via dispatchAircraftSelected
    // -- otherwise Starting Hobbs/Tach are required-but-empty and the
    // form silently can't be submitted at all.
    const ac = prefill.aircraft_id ? aircraftList.find(a => a.id === prefill.aircraft_id) : null
    setDispatchModal({
      aircraft_id: prefill.aircraft_id ?? '',
      student_id: prefill.student_id ?? '',
      instructor_id: prefill.instructor_id ?? '',
      activity_type: 'dual_instruction',
      starting_hobbs: ac?.current_hobbs != null ? String(ac.current_hobbs) : '',
      starting_tach: ac?.current_tach != null ? String(ac.current_tach) : '',
      fuel_at_dispatch_gal: '',
      discrepancy_explanation: '',
      lesson_id: prefill.lesson_id ?? '',
      saving: false,
      error: '',
    })
  }

  function dispatchAircraftSelected(aircraftId) {
    const ac = aircraftList.find(a => a.id === aircraftId)
    setDispatchModal(m => ({
      ...m,
      aircraft_id: aircraftId,
      starting_hobbs: ac?.current_hobbs != null ? String(ac.current_hobbs) : '',
      starting_tach: ac?.current_tach != null ? String(ac.current_tach) : '',
    }))
  }

  async function submitDispatch(e) {
    e.preventDefault()
    const m = dispatchModal
    setDispatchModal(f => ({ ...f, saving: true, error: '' }))
    const lesson = todaysLessons.find(l => l.id === m.lesson_id)
    const { error } = await supabase.rpc('create_flight_dispatch', {
      p_aircraft_id: m.aircraft_id,
      p_student_id: m.student_id,
      p_instructor_id: m.instructor_id || null,
      p_activity_type: m.activity_type,
      p_starting_hobbs: parseFloat(m.starting_hobbs),
      p_starting_tach: parseFloat(m.starting_tach),
      p_lesson_id: lesson ? lesson.id : null,
      p_fuel_at_dispatch_gal: m.fuel_at_dispatch_gal === '' ? null : parseFloat(m.fuel_at_dispatch_gal),
      p_starting_meter_discrepancy_explanation: m.discrepancy_explanation || null,
    })
    if (error) { setDispatchModal(f => ({ ...f, saving: false, error: error.message })); return }
    setDispatchModal(null)
    load()
  }

  function openReturnModal(dispatch) {
    setReturnModal({
      dispatch,
      ending_hobbs: String(dispatch.starting_hobbs),
      ending_tach: String(dispatch.starting_tach),
      billable_flight_instruction_hours: '0',
      billable_ground_instruction_hours: '0',
      fuel_added_gal: '',
      discrepancies: '',
      completion_notes: '',
      logSquawk: false,
      saving: false,
      error: '',
    })
  }

  async function submitReturn(e) {
    e.preventDefault()
    const m = returnModal
    setReturnModal(f => ({ ...f, saving: true, error: '' }))
    const { error } = await supabase.rpc('return_flight_dispatch', {
      p_dispatch_id: m.dispatch.id,
      p_ending_hobbs: parseFloat(m.ending_hobbs),
      p_ending_tach: parseFloat(m.ending_tach),
      p_billable_flight_instruction_hours: parseFloat(m.billable_flight_instruction_hours) || 0,
      p_billable_ground_instruction_hours: parseFloat(m.billable_ground_instruction_hours) || 0,
      p_fuel_added_gal: m.fuel_added_gal === '' ? null : parseFloat(m.fuel_added_gal),
      p_discrepancies: m.discrepancies || null,
      p_completion_notes: m.completion_notes || null,
    })
    if (error) { setReturnModal(f => ({ ...f, saving: false, error: error.message })); return }

    if (m.logSquawk && m.discrepancies) {
      const { data: { user } } = await supabase.auth.getUser()
      await supabase.from('squawks').insert({
        aircraft_id: m.dispatch.aircraft_id,
        description: m.discrepancies,
        status: 'open',
        reported_by: user?.id ?? null,
      })
    }
    // Return is complete the moment return_flight_dispatch() succeeds --
    // nothing below this line was needed for the aircraft to be back on
    // the line. Invoicing happens later, from "Needs Invoice Review".
    setReturnModal(null)
    load()
  }

  function openGroundModal() {
    setGroundModal({
      student_id: '', instructor_id: '', hours: '', notes: '', is_zero_compensation: false, lesson_id: '',
      saving: false, error: '',
    })
  }

  async function submitGround(e) {
    e.preventDefault()
    const m = groundModal
    setGroundModal(f => ({ ...f, saving: true, error: '' }))
    const lesson = todaysLessons.find(l => l.id === m.lesson_id)
    const { error } = await supabase.rpc('record_ground_instruction_session', {
      p_student_id: m.student_id,
      p_instructor_id: m.instructor_id,
      p_hours: parseFloat(m.hours),
      p_lesson_id: lesson ? lesson.id : null,
      p_notes: m.notes || null,
      p_is_zero_compensation: !!m.is_zero_compensation,
    })
    if (error) { setGroundModal(f => ({ ...f, saving: false, error: error.message })); return }
    setGroundModal(null)
    load()
  }

  // Invoice review -- a flight_dispatch's aircraft rental line item
  // needs its aircraft's rental_rate_cents; instructor compensation
  // needs an instructor_compensation rate for the instructor, when one
  // is assigned. A rate that was never configured for this scope is
  // treated as "no rate to resolve" (the line item/comp entry is simply
  // left out), not a crash -- same philosophy buildFlightSessionLineItems
  // already applies to a missing aircraft rental rate.
  function resolveInstructorCompRate(instructorId, asOf) {
    if (!instructorId) return null
    const candidates = billingRates.filter(r => r.rateType === 'instructor_compensation' && r.scopeId === instructorId)
    const match = candidates.find(r => {
      const from = new Date(r.effectiveFrom).getTime()
      const to = r.effectiveTo ? new Date(r.effectiveTo).getTime() : Infinity
      const t = new Date(asOf).getTime()
      return t >= from && t < to
    })
    return match ? match.amountCents : null
  }

  function openReviewModal(item) {
    try {
      if (item.dispatch) {
        const aircraft = aircraftList.find(a => a.id === item.dispatch.aircraft_id)
        const compRate = resolveInstructorCompRate(item.dispatch.instructor_id, item.dispatch.dispatched_at)
        const draft = draftInvoiceFromDispatch({
          dispatch: item.dispatch,
          aircraft,
          rates: billingRates,
          instructorCompensationRateCentsPerHour: compRate ?? 0,
          isZeroCompensation: compRate == null,
          taxRules,
        })
        setReviewModal({ kind: 'dispatch', item, draft, saving: false, error: '', invoiceId: null })
      } else {
        const compRate = resolveInstructorCompRate(item.session.instructor_id, item.session.occurred_at)
        const draft = draftInvoiceFromGroundInstructionSession({
          session: item.session,
          rates: billingRates,
          instructorCompensationRateCentsPerHour: compRate ?? 0,
          taxRules,
        })
        setReviewModal({ kind: 'session', item, draft, saving: false, error: '', invoiceId: null })
      }
    } catch (err) {
      setReviewModal({ kind: item.dispatch ? 'dispatch' : 'session', item, draft: null, saving: false, error: err.message, invoiceId: null })
    }
  }

  async function createDraftInvoice() {
    const { kind, item, draft } = reviewModal
    setReviewModal(f => ({ ...f, saving: true, error: '' }))
    const studentId = kind === 'dispatch' ? item.dispatch.student_id : item.session.student_id
    const { data: invoiceId, error } = await supabase.rpc('create_draft_invoice', {
      p_student_id: studentId,
      p_line_items: draft.lineItemsPayload,
      p_source_flight_dispatch_id: kind === 'dispatch' ? item.dispatch.id : null,
      p_source_ground_instruction_id: kind === 'session' ? item.session.id : null,
    })
    if (error) { setReviewModal(f => ({ ...f, saving: false, error: error.message })); return }

    if (draft.instructorComp && (kind === 'dispatch' ? item.dispatch.instructor_id : item.session.instructor_id)) {
      await supabase.rpc('record_instructor_compensation', {
        p_instructor_id: kind === 'dispatch' ? item.dispatch.instructor_id : item.session.instructor_id,
        p_billable_tenths: draft.instructorComp.billableTenths,
        p_amount_cents: draft.instructorComp.amountCents,
        p_is_zero_compensation: kind === 'dispatch' ? false : !!item.session.is_zero_compensation,
        p_source_flight_dispatch_id: kind === 'dispatch' ? item.dispatch.id : null,
        p_source_ground_instruction_id: kind === 'session' ? item.session.id : null,
      })
    }

    setReviewModal(f => ({ ...f, saving: false, invoiceId }))
    load()
  }

  async function finalizeInvoiceNow() {
    setReviewModal(f => ({ ...f, saving: true, error: '' }))
    const { data: { session } } = await supabase.auth.getSession()
    const res = await supabase.functions.invoke('finalize-invoice', {
      body: { invoice_id: reviewModal.invoiceId },
      headers: { Authorization: `Bearer ${session?.access_token}` },
    })
    if (res.error) {
      const message = await extractInvokeError(res)
      setReviewModal(f => ({ ...f, saving: false, error: message }))
      return
    }
    setReviewModal(f => ({ ...f, saving: false, finalized: true, warning: res.data?.warning ?? null }))
  }

  const reservationOptions = todaysLessons.filter(l => !lessonDispatchBlockReason(l)).map(l => ({ id: l.id, label: `${l.student?.full_name ?? '—'} · ${new Date(l.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`, studentId: l.student_id, instructorId: l.instructor_id, aircraftId: l.aircraft_id }))

  const outstandingReturns = activeDispatches.filter(d => new Date(d.dispatched_at) < new Date(Date.now() - 4 * 3600000))

  return (
    <Layout>
      <PageHeader
        eyebrow="Apex Operations"
        title="Dispatch Center"
        description="Dispatch, return, and ground-instruction recording for today's flying."
        actions={(
          <div style={{ display: 'flex', gap: 10 }}>
            <Button onClick={openGroundModal}>+ Ground Instruction</Button>
            <Button variant="primary" onClick={() => openDispatchModal()}>+ Dispatch Aircraft</Button>
          </div>
        )}
      />

      {loading ? <p className="empty-state">Loading…</p> : (
        <>
          <StatsRow
            size="sm"
            stats={[
              { label: 'Today’s Reservations', value: todaysLessons.length },
              { label: 'Active Dispatches', value: activeDispatches.length, sub: outstandingReturns.length > 0 ? `${outstandingReturns.length} out 4h+` : undefined },
              { label: 'Aircraft Available', value: availableAircraft.length, sub: `${aircraftList.length} total` },
              { label: 'Needs Invoice Review', value: outboxDispatches.length + outboxSessions.length },
              { label: 'Grounded / Maintenance Hold', value: groundedAircraft.length + maintenanceDueAircraft.length },
            ]}
          />

          <h3 style={{ marginTop: 28 }}>Active Dispatches</h3>
          {activeDispatches.length === 0 ? <p className="empty-state">No aircraft currently dispatched.</p> : (
            <Table>
              <thead><tr><th>Aircraft</th><th>Student</th><th>Instructor</th><th>Activity</th><th>Dispatched</th><th>Starting Hobbs/Tach</th><th></th></tr></thead>
              <tbody>
                {activeDispatches.map(d => (
                  <tr key={d.id}>
                    <td style={{ fontWeight: 600 }}>{d.aircraft?.tail_number}</td>
                    <td>{d.student?.full_name}</td>
                    <td>{d.instructor?.full_name ?? '—'}</td>
                    <td>{activityLabel(d.activity_type)}</td>
                    <td>{new Date(d.dispatched_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                      {new Date(d.dispatched_at) < new Date(Date.now() - 4 * 3600000) && <span className="badge badge--red" style={{ marginLeft: 8 }}>Outstanding</span>}
                    </td>
                    <td>{d.starting_hobbs} / {d.starting_tach}</td>
                    <td><button className="btn-link" onClick={() => openReturnModal(d)}>Return</button></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}

          <h3 style={{ marginTop: 28 }}>Today's Reservations Needing Attention</h3>
          {lessonsWithoutDispatch.length === 0 ? <p className="empty-state">Every reservation today has been dispatched or completed.</p> : (
            <Table>
              <thead><tr><th>Time</th><th>Client</th><th>Instructor</th><th></th></tr></thead>
              <tbody>
                {lessonsWithoutDispatch.map(l => (
                  <tr key={l.id}>
                    <td>{new Date(l.starts_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</td>
                    <td>{lessonClientName(l) ?? '—'}</td>
                    <td>{l.instructor?.full_name ?? '—'}</td>
                    <td>
                      {lessonDispatchBlockReason(l) ?? (
                        <button className="btn-link" onClick={() => openDispatchModal({ student_id: l.student_id, instructor_id: l.instructor_id ?? '', aircraft_id: l.aircraft_id ?? '', lesson_id: l.id })}>Dispatch</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}

          <h3 style={{ marginTop: 28 }}>Needs Invoice Review</h3>
          {outboxDispatches.length === 0 && outboxSessions.length === 0 ? <p className="empty-state">Nothing waiting on invoicing.</p> : (
            <Table>
              <thead><tr><th>Type</th><th>Student</th><th>Details</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {outboxDispatches.map(item => (
                  <tr key={item.outbox.id}>
                    <td>Flight — {item.dispatch.aircraft?.tail_number}</td>
                    <td>{item.dispatch.student?.full_name}</td>
                    <td>{new Date(item.dispatch.returned_at).toLocaleDateString()} · {(item.dispatch.ending_hobbs - item.dispatch.starting_hobbs).toFixed(1)} hrs Hobbs</td>
                    <td><span className={item.outbox.status === 'failed' ? 'badge badge--red' : 'badge badge--yellow'}>{item.outbox.status}</span></td>
                    <td><button className="btn-link" onClick={() => openReviewModal(item)}>Review & Draft Invoice</button></td>
                  </tr>
                ))}
                {outboxSessions.map(item => (
                  <tr key={item.outbox.id}>
                    <td>Ground Instruction</td>
                    <td>{item.session.student?.full_name}</td>
                    <td>{new Date(item.session.occurred_at).toLocaleDateString()} · {item.session.hours} hrs</td>
                    <td><span className={item.outbox.status === 'failed' ? 'badge badge--red' : 'badge badge--yellow'}>{item.outbox.status}</span></td>
                    <td><button className="btn-link" onClick={() => openReviewModal(item)}>Review & Draft Invoice</button></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}

          <h3 style={{ marginTop: 28 }}>Fleet Holds</h3>
          {groundedAircraft.length === 0 && maintenanceDueAircraft.length === 0 ? <p className="empty-state">No aircraft are grounded or past a maintenance threshold.</p> : (
            <Table>
              <thead><tr><th>Aircraft</th><th>Hold</th><th>Detail</th></tr></thead>
              <tbody>
                {groundedAircraft.map(ac => (
                  <tr key={`g-${ac.id}`}>
                    <td style={{ fontWeight: 600 }}>{ac.tail_number}</td>
                    <td><span className="badge badge--red">{ac.status !== 'available' ? ac.status : 'Grounded'}</span></td>
                    <td>{ac.grounded_until && new Date(ac.grounded_until) > new Date() ? `Until ${new Date(ac.grounded_until).toLocaleString()} — ${ac.grounded_reason ?? 'no reason recorded'}` : '—'}</td>
                  </tr>
                ))}
                {maintenanceDueAircraft.map(ac => (
                  <tr key={`m-${ac.id}`}>
                    <td style={{ fontWeight: 600 }}>{ac.tail_number}</td>
                    <td><span className="badge badge--yellow">Maintenance Due</span></td>
                    <td>At {ac.maintenance_due_hours} {ac.maintenance_due_basis} (currently {ac.maintenance_due_basis === 'tach' ? ac.current_tach : ac.current_hobbs})</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </>
      )}

      {dispatchModal && (
        <Modal title="Dispatch Aircraft" onClose={() => setDispatchModal(null)} wide>
          <form onSubmit={submitDispatch} className="modal-form">
            {dispatchModal.error && <div className="form-error">{dispatchModal.error}</div>}
            <div className="form-row">
              <div className="form-group">
                <label>Aircraft</label>
                <select value={dispatchModal.aircraft_id} onChange={e => dispatchAircraftSelected(e.target.value)} required>
                  <option value="">Select aircraft</option>
                  {aircraftList.map(ac => (
                    <option key={ac.id} value={ac.id} disabled={dispatchedAircraftIds.has(ac.id) || !isAircraftDispatchSelectable(ac)}>
                      {ac.tail_number}{dispatchedAircraftIds.has(ac.id) ? ' (already dispatched)' : !isAircraftDispatchSelectable(ac) ? ' (unavailable)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Activity Type</label>
                <select value={dispatchModal.activity_type} onChange={e => setDispatchModal(f => ({ ...f, activity_type: e.target.value }))}>
                  {ACTIVITY_TYPES.map(t => <option key={t} value={t}>{activityLabel(t)}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Student</label>
                <select value={dispatchModal.student_id} onChange={e => setDispatchModal(f => ({ ...f, student_id: e.target.value }))} required>
                  <option value="">Select student</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Instructor (optional)</label>
                <select value={dispatchModal.instructor_id} onChange={e => setDispatchModal(f => ({ ...f, instructor_id: e.target.value }))}>
                  <option value="">No instructor (solo/rental)</option>
                  {instructors.map(i => <option key={i.id} value={i.id}>{i.full_name}</option>)}
                </select>
              </div>
            </div>
            <div className="form-group">
              <label>Link to Today's Reservation (optional)</label>
              <select value={dispatchModal.lesson_id} onChange={e => setDispatchModal(f => ({ ...f, lesson_id: e.target.value }))}>
                <option value="">No reservation link (walk-in)</option>
                {reservationOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Starting Hobbs</label>
                <input type="number" step="0.1" value={dispatchModal.starting_hobbs} onChange={e => setDispatchModal(f => ({ ...f, starting_hobbs: e.target.value }))} required />
              </div>
              <div className="form-group">
                <label>Starting Tach</label>
                <input type="number" step="0.1" value={dispatchModal.starting_tach} onChange={e => setDispatchModal(f => ({ ...f, starting_tach: e.target.value }))} required />
              </div>
              <div className="form-group">
                <label>Fuel at Dispatch (gal, optional)</label>
                <input type="number" step="0.1" min="0" value={dispatchModal.fuel_at_dispatch_gal} onChange={e => setDispatchModal(f => ({ ...f, fuel_at_dispatch_gal: e.target.value }))} />
              </div>
            </div>
            <div className="form-group">
              <label>Starting Meter Discrepancy Explanation (required only if the reading doesn't match the aircraft's last known reading)</label>
              <input type="text" value={dispatchModal.discrepancy_explanation} onChange={e => setDispatchModal(f => ({ ...f, discrepancy_explanation: e.target.value }))} placeholder="e.g. Instrument was serviced since last flight" />
            </div>
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setDispatchModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={dispatchModal.saving}>{dispatchModal.saving ? 'Dispatching…' : 'Dispatch Aircraft'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {returnModal && (
        <Modal title={`Return — ${returnModal.dispatch.aircraft?.tail_number ?? ''}`} onClose={() => setReturnModal(null)} wide>
          <form onSubmit={submitReturn} className="modal-form">
            {returnModal.error && <div className="form-error">{returnModal.error}</div>}
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>
              Starting Hobbs {returnModal.dispatch.starting_hobbs} · Starting Tach {returnModal.dispatch.starting_tach}.
              A returned reading equal to the starting reading is fine for a scrubbed/taxi-only flight — zero accrued time, not an error.
            </p>
            <div className="form-row">
              <div className="form-group">
                <label>Ending Hobbs</label>
                <input type="number" step="0.1" value={returnModal.ending_hobbs} onChange={e => setReturnModal(f => ({ ...f, ending_hobbs: e.target.value }))} required />
              </div>
              <div className="form-group">
                <label>Ending Tach</label>
                <input type="number" step="0.1" value={returnModal.ending_tach} onChange={e => setReturnModal(f => ({ ...f, ending_tach: e.target.value }))} required />
              </div>
              <div className="form-group">
                <label>Fuel Added (gal, optional)</label>
                <input type="number" step="0.1" min="0" value={returnModal.fuel_added_gal} onChange={e => setReturnModal(f => ({ ...f, fuel_added_gal: e.target.value }))} />
              </div>
            </div>
            <p style={{ fontSize: 13, color: 'var(--muted)' }}>
              Hobbs delta: {(parseFloat(returnModal.ending_hobbs || returnModal.dispatch.starting_hobbs) - returnModal.dispatch.starting_hobbs).toFixed(1)} hrs
              {' · '}Tach delta: {(parseFloat(returnModal.ending_tach || returnModal.dispatch.starting_tach) - returnModal.dispatch.starting_tach).toFixed(1)} hrs
            </p>
            <div className="form-row">
              <div className="form-group">
                <label>Billable Flight Instruction Hours</label>
                <input type="number" step="0.1" min="0" value={returnModal.billable_flight_instruction_hours} onChange={e => setReturnModal(f => ({ ...f, billable_flight_instruction_hours: e.target.value }))} />
              </div>
              <div className="form-group">
                <label>Billable Ground Instruction Hours</label>
                <input type="number" step="0.1" min="0" value={returnModal.billable_ground_instruction_hours} onChange={e => setReturnModal(f => ({ ...f, billable_ground_instruction_hours: e.target.value }))} />
              </div>
            </div>
            <div className="form-group">
              <label>Discrepancies / Squawks (optional)</label>
              <textarea rows={2} value={returnModal.discrepancies} onChange={e => setReturnModal(f => ({ ...f, discrepancies: e.target.value }))} placeholder="Anything the next pilot or maintenance should know about" />
            </div>
            {returnModal.discrepancies && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={returnModal.logSquawk} onChange={e => setReturnModal(f => ({ ...f, logSquawk: e.target.checked }))} />
                Also log this as an open squawk on {returnModal.dispatch.aircraft?.tail_number}
              </label>
            )}
            <div className="form-group">
              <label>Completion Notes (optional)</label>
              <textarea rows={2} value={returnModal.completion_notes} onChange={e => setReturnModal(f => ({ ...f, completion_notes: e.target.value }))} />
            </div>
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setReturnModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={returnModal.saving}>{returnModal.saving ? 'Returning…' : 'Return Aircraft'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {groundModal && (
        <Modal title="Standalone Ground Instruction" onClose={() => setGroundModal(null)} wide>
          <form onSubmit={submitGround} className="modal-form">
            {groundModal.error && <div className="form-error">{groundModal.error}</div>}
            <p style={{ color: 'var(--muted)', fontSize: 13 }}>No aircraft utilization is created for a ground instruction session.</p>
            <div className="form-row">
              <div className="form-group">
                <label>Student</label>
                <select value={groundModal.student_id} onChange={e => setGroundModal(f => ({ ...f, student_id: e.target.value }))} required>
                  <option value="">Select student</option>
                  {students.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Instructor</label>
                <select value={groundModal.instructor_id} onChange={e => setGroundModal(f => ({ ...f, instructor_id: e.target.value }))} required>
                  <option value="">Select instructor</option>
                  {instructors.map(i => <option key={i.id} value={i.id}>{i.full_name}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Hours</label>
                <input type="number" step="0.1" min="0.1" value={groundModal.hours} onChange={e => setGroundModal(f => ({ ...f, hours: e.target.value }))} required />
              </div>
            </div>
            <div className="form-group">
              <label>Link to Today's Reservation (optional)</label>
              <select value={groundModal.lesson_id} onChange={e => setGroundModal(f => ({ ...f, lesson_id: e.target.value }))}>
                <option value="">No reservation link</option>
                {reservationOptions.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Notes (optional)</label>
              <textarea rows={2} value={groundModal.notes} onChange={e => setGroundModal(f => ({ ...f, notes: e.target.value }))} />
            </div>
            {isAdmin && (
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                <input type="checkbox" checked={groundModal.is_zero_compensation} onChange={e => setGroundModal(f => ({ ...f, is_zero_compensation: e.target.checked }))} />
                Zero instructor compensation for this session (e.g. founder-taught) — the student is still billed normally
              </label>
            )}
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setGroundModal(null)}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={groundModal.saving}>{groundModal.saving ? 'Saving…' : 'Record Session'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {reviewModal && (
        <Modal title="Invoice Preview" onClose={() => setReviewModal(null)} wide>
          {reviewModal.error && <div className="form-error">{reviewModal.error}</div>}
          {!reviewModal.draft ? (
            <p className="empty-state">Could not compute an invoice preview: {reviewModal.error}</p>
          ) : (
            <>
              <div className="agenda-list">
                {reviewModal.draft.lineItemsPayload.map((li, i) => (
                  <div key={i} className="agenda-row" style={{ borderLeftColor: 'var(--gold)' }}>
                    <span>{li.description}</span>
                    <span style={{ fontWeight: 700 }}>{money(li.amountCents)}</span>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16, fontSize: 16, fontWeight: 700 }}>
                Total: {money(reviewModal.draft.totalCents)}
              </div>
              {reviewModal.draft.instructorComp && (
                <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 8 }}>
                  Instructor compensation: {money(reviewModal.draft.instructorComp.amountCents)} for {(reviewModal.draft.instructorComp.billableTenths / 10).toFixed(1)} hrs
                </p>
              )}
              {reviewModal.invoiceId && (
                <div className="status-badge status-badge--success" style={{ display: 'block', padding: '10px 14px', marginTop: 16, fontSize: 13 }}>
                  Draft invoice created{reviewModal.finalized ? ' and finalized.' : '.'}
                  {reviewModal.warning && <div style={{ marginTop: 4 }}>{reviewModal.warning}</div>}
                </div>
              )}
              <div className="modal-form__actions">
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                  <button type="button" className="btn-secondary" onClick={() => setReviewModal(null)}>Close</button>
                  {!reviewModal.invoiceId ? (
                    <button type="button" className="btn-primary-sm" disabled={reviewModal.saving} onClick={createDraftInvoice}>
                      {reviewModal.saving ? 'Creating…' : 'Create Draft Invoice'}
                    </button>
                  ) : !reviewModal.finalized ? (
                    <button type="button" className="btn-primary-sm" disabled={reviewModal.saving} onClick={finalizeInvoiceNow}>
                      {reviewModal.saving ? 'Finalizing…' : 'Finalize & Generate PDF'}
                    </button>
                  ) : null}
                </div>
              </div>
            </>
          )}
        </Modal>
      )}
    </Layout>
  )
}
