import { validateMessage, BRIDGE_VERSION } from '../dev/systems-lab-prototype/bridge'

describe('Systems Lab prototype bridge: validateMessage', () => {
  it('accepts a valid lab_ready message', () => {
    expect(validateMessage(JSON.stringify({ v: 1, type: 'lab_ready', labId: 'pitot-static' }))).toEqual({
      v: 1,
      type: 'lab_ready',
      labId: 'pitot-static',
    })
  })

  it('accepts a valid lab_init_failed message', () => {
    expect(
      validateMessage(JSON.stringify({ v: 1, type: 'lab_init_failed', labId: 'pitot-static', message: 'timed out' })),
    ).toEqual({ v: 1, type: 'lab_init_failed', labId: 'pitot-static', message: 'timed out' })
  })

  it('accepts a valid lesson_navigation message', () => {
    expect(
      validateMessage(JSON.stringify({ v: 1, type: 'lesson_navigation', labId: 'pitot-static', tab: 't-check' })),
    ).toEqual({ v: 1, type: 'lesson_navigation', labId: 'pitot-static', tab: 't-check' })
  })

  it('accepts a valid progress_notification message', () => {
    expect(
      validateMessage(
        JSON.stringify({
          v: 1,
          type: 'progress_notification',
          labId: 'pitot-static',
          event: 'quiz_completed',
          score: 4,
          total: 5,
          passed: true,
        }),
      ),
    ).toEqual({
      v: 1,
      type: 'progress_notification',
      labId: 'pitot-static',
      event: 'quiz_completed',
      score: 4,
      total: 5,
      passed: true,
    })
  })

  it('accepts a valid native_close_request message', () => {
    expect(validateMessage(JSON.stringify({ v: 1, type: 'native_close_request', labId: 'pitot-static' }))).toEqual({
      v: 1,
      type: 'native_close_request',
      labId: 'pitot-static',
    })
  })

  it('rejects malformed JSON', () => {
    expect(validateMessage('{not json')).toBeNull()
  })

  it('rejects a non-object payload', () => {
    expect(validateMessage(JSON.stringify('just a string'))).toBeNull()
    expect(validateMessage(JSON.stringify(42))).toBeNull()
    expect(validateMessage(JSON.stringify(null))).toBeNull()
  })

  it('rejects an unsupported bridge version', () => {
    expect(validateMessage(JSON.stringify({ v: 2, type: 'lab_ready', labId: 'pitot-static' }))).toBeNull()
    expect(validateMessage(JSON.stringify({ type: 'lab_ready', labId: 'pitot-static' }))).toBeNull()
  })

  it('rejects an unknown message type', () => {
    expect(validateMessage(JSON.stringify({ v: 1, type: 'arbitrary_native_command', labId: 'pitot-static' }))).toBeNull()
  })

  it('rejects an unknown lab id (only pitot-static is allowed)', () => {
    expect(validateMessage(JSON.stringify({ v: 1, type: 'lab_ready', labId: 'o360-four-stroke' }))).toBeNull()
    expect(validateMessage(JSON.stringify({ v: 1, type: 'lab_ready', labId: 'diagnose-mode' }))).toBeNull()
  })

  it('rejects lesson_navigation with an unknown tab', () => {
    expect(
      validateMessage(JSON.stringify({ v: 1, type: 'lesson_navigation', labId: 'pitot-static', tab: 'not-a-real-tab' })),
    ).toBeNull()
  })

  it('rejects progress_notification with an out-of-range or malformed score', () => {
    const base = { v: 1, type: 'progress_notification', labId: 'pitot-static', event: 'quiz_completed' as const }
    expect(validateMessage(JSON.stringify({ ...base, score: 6, total: 5, passed: true }))).toBeNull() // score > total
    expect(validateMessage(JSON.stringify({ ...base, score: -1, total: 5, passed: true }))).toBeNull()
    expect(validateMessage(JSON.stringify({ ...base, score: 1, total: 0, passed: true }))).toBeNull()
    expect(validateMessage(JSON.stringify({ ...base, score: '4', total: 5, passed: true }))).toBeNull()
    expect(validateMessage(JSON.stringify({ ...base, score: 4, total: 5, passed: 'yes' }))).toBeNull()
  })

  it('rejects progress_notification with an unknown event name', () => {
    expect(
      validateMessage(
        JSON.stringify({
          v: 1,
          type: 'progress_notification',
          labId: 'pitot-static',
          event: 'arbitrary_event',
          score: 1,
          total: 1,
          passed: true,
        }),
      ),
    ).toBeNull()
  })

  it('rejects lab_init_failed with an empty or oversized message', () => {
    expect(validateMessage(JSON.stringify({ v: 1, type: 'lab_init_failed', labId: 'pitot-static', message: '' }))).toBeNull()
    expect(
      validateMessage(
        JSON.stringify({ v: 1, type: 'lab_init_failed', labId: 'pitot-static', message: 'x'.repeat(501) }),
      ),
    ).toBeNull()
  })

  it('exposes a stable bridge version constant', () => {
    expect(BRIDGE_VERSION).toBe(1)
  })
})
