import { Card, StatusBadge, Button } from '../ui'
import { describeMembership, viewForState } from '../../lib/membership/model'

/** Member status, paid-through/renewal info and the one next action. */
export default function StatusPanel({ overview, busy, onSubscribe, onManageBilling, onCancel, onBrowse }) {
  const info = describeMembership(overview)
  const view = viewForState(info.state)
  const recovery = info.state === 'grace'
  const act = {
    subscribe: onSubscribe, manage_billing: onManageBilling, browse_library: onBrowse,
    contact_support: () => { window.location.href = 'mailto:info@apexaviationtx.com' },
  }[info.nextAction.kind]

  return (
    <Card className={`membership-status membership-status--${info.state}`}>
      <div className="membership-status__head">
        <h2>Membership</h2>
        <StatusBadge tone={view.tone}>{view.label}</StatusBadge>
      </div>
      <div role={recovery ? 'alert' : 'status'}>
        <p className="membership-status__headline">{info.headline}</p>
        <p className="membership-status__detail">{info.detail}</p>
      </div>
      {overview?.standalone?.checkridePrep && (
        <p className="membership-status__note">Your Checkride Prep purchase is separate and stays yours in every state.</p>
      )}
      <div className="membership-status__actions">
        <Button variant="primary" onClick={act} disabled={busy}>{info.nextAction.label}</Button>
        {info.canManageBilling && info.nextAction.kind !== 'manage_billing' && (
          <Button onClick={onManageBilling} disabled={busy}>Manage billing</Button>
        )}
        {info.canCancel && <Button variant="danger" onClick={onCancel} disabled={busy}>Cancel membership</Button>}
      </div>
    </Card>
  )
}
