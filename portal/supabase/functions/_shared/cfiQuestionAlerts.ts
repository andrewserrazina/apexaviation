// Which email each open student question needs right now. Pure, so it is testable.
export const RESPONSE_HOURS = 24
export const REMIND_AFTER_HOURS = 18

export type AlertStage = 'new' | 'reminder' | 'overdue'
export const STAGE_COLUMN = {
  new: 'owner_notified_at',
  reminder: 'owner_reminded_at',
  overdue: 'owner_overdue_at',
} as const

export interface OpenQuestion {
  id: string
  message: string
  created_at: string
  owner_notified_at: string | null
  owner_reminded_at: string | null
  owner_overdue_at: string | null
}

export function dueStage(q: OpenQuestion, now: Date): AlertStage | null {
  const age = (now.getTime() - new Date(q.created_at).getTime()) / 3_600_000
  if (age >= RESPONSE_HOURS) return q.owner_overdue_at ? null : 'overdue'
  if (!q.owner_notified_at) return 'new'
  if (age >= REMIND_AFTER_HOURS && !q.owner_reminded_at) return 'reminder'
  return null
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

const SUBJECT = {
  new: 'New student question',
  reminder: 'Reminder: student question still unanswered',
  overdue: 'OVERDUE: student question past 24 hours',
}

export function buildEmail(stage: AlertStage, questions: OpenQuestion[]) {
  const items = questions.map((q) => {
    const due = new Date(new Date(q.created_at).getTime() + RESPONSE_HOURS * 3_600_000)
    const dueText = due.toLocaleString('en-US', { timeZone: 'America/Chicago', dateStyle: 'medium', timeStyle: 'short' })
    return `<p><strong>Due ${dueText} Central</strong><br>${escapeHtml(q.message.slice(0, 2000))}</p>`
  }).join('')
  return {
    subject: `${SUBJECT[stage]} (${questions.length})`,
    html: `${items}<p>Answer in the portal under Admin Analytics, "Ask Andrew — Open Questions": <a href="https://apexaviationtx.com/portal">apexaviationtx.com/portal</a></p>`,
  }
}
