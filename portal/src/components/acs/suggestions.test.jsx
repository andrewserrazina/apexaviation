// APEX-ACS-004: the progress page's study suggestions come only from recorded
// gaps, link only registry resources, and never claim a checkride prediction.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom'

vi.mock('../../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, profile: { role: 'admin' }, loading: false }) }))
vi.mock('../Layout', () => ({ default: ({ children }) => <div>{children}</div> }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))
const { AcsWorkspaceProvider } = await import('./AcsWorkspace')
const AcsProgress = (await import('../../pages/acs/AcsProgress')).default
afterEach(cleanup)

const items = [
  { collection: 'questions', key: 'PPL-Q-1', version: 1, status: 'draft', body: { acs: ['PA.I.B.K3a'], question: 'Beacon?', difficulty: 2, sources: [{ ref: '14 CFR 91.213(d)' }] } },
  { collection: 'element_guides', key: 'PPL-G-1', version: 1, status: 'draft', body: { acs: ['PA.I.B.K3a'], plain_language: 'x', learning_objective: 'y', sources: [{ ref: '14 CFR 91.213' }] } },
]
const day = (n) => new Date(Date.now() - n * 86400000).toISOString()
const attempt = (n) => ({ item_key: 'PPL-Q-1', collection: 'questions', acs_codes: ['PA.I.B.K3a'], outcome: 'incorrect', confidence: 2, created_at: day(n) })
const services = (attempts) => ({
  loadProgramContent: async () => ({ mode: 'preview', items }),
  loadAcsRecords: async () => ({ available: true, selfRatings: [], attempts, bookmarks: [], deficiencies: [], instructorAssessments: [] }),
})
function renderProgress(attempts) {
  const Shell = () => <AcsWorkspaceProvider programKey="private_airplane" userId="u1" services={services(attempts)}><Outlet /></AcsWorkspaceProvider>
  render(<MemoryRouter initialEntries={['/acs/private_airplane/progress']}><Routes><Route path="/acs/:programKey" element={<Shell />}><Route path="progress" element={<AcsProgress />} /></Route></Routes></MemoryRouter>)
}

describe('Suggested next steps', () => {
  it('explains the gap, lists the guide and a verified resource, and carries the no-prediction notice', async () => {
    renderProgress([attempt(5), attempt(2)])
    const section = (await screen.findByRole('heading', { name: 'Suggested next steps' })).closest('section')
    expect(within(section).getByText(/do not predict a checkride result/)).toBeTruthy()
    expect(within(section).getByText(/missed on the last two attempts/)).toBeTruthy()
    expect(within(section).getByText('Read the element guide')).toBeTruthy()
    expect(within(section).getByRole('link', { name: /Ground School Module 4/ }).getAttribute('href')).toMatch(/^https:\/\/apexaviationtx\.com\//)
  })

  it('shows nothing flagged when there is no evidence', async () => {
    renderProgress([])
    const section = (await screen.findByRole('heading', { name: 'Suggested next steps' })).closest('section')
    expect(within(section).getByText(/Nothing is flagged/)).toBeTruthy()
    expect(within(section).queryByRole('list')).toBeNull()
  })
})
