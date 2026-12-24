// APEX-ACS-004 review desk UI: priority order, source verification display,
// filters, and the approval gate. Supabase is stubbed; nothing is written.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react'

const rpc = vi.fn(async () => ({ data: { status: 'approved' }, error: null }))
const rows = [
  { id: 'a', item_key: 'PPL-Q-Z', version: 1, status: 'in_review', collection: 'questions', review_notes: null, body: { acs: ['PA.I.B.K2'], question: 'Plain item', sources: [{ ref: '14 CFR 43.3(g)' }] } },
  { id: 'b', item_key: 'PPL-Q-I-A-001', version: 1, status: 'in_review', collection: 'questions', review_notes: null, body: { acs: ['PA.I.A.K4'], question: 'Documents item', model_answer: 'm', explanation: 'e', common_mistakes: [], follow_ups: [], sources: [{ ref: '14 CFR 61.3' }, { ref: '14 CFR 61.51(i)' }] } },
]
vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ order: () => ({ order: () => ({ limit: async () => ({ data: rows, error: null }) }) }) }) }) }),
    rpc: (...a) => rpc(...a),
  },
}))
// A fixed ledger with one open conflict, independent of which conflicts are
// still open in the committed one.
vi.mock('../../../../content/acs-sources/resolutions.json', () => ({
  default: {
    rows: [{ item: 'PPL-Q-I-A-001', add: ['14 CFR 61.51(i)'], verifiedAgainst: 'fixture' }],
    textConflicts: [{ item: 'PPL-Q-I-A-001', field: 'caveats', issue: 'fixture conflict', proposal: 'fixture proposal' }],
    unresolved: [],
  },
}))
vi.mock('../Modal', () => ({ default: ({ title, children }) => <div role="dialog" aria-label={title}>{children}</div> }))

const ReviewDesk = (await import('./ReviewDesk')).default
afterEach(() => { cleanup(); rpc.mockClear() })
const areas = [{ area: 'I', title: 'Preflight Preparation' }]

describe('ReviewDesk', () => {
  it('lists conflicted items first with their score and a labelled filter set', async () => {
    render(<ReviewDesk programKey="private_airplane" areas={areas} />)
    const list = await screen.findByRole('list', { name: 'Review queue' })
    const buttons = within(list).getAllByRole('button')
    expect(buttons[0].textContent).toContain('PPL-Q-I-A-001')
    expect(buttons[0].textContent).toContain('source conflict')
    for (const label of ['Status', 'Type', 'Area', 'Flag', 'Search']) expect(screen.getByLabelText(label)).toBeTruthy()
  })

  it('filters to known conflicts', async () => {
    render(<ReviewDesk programKey="private_airplane" areas={areas} />)
    await screen.findByRole('list', { name: 'Review queue' })
    fireEvent.change(screen.getByLabelText('Flag'), { target: { value: 'conflict' } })
    const buttons = within(screen.getByRole('list', { name: 'Review queue' })).getAllByRole('button')
    expect(buttons).toHaveLength(1)
  })

  it('shows text-checked versus index-only sources and keeps Approve disabled until the checklist is confirmed', async () => {
    render(<ReviewDesk programKey="private_airplane" areas={areas} />)
    fireEvent.click((await screen.findAllByRole('button', { name: /PPL-Q-I-A-001/ }))[0])
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText(/Checked against text/)).toBeTruthy()
    expect(within(dialog).getByText(/text not re-checked/)).toBeTruthy()
    expect(within(dialog).getByText(/Source conflict \(caveats\)/)).toBeTruthy()
    const approve = within(dialog).getByRole('button', { name: 'Approve this item' })
    expect(approve.disabled).toBe(true)
    for (const box of within(dialog).getAllByRole('checkbox')) fireEvent.click(box)
    expect(approve.disabled).toBe(false)
    fireEvent.click(approve)
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1))
    expect(rpc).toHaveBeenCalledWith('review_checkride_content', { p_item_id: 'b', p_decision: 'approved', p_notes: null })
  })

  it('never calls the review function on its own', async () => {
    render(<ReviewDesk programKey="private_airplane" areas={areas} />)
    await screen.findByRole('list', { name: 'Review queue' })
    expect(rpc).not.toHaveBeenCalled()
  })
})
