import { toOne } from './postgrestEmbed'

// AO-OPS-004 Phase 1: a flight lesson belongs to either an existing
// student (profiles) or a lightweight independent client, never both.
// These helpers are pure so the rules are testable; the database
// enforces the same exclusivity with a CHECK constraint (v199).

export const APPOINTMENT_TYPES = [
  'Flight review',
  'Instrument proficiency check',
  'Aircraft checkout',
  'Discovery flight',
  'Refresher training',
  'One-time flight instruction',
  'One-time ground instruction',
  'Other',
]

export const CLIENT_MODES = {
  STUDENT: 'student',
  CLIENT: 'client',
  NEW_CLIENT: 'new_client',
}

export const CLIENT_TYPES = {
  STUDENT: 'student',
  INDEPENDENT_CLIENT: 'independent_client',
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateNewClient(input) {
  const fullName = (input?.full_name ?? '').trim()
  const email = (input?.email ?? '').trim().toLowerCase()
  const phone = (input?.phone ?? '').trim()
  const errors = []
  if (!fullName) errors.push('Client name is required.')
  if (email && !EMAIL_PATTERN.test(email)) errors.push('Client email is not valid.')
  return {
    ok: errors.length === 0,
    errors,
    value: { full_name: fullName, email: email || null, phone: phone || null },
  }
}

export function validateClientSelection(selection) {
  const mode = selection?.mode
  if (mode === CLIENT_MODES.STUDENT) {
    return selection.student_id
      ? { ok: true, errors: [] }
      : { ok: false, errors: ['Select a student.'] }
  }
  if (mode === CLIENT_MODES.CLIENT) {
    return selection.independent_client_id
      ? { ok: true, errors: [] }
      : { ok: false, errors: ['Select an independent client.'] }
  }
  if (mode === CLIENT_MODES.NEW_CLIENT) {
    const { ok, errors } = validateNewClient(selection.new_client)
    return { ok, errors }
  }
  return { ok: false, errors: ['Choose a client type.'] }
}

// Returns the lesson columns for the chosen client. Always sets exactly
// one of student_id / independent_client_id, never both.
export function buildLessonClientFields(selection, createdClientId = null) {
  if (selection.mode === CLIENT_MODES.STUDENT) {
    return { student_id: selection.student_id, independent_client_id: null, client_type: CLIENT_TYPES.STUDENT }
  }
  const clientId = selection.mode === CLIENT_MODES.NEW_CLIENT ? createdClientId : selection.independent_client_id
  return { student_id: null, independent_client_id: clientId, client_type: CLIENT_TYPES.INDEPENDENT_CLIENT }
}

export function lessonClientName(row) {
  return toOne(row?.student)?.full_name ?? toOne(row?.independent_client)?.full_name ?? null
}

// Dispatch (flight_dispatches.student_id) requires a profile record, so
// scheduling an independent client does not make a lesson dispatchable.
// Dispatch prerequisites are intentionally unchanged in Phase 1.
export function lessonDispatchBlockReason(lesson) {
  if (!lesson?.student_id && lesson?.independent_client_id) {
    return 'Independent clients need a student record before dispatch.'
  }
  return null
}
