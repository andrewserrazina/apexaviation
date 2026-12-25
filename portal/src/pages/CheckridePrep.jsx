import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import '../components/acs/acs.css'
import Layout from '../components/Layout'
import ContentBody, { QuestionAnswer } from '../components/checkride/ContentBody'
import BinderSection from '../components/checkride/BinderSection'
import { useAuth } from '../context/AuthContext'
import { invokeCheckridePrep, loadStudentRecords, saveBinderEntry, saveRating } from '../lib/checkridePrepClient'
import { computeReadiness } from '../../supabase/functions/_shared/checkridePrep'

const TABS = [
  ['questions', 'Oral questions'], ['scenarios', 'Scenarios'], ['oral', 'Simulated oral'],
  ['quick_reference', 'Quick reference'], ['binder', 'Binder'], ['readiness', 'Readiness'],
]
const RATINGS = [['needs_work', 'Needs work'], ['partial', 'Partly there'], ['confident', 'Confident']]
const EMPTY = { items: [], progress: [], binder: [], preview: false }

export default function CheckridePrep() {
  const { user } = useAuth()
  const [products, setProducts] = useState([])
  const [certificate, setCertificate] = useState('')
  const [tab, setTab] = useState('questions')
  const [data, setData] = useState(EMPTY)
  const [error, setError] = useState('')

  useEffect(() => {
    invokeCheckridePrep('catalog')
      .then(({ products: list }) => {
        setProducts(list)
        setCertificate(list.find((p) => p.unlocked)?.certificateKey ?? '')
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    if (!certificate) return undefined
    let current = true
    setData(EMPTY) // never show one certificate's records under another
    setError('')
    Promise.all([invokeCheckridePrep('content', { certificateKey: certificate }), loadStudentRecords(user.id, certificate)])
      .then(([content, records]) => { if (current) setData({ ...records, items: content.items, preview: content.preview }) })
      .catch((e) => { if (current) setError(e.message) })
    return () => { current = false }
  }, [certificate, user.id])

  const of = (collection) => data.items.filter((i) => i.collection === collection)

  async function rate(itemKey, rating) {
    const previous = data.progress.find((p) => p.item_key === itemKey)
    const row = { item_key: itemKey, self_rating: rating, times_practiced: (previous?.times_practiced ?? 0) + 1 }
    try {
      await saveRating(user.id, certificate, itemKey, rating, row.times_practiced)
      setData((d) => ({ ...d, progress: [...d.progress.filter((p) => p.item_key !== itemKey), row] }))
    } catch (e) { setError(e.message) }
  }

  async function saveEntry(sectionKey, entryKey, value) {
    try {
      await saveBinderEntry(user.id, certificate, sectionKey, entryKey, value)
      setData((d) => ({
        ...d,
        binder: [...d.binder.filter((b) => b.section_key !== sectionKey || b.entry_key !== entryKey), { section_key: sectionKey, entry_key: entryKey, value }],
      }))
    } catch (e) { setError(e.message) }
  }

  const readiness = computeReadiness(of('questions').map((q) => ({ item_key: q.key, acs: q.body.acs })), data.progress)
  const criteria = of('readiness')
  const study = of('study_recommendations')

  return (
    <Layout>
      <div className="page-header">
        <div>
          <h2 className="page-title">Checkride Prep</h2>
          <p className="page-sub">{data.preview ? 'Admin preview: includes content not yet approved.' : 'Train Beyond the Checkride.'}</p>
        </div>
      </div>

      <nav aria-label="Certificate or rating" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        {products.map((p) => (
          <button key={p.certificateKey} disabled={!p.unlocked} aria-pressed={p.certificateKey === certificate}
            className={p.certificateKey === certificate ? 'btn-primary-sm' : 'btn-secondary'}
            onClick={() => setCertificate(p.certificateKey)}>
            {p.title}
          </button>
        ))}
      </nav>
      <nav aria-label="Study section" style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 20 }}>
        {TABS.map(([key, label]) => (
          <button key={key} aria-pressed={tab === key} className={tab === key ? 'btn-primary-sm' : 'btn-secondary'} onClick={() => setTab(key)}>{label}</button>
        ))}
      </nav>

      {error && <div className="form-error" role="alert">{error}</div>}

      {tab === 'questions' && of('questions').map((q) => {
        const rating = data.progress.find((p) => p.item_key === q.key)?.self_rating
        return (
          <details className="card" key={q.key}>
            <summary>{q.body.question}{rating ? ` · ${rating.replace('_', ' ')}` : ''}</summary>
            <p className="acs-chips" aria-label="ACS elements">
              {(q.body.acs ?? []).map((code) => (
                <Link key={code} className="acs-code" to={`/acs/${certificate}/element/${encodeURIComponent(code)}`}>{code}</Link>
              ))}
            </p>
            <QuestionAnswer body={q.body} />
            <div role="group" aria-label="How well did you answer?" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {RATINGS.map(([value, label]) => (
                <button key={value} aria-pressed={rating === value} className={rating === value ? 'btn-primary-sm' : 'btn-secondary'} onClick={() => rate(q.key, value)}>{label}</button>
              ))}
            </div>
          </details>
        )
      })}

      {(tab === 'scenarios' || tab === 'quick_reference') && of(tab).map((i) => (
        <div className="card" key={i.key}><ContentBody collection={tab} body={i.body} /></div>
      ))}

      {tab === 'oral' && certificate && <SimulatedOral key={certificate} certificateKey={certificate} />}

      {tab === 'binder' && of('binder').map((i) => (
        <BinderSection key={i.key} sectionKey={i.key} body={i.body} entries={data.binder} onSave={saveEntry} />
      ))}

      {tab === 'readiness' && (
        <>
          <p>These are study-coverage indicators from your own ratings. They do not predict a checkride result.</p>
          {readiness.map((row) => (
            <div className="card" key={row.area}>
              <h3 className="card__title">Area {row.area}: {row.status.replace(/_/g, ' ')}</h3>
              <p>{row.practiced} of {row.total} practiced · {row.confident} confident · {row.needsWork} need work</p>
              {[...criteria, ...study].filter((c) => c.body.area === row.area).map((c) => (
                <ContentBody key={c.key} collection={c.collection} body={c.body} />
              ))}
            </div>
          ))}
        </>
      )}
    </Layout>
  )
}

