import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import Layout from '../components/Layout'
import ApexLogo from '../components/ApexLogo'
import { PageHeader, LoadingState, EmptyState } from '../components/ui'
import PlanComparison from '../components/membership/PlanComparison'
import ResourceLibrary from '../components/membership/ResourceLibrary'
import UpgradePrompt from '../components/membership/UpgradePrompt'
import { useMembershipOverview, openSession } from '../components/membership/useMembership'
import { membershipUiEnabled } from '../lib/membership/flag'
import { viewForState } from '../lib/membership/model'

// Public landing. Gated: renders nothing but a redirect unless the release
// flag is on. Signed-out visitors see the same page with a sign-in CTA.
export default function Membership() {
  if (!membershipUiEnabled()) return <Navigate to="/dashboard" replace />
  return <MembershipLanding />
}

function MembershipLanding() {
  const { user } = useAuth()
  const { status, overview } = useMembershipOverview(!!user)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const isMember = viewForState(overview?.membership?.state).hasAccess

  async function subscribe() {
    if (!user) { window.location.assign('/login?next=%2Fmembership'); return }
    setBusy(true); setError('')
    try { await openSession('checkout') } catch (err) { setError(err.message); setBusy(false) }
  }

  const body = (
    <div className="membership-page">
      <PageHeader eyebrow="Apex Advantage" title="All-Access Membership" description="One monthly membership for the released member-eligible library. Your separate purchases stay yours." />
      {error && <p role="alert" className="membership-error">{error}</p>}
      {user && status === 'loading' && <LoadingState label="Loading membership…" />}
      {user && status === 'unavailable' && <EmptyState title="Membership is not open yet" description="Check back soon." />}
      {user && status === 'error' && <EmptyState title="We could not load your membership" description="Please refresh and try again." />}
      {(!user || status === 'ready') && (
        <>
          {isMember
            ? <p className="membership-banner">You are a member. <Link to="/membership/account">Go to your membership</Link></p>
            : <UpgradePrompt onSubscribe={subscribe} busy={busy} loggedIn={!!user} />}
          <h2 className="membership-section">Standalone purchase or membership</h2>
          <PlanComparison />
          {overview && (<>
            <h2 className="membership-section">Included library</h2>
            <ResourceLibrary catalog={overview.catalog} />
          </>)}
        </>
      )}
    </div>
  )

  if (user) return <Layout>{body}</Layout>
  return (
    <div className="membership-public">
      <header className="membership-public__bar"><ApexLogo /><Link to="/login" className="btn-secondary">Sign in</Link></header>
      <main className="membership-public__main">{body}</main>
    </div>
  )
}
