import { describe, expect, it, vi } from 'vitest'

// operationsEvents imports the supabase client; mock it (env vars not needed).
vi.mock('./supabase', () => ({ supabase: {} }))

import {
  APPOINTMENT_TYPES,
  CLIENT_MODES,
  buildLessonClientFields,
  lessonClientName,
  lessonDispatchBlockReason,
  validateClientSelection,
  validateNewClient,
} from './independentClients'
import { normalizeLesson } from './operationsEvents'

describe('APPOINTMENT_TYPES', () => {
  it('lists the Phase 1 independent appointment types', () => {
    expect(APPOINTMENT_TYPES).toEqual([
      'Flight review',
      'Instrument proficiency check',
      'Aircraft checkout',
      'Discovery flight',
      'Refresher training',
      'One-time flight instruction',
      'One-time ground instruction',
      'Other',
    ])
  })
})

describe('validateNewClient', () => {
  it('requires only a name', () => {
    expect(validateNewClient({ full_name: 'Pat Jones' })).toEqual({ ok: true, errors: [], value: { full_name: 'Pat Jones', email: null, phone: null } })
  })
  it('rejects a blank name', () => {
    expect(validateNewClient({ full_name: '   ' }).ok).toBe(false)
    expect(validateNewClient({}).ok).toBe(false)
  })
  it('trims and normalizes optional contact fields', () => {
    const r = validateNewClient({ full_name: ' Pat ', email: ' Pat@Example.com ', phone: ' 555-1212 ' })
    expect(r.value).toEqual({ full_name: 'Pat', email: 'pat@example.com', phone: '555-1212' })
  })
  it('rejects a malformed email when one is provided', () => {
    expect(validateNewClient({ full_name: 'Pat', email: 'nope' }).ok).toBe(false)
  })
})

describe('validateClientSelection', () => {
  it('exposes the three client modes', () => {
    expect(Object.values(CLIENT_MODES)).toEqual(['student', 'client', 'new_client'])
  })
  it('requires a student id in student mode', () => {
    expect(validateClientSelection({ mode: 'student', student_id: '' }).ok).toBe(false)
    expect(validateClientSelection({ mode: 'student', student_id: 's1' }).ok).toBe(true)
  })
  it('requires a client id in existing client mode', () => {
    expect(validateClientSelection({ mode: 'client', independent_client_id: '' }).ok).toBe(false)
    expect(validateClientSelection({ mode: 'client', independent_client_id: 'c1' }).ok).toBe(true)
  })
  it('requires only a name in new client mode', () => {
    expect(validateClientSelection({ mode: 'new_client', new_client: { full_name: '' } }).ok).toBe(false)
    expect(validateClientSelection({ mode: 'new_client', new_client: { full_name: 'Pat' } }).ok).toBe(true)
  })
  it('rejects unknown modes', () => {
    expect(validateClientSelection({ mode: 'x' }).ok).toBe(false)
  })
})

describe('buildLessonClientFields', () => {
  it('student mode keeps the legacy shape and clears the client', () => {
    expect(buildLessonClientFields({ mode: 'student', student_id: 's1', independent_client_id: 'stale' }))
      .toEqual({ student_id: 's1', independent_client_id: null, client_type: 'student' })
  })
  it('client mode sets exactly the client', () => {
    expect(buildLessonClientFields({ mode: 'client', student_id: 'stale', independent_client_id: 'c1' }))
      .toEqual({ student_id: null, independent_client_id: 'c1', client_type: 'independent_client' })
  })
  it('new client mode uses the freshly created client id', () => {
    expect(buildLessonClientFields({ mode: 'new_client' }, 'c9'))
      .toEqual({ student_id: null, independent_client_id: 'c9', client_type: 'independent_client' })
  })
})

describe('lessonClientName', () => {
  it('prefers the student name', () => {
    expect(lessonClientName({ student: { full_name: 'Stu' } })).toBe('Stu')
    expect(lessonClientName({ student: [{ full_name: 'Stu' }] })).toBe('Stu')
  })
  it('falls back to the independent client name', () => {
    expect(lessonClientName({ student: null, independent_client: { full_name: 'Cli' } })).toBe('Cli')
  })
  it('returns null when neither exists', () => {
    expect(lessonClientName({})).toBeNull()
  })
})

describe('lessonDispatchBlockReason', () => {
  it('does not block student lessons', () => {
    expect(lessonDispatchBlockReason({ student_id: 's1' })).toBeNull()
  })
  it('blocks independent client lessons from dispatch', () => {
    expect(lessonDispatchBlockReason({ student_id: null, independent_client_id: 'c1' })).toMatch(/student record/i)
  })
})

describe('operations calendar normalization', () => {
  const base = { id: 'l1', starts_at: '2026-12-28T15:00:00Z', lesson_type: 'Flight review' }
  it('shows the independent client name', () => {
    const ev = normalizeLesson({ ...base, student: null, independent_client: { full_name: 'Pat Client' }, instructor: { full_name: 'CFI Sam' } })
    expect(ev.sub).toBe('Pat Client · CFI Sam')
    expect(ev.title).toBe('Flight review')
  })
  it('keeps existing student behavior unchanged', () => {
    const ev = normalizeLesson({ ...base, student: { full_name: 'Stu' }, instructor: { full_name: 'CFI Sam' } })
    expect(ev.sub).toBe('Stu · CFI Sam')
  })
  it('still falls back to Unassigned', () => {
    expect(normalizeLesson({ ...base }).sub).toBe('Unassigned')
  })
})
