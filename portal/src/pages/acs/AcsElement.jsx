// Individual ACS element learning page. Sections render only when they have
// content. Official FAA wording (section A) is never mixed with Apex
// instruction (sections B onward), and every Apex example is labelled.
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { AcsShell, CodeLink, ContentStatus, MasteryBadge, Section, TypeBadge, elementPath } from '../../components/acs/AcsParts'
import { useAcs } from '../../components/acs/AcsWorkspace'
import PracticeItem from '../../components/acs/PracticeItem'
import EmptyState from '../../components/ui/EmptyState'
import { byCollection, contentForElement } from '../../lib/acs/contentIndex'
import { assessmentMethodsFor } from '../../lib/acs/model'
import { RESOURCE_TYPES, resourceHref, resourcesForElement } from '../../lib/acs/resources'
import { normalizeAcsInput } from '../../lib/acs/identifiers'

const EVALUATION_LABELS = {
  oral: 'Direct oral question',
  scenario: 'Scenario-based question',
  aircraft_specific: 'Aircraft-specific application',
  follow_up: 'Follow-up question',
  demonstration: 'Practical demonstration',
  document_interpretation: 'Document interpretation',
  risk_assessment: 'Risk assessment',
  decision_making: 'Decision-making exercise',
}
const VIA_NOTE = { parent: 'Covers the broader parent element', sub_element: 'Covers a sub-element' }

export default function AcsElement() {
  const acs = useAcs()
  const { code } = useParams()
  const title = acs.status === 'ready' ? (acs.model.elements.get(code) ? code : 'Element not found') : 'ACS element'
  return <AcsShell title={title}>{acs.status === 'ready' && <ElementBody code={code} />}</AcsShell>
}

/** Deduplicated misconceptions from the guide, questions and scenario red flags. */
export function collectMistakes(links, guides) {
  const out = []
  const seen = new Set()
  const add = (text, source, extra = {}) => {
    const k = String(text).trim().toLowerCase()
    if (!k || seen.has(k)) return
    seen.add(k)
    out.push({ text, source, ...extra })
  }
  for (const g of guides) for (const m of g.item.body.common_misconceptions ?? []) add(m.misconception, g.item.key, { correction: m.correction, remediation: m.remediation })
  for (const l of byCollection(links, 'questions')) for (const m of l.item.body.common_mistakes ?? []) add(m, l.item.key)
  for (const l of byCollection(links, 'scenarios')) for (const d of l.item.body.decision_points ?? []) for (const r of d.red_flags ?? []) add(r, l.item.key)
  return out
}

/**
 * References for an element: the ACS task's own list (official) and the
 * citations of mapped Apex content. A citation is "instructor reviewed"
 * only when an approved item cites it; otherwise it awaits review even
 * though the citation index has machine-checked that it exists.
 */
export function collectReferences(links) {
  const refs = new Map()
  for (const l of links) {
    for (const s of l.item.body.sources ?? []) {
      const r = refs.get(s.ref) ?? { ref: s.ref, approved: false, items: [] }
      r.items.push(l.item.key)
      if ((l.item.status ?? 'approved') === 'approved') r.approved = true
      refs.set(s.ref, r)
    }
  }
  return [...refs.values()].sort((a, b) => a.ref.localeCompare(b.ref, 'en', { numeric: true }))
}

