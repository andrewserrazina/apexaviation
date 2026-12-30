import { localProgress, merge, resume, saveQuiz, saveStep, sync } from '../lib/systemsLab/progress'

const mockStore = new Map<string, string>()
const mockSession = jest.fn()
const mockFrom = jest.fn()
jest.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: () => mockSession() }, from: (name: string) => mockFrom(name) },
}))
jest.mock('../lib/largeSecureStore', () => ({
  LargeSecureStore: class {
    getItem(k: string) { return mockStore.get(k) }
    setItem(k: string, v: string) { mockStore.set(k, v) }
  },
}))
jest.mock('../lib/reviewIdempotencyKey', () => ({ generateReviewIdempotencyKey: () => 'attempt-uuid' }))

const web = { step_index: 3, completed: false, updated_at: '2025-01-01T00:00:00Z', content_version: '0.1.0' }
const query = {
  select: jest.fn().mockReturnThis(), match: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(),
  update: jest.fn().mockReturnThis(), insert: jest.fn().mockReturnThis(),
  maybeSingle: jest.fn(), single: jest.fn(), limit: jest.fn(),
}
beforeEach(() => {
  jest.clearAllMocks()
  mockStore.clear()
  mockSession.mockResolvedValue({ data: { session: { user: { id: 'a' } } } })
  mockFrom.mockReturnValue(query)
  query.maybeSingle.mockResolvedValue({ data: web })
  query.limit.mockResolvedValue({ data: [] })
  query.single.mockResolvedValue({ data: { updated_at: web.updated_at } })
})

it('resumes the web lesson under the signed-in profile only', async () => {
  expect(await sync('a')).toMatchObject({ step: 3, pending: false })
  expect(query.match).toHaveBeenCalledWith({ profile_id: 'a', lesson_id: 'lab-' + 'pitot-static/guided' })
  expect((await localProgress('b')).step).toBe(0)
  expect(query.update).not.toHaveBeenCalled()
})

it('preserves completion across revisits, resets obsolete or invalid steps', async () => {
  await Promise.all([saveStep('a', 7), saveStep('a', 2)])
  expect(await localProgress('a')).toMatchObject({ completed: true, step: 2, pending: true })
  expect(resume({ ...web, content_version: 'old' })).toBe(0)
  expect(resume({ ...web, step_index: -2 })).toBe(0)
  expect(merge({ ...web, completed: true }, { ...web, step_index: 4 })).toMatchObject({ completed: true, step_index: 4 })
})

it('does not send cached progress under a replacement or expired session', async () => {
  await saveStep('b', 4)
  await expect(sync('b')).rejects.toThrow()
  mockSession.mockResolvedValue({ data: { session: { user: { id: 'b' }, expires_at: 1 } } })
  await expect(sync('b')).rejects.toThrow()
  expect(mockFrom).not.toHaveBeenCalled()
  expect((await localProgress('b')).pending).toBe(true)
})

it('compares timestamps when writing and retains dirty state after a lost race', async () => {
  await sync('a')
  await saveStep('a', 5)
  query.single.mockResolvedValueOnce({ error: { code: 'PGRST116' } })
  await expect(sync('a')).rejects.toThrow()
  expect(query.eq).toHaveBeenCalledWith('updated_at', web.updated_at)
  expect((await localProgress('a')).pending).toBe(true)
  query.maybeSingle.mockResolvedValue({ data: { ...web, updated_at: '2099-01-01T00:00:00Z' } })
  expect(await sync('a')).toMatchObject({ step: 3, pending: false })
  expect(query.update).toHaveBeenCalledTimes(1)
})

it('replays queued quiz with the same id after network failure and accepts duplicate acknowledgment', async () => {
  const insert = jest.fn().mockResolvedValueOnce({ error: { message: 'network' } }).mockResolvedValue({ error: { code: '23505' } })
  mockFrom.mockImplementation(name => name === 'systems_lab_attempts' ? { insert } : query)
  await saveQuiz('a', Array.from({ length: 6 }, (_, n) => ({ id: 'q' + (n + 1), correct: n < 5, answered: true })))
  await expect(sync('a')).rejects.toBeTruthy()
  expect(await sync('a')).toMatchObject({ pending: false, passed: true })
  expect(insert.mock.calls[0][0]).toEqual(insert.mock.calls[1][0])
  expect(insert.mock.calls[1][0]).toMatchObject({ client_attempt_id: 'attempt-uuid', score: 5, profile_id: 'a' })
})

it('repairs incomplete remote completion from clean cache without replaying a stale version or step', async () => {
  query.maybeSingle.mockResolvedValueOnce({ data: { ...web, completed: true, step_index: 7 } })
  expect(await sync('a')).toMatchObject({ completed: true, pending: false })
  const newer = { ...web, content_version: '0.2.0', updated_at: '2026-12-14T00:00:00.123456Z' }
  query.maybeSingle.mockResolvedValueOnce({ data: newer })
  query.single.mockResolvedValueOnce({ data: { ...newer, completed: true } })
  expect(await sync('a')).toMatchObject({ completed: true, pending: false, step: 0 })
  expect(query.update).toHaveBeenCalledWith({ completed: true })
  expect(query.eq).toHaveBeenCalledWith('updated_at', newer.updated_at)
})

it('uses the observed revision even when the native clock is behind the server', async () => {
  const future = { ...web, updated_at: '2099-12-31T00:00:00Z' }
  query.maybeSingle.mockResolvedValue({ data: future })
  await sync('a')
  await saveStep('a', 6)
  query.single.mockResolvedValueOnce({ data: { ...web, step_index: 6 } })
  expect(await sync('a')).toMatchObject({ step: 6, pending: false })
  expect(query.eq).toHaveBeenCalledWith('updated_at', future.updated_at)
  expect(query.update).toHaveBeenCalledWith({ step_index: 6, completed: false, content_version: web.content_version })
})

it('keeps concurrent web completion and position over a fast offline clock', async () => {
  await sync('a')
  await saveStep('a', 1)
  query.maybeSingle.mockResolvedValue({ data: { ...web, step_index: 7, completed: true, updated_at: '2025-01-01T00:00:00.000001Z' } })
  expect(await sync('a')).toMatchObject({ step: 7, completed: true, pending: false })
  expect(query.update).not.toHaveBeenCalled()
})
