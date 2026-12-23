// One practice item (oral question or scenario) with optional answer reveal
// and self-grading. The student grades their own answer against the model
// answer; that is recorded and labelled as self-graded evidence.
import { useId, useState } from 'react'
import { QuestionAnswer } from '../checkride/ContentBody'
import { componentsOfItem } from '../../lib/acs/contentIndex'
import { CodeLink, ContentStatus, TypeBadge } from './AcsParts'

const OUTCOMES = [['correct', 'I had it'], ['partial', 'Partly'], ['incorrect', 'I missed it']]
const CONFIDENCE = [[1, 'Guessing'], [2, 'Unsure'], [3, 'Sure']]
const DIFFICULTY = { 1: 'Recall', 2: 'Application', 3: 'Judgment' }

function History({ attempts }) {
  if (!attempts.length) return <p className="acs-history">Not practiced yet.</p>
  const last = attempts.at(-1)
  return (
    <p className="acs-history">
      Practiced {attempts.length} time{attempts.length === 1 ? '' : 's'} · last: {last.outcome} on {last.created_at.slice(0, 10)}
      {last.unsaved ? ' (not saved)' : ''}
    </p>
  )
}

function Grade({ onGrade, busy, disabled }) {
  const [confidence, setConfidence] = useState(2)
  const labelId = useId()
  return (
    <div className="acs-grade">
      <span className="acs-grade__label" id={labelId}>Confidence:</span>
      <div role="radiogroup" aria-labelledby={labelId} className="acs-chips">
        {CONFIDENCE.map(([v, label]) => (
          <button key={v} type="button" role="radio" aria-checked={confidence === v} className={confidence === v ? 'btn-primary-sm' : 'btn-secondary'} onClick={() => setConfidence(v)}>{label}</button>
        ))}
      </div>
      <span className="acs-grade__label">Compared with the model answer:</span>
      {OUTCOMES.map(([outcome, label]) => (
        <button key={outcome} type="button" className="btn-secondary" disabled={busy || disabled} onClick={() => onGrade({ outcome, confidence })}>{label}</button>
      ))}
    </div>
  )
}

export function QuestionPractice({ item, model, programKey, attempts = [], onGrade, from, revealed: initiallyRevealed = false }) {
  const [revealed, setRevealed] = useState(initiallyRevealed)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const b = item.body
  const grade = async (result) => {
    setBusy(true)
    setError('')
    try { await onGrade(item, result) } catch (e) { setError(e.message) }
    setBusy(false)
  }
  const hasAnswer = !!b.model_answer
  return (
    <article className="acs-item" aria-label={`Practice question ${item.key}`}>
      <div className="acs-item__head">
        <span className="acs-label-apex">Apex practice question</span>
        {b.difficulty && <span className="badge">{DIFFICULTY[b.difficulty] ?? `Level ${b.difficulty}`}</span>}
        <ContentStatus status={item.status} />
        {item.sample && <span className="badge badge--blue">Free sample</span>}
      </div>
      <p className="acs-item__q">{b.question}</p>
      <div className="acs-chips" style={{ marginTop: 8 }}>
        {componentsOfItem(item, model).map((c) => (
          <span key={c.code} className="acs-chips" title={c.role === 'primary' ? 'Primary element' : 'Supporting element'}>
            {c.type && <TypeBadge type={c.type} />}
            {c.known ? <CodeLink programKey={programKey} code={c.code} from={from} /> : <span className="acs-code">{c.code}</span>}
          </span>
        ))}
      </div>
      {hasAnswer && !revealed && (
        <button type="button" className="btn-secondary" style={{ marginTop: 12 }} onClick={() => setRevealed(true)}>Say your answer, then reveal the model answer</button>
      )}
      {revealed && (
        <div style={{ marginTop: 12 }}>
          <QuestionAnswer body={b} />
          {onGrade && <Grade onGrade={grade} busy={busy} />}
        </div>
      )}
      {error && <div className="form-error" role="alert">{error}</div>}
      {onGrade && <History attempts={attempts} />}
    </article>
  )
}

export function ScenarioPractice({ item, model, programKey, attempts = [], onGrade, from }) {
  const [open, setOpen] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const b = item.body
  const comps = componentsOfItem(item, model)
  const allOpen = (b.decision_points ?? []).every((_, i) => open[i])
  const grade = async (result) => {
    setBusy(true)
    setError('')
    try { await onGrade(item, result) } catch (e) { setError(e.message) }
    setBusy(false)
  }
  return (
    <article className="acs-item" aria-label={`Scenario ${item.key}`}>
      <div className="acs-item__head">
        <span className="acs-label-apex">Apex practice scenario</span>
        <ContentStatus status={item.status} />
      </div>
      <p className="acs-item__q">{b.title}</p>
      <p style={{ marginTop: 8 }}>{b.situation}</p>
      <h4>What this scenario evaluates</h4>
      <ul>
        {['K', 'R', 'S'].map((t) => {
          const of = comps.filter((c) => c.type === t)
          if (!of.length) return null
          const label = { K: 'Knowledge', R: 'Risk management', S: 'Skill (applied in the scenario; flight performance is assessed separately)' }[t]
          return (
            <li key={t}>
              <TypeBadge type={t} /> {label}:{' '}
              {of.map((c, i) => <span key={c.code}>{i ? ', ' : ''}{c.known ? <CodeLink programKey={programKey} code={c.code} from={from} /> : c.code}</span>)}
            </li>
          )
        })}
      </ul>
      {(b.decision_points ?? []).map((d, i) => (
        <div key={i} className="acs-item" style={{ background: 'transparent' }}>
          <p><strong>Decision {i + 1}.</strong> {d.prompt}</p>
          {open[i] ? (
            <>
              <h4>Strong response</h4>
              <p>{d.strong_response}</p>
              {d.red_flags?.length > 0 && (<><h4>Red flags</h4><ul>{d.red_flags.map((r, j) => <li key={j}>{r}</li>)}</ul></>)}
            </>
          ) : (
            <button type="button" className="btn-secondary" onClick={() => setOpen((o) => ({ ...o, [i]: true }))}>Decide, then reveal</button>
          )}
        </div>
      ))}
      {allOpen && b.debrief && (<><h4>Debrief</h4><p>{b.debrief}</p></>)}
      {allOpen && onGrade && <Grade onGrade={grade} busy={busy} />}
      {error && <div className="form-error" role="alert">{error}</div>}
      {onGrade && <History attempts={attempts} />}
    </article>
  )
}

export default function PracticeItem(props) {
  return props.item.collection === 'scenarios' ? <ScenarioPractice {...props} /> : <QuestionPractice {...props} />
}
