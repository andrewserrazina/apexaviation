// Practice sessions: build a queue by ACS filters, then work through it.
// The session lives in sessionStorage (?session=id), so opening an element
// from a question and returning keeps the student's place.
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AcsShell, CodeLink } from '../../components/acs/AcsParts'
import { useAcs } from '../../components/acs/AcsWorkspace'
import PracticeItem from '../../components/acs/PracticeItem'
import EmptyState from '../../components/ui/EmptyState'
import { DEFAULT_PRACTICE_FILTERS, PRACTICE_MODES, buildPracticeQueue, createSession, readSession, saveSession } from '../../lib/acs/practice'

const storage = typeof window !== 'undefined' ? window.sessionStorage : null
const TYPE_NAMES = { K: 'Knowledge', R: 'Risk management', S: 'Skill' }

export default function AcsPractice() {
  const acs = useAcs()
  return <AcsShell title="Practice">{acs.status === 'ready' && <PracticeBody />}</AcsShell>
}

function PracticeBody() {
  const { model, programKey, contentMode } = useAcs()
  const [params, setParams] = useSearchParams()
  const sessionId = params.get('session')
  const session = readSession(storage, sessionId)

  if (contentMode === 'sample' || contentMode === 'unavailable') {
    return <EmptyState title="Practice sessions are part of Checkride Prep" description="The free ACS Explorer includes the official standards and sample questions on each element page." action={<Link className="btn-secondary" to={`/acs/${programKey}`}>Open the explorer</Link>} />
  }
  if (sessionId && !session) {
    return <EmptyState title="That practice session has ended" description="Sessions are kept in this browser tab only." action={<button className="btn-secondary" onClick={() => setParams({})}>Start a new session</button>} />
  }
  return session && session.programKey === programKey
    ? <SessionRunner key={session.id} initial={session} onExit={() => setParams({})} />
    : <SessionBuilder model={model} onStart={(s) => setParams({ session: s.id })} initialElement={params.get('element') ?? ''} />
}

