import { PLAN, formatPrice } from '../../lib/membership/model'
import { membershipOnlyUiEnabled } from '../../lib/membership/commercial'

// Facts about how each option is bought and kept. No claims about content:
// what the membership includes is whatever the released catalog says.
const ROWS = [
  ['How you pay', 'One-time purchase', `${formatPrice()} per month, recurring`],
  ['What you get', 'The resource you bought', 'Every released, member-eligible resource in the library'],
  ['New releases', 'Sold separately', 'Added to the library when released and member-eligible'],
  ['If you stop', 'You keep it', 'Member access ends at the end of the paid period'],
  ['Your standalone purchases', 'Yours', 'Unchanged. Cancelling never removes them'],
]

// Once membership-only is on, the standalone column describes purchases already
// made, not an option to buy. Default off: the rows above are unchanged.
const MEMBERSHIP_ONLY_ROWS = [
  ['How you pay', 'Purchased earlier; no longer sold', `${formatPrice()} per month, recurring`],
  ['What you get', 'The resource you bought', 'Every released, member-eligible resource in the library'],
  ['New releases', 'Not sold separately', 'Added to the library when released and member-eligible'],
  ROWS[3],
  ROWS[4],
]

export default function PlanComparison({ env }) {
  const rows = membershipOnlyUiEnabled(env) ? MEMBERSHIP_ONLY_ROWS : ROWS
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
          {rows.map(([label, standalone, member]) => (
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
