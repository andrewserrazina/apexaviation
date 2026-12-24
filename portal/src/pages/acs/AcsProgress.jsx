// ACS progress summary at certificate, Area and Task level, plus weak
// areas and bookmarks. Counts are over elements without sub-elements.
import { Link } from 'react-router-dom'
import { AcsShell, CodeLink, MasteryBadge } from '../../components/acs/AcsParts'
import { useAcs } from '../../components/acs/AcsWorkspace'
import { RECOMMENDATION_DISCLAIMER, studyRecommendations } from '../../lib/acs/recommendations'
import { RESOURCE_TYPES, resourceHref } from '../../lib/acs/resources'
import { MASTERY_STATUSES, summarize, summarizeArea, summarizeTask, weakElements } from '../../lib/acs/mastery'

const COLORS = {
  not_started: 'rgba(255,255,255,0.08)',
  studying: '#60a5fa',
  practicing: '#F4B400',
  needs_review: '#f87171',
  knowledge_demonstrated: '#34d399',
  instructor_assessment_required: '#D4920A',
  instructor_assessed_proficient: '#10b981',
}

export function ProgressBar({ summary, label }) {
  return (
    <div className="acs-progressbar" role="img" aria-label={`${label}: ${MASTERY_STATUSES.map((s) => `${summary.counts[s.key]} ${s.label.toLowerCase()}`).join(', ')}`}>
      {MASTERY_STATUSES.map((s) => summary.counts[s.key] > 0 && (
        <span key={s.key} style={{ width: `${(100 * summary.counts[s.key]) / summary.total}%`, background: COLORS[s.key] }} />
      ))}
    </div>
  )
}

function Legend() {
  return <div className="acs-legend">{MASTERY_STATUSES.map((s) => <span key={s.key}><i style={{ background: COLORS[s.key] }} />{s.label}</span>)}</div>
}

export default function AcsProgress() {
  const acs = useAcs()
  return <AcsShell title="ACS progress">{acs.status === 'ready' && <ProgressBody />}</AcsShell>
}

function ProgressBody() {
  const { model, mastery, programKey, records, bookmarkedCodes, index, resources } = useAcs()
  if (!records.available) return <p className="acs-notice">Progress tracking needs database migration V196, which has not been applied.</p>
  const cert = summarize(model, mastery)
  const weak = weakElements(model, mastery, 12)
  const suggestions = studyRecommendations(model, mastery, { index, registry: resources }, { limit: 6 })
  return (
    <>
      <p className="acs-notice">These are study indicators built from your practice, ratings and instructor assessments. They are not a score and do not predict a checkride result. Skill elements need an instructor to observe them.</p>
      <section className="acs-section" aria-labelledby="cert-progress">
        <h3 className="acs-section__title" id="cert-progress">{model.program.label}</h3>
        <ProgressBar summary={cert} label="All elements" />
        <Legend />
        <div className="acs-two-col" style={{ marginTop: 12 }}>
          {['K', 'R', 'S'].map((t) => {
            const c = cert.byType[t]
            const total = Object.values(c).reduce((a, b) => a + b, 0)
            const done = t === 'S' ? c.instructor_assessed_proficient : c.knowledge_demonstrated + c.instructor_assessed_proficient
            return <p key={t}><strong>{({ K: 'Knowledge', R: 'Risk management', S: 'Skill' })[t]}:</strong> {done} of {total} {t === 'S' ? 'instructor assessed proficient' : 'demonstrated'}</p>
          })}
        </div>
      </section>

      <section className="acs-section" aria-labelledby="suggest">
        <h3 className="acs-section__title" id="suggest">Suggested next steps</h3>
        <p className="acs-section__note">{RECOMMENDATION_DISCLAIMER}</p>
        {suggestions.length ? (
          <ol className="acs-suggest">
            {suggestions.map((s) => (
              <li key={s.code} className="acs-suggest__item">
                <CodeLink programKey={programKey} code={s.code} /> {model.elements.get(s.code)?.officialText}
                <p className="acs-suggest__why">{s.why.join(' ')}</p>
                <ul>
                  {s.steps.map((st, i) => (
                    <li key={i}>
                      {st.kind === 'resource' ? <a href={resourceHref(resources.byId.get(st.resourceId))}>{st.label}</a> : st.label}
                      {st.kind === 'resource' && <span className="acs-section__note"> ({RESOURCE_TYPES[st.resourceType] ?? 'Resource'}, {st.matchLevel})</span>}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : <p>Nothing is flagged. Suggestions appear when your recorded practice, ratings or instructor assessments show a gap.</p>}
      </section>

      <div className="acs-two-col">
        <section className="acs-section" aria-labelledby="weak">
          <h3 className="acs-section__title" id="weak">Weak areas</h3>
          {weak.length ? (
            <>
              <ul>{weak.map((m) => <li key={m.code}><CodeLink programKey={programKey} code={m.code} /> <MasteryBadge status={m.status} /></li>)}</ul>
              <Link className="btn-primary-sm" style={{ display: 'inline-block', marginTop: 12 }} to={`/acs/${programKey}/practice`}>Practice weak areas</Link>
            </>
          ) : <p>No elements need review yet.</p>}
        </section>
        <section className="acs-section" aria-labelledby="queue">
          <h3 className="acs-section__title" id="queue">Review queue (bookmarks)</h3>
          {bookmarkedCodes.size ? <ul>{[...bookmarkedCodes].map((c) => <li key={c}><CodeLink programKey={programKey} code={c} /> {model.elements.get(c)?.officialText}</li>)}</ul> : <p>Bookmark elements to build a review queue.</p>}
        </section>
      </div>

      {model.areas.map((area) => {
        const s = summarizeArea(model, mastery, area.area)
        return (
          <details key={area.area} className="acs-task">
            <summary>
              <span className="acs-task__title">Area {area.area}. {area.title}</span>
              <span className="acs-task__meta">{s.counts.knowledge_demonstrated + s.counts.instructor_assessed_proficient} of {s.total} demonstrated · {s.counts.needs_review} need review</span>
            </summary>
            <div style={{ padding: '0 16px 16px' }}>
              <ProgressBar summary={s} label={`Area ${area.area}`} />
              <ul className="acs-elements">
                {area.taskCodes.map((tc) => {
                  const t = summarizeTask(model, mastery, tc)
                  return (
                    <li key={tc} className="acs-element-row" style={{ gridTemplateColumns: '90px minmax(0,1fr) auto' }}>
                      <Link className="acs-code" to={`/acs/${programKey}?q=${encodeURIComponent(tc)}`}>{tc}</Link>
                      <span className="acs-element-row__text">{model.tasks.get(tc).title}</span>
                      <span className="acs-count">{t.counts.knowledge_demonstrated + t.counts.instructor_assessed_proficient}/{t.total} · {t.counts.needs_review} review</span>
                    </li>
                  )
                })}
              </ul>
            </div>
          </details>
        )
      })}
    </>
  )
}
