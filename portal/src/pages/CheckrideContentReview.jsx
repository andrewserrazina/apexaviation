import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import Layout from '../components/Layout'
import Modal from '../components/Modal'
import ContentBody from '../components/checkride/ContentBody'
import { CERTIFICATES, CERTIFICATE_KEYS } from '../../supabase/functions/_shared/checkridePrep'

const COLLECTIONS = ['questions', 'scenarios', 'oral_flows', 'quick_reference', 'binder', 'readiness', 'study_recommendations', 'element_guides']
const STATUSES = ['draft', 'in_review', 'changes_requested', 'approved', 'retired']
const PAGE = 50

export default function CheckrideContentReview() {
  const [filters, setFilters] = useState({ certificate_key: 'instrument_airplane', collection: 'questions', status: 'draft' })
  const [items, setItems] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState(null)
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    const { data, count, error: loadError } = await supabase
      .from('checkride_content_items')
      .select('id, item_key, version, status, body, review_notes, collection', { count: 'exact' })
      .match(filters)
      .order('item_key')
      .order('version')
      .range(page * PAGE, page * PAGE + PAGE - 1)
    setError(loadError?.message ?? '')
    setItems(data ?? [])
    setTotal(count ?? 0)
  }, [filters, page])

  useEffect(() => { load() }, [load])

  function setFilter(name, value) {
    setPage(0)
    setFilters((f) => ({ ...f, [name]: value }))
  }

  // One item at a time on purpose: approval means an instructor read it.
  async function decide(decision) {
    setBusy(true)
    const { data, error: reviewError } = await supabase.rpc('review_checkride_content', {
      p_item_id: open.id, p_decision: decision, p_notes: notes.trim() || null,
    })
    setBusy(false)
    if (reviewError) { setError(reviewError.message); return }
    setError('')
    setNotes('')
    setOpen(decision === 'in_review' ? { ...open, status: data.status } : null)
    load()
  }

  const select = (name, label, options, render = (v) => v.replace(/_/g, ' ')) => (
    <div className="form-group">
      <label htmlFor={`filter-${name}`}>{label}</label>
      <select id={`filter-${name}`} value={filters[name]} onChange={(e) => setFilter(name, e.target.value)}>
        {options.map((o) => <option key={o} value={o}>{render(o)}</option>)}
      </select>
    </div>
  )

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
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}
      <p>{total} item{total === 1 ? '' : 's'}</p>

      {items.map((item) => (
        <div key={item.id} className="activity-row">
          <div style={{ flex: 1 }}>
            <p className="activity-row__primary">{item.body.question ?? item.body.title}</p>
            <p className="activity-row__sub">{item.item_key} · v{item.version}{item.review_notes ? ` · ${item.review_notes}` : ''}</p>
          </div>
          <button className="btn-link" onClick={() => { setOpen(item); setNotes('') }}>Review</button>
        </div>
      ))}

      {total > PAGE && (
        <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
          <button className="btn-secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
          <button className="btn-secondary" disabled={(page + 1) * PAGE >= total} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}

      {open && (
        <Modal title={`${open.item_key} · v${open.version} · ${open.status.replace(/_/g, ' ')}`} onClose={() => setOpen(null)} wide>
          <ContentBody collection={open.collection} body={open.body} />
          {error && <div className="form-error" role="alert">{error}</div>}
          <div className="form-group">
            <label htmlFor="review-notes">Review notes (required to request changes)</label>
            <textarea id="review-notes" rows={3} style={{ width: '100%' }} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div className="modal-form__actions">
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