function SimulatedOral({ certificateKey }) {
  const [sessionId, setSessionId] = useState(null)
  const [turns, setTurns] = useState([])
  const [debrief, setDebrief] = useState(null)
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function send(action, payload, mine) {
    setBusy(true)
    setError('')
    try {
      const reply = await invokeCheckridePrep(action, payload)
      setSessionId(reply.sessionId)
      setTurns((t) => [...t, ...(mine ? [{ who: 'You', text: mine }] : []), { who: 'Examiner', text: reply.message }])
      setDebrief(reply.debrief)
      setAnswer('')
    } catch (e) { setError(e.message) }
    setBusy(false)
  }

  if (!sessionId) {
    return (
      <div className="card">
        <p>A practice conversation with a simulated examiner. It is not an FAA evaluation.</p>
        {error && <div className="form-error" role="alert">{error}</div>}
        <button className="btn-primary-sm" disabled={busy} onClick={() => send('oral_start', { certificateKey })}>{busy ? 'Starting…' : 'Start oral'}</button>
      </div>
    )
  }

  return (
    <div className="card">
      <div aria-live="polite">{turns.map((t, i) => <p key={i}><strong>{t.who}:</strong> {t.text}</p>)}</div>
      {error && <div className="form-error" role="alert">{error}</div>}
      {debrief ? (
        <>
          <h3 className="card__title">Practice debrief</h3>
          <p>{debrief.summary}</p>
          <ul style={{ paddingLeft: 20 }}>{debrief.perDomain?.map((d, i) => <li key={i}>{d.domain}: {d.verdict}. {d.note}</li>)}</ul>
        </>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (answer.trim()) send('oral_message', { sessionId, message: answer }, answer) }}>
          <div className="form-group">
            <label htmlFor="oral-answer">Your answer</label>
            <textarea id="oral-answer" rows={3} maxLength={4000} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn-primary-sm" type="submit" disabled={busy}>{busy ? 'Waiting…' : 'Answer'}</button>
            <button className="btn-secondary" type="button" disabled={busy} onClick={() => send('oral_end', { sessionId })}>End and debrief</button>
          </div>
        </form>
      )}
    </div>
  )
}
