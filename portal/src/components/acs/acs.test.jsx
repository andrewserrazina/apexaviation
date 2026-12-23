// APEX-ACS-002 UI: explorer, element page, deficiency review, practice
// sessions and the admin-only release gate. Synthetic content; services and
// auth are stubbed so nothing touches Supabase.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Routes, Route, Outlet } from 'react-router-dom'

const auth = { user: { id: 'u1' }, profile: { role: 'admin' }, loading: false }
vi.mock('../../context/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../Layout', () => ({ default: ({ children }) => <div>{children}</div> }))
vi.mock('../../lib/supabase', () => ({ supabase: {} }))

const { AcsWorkspaceProvider } = await import('./AcsWorkspace')
const AcsExplorer = (await import('../../pages/acs/AcsExplorer')).default
const AcsElement = (await import('../../pages/acs/AcsElement')).default
const AcsDeficiencies = (await import('../../pages/acs/AcsDeficiencies')).default
const AcsPractice = (await import('../../pages/acs/AcsPractice')).default
const ProtectedRoute = (await import('../ProtectedRoute')).default

afterEach(cleanup)
beforeEach(() => { auth.profile = { role: 'admin' }; window.sessionStorage.clear() })

const items = [
  { collection: 'questions', key: 'PPL-Q-1', version: 1, status: 'draft', body: { acs: ['PA.I.B.K3a', 'PA.I.B.R1'], question: 'Your beacon is inoperative. Can you go?', model_answer: 'Work through 91.213(d).', difficulty: 2, common_mistakes: ['Checking only 91.205'], follow_ups: ['Who may deactivate it?'], sources: [{ ref: '14 CFR 91.213(d)' }] } },
  { collection: 'scenarios', key: 'PPL-S-1', version: 1, status: 'approved', body: { acs: ['PA.I.B.R1', 'PA.I.B.S3'], title: 'Evening departure', situation: 'Ten minutes to go.', difficulty: 3, decision_points: [{ prompt: 'What now?', strong_response: 'Stop and evaluate.', red_flags: ['Writing it up later'] }], debrief: 'd', sources: [{ ref: '14 CFR 91.405' }] } },
  { collection: 'element_guides', key: 'PPL-G-1', version: 1, status: 'draft', body: { acs: ['PA.I.B.K3a'], plain_language: 'Apex plain explanation.', learning_objective: 'Decide.', evaluation_methods: [{ method: 'oral', example: 'Walk me through it.' }], sources: [{ ref: '14 CFR 91.213' }] } },
]

function services(overrides = {}) {
  return {
    loadProgramContent: vi.fn(async () => ({ mode: 'preview', items })),
    loadAcsRecords: vi.fn(async () => ({ available: true, selfRatings: [], attempts: [], bookmarks: [], deficiencies: [], instructorAssessments: [] })),
    recordAttempt: vi.fn(async (_u, _p, item, r) => ({ item_key: item.key, collection: item.collection, acs_codes: item.body.acs, outcome: r.outcome, confidence: r.confidence, created_at: new Date().toISOString() })),
    setBookmark: vi.fn(async () => {}),
    addDeficiency: vi.fn(async (_u, _p, doc, r) => ({ id: r.input, raw_code: r.input, element_code: r.element?.code ?? null, resolution_status: r.status, remediation_status: 'open', created_at: new Date().toISOString() })),
    updateDeficiency: vi.fn(),
    deleteDeficiency: vi.fn(),
    ...overrides,
  }
}

