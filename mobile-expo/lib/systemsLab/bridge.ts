import release from '../../systems-lab/release.json'

export type Answer = { id: string; correct: boolean; answered: boolean }
export type LabEvent = { seq: number } & (
  | { type: 'loaded' | 'ready' | 'failed' }
  | { type: 'step'; step: number }
  | { type: 'quiz'; results: Answer[] }
)

function exact(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

export function parseEvent(uri: string, url: string, data: string): LabEvent | null {
  if (!uri.startsWith('file:///') || url !== uri || typeof data !== 'string' || data.length > 2048) return null
  let msg
  try { msg = JSON.parse(data) } catch { return null }
  if (msg?.v !== 2 || msg.lab !== release.id || msg.version !== release.version ||
      !Number.isSafeInteger(msg.seq) || msg.seq < 1) return null
  const keys = ['v', 'lab', 'version', 'seq', 'type']
  switch (msg.type) {
    case 'loaded':
    case 'ready':
    case 'failed':
      return exact(msg, keys) ? msg as LabEvent : null
    case 'step':
      return Number.isInteger(msg.step) && msg.step >= 0 && msg.step < release.steps &&
        exact(msg, [...keys, 'step']) ? msg as LabEvent : null
    case 'quiz':
      return Array.isArray(msg.results) && msg.results.length === release.questions.length &&
        msg.results.every((answer: unknown, i: number) => exact(answer, ['id', 'correct', 'answered']) &&
          answer.id === release.questions[i] && typeof answer.correct === 'boolean' &&
          typeof answer.answered === 'boolean' && (!answer.correct || answer.answered)) &&
        exact(msg, [...keys, 'results']) ? msg as LabEvent : null
    default: return null
  }
}

// A fresh sequencer belongs to each WebView, including a retry after a crash.
export function receiver(uri: string) {
  let seq = 0
  let ready = false
  let failed = false
  return (url: string, data: string) => {
    const event = parseEvent(uri, url, data)
    if (!event || failed || event.seq !== seq + 1 || (seq === 0) !== (event.type === 'loaded')) return null
    if ((event.type === 'ready' && ready) || (event.type === 'quiz' && !ready)) return null
    if (event.type === 'ready') ready = true
    if (event.type === 'failed') failed = true
    seq++
    return event
  }
}
