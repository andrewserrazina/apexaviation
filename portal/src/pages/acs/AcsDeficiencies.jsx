// Knowledge test deficiency review. Codes are resolved against this
// program's ACS publication without guessing; unresolved codes are kept and
// explained. Remediation status is the student's own report and does not
// satisfy any instructor review or endorsement.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AcsShell, CodeLink, MasteryBadge } from '../../components/acs/AcsParts'
import { useAcs } from '../../components/acs/AcsWorkspace'
import { REMEDIATION_STATUSES, RESOLUTION_MESSAGES, resolveDeficiencyList } from '../../lib/acs/deficiency'
import { contentForElement, PRACTICE_COLLECTIONS } from '../../lib/acs/contentIndex'

export default function AcsDeficiencies() {
  const acs = useAcs()
  return <AcsShell title="Knowledge test deficiency review">{acs.status === 'ready' && <DeficiencyBody />}</AcsShell>
}

function DeficiencyBody() {
  const { model, index, mastery, programKey, records, actions, contentMode } = useAcs()
  const [text, setText] = useState('')
  const [preview, setPreview] = useState([])
  const [error, setError] = useState('')
  const saved = records.deficiencies
  const savedKeys = new Set(saved.map((d) => d.raw_code.toUpperCase()))
  const canSave = records.available && (contentMode === 'full' || contentMode === 'preview')

  const check = (e) => {
    e.preventDefault()
    setPreview(resolveDeficiencyList(text, model))
  }
  const save = async () => {
    setError('')
    try {
      for (const r of preview) if (!savedKeys.has(r.input.toUpperCase())) await actions.addDeficiency(r)
      setPreview([])
      setText('')
    } catch (e) { setError(e.message) }
  }
  const practiceCount = (code) => contentForElement(index, model, code).filter((l) => PRACTICE_COLLECTIONS.includes(l.item.collection)).length

  return (
    <>
      <p className="acs-notice">
        Enter the ACS codes printed on your knowledge test report. Apex shows the official standard and related study material for each.
        This is a study aid: it does not replace the instructor review and endorsement the regulations require before a practical test.
      </p>
      <form className="acs-section" onSubmit={check}>
        <label className="acs-field" htmlFor="def-codes"><span>Codes from your report ({model.publication.id})</span></label>
        <textarea id="def-codes" className="acs-field" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder="PA.I.B.K3a, PA.I.C.K1" style={{ width: '100%', marginTop: 6 }} />
        <div className="acs-chips" style={{ marginTop: 12 }}>
          <button className="btn-primary-sm" type="submit" disabled={!text.trim()}>Check codes</button>
        </div>
      </form>

      {preview.length > 0 && (
        <section className="acs-section" aria-live="polite" aria-labelledby="def-preview">
          <h3 className="acs-section__title" id="def-preview">What these codes mean</h3>
          <ul>
            {preview.map((r) => (
              <li key={r.input}>
                <strong>{r.input}</strong>
                {r.changes.length > 0 && <> · interpreted as <span className="acs-code">{r.normalized}</span> ({r.changes.join(', ')})</>}
                {' · '}{r.message}
                {r.element && <> <CodeLink programKey={programKey} code={r.element.code} /> {r.element.officialText}</>}
                {r.status === 'task_level' && <> Task: {r.task.title}.</>}
              </li>
            ))}
          </ul>
          {canSave
            ? <button className="btn-primary-sm" type="button" onClick={save} style={{ marginTop: 12 }}>Save to my review list</button>
            : <p className="acs-section__note">Saving a review list needs Checkride Prep and database migration V196.</p>}
          {error && <div className="form-error" role="alert">{error}</div>}
        </section>
      )}

      <section className="acs-section" aria-labelledby="def-saved">
        <h3 className="acs-section__title" id="def-saved">My review list</h3>
        {!saved.length && <p>No codes saved yet.</p>}
        {saved.length > 0 && (
          <>
            <Link className="btn-primary-sm" to={`/acs/${programKey}/practice`} style={{ display: 'inline-block', marginBottom: 12 }}>Practice my deficiency codes (choose "Knowledge test deficiencies")</Link>
            <ul>
              {saved.map((d) => (
                <li key={d.id} style={{ marginBottom: 8 }}>
                  <strong>{d.raw_code}</strong> · {RESOLUTION_MESSAGES[d.resolution_status]}
                  {d.element_code && <> <CodeLink programKey={programKey} code={d.element_code} /> <MasteryBadge status={mastery.get(d.element_code)?.status} /> <span className="acs-count">{practiceCount(d.element_code)} practice items</span></>}
                  <div className="acs-chips" style={{ marginTop: 4 }}>
                    <label className="sr-only" htmlFor={`rem-${d.id}`}>Remediation status for {d.raw_code}</label>
                    <select id={`rem-${d.id}`} value={d.remediation_status} disabled={!canSave} onChange={(e) => actions.updateDeficiency(d.id, { remediation_status: e.target.value }).catch((x) => setError(x.message))}>
                      {REMEDIATION_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                    <button className="btn-link" type="button" disabled={!canSave} onClick={() => actions.removeDeficiency(d.id).catch((x) => setError(x.message))}>Remove</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </>
  )
}