function SessionBuilder({ model, onStart, initialElement }) {
  const acs = useAcs()
  const [f, setF] = useState({ ...DEFAULT_PRACTICE_FILTERS, mode: initialElement ? 'element' : 'mixed', elementCode: initialElement })
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  const toggle = (k, v) => setF((x) => ({ ...x, [k]: x[k].includes(v) ? x[k].filter((y) => y !== v) : [...x[k], v] }))
  const ctx = useMemo(() => ({
    model, index: acs.index, mastery: acs.mastery, attempts: acs.records.attempts,
    bookmarkedCodes: acs.bookmarkedCodes, bookmarkedItems: acs.bookmarkedItems, deficiencyCodes: acs.deficiencyCodes,
  }), [model, acs.index, acs.mastery, acs.records.attempts, acs.bookmarkedCodes, acs.bookmarkedItems, acs.deficiencyCodes])
  const preview = useMemo(() => buildPracticeQueue(f, { ...ctx, random: () => 0.5 }), [f, ctx])
  const needsRecords = ['weak', 'incorrect', 'bookmarked', 'unpracticed', 'deficiencies'].includes(f.mode)

  const start = (e) => {
    e.preventDefault()
    const { queue } = buildPracticeQueue(f, ctx)
    if (queue.length) onStart(createSession(storage, acs.programKey, f, queue))
  }

  return (
    <form className="acs-section" onSubmit={start} aria-label="Build a practice session">
      <h3 className="acs-section__title">Build a session</h3>
      <div className="acs-two-col">
        <label className="acs-field"><span>Study by</span>
          <select value={f.mode} onChange={(e) => set('mode', e.target.value)}>
            {Object.entries(PRACTICE_MODES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label className="acs-field"><span>Area of Operation</span>
          <select value={f.area} onChange={(e) => setF((x) => ({ ...x, area: e.target.value, taskCode: '' }))}>
            <option value="">All</option>
            {model.areas.map((a) => <option key={a.area} value={a.area}>{a.area}. {a.title}</option>)}
          </select>
        </label>
        <label className="acs-field"><span>Task</span>
          <select value={f.taskCode} onChange={(e) => set('taskCode', e.target.value)}>
            <option value="">All</option>
            {[...model.tasks.values()].filter((t) => !f.area || t.area === f.area).map((t) => <option key={t.code} value={t.code}>{t.code} {t.title}</option>)}
          </select>
        </label>
        <label className="acs-field"><span>Element code (optional)</span>
          <input value={f.elementCode} onChange={(e) => set('elementCode', e.target.value.trim())} placeholder="PA.I.B.K3a" />
        </label>
        <label className="acs-field"><span>Session length</span>
          <select value={f.limit} onChange={(e) => set('limit', Number(e.target.value))}>
            {[5, 10, 15, 25, 50].map((n) => <option key={n} value={n}>{n} items</option>)}
          </select>
        </label>
      </div>
      <div className="acs-filters" style={{ marginTop: 16 }}>
        <fieldset><legend>Element type</legend>
          {['K', 'R', 'S'].map((t) => <label key={t}><input type="checkbox" checked={f.types.includes(t)} onChange={() => toggle('types', t)} /> {TYPE_NAMES[t]}</label>)}
        </fieldset>
        <fieldset><legend>Difficulty</legend>
          {[[1, 'Recall'], [2, 'Application'], [3, 'Judgment']].map(([d, l]) => <label key={d}><input type="checkbox" checked={f.difficulties.includes(d)} onChange={() => toggle('difficulties', d)} /> {l}</label>)}
        </fieldset>
        <fieldset><legend>Include</legend>
          {[['questions', 'Oral questions'], ['scenarios', 'Scenarios']].map(([c, l]) => <label key={c}><input type="checkbox" checked={f.collections.includes(c)} onChange={() => toggle('collections', c)} /> {l}</label>)}
        </fieldset>
      </div>
      {needsRecords && !acs.records.available && <p className="acs-notice">This mode uses your saved progress, which needs migration V196.</p>}
      <p className="acs-result-count" aria-live="polite">{preview.available ? `${preview.available} items match; the session will use up to ${f.limit}.` : preview.emptyReason}</p>
      <button className="btn-primary-sm" type="submit" disabled={!preview.available}>Start session</button>
    </form>
  )
}

function SessionRunner({ initial, onExit }) {
  const acs = useAcs()
  const [session, setSession] = useState(initial)
  const entry = session.queue[session.position]
  const item = entry ? acs.index.byKey.get(entry.key) : null
  const done = session.position >= session.queue.length
  const update = (patch) => setSession((s) => saveSession(storage, { ...s, ...patch }))

  const grade = async (it, result) => {
    await acs.actions.recordAttempt(it, { ...result, sessionId: session.id })
    setSession((s) => saveSession(storage, { ...s, results: { ...s.results, [it.key]: result.outcome } }))
  }
  const results = Object.values(session.results)
  return (
    <>
      <div className="acs-session-bar">
        <span>{PRACTICE_MODES[session.filters.mode]} · {Math.min(session.position + 1, session.queue.length)} of {session.queue.length}</span>
        <span className="acs-chips">
          <button className="btn-secondary" disabled={session.position === 0} onClick={() => update({ position: session.position - 1 })}>Previous</button>
          <button className="btn-secondary" disabled={done} onClick={() => update({ position: session.position + 1 })}>{session.results[entry?.key] ? 'Next' : 'Skip'}</button>
          <button className="btn-secondary" onClick={onExit}>End session</button>
        </span>
      </div>
      {done ? (
        <section className="acs-section" aria-live="polite">
          <h3 className="acs-section__title">Session complete</h3>
          <p>{results.filter((r) => r === 'correct').length} had it · {results.filter((r) => r === 'partial').length} partly · {results.filter((r) => r === 'incorrect').length} missed · {session.queue.length - results.length} skipped. All self-graded.</p>
          <h4>Elements in this session</h4>
          <ul>{[...new Set(session.queue.map((q) => q.primaryCode))].map((c) => <li key={c}><CodeLink programKey={acs.programKey} code={c} /> {acs.model.elements.get(c)?.officialText}</li>)}</ul>
          <button className="btn-primary-sm" onClick={onExit}>New session</button>
        </section>
      ) : item ? (
        <PracticeItem key={item.key} item={item} model={acs.model} programKey={acs.programKey} from={{ session: session.id }}
          attempts={acs.records.attempts.filter((a) => a.item_key === item.key)} onGrade={grade} />
      ) : (
        <p className="acs-notice" role="alert">This item is no longer available. Skip to continue.</p>
      )}
    </>
  )
}
