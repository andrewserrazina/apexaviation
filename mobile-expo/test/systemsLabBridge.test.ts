import { parseEvent, receiver } from '../lib/systemsLab/bridge'

const uri = 'file:///cache/lab/pitot.html'
const base = { v: 2, lab: 'pitot-static', version: '0.1.0', type: 'loaded', seq: 1 }
const encode = (patch: object) => JSON.stringify({ ...base, ...patch })

it('requires exact document, version, schema and lab', () => {
  for (const from of ['about:blank', uri + '#learn', uri + '?a', 'https://example.com', 'file:///cache/other']) {
    expect(parseEvent(uri, from, encode({}))).toBeNull()
  }
  for (const patch of [{ lab: 'o360-four-stroke' }, { type: 'diagnose' }, { type: 'eval' },
    { version: '0.2.0' }, { v: 1 }, { seq: 0 }, { token: 'test' }, { profile_id: 'b' }]) {
    expect(parseEvent(uri, uri, encode(patch))).toBeNull()
  }
  for (const raw of ['bad', 'null', '[]', ' '.repeat(2100) + encode({})]) expect(parseEvent(uri, uri, raw)).toBeNull()
})

it('drops malformed steps and fabricated scoring fields', () => {
  for (const step of [-1, 8, 0.1, null, '4', '1);alert(1)']) {
    expect(parseEvent(uri, uri, encode({ type: 'step', step }))).toBeNull()
  }
  const results = Array.from({ length: 6 }, (_, i) => ({ id: 'q' + (i + 1), correct: true, answered: true }))
  expect(parseEvent(uri, uri, encode({ type: 'quiz', results }))).toBeTruthy()
  expect(parseEvent(uri, uri, encode({ type: 'quiz', results, score: 6 }))).toBeNull()
  results[0].answered = false
  expect(parseEvent(uri, uri, encode({ type: 'quiz', results }))).toBeNull()
})

it('ignores duplicate and out-of-order notifications, including after failure', () => {
  const read = receiver(uri)
  expect(read(uri, encode({ type: 'ready' }))).toBeNull()
  expect(read(uri, encode({}))).toBeTruthy()
  expect(read(uri, encode({}))).toBeNull()
  expect(read(uri, encode({ type: 'ready', seq: 3 }))).toBeNull()
  expect(read(uri, encode({ type: 'ready', seq: 2 }))).toBeTruthy()
  const step = encode({ type: 'step', seq: 3, step: 7 })
  expect(read(uri, step)).toBeTruthy()
  expect(read(uri, step)).toBeNull()
  expect(read(uri, encode({ type: 'failed', seq: 4 }))).toBeTruthy()
  expect(read(uri, encode({ type: 'step', seq: 5, step: 1 }))).toBeNull()
})
