import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import ContentBody from '../components/checkride/ContentBody'
import { analyzeQueue, areaCoverage, FLAGS } from '../lib/checkrideReviewFlags'
import { CERTIFICATES, CERTIFICATE_KEYS } from '../../supabase/functions/_shared/checkridePrep'

const COLLECTIONS = ['questions', 'scenarios', 'oral_flows', 'quick_reference', 'binder', 'readiness', 'study_recommendations']
const STATUSES = ['draft', 'in_review', 'changes_requested', 'approved', 'retired']
const PAGE = 50

export default function CheckrideContentReview() {
  const [filters, setFilters] = useState({ certificate_key: 'instrument_airplane', collection: 'questions', status: 'draft' })
  const [rows, setRows] = useState([])
  const [live, setLive] = useState([])
  const [flag, setFlag] = useState('')
  const [page, setPage] = useState(0)
  const [openId, setOpenId] = useState(null)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const { certificate_key: certificate, collection, status } = filters

  // Every item of the product and type, so duplicate checks and coverage see
  // all of them, not only the status being listed.
  const load = useCallback(async () => {
    const all = []
    for (let from = 0; ; from += 1000) {
      const { data, error: loadError } = await supabase
        .from('checkride_content_items')
        .select('id, item_key, version, status, body, review_notes, collection')
        .match({ certificate_key: certificate, collection })
        .order('item_key')
        .order('version')
        .range(from, from + 999)
      if (loadError) return { error: loadError.message, rows: [], live: [] }
      all.push(...(data ?? []))
      if ((data ?? []).length < 1000) break
    }
    let questions = []
    if (certificate === 'private_airplane' && collection === 'questions') {
      const { data, error: liveError } = await supabase.from('dpe_questions').select('id, question').eq('exam_type', 'private_pilot')
      if (liveError) return { error: liveError.message, rows: all, live: [] }
      questions = data ?? []
    }
    return { error: '', rows: all, live: questions }
  }, [certificate, collection])

  const apply = useCallback((result) => {
    setError(result.error)
    setRows(result.rows)
    setLive(result.live)
  }, [])

  useEffect(() => {
    let current = true
    setRows([])
    load().then((result) => { if (current) apply(result) })
    return () => { current = false }
  }, [load, apply])

  const analyzed = useMemo(() => analyzeQueue(rows, live), [rows, live])
  const queue = useMemo(
    () => analyzed.filter((i) => i.status === status && (!flag || i.flags.includes(flag))),
    [analyzed, status, flag],
  )
  const coverage = useMemo(() => areaCoverage(rows.filter((r) => r.status !== 'retired')), [rows])
  const open = analyzed.find((i) => i.id === openId) ?? null

  function setFilter(name, value) {
    setPage(0)
    setFlag('')
    setOpenId(null)
    setFilters((f) => ({ ...f, [name]: value }))
  }

  function show(id) {
    setOpenId(id)
    setNotes('')
    setError('')
  }

  // One item at a time on purpose: approval means an instructor read it.
  async function decide(decision) {
    const position = queue.findIndex((i) => i.id === open.id)
    const next = queue[position + 1]?.id ?? null
    setBusy(true)
    const { error: reviewError } = await supabase.rpc('review_checkride_content', {
      p_item_id: open.id, p_decision: decision, p_notes: notes.trim() || null,
    })
    if (reviewError) { setBusy(false); setError(reviewError.message); return }
    const result = await load()
    setBusy(false)
    apply(result)
    setNotes('')
    // Starting a review stays on the item; a decision moves to the next one.
    if (decision !== 'in_review') setOpenId(next)
  }

  const select = (name, label, options, render = (v) => v.replace(/_/g, ' ')) => (
    <div className="form-group">
      <label htmlFor={`filter-${name}`}>{label}</label>
      <select id={`filter-${name}`} value={filters[name]} onChange={(e) => setFilter(name, e.target.value)}>
        {options.map((o) => <option key={o} value={o}>{render(o)}</option>)}
      </select>
    </div>
  )

  const position = open ? queue.findIndex((i) => i.id === open.id) : -1

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h2 className="page-title">Checkride Content Review</h2>
          <p className="page-sub">Nothing reaches students until you approve it and the product is released.</p>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        {select('certificate_key', 'Product', CERTIFICATE_KEYS, (k) => CERTIFICATES[k].title)}
        {select('collection', 'Type', COLLECTIONS)}
        {select('status', 'Status', STATUSES)}
        <div className="form-group">
          <label htmlFor="filter-flag">Automated check</label>
          <select id="filter-flag" value={flag} onChange={(e) => { setFlag(e.target.value); setPage(0) }}>
            <option value="">All items, highest priority first</option>
            {Object.entries(FLAGS).map(([key, f]) => (
              <option key={key} value={key}>{f.label} ({analyzed.filter((i) => i.status === status && i.flags.includes(key)).length})</option>
            ))}
          </select>
        </div>
      </div>

      {coverage.length > 0 && (
        <details>
          <summary>Approved coverage by ACS area</summary>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Area</th><th>Approved</th><th>Items</th></tr></thead>
              <tbody>{coverage.map((c) => <tr key={c.area}><td>{c.area}</td><td>{c.approved}</td><td>{c.total}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}

      {error && !open && <div className="form-error" role="alert">{error}</div>}
      <p>{queue.length} item{queue.length === 1 ? '' : 's'}. Checks only order the queue; a clean result is not an approval.</p>

      {queue.slice(page * PAGE, (page + 1) * PAGE).map((item) => (
        <div key={item.id} className="activity-row">
          <div style={{ flex: 1 }}>
            <p className="activity-row__primary">{item.body.question ?? item.body.title}</p>
            <p className="activity-row__sub">
              Tier {item.tier} · {item.item_key} · v{item.version}
              {item.flags.length ? ` · ${item.flags.map((f) => FLAGS[f].label).join(', ')}` : ''}
              {item.review_notes ? ` · ${item.review_notes}` : ''}
            </p>
          </div>
          <button className="btn-link" onClick={() => show(item.id)}>Review</button>
        </div>
      ))}

      {queue.length > PAGE && (
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn-secondary" disabled={(page + 1) * PAGE >= queue.length} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      {open && (
        <Modal title={`${open.item_key} · v${open.version} · ${open.status.replace(/_/g, ' ')}`} onClose={() => setOpenId(null)} wide>
          {open.flags.length > 0 && (
            <p>
              <strong>Check:</strong> {open.flags.map((f) => FLAGS[f].label).join('; ')}
              {open.related.length ? ` (similar: ${open.related.join(', ')})` : ''}
            </p>
          )}
          <ContentBody collection={open.collection} body={open.body} />
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="form-group">
            <label htmlFor="review-notes">Review notes (required to request changes)</label>
            <textarea id="review-notes" rows={3} style={{ width: '100%' }} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="modal-form__actions">
            {position >= 0 && position + 1 < queue.length && (
              <button className="btn-secondary" disabled={busy} onClick={() => show(queue[position + 1].id)}>Skip to next</button>
            )}
            {['draft', 'changes_requested'].includes(open.status) && (
              <button className="btn-primary-sm" disabled={busy} onClick={() => decide('in_review')}>Start review</button>
            )}
            {open.status === 'in_review' && (
              <>
                <button className="btn-secondary" disabled={busy || !notes.trim()} onClick={() => decide('changes_requested')}>Request changes</button>
                <button className="btn-primary-sm" disabled={busy} onClick={() => decide('approved')}>Approve</button>
              </>
            )}
            {open.status === 'approved' && (
              <button className="btn-danger" disabled={busy} onClick={() => decide('retired')}>Retire</button>
            )}
          </div>
        </Modal>
      )}
    </Layout>
  )
}
