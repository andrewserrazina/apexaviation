import { PLAN, formatPrice } from '../../lib/membership/model'

// Facts about how each option is bought and kept. No claims about content:
// what the membership includes is whatever the released catalog says.
const ROWS = [
  ['How you pay', 'One-time purchase', `${formatPrice()} per month, recurring`],
  ['What you get', 'The resource you bought', 'Released, eligible digital learning features in the library, including Systems Lab, ACS Mastery Guide, checkride preparation, question banks, practice scenarios, and readiness tools when released and eligible'],
  ['What is excluded', 'Not applicable', 'Draft, experimental, unapproved, unreleased, and instructor-delivered services are excluded'],
  ['New releases', 'Sold separately', 'Added only when explicitly released and marked member-eligible'],
  ['If you stop', 'You keep it', 'Member access ends at the end of the paid period'],
  ['Your standalone purchases', 'Yours', 'Unchanged. Cancelling never removes them'],
]

export default function PlanComparison() {
  return (
    <div className="membership-table-wrap">
      <table className="membership-table">
        <caption className="sr-only">Standalone purchase compared with {PLAN.name}</caption>
        <thead>
          <tr>
            <th scope="col"><span className="sr-only">Feature</span></th>
            <th scope="col">Standalone purchase</th>
            <th scope="col" className="membership-table__featured">{PLAN.name}</th>
          </tr>
        </thead>
        <tbody>
          {ROWS.map(([label, standalone, member]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td data-label="Standalone purchase">{standalone}</td>
              <td data-label={PLAN.name} className="membership-table__featured">{member}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
