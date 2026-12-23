import { StatusBadge, EmptyState } from '../ui'
import { buildLibrary } from '../../lib/membership/model'

/** Only released resources are listed. "Available" is the server's answer. */
export default function ResourceLibrary({ catalog }) {
  const { included, separate } = buildLibrary(catalog)
  if (included.length === 0 && separate.length === 0) {
    return <EmptyState title="No resources released yet" description="Released resources appear here." />
  }
  return (
    <div className="membership-library">
      <ul className="membership-library__list" aria-label="Included resources">
        {included.map((r) => (
          <li key={r.key} className="membership-resource">
            <div>
              <h3>{r.title}</h3>
              {r.description && <p>{r.description}</p>}
            </div>
            <StatusBadge tone={r.canAccess ? 'success' : 'neutral'}>{r.canAccess ? 'Available' : 'Included with membership'}</StatusBadge>
          </li>
        ))}
      </ul>
      {separate.length > 0 && (
        <>
          <h3 className="membership-library__subhead">Sold separately</h3>
          <ul className="membership-library__list" aria-label="Sold separately">
            {separate.map((r) => (
              <li key={r.key} className="membership-resource">
                <div><h3>{r.title}</h3>{r.description && <p>{r.description}</p>}</div>
                <StatusBadge tone={r.canAccess ? 'success' : 'neutral'}>{r.canAccess ? 'Owned' : 'Not included'}</StatusBadge>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
