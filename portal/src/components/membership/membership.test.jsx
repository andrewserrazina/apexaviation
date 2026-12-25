import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'

vi.mock('../Layout', () => ({ default: ({ children }) => <div>{children}</div> }))
vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u' }, profile: { role: 'student' } }) }))

import MemberAccount from '../../pages/MemberAccount'
import Membership from '../../pages/Membership'
import { setMembershipAdapter, liveAdapter } from '../../lib/membership/client'
import { createFixtureAdapter } from '../../lib/membership/fixtures'

const mount = (path, adapter) => {
  setMembershipAdapter(adapter)
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/membership" element={<Membership />} />
        <Route path="/membership/account" element={<MemberAccount />} />
        <Route path="/dashboard" element={<p>dashboard-home</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => vi.stubEnv('VITE_MEMBERSHIP_ALL_ACCESS_ENABLED', 'true'))
afterEach(() => { cleanup(); setMembershipAdapter(null); vi.unstubAllEnvs() })

describe('release gate', () => {
  it('redirects both routes to the dashboard when the flag is off', () => {
    vi.stubEnv('VITE_MEMBERSHIP_ALL_ACCESS_ENABLED', '')
    mount('/membership', createFixtureAdapter({ scenario: 'active' }))
    expect(screen.getByText('dashboard-home')).toBeTruthy()
    cleanup()
    mount('/membership/account', createFixtureAdapter({ scenario: 'active' }))
    expect(screen.getByText('dashboard-home')).toBeTruthy()
  })
  it('shows an unavailable state, not billing, when no live backend exists', async () => {
    mount('/membership/account', liveAdapter)
    expect(await screen.findByText('Membership is not open yet')).toBeTruthy()
  })
})

describe('dashboard states', () => {
  it.each([
    ['active', 'Your membership is active.', 'Cancel membership'],
    ['canceling', 'Your membership will end.', null],
    ['grace', 'We could not process your last payment.', 'Cancel membership'],
    ['expired', 'Your membership has expired.', null],
    ['revoked', 'Member access was removed.', null],
  ])('%s', async (scenario, headline, cancelLabel) => {
    mount('/membership/account', createFixtureAdapter({ scenario }))
    expect(await screen.findByText(headline)).toBeTruthy()
    expect(!!screen.queryByText('Cancel membership')).toBe(!!cancelLabel)
  })
  it('past-due shows a payment recovery alert', async () => {
    mount('/membership/account', createFixtureAdapter({ scenario: 'grace' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/could not process/)
    expect(screen.getByText('Update payment method')).toBeTruthy()
  })
  it('never lists unreleased resources', async () => {
    mount('/membership/account', createFixtureAdapter({ scenario: 'active' }))
    await screen.findByText('Your membership is active.')
    expect(screen.queryByText(/Unreleased resource/)).toBeNull()
  })
})

describe('checkout never grants access', () => {
  it('a checkout return URL alone leaves a non-member a non-member', async () => {
    mount('/membership/account?checkout=return', createFixtureAdapter({ scenario: 'none' }))
    expect(await screen.findByText(/confirming your payment/)).toBeTruthy()
    expect(screen.getByText('Not a member')).toBeTruthy()
  })
  it('refuses an unexpected redirect target', async () => {
    const adapter = { ...createFixtureAdapter({ scenario: 'none' }), createCheckoutSession: async () => ({ url: 'https://evil.example/pay' }) }
    mount('/membership/account', adapter)
    fireEvent.click(await screen.findByText(/Join for \$19\.99/))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Unexpected billing address/)
  })
})

describe('cancellation', () => {
  it('cancels at period end and keeps access', async () => {
    mount('/membership/account', createFixtureAdapter({ scenario: 'active' }))
    fireEvent.click(await screen.findByText('Cancel membership'))
    fireEvent.click(screen.getByText('Cancel at period end'))
    await waitFor(() => expect(screen.getByText('Your membership will end.')).toBeTruthy())
    expect(screen.getAllByText('Available').length).toBeGreaterThan(0)
  })
})

describe('landing', () => {
  it('shows price, comparison and the upgrade prompt to a non-member', async () => {
    mount('/membership', createFixtureAdapter({ scenario: 'none' }))
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(screen.getAllByText(/\$19\.99/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Join for \$19\.99/)).toBeTruthy()
  })
})

// ---- APEX-MEM-014: membership-only notice and comparison
import ProductAccessNotice from './ProductAccessNotice'
import PlanComparison from './PlanComparison'

const notice = (props, env) => render(
  <MemoryRouter><ProductAccessNotice productName="Checkride Prep" fallback={<button>Buy standalone</button>} env={env} {...props} /></MemoryRouter>,
)
const ON_ENV = { VITE_MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', VITE_MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'true' }

describe('ProductAccessNotice (membership-only)', () => {
  it('renders the existing CTA unchanged while the gate is off', () => {
    notice({}, { VITE_MEMBERSHIP_ALL_ACCESS_ENABLED: 'true' })
    expect(screen.getByRole('button', { name: 'Buy standalone' })).toBeTruthy()
  })
  it('stays off if only the membership-only flag is set', () => {
    notice({}, { VITE_MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'true' })
    expect(screen.getByRole('button', { name: 'Buy standalone' })).toBeTruthy()
  })
  it('replaces the purchase CTA with membership enrollment when on', () => {
    notice({}, ON_ENV)
    expect(screen.queryByRole('button', { name: 'Buy standalone' })).toBeNull()
    expect(screen.getByRole('link', { name: 'See what is included' }).getAttribute('href')).toBe('/membership')
    expect(screen.getByText(/\$19\.99/)).toBeTruthy()
  })
  it('tells a legacy owner they keep it, even with membership-only on', () => {
    notice({ ownsStandalone: true }, ON_ENV)
    expect(screen.getByRole('status').textContent).toMatch(/stays yours/)
    expect(screen.queryByRole('link')).toBeNull()
  })
  it('tells a member it is included', () => {
    notice({ memberHasAccess: true }, ON_ENV)
    expect(screen.getByRole('status').textContent).toMatch(/included in your/)
  })
  it('comparison says standalone is no longer sold only when on', () => {
    const { unmount } = render(<PlanComparison env={ON_ENV} />)
    expect(screen.getByText('Purchased earlier; no longer sold')).toBeTruthy()
    unmount()
    render(<PlanComparison env={{}} />)
    expect(screen.getByText('One-time purchase')).toBeTruthy()
  })
})
