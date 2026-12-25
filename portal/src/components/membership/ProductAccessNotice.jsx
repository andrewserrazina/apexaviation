import { Link } from 'react-router-dom'
import { Card } from '../ui'
import { PLAN, formatPrice } from '../../lib/membership/model'
import { membershipOnlyUiEnabled, resolveProductCta } from '../../lib/membership/commercial'

/**
 * Replaces a standalone digital-product purchase CTA once membership-only is
 * on. When it is off (default) this renders `fallback`, the existing CTA, so
 * adopting it changes nothing until release. Reusable by any dashboard.
 *
 * Props come from server-resolved facts (`ownsStandalone`, `memberHasAccess`).
 */
export default function ProductAccessNotice({ productName, ownsStandalone = false, memberHasAccess = false, fallback = null, env }) {
  const cta = resolveProductCta({ ownsStandalone, memberHasAccess, membershipOnly: membershipOnlyUiEnabled(env) })
  if (cta === 'standalone') return fallback
  if (cta === 'owned') {
    return <p className="membership-banner" role="status">You own {productName}. It stays yours, with or without a membership.</p>
  }
  if (cta === 'included') {
    return <p className="membership-banner" role="status">{productName} is included in your {PLAN.name} membership.</p>
  }
  return (
    <Card className="membership-upgrade">
      <h2>{productName} is included with {PLAN.name}</h2>
      <p className="membership-upgrade__price"><strong>{formatPrice()}</strong> / month</p>
      <p>Monthly. Cancel any time. Anything you bought separately stays yours.</p>
      <Link to="/membership" className="btn-primary">See what is included</Link>
    </Card>
  )
}
