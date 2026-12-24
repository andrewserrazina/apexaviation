import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import CheckrideContentReview from './CheckrideContentReview'
import { analyzeQueue } from '../lib/checkrideReviewFlags'

const question = (key, extra = {}) => ({
  id: key, item_key: key, version: 1, status: 'draft', collection: 'questions',
  body: {
    question: `How do you stay current for instrument flight ${key}`, model_answer: 'Six approaches within 6 months.', explanation: 'e',
    dpe_evaluating: 'd', real_world: 'r', common_mistakes: ['m'], acs: ['IR.I.A.K1'], sources: [{ ref: '14 CFR 61.57(c)' }], ...extra,
  },
})
const clean = question('IRA-Q-1', { question: 'What does holding short mean' })
const uncited = question('IRA-Q-2', { question: 'Explain pitot static blockage', sources: [] })

const db = vi.hoisted(() => ({ rows: [], rpc: null }))
vi.mock('../lib/supabase', () => ({
  supabase: {
    from: () => {
      const chain = { select: () => chain, match: () => chain, order: () => chain, eq: () => Promise.resolve({ data: [] }), range: () => Promise.resolve({ data: db.rows }) }
      return chain
    },
    rpc: (...args) => db.rpc(...args),
  },
}))
vi.mock('../components/Layout', () => ({ default: ({ children }) => <div>{children}</div> }))

beforeEach(() => {
  db.rows = [clean, uncited]
  db.rpc = vi.fn().mockResolvedValue({ data: {}, error: null })
})
afterEach(cleanup)

describe('analyzeQueue', () => {
  it('puts an uncited item first and pairs near-duplicates', () => {
    const queue = analyzeQueue([clean, uncited, question('IRA-Q-3'), question('IRA-Q-4')])
    expect(queue[0].item_key).toBe('IRA-Q-2')
    expect(queue[0].tier).toBe(1)
    expect(queue.find((i) => i.item_key === 'IRA-Q-3').related).toEqual(['IRA-Q-4'])
  })

  it('does not call a revision a duplicate of the question it revises', () => {
    const live = [{ id: 'wx-1', question: clean.body.question }]
    expect(analyzeQueue([{ ...clean, body: { ...clean.body, revises: 'wx-1' } }], live)[0].flags).not.toContain('duplicate_live')
    expect(analyzeQueue([clean], live)[0].flags).toContain('duplicate_live')
  })

  it('never changes a status', () => {
    expect(analyzeQueue([clean, uncited]).map((i) => i.status)).toEqual(['draft', 'draft'])
  })
})

describe('CheckrideContentReview', () => {
  it('lists by priority and offers no way to approve without opening an item', async () => {
    render(<CheckrideContentReview />)
    await waitFor(() => screen.getByText('Explain pitot static blockage'))
    const questions = screen.getAllByText(/Explain pitot|holding short/).map((n) => n.textContent)
    expect(questions[0]).toMatch(/pitot/)
    expect(screen.queryByRole('button', { name: /approve/i })).toBeNull()
    expect(db.rpc).not.toHaveBeenCalled()
  })

  it('reviews one item through the database function', async () => {
    render(<CheckrideContentReview />)
    await waitFor(() => screen.getAllByText('Review'))
    fireEvent.click(screen.getAllByText('Review')[0])
    fireEvent.click(screen.getByText('Start review'))
    await waitFor(() => expect(db.rpc).toHaveBeenCalledTimes(1))
    expect(db.rpc).toHaveBeenCalledWith('review_checkride_content', { p_item_id: 'IRA-Q-2', p_decision: 'in_review', p_notes: null })
  })
})
