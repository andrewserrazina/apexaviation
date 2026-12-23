import { Card, Button } from '../ui'
import { PLAN, formatPrice } from '../../lib/membership/model'
import { membershipPurchaseSurface } from '../../../supabase/functions/_shared/entitlements'

/** Shown to non-members. Purchase is offered on web only (iOS stays closed). */
export default function UpgradePrompt({ onSubscribe, busy, loggedIn = true }) {
  const surface = membershipPurchaseSurface('web', true)
  return (
    <Card className="membership-upgrade">
      <h2>{PLAN.name}</h2>
      <p className="membership-upgrade__price"><strong>{formatPrice()}</strong> / month</p>
      <p>Monthly. Cancel any time. Your separate purchases are never affected.</p>
      {surface.available && (
        <Button variant="primary" onClick={onSubscribe} disabled={busy}>
          {loggedIn ? `Join for ${formatPrice()}/month` : 'Sign in to join'}
        </Button>
      )}
    </Card>
  )
}