function ElementBody({ code }) {
  const { model, index, mastery, programKey, resources, records, bookmarkedCodes, bookmarkedItems, actions, contentMode } = useAcs()
  const [params] = useSearchParams()
  const el = model.elements.get(code)

  if (!el) {
    const { parsed } = normalizeAcsInput(code)
    const suggestion = parsed && model.elements.get(parsed.code)
    return (
      <EmptyState
        title={`${code} is not an element of ${model.publication.id}`}
        description={suggestion ? `Did you mean ${parsed.code}?` : 'Check the code, or browse the explorer.'}
        action={suggestion ? <Link className="btn-primary-sm" to={elementPath(programKey, parsed.code)}>Open {parsed.code}</Link> : <Link className="btn-secondary" to={`/acs/${programKey}`}>Open the explorer</Link>}
      />
    )
  }

  const sessionId = params.get('session')
  const from = sessionId ? { session: sessionId } : null
  const links = contentForElement(index, model, code)
  const guides = byCollection(links, 'element_guides').filter((l) => l.via === 'direct')
  const questions = byCollection(links, 'questions')
  const scenarios = byCollection(links, 'scenarios')
  const flows = byCollection(links, 'oral_flows')
  const study = [...byCollection(links, 'study_recommendations'), ...byCollection(links, 'quick_reference')]
  const mistakes = collectMistakes(links, guides)
  const refs = collectReferences(links)
  const relatedResources = resourcesForElement(resources, el)
  const guideResourceIds = new Set(guides.flatMap((g) => g.item.body.related_resources ?? []))
  for (const id of guideResourceIds) {
    const r = resources?.byId.get(id)
    if (r && !relatedResources.some((x) => x.resource.id === id)) relatedResources.push({ resource: r, matchedCode: code, matchLevel: 'element guide' })
  }
  const m = mastery.get(code)
  const parent = el.parentCode ? model.elements.get(el.parentCode) : null
  const attemptsFor = (key) => records.attempts.filter((a) => a.item_key === key)
  const followUps = questions.flatMap((q) => (q.item.body.follow_ups ?? []).map((f) => ({ text: f, key: q.item.key })))
  const methods = assessmentMethodsFor(el)
  const bookmarked = bookmarkedCodes.has(code)
  const canGrade = contentMode === 'full' || contentMode === 'preview'

  return (
    <div className="acs-element-layout">
      <div>
        {sessionId && <p className="acs-notice"><Link to={`/acs/${programKey}/practice?session=${encodeURIComponent(sessionId)}`}>← Return to your practice session</Link></p>}

        <Section id="official" title="Official standard" note={`${model.publication.id} (${model.publication.title}), revision ${model.publication.revision}. Wording as published by the FAA.`}>
          <dl className="acs-dl">
            <dt>Area of Operation</dt><dd>{el.area}. {el.areaTitle}</dd>
            <dt>Task</dt><dd><span className="acs-code">{el.taskCode}</span> {el.taskTitle}</dd>
            <dt>Element</dt><dd><TypeBadge type={el.type} /> {el.typeLabel}{el.level === 'sub_element' ? ' · sub-element' : ''}</dd>
            <dt>Aircraft classes</dt><dd>{el.aircraftClasses.join(', ')}</dd>
          </dl>
          {parent && (
            <div className="acs-official">
              <span className="acs-official__label">Parent element · <CodeLink programKey={programKey} code={parent.code} from={from} /></span>
              <p>{parent.officialText}</p>
            </div>
          )}
          <div className="acs-official">
            <span className="acs-official__label">{el.code} · Official FAA wording</span>
            <p className="acs-official__text">{el.officialText}</p>
          </div>
          {el.childCodes.length > 0 && (
            <>
              <h4>Sub-elements</h4>
              <ul>{el.childCodes.map((c) => <li key={c}><CodeLink programKey={programKey} code={c} from={from} /> {model.elements.get(c).officialText}</li>)}</ul>
            </>
          )}
          <p className="acs-section__note" style={{ marginTop: 12, marginBottom: 0 }}>
            Task objective, evaluator notes and task-selection requirements are in the FAA publication; Apex's parsed copy does not include them yet.
          </p>
        </Section>

        {guides.map((g) => (
          <Section key={g.item.key} id={`guide-${g.item.key}`} title="Understanding the standard" note="Original Apex instruction. Not FAA text.">
            <ContentStatus status={g.item.status} />
            {g.item.body.learning_objective && (<><h4>Learning objective</h4><p>{g.item.body.learning_objective}</p></>)}
            {g.item.body.plain_language && (<><h4>What it means</h4><p>{g.item.body.plain_language}</p></>)}
            {g.item.body.expectation && (<><h4>What you are expected to show</h4><p>{g.item.body.expectation}</p></>)}
            {g.item.body.why_it_matters && (<><h4>Why it matters</h4><p>{g.item.body.why_it_matters}</p></>)}
            {g.item.body.important_distinctions?.length > 0 && (<><h4>Important distinctions</h4><ul>{g.item.body.important_distinctions.map((d, i) => <li key={i}>{d}</li>)}</ul></>)}
          </Section>
        ))}

        <Section id="tested" title="How could this be tested?" note="Original Apex practice examples. They are not official FAA test questions, not leaked examination content, and not a prediction of what any examiner will ask.">
          <h4>Assessment methods for a {el.typeLabel.toLowerCase()} element</h4>
          <ul>{methods.map((x) => <li key={x.key}>{x.label}{x.instructorRequired ? ' (instructor required)' : ''}</li>)}</ul>
          {el.type === 'S' && <p>Correct answers to related questions show ground knowledge only. Proficiency on this element is recorded only when an instructor observes it.</p>}
          {guides.flatMap((g) => g.item.body.evaluation_methods ?? []).length > 0 && (
            <>
              <h4>Representative evaluation examples</h4>
              <ul>{guides.flatMap((g) => g.item.body.evaluation_methods ?? []).map((x, i) => <li key={i}><strong>{EVALUATION_LABELS[x.method] ?? x.method}:</strong> {x.example}</li>)}</ul>
            </>
          )}
          {questions.length > 0 && (<><h4>Direct oral questions</h4><ul>{questions.slice(0, 5).map((q) => <li key={q.item.key}>{q.item.body.question}</li>)}</ul></>)}
          {scenarios.length > 0 && (<><h4>Scenario-based</h4><ul>{scenarios.map((s) => <li key={s.item.key}>{s.item.body.title}: {s.item.body.decision_points?.[0]?.prompt}</li>)}</ul></>)}
          {followUps.length > 0 && (<><h4>Follow-up questions</h4><ul>{followUps.slice(0, 6).map((f, i) => <li key={i}>{f.text}</li>)}</ul></>)}
          {flows.length > 0 && (<><h4>Progressive oral</h4><ul>{flows.map((f) => <li key={f.item.key}>{f.item.body.title}: {(f.item.body.stages ?? []).map((s) => s.prompt).join(' → ')}</li>)}</ul></>)}
          {!questions.length && !scenarios.length && !guides.length && <p>No Apex practice examples are mapped to this element yet.</p>}
        </Section>

        {questions.length > 0 && (
          <Section id="practice" title={`Practice questions (${questions.length})`} note={canGrade ? 'Answer out loud first. After revealing, grade yourself against the model answer; your grade is recorded as self-graded practice.' : 'Sample questions from the free ACS Explorer.'}>
            {questions.map((l) => (
              <div key={l.item.key}>
                {VIA_NOTE[l.via] && <p className="acs-section__note" style={{ margin: '12px 0 0' }}>{VIA_NOTE[l.via]} ({l.viaCode})</p>}
                <PracticeItem item={l.item} model={model} programKey={programKey} from={from} attempts={attemptsFor(l.item.key)} onGrade={canGrade ? actions.recordAttempt : null} />
                {records.available && canGrade && (
                  <button type="button" className="btn-link" onClick={() => actions.toggleBookmark('item', l.item.key)}>
                    {bookmarkedItems.has(l.item.key) ? 'Remove bookmark' : 'Bookmark question'}
                  </button>
                )}
              </div>
            ))}
          </Section>
        )}

        {scenarios.length > 0 && (
          <Section id="scenarios" title={`Applied scenarios (${scenarios.length})`} note="One scenario can evaluate several elements. Each shows which knowledge, risk management and skill elements it touches.">
            {scenarios.map((l) => <PracticeItem key={l.item.key} item={l.item} model={model} programKey={programKey} from={from} attempts={attemptsFor(l.item.key)} onGrade={canGrade ? actions.recordAttempt : null} />)}
          </Section>
        )}

        {mistakes.length > 0 && (
          <Section id="mistakes" title="Common mistakes" note="Collected from Apex questions, scenarios and element guides mapped to this element.">
            <ul>
              {mistakes.map((x, i) => (
                <li key={i}>{x.text}{x.correction ? <> <strong>Instead:</strong> {x.correction}</> : null}{x.remediation ? <> <em>Remediation:</em> {x.remediation}</> : null}</li>
              ))}
            </ul>
          </Section>
        )}

        {(relatedResources.length > 0 || study.length > 0) && (
          <Section id="resources" title="Related Apex resources" note="Links come from the shared resource registry and from content mapped to this element.">
            <ul>
              {relatedResources.map(({ resource, matchLevel }) => (
                <li key={resource.id}>
                  <span className="badge">{RESOURCE_TYPES[resource.type] ?? resource.type}</span>{' '}
                  {resourceHref(resource) ? <a href={resourceHref(resource)} target="_blank" rel="noreferrer">{resource.title}</a> : resource.title}{' '}
                  <span className="acs-ref-status">mapped to the {matchLevel}</span>{' '}
                  <Link to={`/acs/${programKey}/resource/${encodeURIComponent(resource.id)}`} className="acs-ref-status">all elements it covers</Link>
                </li>
              ))}
              {study.map((l) => <li key={l.item.key}><span className="badge">{l.item.collection === 'quick_reference' ? 'Quick reference' : 'Study plan'}</span> {l.item.body.title} <ContentStatus status={l.item.status} /></li>)}
            </ul>
          </Section>
        )}

        <Section id="references" title="FAA references" note="References listed by the ACS for this Task are official. Citations from Apex content are machine-checked against Apex's citation index; that is not instructor verification.">
          <h4>Listed in {model.publication.id} for Task {el.task}</h4>
          <p>{el.taskReferences || 'None listed in the parsed publication.'}</p>
          {refs.length > 0 && (
            <>
              <h4>Cited by Apex content for this element</h4>
              <ul>
                {refs.map((r) => (
                  <li key={r.ref}>{r.ref} <span className="acs-ref-status">· {r.approved ? 'cited by instructor-approved content' : 'awaiting instructor review'} · {r.items.length} item{r.items.length === 1 ? '' : 's'}</span></li>
                ))}
              </ul>
            </>
          )}
        </Section>
      </div>

      <aside className="acs-element-aside" aria-label="Your progress on this element">
        <Section id="progress" title="Your progress">
          {!records.available
            ? <p>Progress tracking needs database migration V196, which has not been applied.</p>
            : el.hasSubElements
              ? <p>Progress is tracked on each sub-element.</p>
              : m && (
                <>
                  <MasteryBadge status={m.status} />
                  <ul style={{ marginTop: 8 }}>{m.reasons.map((r, i) => <li key={i}>{r}</li>)}</ul>
                  <div className="acs-channels" style={{ marginTop: 12 }}>
                    <div className="acs-channel"><strong>Self-reported</strong>{m.channels.selfReported.ratings} rating(s){m.channels.selfReported.bookmarked ? ' · bookmarked' : ''}{m.channels.selfReported.openDeficiencies ? ` · ${m.channels.selfReported.openDeficiencies} open knowledge test code(s)` : ''}</div>
                    <div className="acs-channel"><strong>Knowledge practice (self-graded)</strong>{m.channels.knowledge.attempts ? `${m.channels.knowledge.attempts} attempt(s), ${Math.round((m.channels.knowledge.accuracy ?? 0) * 100)}% recent` : 'None yet'}</div>
                    <div className="acs-channel"><strong>Scenario practice (self-graded)</strong>{m.channels.scenario.attempts ? `${m.channels.scenario.attempts} attempt(s), ${Math.round((m.channels.scenario.accuracy ?? 0) * 100)}% recent` : 'None yet'}</div>
                    <div className="acs-channel"><strong>Instructor observed</strong>{m.channels.instructor.latest ? `${m.channels.instructor.latest.result === 'proficient' ? 'Proficient' : 'Not yet proficient'} · ${m.channels.instructor.latest.method} · ${m.channels.instructor.latest.assessed_at.slice(0, 10)}` : 'No instructor assessment recorded'}</div>
                  </div>
                  <p className="acs-section__note" style={{ marginTop: 12 }}>A study indicator, not a prediction of a checkride result.</p>
                </>
              )}
          <div className="acs-chips" style={{ marginTop: 12 }}>
            {records.available && <button type="button" className="btn-secondary" aria-pressed={bookmarked} onClick={() => actions.toggleBookmark('element', code)}>{bookmarked ? 'Bookmarked' : 'Bookmark element'}</button>}
            {(questions.length > 0 || scenarios.length > 0) && <Link className="btn-primary-sm" to={`/acs/${programKey}/practice?element=${encodeURIComponent(code)}`}>Practice this element</Link>}
          </div>
        </Section>
      </aside>
    </div>
  )
}