function renderAt(path, svc = services()) {
  const Shell = () => <AcsWorkspaceProvider programKey="private_airplane" userId="u1" services={svc}><Outlet /></AcsWorkspaceProvider>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/acs/:programKey" element={<Shell />}>
          <Route index element={<AcsExplorer />} />
          <Route path="element/:code" element={<AcsElement />} />
          <Route path="practice" element={<AcsPractice />} />
          <Route path="deficiencies" element={<AcsDeficiencies />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  return svc
}

describe('ACS Explorer', () => {
  it('lists the official standard and searches by code', async () => {
    renderAt('/acs/private_airplane')
    expect(await screen.findByRole('heading', { name: 'ACS Explorer' })).toBeTruthy()
    expect(screen.getByText(/Admin preview/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText(/Search by ACS code/), { target: { value: 'pa.i.b.k3a' } })
    expect(await screen.findByText(/^2 matching elements/)).toBeTruthy()
    expect(screen.getByRole('link', { name: 'PA.I.B.K3a' })).toBeTruthy()
  })

  it('shows an empty state when nothing matches', async () => {
    renderAt('/acs/private_airplane?q=zzzznomatch')
    expect(await screen.findByText('No elements match')).toBeTruthy()
  })

  it('shows a retryable error when loading fails', async () => {
    renderAt('/acs/private_airplane', services({ loadProgramContent: vi.fn(async () => { throw new Error('Network down') }) }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/Network down/)
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
  })
})

describe('element learning page', () => {
  it('separates official wording from labelled Apex content and shows draft status', async () => {
    renderAt('/acs/private_airplane/element/PA.I.B.K3a')
    expect(await screen.findByText('PA.I.B.K3a · Official FAA wording')).toBeTruthy()
    expect(screen.getByText('a. Flying with inoperative equipment')).toBeTruthy()
    expect(screen.getByText(/Original Apex instruction. Not FAA text/)).toBeTruthy()
    expect(screen.getByText(/not official FAA test questions/)).toBeTruthy()
    expect(screen.getAllByText('Draft — not instructor reviewed').length).toBeGreaterThan(0)
    expect(screen.getByText(/14 CFR 91.213\(d\)/).textContent).toMatch(/awaiting instructor review/)
    expect(screen.getByText(/Checking only 91.205/)).toBeTruthy()
  })

  it('records a self-graded attempt and updates progress', async () => {
    const svc = renderAt('/acs/private_airplane/element/PA.I.B.K3a')
    fireEvent.click(await screen.findByRole('button', { name: /reveal the model answer/ }))
    fireEvent.click(screen.getByRole('button', { name: 'I had it' }))
    await waitFor(() => expect(svc.recordAttempt).toHaveBeenCalledTimes(1))
    expect(svc.recordAttempt.mock.calls[0][3]).toMatchObject({ outcome: 'correct', confidence: 2 })
    expect(await screen.findByText(/Practiced 1 time/)).toBeTruthy()
  })

  it('never offers proficiency on a skill element without an instructor', async () => {
    renderAt('/acs/private_airplane/element/PA.I.B.S3')
    expect(await screen.findByText(/Proficiency on this element is recorded only when an instructor observes it/)).toBeTruthy()
    expect(screen.getByText(/What this scenario evaluates/)).toBeTruthy()
  })

  it('suggests the corrected code for a mistyped deep link', async () => {
    renderAt('/acs/private_airplane/element/pa.i.b.k3A')
    expect(await screen.findByRole('link', { name: 'Open PA.I.B.K3a' })).toBeTruthy()
  })

  it('hides practice grading in the free sample', async () => {
    renderAt('/acs/private_airplane/element/PA.I.B.K3a', services({ loadProgramContent: vi.fn(async () => ({ mode: 'sample', items: [{ ...items[0], status: undefined, sample: true }] })) }))
    fireEvent.click(await screen.findByRole('button', { name: /reveal the model answer/ }))
    expect(screen.queryByRole('button', { name: 'I had it' })).toBeNull()
    expect(screen.getByText('Free sample')).toBeTruthy()
  })
})

describe('deficiency review', () => {
  it('resolves codes without guessing and saves them', async () => {
    const svc = renderAt('/acs/private_airplane/deficiencies')
    fireEvent.change(await screen.findByLabelText(/Codes from your report/), { target: { value: 'pa.i.b.k3a, PLT058, PA.I.B.K9' } })
    fireEvent.click(screen.getByRole('button', { name: 'Check codes' }))
    const preview = within(screen.getByRole('region', { name: 'What these codes mean' }))
    expect(preview.getByText(/interpreted as/)).toBeTruthy()
    expect(preview.getByText(/learning statement code/)).toBeTruthy()
    expect(preview.getByText(/different revision/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save to my review list' }))
    await waitFor(() => expect(svc.addDeficiency).toHaveBeenCalledTimes(3))
    expect(screen.getByText(/does not replace the instructor review/)).toBeTruthy()
  })
})

describe('practice sessions', () => {
  it('builds a session and keeps the place across navigation', async () => {
    renderAt('/acs/private_airplane/practice')
    fireEvent.click(await screen.findByRole('button', { name: 'Start session' }))
    expect(await screen.findByText(/Mixed review · 1 of 2/)).toBeTruthy()
    const link = screen.getAllByRole('link', { name: 'PA.I.B.K3a' })[0]
    expect(link.getAttribute('href')).toMatch(/\?session=/)
  })
})

describe('release gate', () => {
  it('redirects non-admins away from the ACS routes', () => {
    auth.profile = { role: 'student' }
    render(
      <MemoryRouter initialEntries={['/acs']}>
        <Routes>
          <Route path="/acs" element={<ProtectedRoute adminOnly><p>ACS secret</p></ProtectedRoute>} />
          <Route path="/dashboard" element={<p>Dashboard</p>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.queryByText('ACS secret')).toBeNull()
    expect(screen.getByText('Dashboard')).toBeTruthy()
  })

  it('every ACS route in App.jsx is admin-only', async () => {
    const { readFileSync } = await import('node:fs')
    const src = readFileSync(`${process.cwd()}/src/App.jsx`, 'utf8')
    const acsRoutes = src.split('\n').filter((l) => /path="\/acs/.test(l))
    expect(acsRoutes.length).toBe(2)
    for (const line of acsRoutes) expect(line).toMatch(/ProtectedRoute adminOnly/)
  })
})
