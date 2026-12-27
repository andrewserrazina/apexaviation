// AO-OPS-004 -- Schedule page save/load behaviour with a mocked Supabase client.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const db = vi.hoisted(() => ({ inserts: [], lessons: [] }))

vi.mock('../src/lib/supabase', () => {
  function from(table) {
    let inserted = null
    const result = () => {
      if (inserted) return { data: table === 'independent_clients' ? { id: 'c-new', ...inserted } : null, error: null }
      // Month load returns lessons; conflict checks (which filter with lt/gt) return none.
      if (table === 'lessons') return { data: query.isConflictCheck ? [] : db.lessons, error: null }
      return { data: [], error: null }
    }
    const query = {
      isConflictCheck: false,
      insert(row) { inserted = row; db.inserts.push({ table, row }); return query },
      lt() { query.isConflictCheck = true; return query },
      then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject) },
    }
    for (const name of ['select', 'eq', 'neq', 'in', 'gte', 'lte', 'gt', 'order', 'single']) query[name] = () => query
    return query
  }
  return { supabase: { from } }
})

vi.mock('../src/context/AuthContext', () => {
  const profile = { id: 'admin-1', role: 'admin' }
  return { useAuth: () => ({ profile }) }
})
vi.mock('../src/components/Layout', () => ({ default: ({ children }) => <div>{children}</div> }))

import Schedule from '../src/pages/Schedule'

const change = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

beforeEach(() => { db.inserts = []; db.lessons = [] })
afterEach(cleanup)

describe('Schedule: independent clients', () => {
  it('creates the client, then books a lesson linked only to that client', async () => {
    const { container } = render(<MemoryRouter><Schedule /></MemoryRouter>)
    fireEvent.click(screen.getByText('+ Book Lesson'))
    change('Client Type', 'new_client')
    change('Client Name', ' Pat Client ')
    const [start, end] = container.querySelectorAll('input[type="time"]')
    fireEvent.change(start, { target: { value: '10:00' } })
    fireEvent.change(end, { target: { value: '11:00' } })
    fireEvent.submit(start.closest('form'))

    await waitFor(() => expect(db.inserts.map(i => i.table)).toEqual(['independent_clients', 'lessons']))
    expect(db.inserts[0].row).toEqual({ full_name: 'Pat Client', email: null, phone: null, created_by: 'admin-1' })
    expect(db.inserts[1].row).toMatchObject({
      student_id: null,
      independent_client_id: 'c-new',
      client_type: 'independent_client',
      lesson_type: 'Flight review',
      syllabus_lesson_id: null,
    })
  })

  it('shows a saved client name and offers no dispatch for that lesson', async () => {
    const now = new Date()
    now.setHours(10, 0, 0, 0)
    db.lessons = [{
      id: 'l1', starts_at: now.toISOString(), ends_at: now.toISOString(), lesson_type: 'Discovery flight',
      student_id: null, independent_client_id: 'c1', independent_client: { full_name: 'Pat Client' },
    }]
    render(<MemoryRouter><Schedule /></MemoryRouter>)

    expect(await screen.findByText('Pat Client')).toBeTruthy()
    expect(screen.queryByTitle('Dispatch Release')).toBeNull()
    expect(screen.getByText('Independent · no dispatch')).toBeTruthy()
  })
})
