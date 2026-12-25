import { useState } from 'react'
import { Navigate, useSearchParams } from 'react-router-dom'
import Layout from '../components/Layout'
import { Card, PageHeader, LoadingState, EmptyState, Button } from '../components/ui'
import StatusPanel from '../components/membership/StatusPanel'
import ResourceLibrary from '../components/membership/ResourceLibrary'
import CancelDialog from '../components/membership/CancelDialog'
import { useMembershipOverview, openSession } from '../components/membership/useMembership'
import { getMembershipAdapter } from '../lib/membership/client'
import { membershipUiEnabled } from '../lib/membership/flag'
import { buildLibrary } from '../lib/membership/model'

export default function MemberAccount() {
  if (!membershipUiEnabled()) return <Navigate to="/dashboard" replace />
  return <Dashboard />
}

function Dashboard() {
  const { status, overview, refresh, setOverview } = useMembershipOverview()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmCancel, setConfirmCancel] = useState(false)
  const state = overview?.membership?.state ?? 'none'
  // A checkout redirect is only a hint to re-read state; it grants nothing.
  const returnedFromCheckout = params.get('checkout') === 'return' && state === 'none'

  async function run(action) {
    setBusy(true); setError('')
    try { await action() } catch (err) { setError(err.message); setBusy(false) }
  }
  const subscribe = () => run(() => openSession('checkout'))
  const manageBilling = () => run(() => openSession('portal'))
  const cancel = () => run(async () => {
    setOverview(await (await getMembershipAdapter()).requestCancellation())
    setConfirmCancel(false); setBusy(false)
  })

  const library = overview ? buildLibrary(overview.catalog) : null
  return (
    <Layout>
      <div className="membership-page">
        <PageHeader eyebrow="Apex Advantage" title="Your membership" />
        {error && <p role="alert" className="membership-error">{error}</p>}
        {status === 'loading' && <LoadingState label="Loading membership…" />}
        {status === 'unavailable' && <EmptyState title="Membership is not open yet" description="Check back soon." />}
        {status === 'error' && <EmptyState title="We could not load your membership" description="Please refresh and try again." />}
        {status === 'ready' && (
          <>
            {returnedFromCheckout && (
              <p className="membership-banner" role="status">
                We are confirming your payment. Access starts when it is confirmed.{' '}
                <Button variant="link" onClick={refresh}>Check again</Button>
              </p>
            )}
            <StatusPanel overview={overview} busy={busy} onSubscribe={subscribe} onManageBilling={manageBilling}
              onCancel={() => setConfirmCancel(true)} onBrowse={() => document.getElementById('member-library')?.scrollIntoView({ behavior: 'smooth' })} />
            <div className="membership-summary">
              <Card><h3>Library</h3><p className="membership-summary__value">{library.availableCount} of {library.includedCount}</p><p>included resources available to you</p></Card>
              <Card><h3>Progress</h3>
                {overview.progress
                  ? <><p className="membership-summary__value">{overview.progress.completed} of {overview.progress.total}</p><p>resources started</p></>
                  : <p>Join to start tracking progress.</p>}
              </Card>
            </div>
            <h2 className="membership-section" id="member-library">Library</h2>
            <ResourceLibrary catalog={overview.catalog} />
          </>
        )}
        {confirmCancel && <CancelDialog periodEnd={overview?.membership?.currentPeriodEnd} busy={busy} error={error} onConfirm={cancel} onClose={() => setConfirmCancel(false)} />}
      </div>
    </Layout>
  )
}
