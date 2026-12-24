// Reverse navigation: from an Apex resource (Ground School module, Systems
// Lab) to the ACS Tasks and elements it covers. Other surfaces can link to
// /acs/:programKey/resource/:resourceId.
import { Link, useParams } from 'react-router-dom'
import { AcsShell, CodeLink } from '../../components/acs/AcsParts'
import { useAcs } from '../../components/acs/AcsWorkspace'
import EmptyState from '../../components/ui/EmptyState'
import { RESOURCE_TYPES, elementsForResource, resourceHref } from '../../lib/acs/resources'

export default function AcsResource() {
  const acs = useAcs()
  return <AcsShell title="Resource coverage">{acs.status === 'ready' && <ResourceBody />}</AcsShell>
}

function ResourceBody() {
  const { resourceId } = useParams()
  const { model, resources, programKey } = useAcs()
  const found = elementsForResource(resources, model, resourceId)
  if (!found) return <EmptyState title="Resource not found" action={<Link className="btn-secondary" to={`/acs/${programKey}`}>Open the explorer</Link>} />
  const { resource, tasks, elements } = found
  const href = resourceHref(resource)
  return (
    <section className="acs-section" aria-labelledby="res-title">
      <p className="acs-eyebrow">{RESOURCE_TYPES[resource.type] ?? resource.type}</p>
      <h3 className="acs-section__title" id="res-title">{resource.title}</h3>
      <p className="acs-section__note">Mapped at {resource.mappingLevel} level. Source: {resource.mappingSource}.</p>
      {href && <a className="btn-secondary" href={href} target="_blank" rel="noreferrer">Open resource</a>}
      {tasks.map((t) => (
        <div key={t.code}>
          <h4>{t.code} {t.title}</h4>
          <ul>
            {[...model.elements.values()].filter((e) => e.taskCode === t.code && !e.parentCode).map((e) => (
              <li key={e.code}><CodeLink programKey={programKey} code={e.code} /> {e.officialText}</li>
            ))}
          </ul>
        </div>
      ))}
      {elements.length > 0 && <><h4>Elements</h4><ul>{elements.map((e) => <li key={e.code}><CodeLink programKey={programKey} code={e.code} /> {e.officialText}</li>)}</ul></>}
    </section>
  )
}
