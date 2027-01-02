import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { useSelectedStudent } from '../context/SelectedStudentContext'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import { sendAdminEmail } from '../lib/email'

const CERT_OPTIONS = ['None', 'Student Pilot', 'Private Pilot', 'Instrument Rating', 'Commercial Pilot', 'ATP']
const STUDENT_TYPE_OPTIONS = [
  { value: 'apex_advantage', label: 'Apex Advantage' },
  { value: 'flight_student', label: 'Flight Student' },
]
// Same three options as the Broadcast page's "Send To" filter, so
// "how many people is this" and "here's exactly who that is" always
// agree with each other.
const TYPE_FILTER_OPTIONS = [
  { value: 'all', label: 'All Students' },
  { value: 'flight_student', label: 'Flight Students' },
  { value: 'apex_advantage', label: 'Apex Advantage Students' },
]

const BLANK_EDIT = { full_name: '', email: '', certificate_status: 'None', medical_expiry: '' }
const BLANK_CREATE = { full_name: '', email: '', password: '', student_type: 'apex_advantage', certificate_status: 'None', medical_expiry: '' }

// Quotes a field only when it actually needs it (contains a comma, quote,
// or newline) -- doubling any embedded quote per the CSV spec (RFC 4180),
// rather than blanket-quoting every field, which is easier to read as a
// diff but not required.
function csvField(value) {
  if (value == null) return ''
  const s = String(value)
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

function downloadCsv(rows, columns, filename) {
  const lines = [columns.map(c => csvField(c.label)).join(',')]
  for (const row of rows) lines.push(columns.map(c => csvField(c.get(row))).join(','))
  // ﻿ (UTF-8 BOM) so Excel opens accented names and the ✈️-style
  // characters elsewhere in this app correctly instead of guessing an
  // 8-bit encoding -- a real problem for a roster with names like
  // "Muhammad Yassin" or "Sebastián Díaz" otherwise.
  const blob = new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

export default function Students() {
  const { profile } = useAuth()
  const navigate = useNavigate()
  const { setSelectedStudentId } = useSelectedStudent()
  const [students, setStudents] = useState([])
  const [syllabi, setSyllabi] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState(BLANK_EDIT)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  // Enrollment modal
  const [enrollModal, setEnrollModal] = useState(null) // { student }
  const [enrollments, setEnrollments] = useState([]) // current student_syllabi for selected student
  const [enrollSaving, setEnrollSaving] = useState(false)

  // Email modal
  const [emailModal, setEmailModal] = useState(null) // { student }
  const [emailForm, setEmailForm] = useState({ subject: '', message: '', isHtml: false })
  const [emailSending, setEmailSending] = useState(false)
  const [emailError, setEmailError] = useState('')
  const [emailSent, setEmailSent] = useState(false)

  async function load() {
    setError('')
    // logbook_entries has two FKs to profiles (student_id and
    // instructor_id) -- PostgREST can't auto-resolve which one to embed
    // through without this hint, and errors the whole query out (which
    // silently rendered as an empty student list before this fix, since
    // the error was never checked).
    const [{ data: s, error: studentsError }, { data: sy }] = await Promise.all([
      supabase.from('profiles').select('*, logbook_entries!student_id(duration_hours)').eq('role', 'student').order('full_name'),
      supabase.from('syllabi').select('id, name').order('name'),
    ])
    if (studentsError) setError(studentsError.message)
    setStudents(s ?? [])
    setSyllabi(sy ?? [])
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const filtered = students.filter(s =>
    (typeFilter === 'all' || (s.student_type ?? 'apex_advantage') === typeFilter) &&
    (s.full_name?.toLowerCase().includes(search.toLowerCase()) ||
     s.email?.toLowerCase().includes(search.toLowerCase()))
  )

  function totalHours(student) {
    return (student.logbook_entries ?? []).reduce((sum, e) => sum + (e.duration_hours ?? 0), 0).toFixed(1)
  }

  // Exports exactly the rows the table is currently showing (search +
  // type filter both apply) -- what you see is what you get, same
  // principle as the Broadcast page's recipient count matching who it
  // actually sends to.
  function handleExport() {
    const columns = [
      { label: 'Full Name', get: s => s.full_name },
      { label: 'Email', get: s => s.email },
      { label: 'Type', get: s => STUDENT_TYPE_OPTIONS.find(o => o.value === (s.student_type ?? 'apex_advantage'))?.label ?? s.student_type },
      { label: 'Certificate Status', get: s => s.certificate_status ?? 'None' },
      { label: 'Medical Expiry', get: s => s.medical_expiry },
      { label: 'Total Flight Hours', get: s => totalHours(s) },
      { label: 'Checkride Prep Unlocked', get: s => s.checkride_prep_unlocked ? 'Yes' : 'No' },
      { label: 'Training Stage', get: s => s.training_stage },
      { label: 'Checkride Timing', get: s => s.checkride_timing },
      { label: 'Signed Up', get: s => s.created_at ? new Date(s.created_at).toLocaleDateString() : '' },
      { label: 'Last Active in Portal', get: s => s.portal_last_active_at ? new Date(s.portal_last_active_at).toLocaleDateString() : '' },
    ]
    const scope = TYPE_FILTER_OPTIONS.find(o => o.value === typeFilter)?.label.toLowerCase().replace(/\s+/g, '_') ?? 'students'
    downloadCsv(filtered, columns, `apex_${scope}_${new Date().toISOString().slice(0, 10)}.csv`)
  }

  function openCreate() {
    setForm(BLANK_CREATE)
    setFormError('')
    setModal({ mode: 'create' })
  }

  function openEdit(student) {
    setForm({
      full_name: student.full_name ?? '',
      email: student.email ?? '',
      certificate_status: student.certificate_status ?? 'None',
      medical_expiry: student.medical_expiry ?? '',
    })
    setFormError('')
    setModal({ mode: 'edit', student })
  }

  async function openEnroll(student) {
    const { data } = await supabase.from('student_syllabi').select('syllabus_id').eq('student_id', student.id)
    setEnrollments((data ?? []).map(e => e.syllabus_id))
    setEnrollModal({ student })
  }

  // Carries the picked student into whichever page shares the selected-
  // student context (Training Records and its adjacent tools, Billing,
  // Documents) so picking someone here is the same as picking them there.
  function jumpTo(student, path) {
    setSelectedStudentId(student.id)
    navigate(path)
  }

  function openEmail(student) {
    setEmailForm({ subject: '', message: '', isHtml: false })
    setEmailError('')
    setEmailSent(false)
    setEmailModal({ student })
  }

  async function handleSendEmail(e) {
    e.preventDefault()
    setEmailSending(true)
    setEmailError('')
    try {
      const { failed, cooldown, skipped } = await sendAdminEmail({
        recipients: [{ id: emailModal.student.id, email: emailModal.student.email }],
        subject: emailForm.subject,
        message: emailForm.message,
        senderId: profile.id,
        isHtml: emailForm.isHtml,
      })
      if (failed > 0) throw new Error('The email failed to send. Please try again.')
      if (cooldown > 0) throw new Error('Not sent: this student already received a marketing email in the last 24 hours.')
      if (skipped > 0) throw new Error('Not sent: this student has opted out or has no email on file.')
      setEmailSent(true)
    } catch (err) {
      setEmailError(err.message)
    } finally {
      setEmailSending(false)
    }
  }

  function closeModal() { setModal(null); setFormError('') }

  async function handleCreate(e) {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    const { data: { session: adminSession } } = await supabase.auth.getSession()
    const { data, error } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { full_name: form.full_name } },
    })
    if (adminSession) await supabase.auth.setSession({ access_token: adminSession.access_token, refresh_token: adminSession.refresh_token })
    if (error) { setSaving(false); setFormError(error.message); return }
    if (data.user) {
      await supabase.from('profiles').update({
        full_name: form.full_name,
        role: 'student',
        student_type: form.student_type,
        certificate_status: form.certificate_status || null,
        medical_expiry: form.medical_expiry || null,
      }).eq('id', data.user.id)
    }
    setSaving(false)
    closeModal()
    load()
  }

  async function handleSave(e) {
    e.preventDefault()
    setSaving(true)
    setFormError('')
    const { error } = await supabase.from('profiles').update({
      full_name: form.full_name,
      certificate_status: form.certificate_status || null,
      medical_expiry: form.medical_expiry || null,
    }).eq('id', modal.student.id)
    setSaving(false)
    if (error) { setFormError(error.message); return }
    closeModal()
    load()
  }

  async function handleEnrollSave() {
    setEnrollSaving(true)
    const studentId = enrollModal.student.id

    // Get existing
    const { data: existing } = await supabase.from('student_syllabi').select('syllabus_id').eq('student_id', studentId)
    const existingIds = (existing ?? []).map(e => e.syllabus_id)

    // Insert new
    const toAdd = enrollments.filter(id => !existingIds.includes(id))
    const toRemove = existingIds.filter(id => !enrollments.includes(id))

    if (toAdd.length) {
      await supabase.from('student_syllabi').insert(toAdd.map(syllabus_id => ({ student_id: studentId, syllabus_id })))
    }
    if (toRemove.length) {
      for (const sid of toRemove) {
        await supabase.from('student_syllabi').delete().eq('student_id', studentId).eq('syllabus_id', sid)
      }
    }

    setEnrollSaving(false)
    setEnrollModal(null)
  }

  async function updateStudentType(student, studentType) {
    await supabase.from('profiles').update({ student_type: studentType }).eq('id', student.id)
    setStudents(prev => prev.map(s => s.id === student.id ? { ...s, student_type: studentType } : s))
  }

  function toggleEnroll(syllabusId) {
    setEnrollments(prev =>
      prev.includes(syllabusId) ? prev.filter(id => id !== syllabusId) : [...prev, syllabusId]
    )
  }

  function field(key, value) { setForm(f => ({ ...f, [key]: value })) }

  const certExpiring = (exp) => {
    if (!exp) return false
    const days = (new Date(exp) - new Date()) / 86400000
    return days >= 0 && days <= 60
  }

  return (
    <Layout>
      <div className="page-header">
        <h2 className="page-title">Students</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <input className="search-input" type="search" placeholder="Search students…" value={search} onChange={e => setSearch(e.target.value)} />
          <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}>
            {TYPE_FILTER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <button className="btn-secondary" onClick={handleExport} disabled={filtered.length === 0}>
            Export CSV ({filtered.length})
          </button>
          <button className="btn-primary-sm" onClick={openCreate}>+ Add Student</button>
        </div>
      </div>

      {error && <div className="form-error">{error}</div>}

      {loading ? <p className="empty-state">Loading…</p> : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Type</th>
                <th>Certificate</th>
                <th>Medical Expiry</th>
                <th>Total Hours</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="empty-state">No students found.</td></tr>
              ) : filtered.map(s => (
                <tr key={s.id}>
                  <td><strong>{s.full_name}</strong></td>
                  <td>{s.email}</td>
                  <td>
                    <select value={s.student_type ?? 'apex_advantage'} onChange={e => updateStudentType(s, e.target.value)}>
                      {STUDENT_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  </td>
                  <td><span className="badge">{s.certificate_status ?? 'None'}</span></td>
                  <td>
                    {s.medical_expiry
                      ? <span style={{ color: certExpiring(s.medical_expiry) ? '#fbbf24' : 'inherit' }}>
                          {new Date(s.medical_expiry).toLocaleDateString()}
                          {certExpiring(s.medical_expiry) && ' ⚠'}
                        </span>
                      : '—'}
                  </td>
                  <td>{totalHours(s)} hrs</td>
                  <td>
                    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                      <button className="btn-link" onClick={() => openEdit(s)}>Edit</button>
                      <button className="btn-link" onClick={() => openEnroll(s)}>Syllabi</button>
                      <button className="btn-link" onClick={() => openEmail(s)}>Email</button>
                      {(s.student_type ?? 'apex_advantage') === 'flight_student' && (
                        <button className="btn-link" onClick={() => jumpTo(s, '/training-records')}>Training Record →</button>
                      )}
                      <button className="btn-link" onClick={() => jumpTo(s, '/billing')}>Billing →</button>
                      <button className="btn-link" onClick={() => jumpTo(s, '/documents')}>Documents →</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal?.mode === 'create' && (
        <Modal title="Add Student" onClose={closeModal}>
          <form onSubmit={handleCreate} className="modal-form">
            {formError && <div className="form-error">{formError}</div>}
            <div className="form-row">
              <div className="form-group">
                <label>Full Name</label>
                <input type="text" value={form.full_name} onChange={e => field('full_name', e.target.value)} required placeholder="Jane Smith" />
              </div>
              <div className="form-group">
                <label>Email</label>
                <input type="email" value={form.email} onChange={e => field('email', e.target.value)} required placeholder="jane@example.com" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Temporary Password</label>
                <input type="password" value={form.password} onChange={e => field('password', e.target.value)} required placeholder="Min 6 characters" minLength={6} />
              </div>
              <div className="form-group">
                <label>Student Type</label>
                <select value={form.student_type} onChange={e => field('student_type', e.target.value)}>
                  {STUDENT_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label>Certificate Status</label>
                <select value={form.certificate_status} onChange={e => field('certificate_status', e.target.value)}>
                  {CERT_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Medical Expiry</label>
                <input type="date" value={form.medical_expiry} onChange={e => field('medical_expiry', e.target.value)} />
              </div>
            </div>
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={closeModal}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={saving}>{saving ? 'Creating…' : 'Create Student'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {modal?.mode === 'edit' && (
        <Modal title="Edit Student" onClose={closeModal}>
          <form onSubmit={handleSave} className="modal-form">
            {formError && <div className="form-error">{formError}</div>}
            <div className="form-group">
              <label>Full Name</label>
              <input type="text" value={form.full_name} onChange={e => field('full_name', e.target.value)} required />
            </div>
            <div className="form-group">
              <label>Email</label>
              <input type="email" value={form.email} disabled className="input-disabled" />
            </div>
            <div className="form-group">
              <label>Certificate Status</label>
              <select value={form.certificate_status} onChange={e => field('certificate_status', e.target.value)}>
                {CERT_OPTIONS.map(o => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div className="form-group">
              <label>Medical Expiry</label>
              <input type="date" value={form.medical_expiry} onChange={e => field('medical_expiry', e.target.value)} />
            </div>
            <div className="modal-form__actions">
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={closeModal}>Cancel</button>
                <button type="submit" className="btn-primary-sm" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {enrollModal && (
        <Modal title={`Syllabus Enrollment — ${enrollModal.student.full_name}`} onClose={() => setEnrollModal(null)}>
          <div className="modal-form">
            <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>
              Toggle syllabi to enroll or unenroll this student. Progress is preserved when re-enrolling.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {syllabi.length === 0 ? (
                <p className="empty-state">No syllabi created yet.</p>
              ) : syllabi.map(sy => (
                <label key={sy.id} className="enroll-row">
                  <input
                    type="checkbox"
                    checked={enrollments.includes(sy.id)}
                    onChange={() => toggleEnroll(sy.id)}
                  />
                  <span>{sy.name}</span>
                </label>
              ))}
            </div>
            <div className="modal-form__actions" style={{ marginTop: 20 }}>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button type="button" className="btn-secondary" onClick={() => setEnrollModal(null)}>Cancel</button>
                <button type="button" className="btn-primary-sm" disabled={enrollSaving} onClick={handleEnrollSave}>
                  {enrollSaving ? 'Saving…' : 'Save Enrollment'}
                </button>
              </div>
            </div>
          </div>
        </Modal>
      )}

      {emailModal && (
        <Modal title={`Email ${emailModal.student.full_name}`} onClose={() => setEmailModal(null)}>
          {emailSent ? (
            <div className="modal-form">
              <div className="form-success">Email sent to {emailModal.student.email}.</div>
              <div className="modal-form__actions" style={{ marginTop: 16 }}>
                <div style={{ marginLeft: 'auto' }}>
                  <button type="button" className="btn-primary-sm" onClick={() => setEmailModal(null)}>Done</button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSendEmail} className="modal-form">
              {emailError && <div className="form-error">{emailError}</div>}
              <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 16 }}>
                Sends directly to {emailModal.student.email}.
              </p>
              <div className="form-group">
                <label>Subject</label>
                <input type="text" value={emailForm.subject} onChange={e => setEmailForm(f => ({ ...f, subject: e.target.value }))} required placeholder="e.g. Following up on your last lesson" />
              </div>
              <div className="form-group">
                <label>Message</label>
                <textarea
                  value={emailForm.message}
                  onChange={e => setEmailForm(f => ({ ...f, message: e.target.value }))}
                  rows={6}
                  required
                  placeholder={emailForm.isHtml ? '<p>Write your HTML…</p>' : 'Write your message…'}
                  style={emailForm.isHtml ? { fontFamily: 'monospace', fontSize: 13 } : undefined}
                />
              </div>
              <div className="form-group">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input type="checkbox" checked={emailForm.isHtml} onChange={e => setEmailForm(f => ({ ...f, isHtml: e.target.checked }))} />
                  This message is HTML
                </label>
              </div>
              {emailForm.isHtml && emailForm.message && (
                <div className="form-group">
                  <label>Preview</label>
                  <iframe
                    title="Email HTML preview"
                    srcDoc={emailForm.message}
                    sandbox=""
                    style={{ width: '100%', height: 200, border: '1px solid var(--border, #333)', borderRadius: 6, background: '#fff' }}
                  />
                </div>
              )}
              <div className="modal-form__actions">
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                  <button type="button" className="btn-secondary" onClick={() => setEmailModal(null)}>Cancel</button>
                  <button type="submit" className="btn-primary-sm" disabled={emailSending}>{emailSending ? 'Sending…' : 'Send Email'}</button>
                </div>
              </div>
            </form>
          )}
        </Modal>
      )}
    </Layout>
  )
}
