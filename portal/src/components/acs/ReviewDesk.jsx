// Admin-only instructor review desk (APEX-ACS-004). Prioritises what to read,
// shows what was and was not checked against source text, and tracks what
// changed between versions. Approval is one item at a time through the same
// review_checkride_content() RPC the review page uses, and the Approve button
// stays disabled until the instructor confirms the checklist. Nothing here
// approves, releases or publishes anything on its own.
import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import Modal from '../Modal'
import ContentBody from '../checkride/ContentBody'
import { supabase } from '../../lib/supabase'
import resolutions from '../../../../content/acs-sources/resolutions.json'
import { APPROVAL_CHECKLIST, DEFAULT_FILTERS, buildReviewRows, filterRows, sortByPriority } from '../../lib/acs/reviewDesk'

const STATE_LABEL = { text_checked: 'Checked against text (ACS-004)', index_only: 'Exists in index; text not re-checked' }

function Select({ id, label, value, onChange, options }) {
  return (
    <div className="acs-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </div>
  )
}

export default function ReviewDesk({ programKey, areas }) {
  const uid = useId()
  const [rows, setRows] = useState([])
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [open, setOpen] = useState(null)
  const [notes, setNotes] = useState('')
  const [checked, setChecked] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error: e } = await supabase
      .from('checkride_content_items')
      .select('id, item_key, version, status, body, review_notes, collection')
      .eq('certificate_key', programKey)
      .order('item_key').order('version').limit(2000)
    setError(e?.message ?? '')
    setRows(data ?? [])
    setLoading(false)
  }, [programKey])
  useEffect(() => { load() }, [load])

  const desk = useMemo(() => buildReviewRows(rows, resolutions), [rows])
  const visible = useMemo(() => sortByPriority(filterRows(desk, filters)), [desk, filters])
  const set = (name) => (value) => setFilters((f) => ({ ...f, [name]: value }))

  function openRow(r) { setOpen(r); setNotes(''); setChecked({}); setError('') }

  async function decide(decision) {
    setBusy(true)
    const { data, error: e } = await supabase.rpc('review_checkride_content', { p_item_id: open.id, p_decision: decision, p_notes: notes.trim() || null })
    setBusy(false)
    if (e) { setError(e.message); return }
    setNotes(''); setChecked({})
    setOpen(decision === 'in_review' ? { ...open, status: data.status } : null)
    load()
  }

  const allChecked = APPROVAL_CHECKLIST.every((c) => checked[c.id])
  const counts = useMemo(() => ({
    open: desk.filter((r) => ['draft', 'in_review', 'changes_requested'].includes(r.status)).length,
    conflicts: desk.filter((r) => r.conflicts.length && !['approved', 'retired'].includes(r.status)).length,
  }), [desk])

  return (
    <section className="acs-section" aria-labelledby={`${uid}-title`}>
      <h3 className="acs-section__title" id={`${uid}-title`}>Instructor review desk</h3>
      <p className="acs-section__note">
        {counts.open} items await review, {counts.conflicts} with a known source conflict. Sorted by a visible priority score. Approval is always one item at a time and never automatic.
      </p>
      <div className="acs-filters" role="group" aria-label="Review filters">
        <Select id={`${uid}-status`} label="Status" value={filters.status} onChange={set('status')} options={[['open', 'Awaiting review'], ['all', 'All'], ['draft', 'Draft'], ['in_review', 'In review'], ['changes_requested', 'Changes requested'], ['approved', 'Approved'], ['retired', 'Retired']]} />
        <Select id={`${uid}-coll`} label="Type" value={filters.collection} onChange={set('collection')} options={[['all', 'All types'], ['questions', 'Questions'], ['scenarios', 'Scenarios'], ['oral_flows', 'Oral flows'], ['element_guides', 'Element guides'], ['quick_reference', 'Quick reference'], ['binder', 'Binder'], ['study_recommendations', 'Study recommendations']]} />
        <Select id={`${uid}-area`} label="Area" value={filters.area} onChange={set('area')} options={[['all', 'All areas'], ...areas.map((a) => [a.area, `${a.area}. ${a.title}`])]} />
        <Select id={`${uid}-flag`} label="Flag" value={filters.flag} onChange={set('flag')} options={[['all', 'Any'], ['conflict', 'Known source conflict'], ['unresolved', 'Unresolved source gap'], ['unchecked_sources', 'Sources not text-checked'], ['revised', 'Changed since previous version']]} />
        <div className="acs-field">
          <label htmlFor={`${uid}-q`}>Search</label>
          <input id={`${uid}-q`} type="search" value={filters.q} onChange={(e) => set('q')(e.target.value)} placeholder="Item key, title or ACS code" />
        </div>
      </div>
      {error && !open && <p role="alert" className="form-error">{error}</p>}
      {loading ? <p>Loading review queue…</p> : !visible.length ? <p>Nothing matches these filters. Content only appears here after the seed SQL has been applied.</p> : (
        <ol className="acs-review-list" aria-label="Review queue">
          {visible.slice(0, 100).map((r) => (
            <li key={r.id}>
              <button type="button" className="acs-review-row" onClick={() => openRow(r)}>
                <span className="acs-code">{r.item_key}</span>
                <span className="acs-review-row__title">{r.body?.title ?? r.body?.question ?? r.body?.learning_objective ?? r.collection}</span>
                <span className="acs-review-row__meta">v{r.version} · {r.status.replace(/_/g, ' ')} · priority {r.priority.score}</span>
                {r.conflicts.length > 0 && <span className="badge badge-danger">source conflict</span>}
              </button>
            </li>
          ))}
        </ol>
      )}
      {visible.length > 100 && <p className="acs-section__note">Showing the first 100 of {visible.length}. Narrow the filters to see the rest.</p>}

      {open && (
        <Modal title={`${open.item_key} · v${open.version} · ${open.status.replace(/_/g, ' ')}`} onClose={() => setOpen(null)} wide>
          {open.priority.reasons.length > 0 && <p className="acs-notice"><strong>Why this is ranked here:</strong> {open.priority.reasons.join('; ')}.</p>}
          {open.conflicts.map((c, i) => (
            <p key={i} className="acs-notice acs-notice--preview" role="note"><strong>Source conflict ({c.field}):</strong> {c.issue} <em>Proposed: {c.proposal}</em></p>
          ))}
          {open.unresolved.map((u, i) => <p key={i} className="acs-notice acs-notice--preview" role="note"><strong>Unresolved:</strong> {u.detail}</p>)}
          <h4>Source verification</h4>
          <ul>{open.checks.map((c) => <li key={c.ref}><span className="acs-code">{c.ref}</span> — {STATE_LABEL[c.state]}</li>)}</ul>
          {open.checkedAgainst && <p className="acs-section__note">Checked: {open.checkedAgainst}</p>}
          {open.revision.changed.length > 0 && <p><strong>Changed since v{open.revision.version - 1}:</strong> {open.revision.changed.join(', ')}</p>}
          <ContentBody collection={open.collection} body={open.body} />
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="form-group">
            <label htmlFor={`${uid}-notes`}>Review notes (required to request changes)</label>
            <textarea id={`${uid}-notes`} rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {open.status === 'in_review' && (
            <fieldset className="acs-checklist">
              <legend>Before approving</legend>
              {APPROVAL_CHECKLIST.map((c) => (
                <label key={c.id}><input type="checkbox" checked={!!checked[c.id]} onChange={(e) => setChecked((x) => ({ ...x, [c.id]: e.target.checked }))} /> {c.label}</label>
              ))}
            </fieldset>
          )}
          <div className="modal-form__actions">
            {['draft', 'changes_requested'].includes(open.status) && <button className="btn-primary-sm" disabled={busy} onClick={() => decide('in_review')}>Start review</button>}
            {open.status === 'in_review' && (
              <>
                <button className="btn-secondary" disabled={busy || !notes.trim()} onClick={() => decide('changes_requested')}>Request changes</button>
                <button className="btn-primary-sm" disabled={busy || !allChecked} onClick={() => decide('approved')}>Approve this item</button>
              </>
            )}
          </div>
        </Modal>
      )}
    </section>
  )
}
