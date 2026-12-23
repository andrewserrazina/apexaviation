import { useCallback, useEffect, useState } from 'react'
import { getMembershipAdapter, MembershipNotIntegratedError } from '../../lib/membership/client'
import { safeRedirectTarget } from '../../lib/membership/model'

/** Loads the trusted overview. `status` is loading | ready | unavailable | error. */
export function useMembershipOverview(enabled = true) {
  const [state, setState] = useState({ status: enabled ? 'loading' : 'unavailable', overview: null })

  const refresh = useCallback(async () => {
    try {
      const adapter = await getMembershipAdapter()
      setState({ status: 'ready', overview: await adapter.getOverview() })
    } catch (err) {
      setState({ status: err instanceof MembershipNotIntegratedError ? 'unavailable' : 'error', overview: null })
    }
  }, [])

  useEffect(() => { if (enabled) refresh() }, [enabled, refresh])
  return { ...state, refresh, setOverview: (overview) => setState({ status: 'ready', overview }) }
}

/**
 * Starts a backend-created session and navigates to it. The target must be a
 * known provider host or same-origin path; returning from it changes nothing
 * until the backend resolver reports it.
 */
export async function openSession(kind, navigate = (url) => window.location.assign(url)) {
  const adapter = await getMembershipAdapter()
  const session = kind === 'portal' ? await adapter.createBillingPortalSession() : await adapter.createCheckoutSession()
  const target = safeRedirectTarget(session?.url, window.location.origin)
  if (!target) throw new Error('Unexpected billing address. Please try again.')
  navigate(target)
}
