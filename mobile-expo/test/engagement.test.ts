// AA-UX-002: native engagement adapter. Kill switch, route privacy,
// first-party insert, offline replay and "never blocks study".
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))
jest.mock('@react-native-community/netinfo', () => ({ __esModule: true, default: { addEventListener: jest.fn() } }))

const mockInsert = jest.fn()
const mockGetSession = jest.fn()
jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: () => mockGetSession() },
    from: (table: string) => ({ insert: (row: unknown) => mockInsert(table, row) }),
  },
}))

import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  __resetEngagementForTests,
  engagementMode,
  practiceModeForKind,
  routeFromSegments,
  trackEngagement,
} from '../lib/engagement'

const USER = '11111111-1111-4111-8111-111111111111'
const DRILL = '22222222-2222-4222-8222-222222222222'
const ORIGINAL_MODE = process.env.EXPO_PUBLIC_ENGAGEMENT_TRACKING

beforeEach(async () => {
  __resetEngagementForTests()
  mockInsert.mockReset().mockResolvedValue({ error: null })
  mockGetSession.mockReset().mockResolvedValue({ data: { session: { user: { id: USER } } } })
  await AsyncStorage.clear()
})

afterAll(() => {
  process.env.EXPO_PUBLIC_ENGAGEMENT_TRACKING = ORIGINAL_MODE
})

describe('kill switch', () => {
  it('is off when the env var is unset and touches neither network nor storage', async () => {
    delete process.env.EXPO_PUBLIC_ENGAGEMENT_TRACKING
    expect(engagementMode()).toBe('off')
    await expect(trackEngagement('app_screen_viewed', { route: 'index' })).resolves.toBe('skipped:off')
    expect(mockInsert).not.toHaveBeenCalled()
    expect(mockGetSession).not.toHaveBeenCalled()
    expect(await AsyncStorage.getAllKeys()).toEqual([])
  })

  it('treats unknown values as off', () => {
    process.env.EXPO_PUBLIC_ENGAGEMENT_TRACKING = 'yes please'
    expect(engagementMode()).toBe('off')
  })

  it('dry_run validates but never inserts', async () => {
    process.env.EXPO_PUBLIC_ENGAGEMENT_TRACKING = 'dry_run'
    const info = jest.spyOn(console, 'info').mockImplementation(() => {})
    await expect(trackEngagement('app_screen_viewed', { route: 'practice' })).resolves.toBe('dry_run')
    expect(mockInsert).not.toHaveBeenCalled()
    info.mockRestore()
  })
})

describe('when on', () => {
  beforeEach(() => { process.env.EXPO_PUBLIC_ENGAGEMENT_TRACKING = 'on' })

  it('inserts a first-party row with only dictionary properties', async () => {
    await expect(trackEngagement('daily_drill_started', { drill_id: DRILL, answer_text: 'secret', email: 'a@b.co' } as never)).resolves.toBe('sent')
    expect(mockInsert).toHaveBeenCalledTimes(1)
    const [table, row] = mockInsert.mock.calls[0]
    expect(table).toBe('analytics_events')
    expect(row.event_name).toBe('daily_drill_started')
    expect(row.profile_id).toBe(USER)
    expect(row.properties.drill_id).toBe(DRILL)
    expect(row.properties.platform).toBe('ios')
    expect(row.properties).not.toHaveProperty('answer_text')
    expect(row.properties).not.toHaveProperty('email')
  })

  it('does not record web-only events on native', async () => {
    await expect(trackEngagement('portal_section_viewed', { section: 'dashboard', entry: 'nav' })).resolves.toBe('skipped:platform')
    expect(mockInsert).not.toHaveBeenCalled()
  })

  it('records a drill completion once, even across app sessions', async () => {
    await trackEngagement('daily_drill_completed', { drill_id: DRILL })
    __resetEngagementForTests()
    await expect(trackEngagement('daily_drill_completed', { drill_id: DRILL })).resolves.toBe('skipped:duplicate')
    expect(mockInsert).toHaveBeenCalledTimes(1)
  })

  it('queues a failed insert and replays it with the same client_event_id', async () => {
    mockInsert.mockRejectedValueOnce(new Error('offline'))
    await expect(trackEngagement('app_screen_viewed', { route: 'oral' })).resolves.toBe('queued')
    const firstRow = mockInsert.mock.calls[0][1]
    await trackEngagement('app_screen_viewed', { route: 'acs' })
    // The second (successful) send triggers a replay of the queued row.
    await new Promise((r) => setTimeout(r, 0))
    const replayed = mockInsert.mock.calls.map((c) => c[1]).filter((r) => r.properties.route === 'oral')
    expect(replayed).toHaveLength(2)
    expect(replayed[1].properties.client_event_id).toBe(firstRow.properties.client_event_id)
    expect(JSON.parse((await AsyncStorage.getItem('apx_eng_queue_v1')) ?? '[]')).toEqual([])
  })

  it('never rejects when auth or the insert throws', async () => {
    mockGetSession.mockRejectedValueOnce(new Error('auth down'))
    await expect(trackEngagement('app_screen_viewed', { route: 'library' })).resolves.toMatch(/^skipped:/)
    mockInsert.mockImplementationOnce(() => { throw new Error('sync throw') })
    await expect(trackEngagement('app_screen_viewed', { route: 'profile' })).resolves.toMatch(/^(queued|skipped:)/)
  })

  it('skips when signed out', async () => {
    mockGetSession.mockResolvedValueOnce({ data: { session: null } })
    await expect(trackEngagement('app_screen_viewed', { route: 'review' })).resolves.toBe('skipped:signed_out')
  })
})

describe('route privacy', () => {
  it('keeps dynamic segments as patterns, never values', () => {
    expect(routeFromSegments(['(app)'])).toBe('index')
    expect(routeFromSegments(['(app)', 'practice', 'session', '[sessionId]'])).toBe('practice/session/[sessionId]')
    expect(routeFromSegments(['(app)', 'library', 'systems-lab', 'pitot-static'])).toBe('library/systems-lab/pitot-static')
    expect(routeFromSegments(['(auth)', 'sign-in'])).toBeNull()
  })

  it('maps practice kinds to dictionary modes', () => {
    expect(practiceModeForKind('quick')).toBe('adhoc')
    expect(practiceModeForKind('standard')).toBe('adhoc')
    expect(practiceModeForKind('weak_area')).toBe('weak_area')
    expect(practiceModeForKind('checkride')).toBe('checkride')
    expect(practiceModeForKind('rapid_fire')).toBe('rapidfire')
  })
})
