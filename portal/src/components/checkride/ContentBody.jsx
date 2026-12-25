// Renders one checkride content item. Shared by instructor review and the
// student view so a reviewer approves exactly what a student will read.
function Block({ label, children }) {
  if (!children || (Array.isArray(children) && !children.length)) return null
  return (
    <div className="form-group">
      <label>{label}</label>
      <div>{children}</div>
    </div>
  )
}

const list = (items) => (items?.length ? <ul style={{ paddingLeft: 20 }}>{items.map((t, i) => <li key={i}>{t}</li>)}</ul> : null)

export function Sources({ sources }) {
  return (
    <Block label="Sources">
      {list(sources?.map((s) => (s.note ? `${s.ref} (${s.note})` : s.ref)))}
    </Block>
  )
}

export function QuestionAnswer({ body }) {
  return (
    <>
      <Block label="Model answer">{body.model_answer}</Block>
      <Block label="Why">{body.explanation}</Block>
      <Block label="Common mistakes">{list(body.common_mistakes)}</Block>
      <Block label="What is being evaluated">{body.dpe_evaluating}</Block>
      <Block label="On a real flight">{body.real_world}</Block>
      <Block label="Basis">{body.requirement_level?.replace('_', ' ')}</Block>
      <Block label="Exceptions and limits">{body.caveats}</Block>
      <Block label="Follow-up probes">{list(body.follow_ups)}</Block>
      <Sources sources={body.sources} />
    </>
  )
}

export default function ContentBody({ collection, body }) {
  if (collection === 'questions') {
    return (
      <>
        <p><strong>{body.question}</strong></p>
        {body.revises && <Block label={`Revises ${body.revises}`}>{body.revision_reason}</Block>}
        <QuestionAnswer body={body} />
      </>
    )
  }
  return (
    <>
      <p><strong>{body.title}</strong></p>
      {collection === 'scenarios' && (
        <>
          <Block label="Situation">{body.situation}</Block>
          {body.decision_points.map((d, i) => (
            <details key={i}>
              <summary>Decision {i + 1}: {d.prompt}</summary>
              <Block label="Strong response">{d.strong_response}</Block>
              <Block label="Red flags">{list(d.red_flags)}</Block>
            </details>
          ))}
          <Block label="Debrief">{body.debrief}</Block>
        </>
      )}
      {collection === 'oral_flows' && (
        <>
          <Block label="Opening">{body.opening}</Block>
          {body.stages.map((s, i) => (
            <details key={i}>
              <summary>Stage {s.level}: {s.prompt}</summary>
              <Block label="Expected">{s.expected}</Block>
              <Block label="If weak">{s.if_weak}</Block>
              <Block label="If strong">{s.if_strong}</Block>
            </details>
          ))}
        </>
      )}
      {collection === 'quick_reference' && (
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Item</th><th>Detail</th><th>Source</th></tr></thead>
            <tbody>
              {body.rows.map((r, i) => <tr key={i}><td>{r.item}</td><td>{r.detail}</td><td>{r.source}</td></tr>)}
            </tbody>
          </table>
        </div>
      )}
      {collection === 'binder' && <Block label={body.part}>{list(body.items.map((i) => (i.tip ? `${i.label}: ${i.tip}` : i.label)))}</Block>}
      {collection === 'readiness' && (
        <>
          <Block label="Ready when">{list(body.ready_when)}</Block>
          <Block label="Not ready yet if">{list(body.not_ready_signs)}</Block>
        </>
      )}
      {collection === 'element_guides' && (
        <>
          <Block label="ACS element">{body.acs?.join(', ')} ({body.acs_document})</Block>
          <Block label="Provenance">{body.provenance?.replace(/_/g, ' ')}</Block>
          <Block label="Learning objective">{body.learning_objective}</Block>
          <Block label="What it means">{body.plain_language}</Block>
          <Block label="Expected to show">{body.expectation}</Block>
          <Block label="Why it matters">{body.why_it_matters}</Block>
          <Block label="Evaluation examples">{list(body.evaluation_methods?.map((m) => `${m.method.replace(/_/g, ' ')}: ${m.example}`))}</Block>
          <Block label="Misconceptions">{list(body.common_misconceptions?.map((m) => `${m.misconception} Instead: ${m.correction}`))}</Block>
          <Block label="Distinctions">{list(body.important_distinctions)}</Block>
          <Block label="Related resources">{list(body.related_resources)}</Block>
        </>
      )}
      {collection === 'study_recommendations' && (
        <>
          <Block label="Read">{list(body.read)}</Block>
          <Block label="Practice">{list(body.practice)}</Block>
        </>
      )}
      <Sources sources={body.sources} />
    </>
  )
}
