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
  it('active members get a manage billing CTA instead of a new purchase CTA', async () => {
    mount('/membership/account', createFixtureAdapter({ scenario: 'active' }))
    await screen.findByText('Your membership is active.')
    expect(screen.getByText('Manage billing')).toBeTruthy()
    expect(screen.queryByText(/Join Apex Advantage All-Access/)).toBeNull()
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
    fireEvent.click(await screen.findByRole('button', { name: /Join Apex Advantage All-Access — \$19\.99\/month/ }))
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
  it('shows approved scope and exclusions without promising future products', async () => {
    mount('/membership', createFixtureAdapter({ scenario: 'none' }))
    expect(await screen.findByRole('table')).toBeTruthy()
    expect(screen.getAllByText(/\$19\.99/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Join Apex Advantage All-Access — $19.99/month' })).toBeTruthy()
    expect(screen.getByText(/Everything you need to study smarter/)).toBeTruthy()
    expect(screen.getAllByText(/Systems Lab, ACS Mastery Guide/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Draft, experimental, unapproved, unreleased/)).toBeTruthy()
    expect(screen.getAllByText(/instructor-delivered services are excluded/).length).toBeGreaterThan(0)
  })
})
