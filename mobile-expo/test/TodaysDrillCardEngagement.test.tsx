// AA-UX-003: Today's Drill card records an impression (daily_drill_shown)
// only for an unfinished drill and only when the screen passes its id and
// surface. Whether it is actually sent (kill switch, dedupe) is the shared
// core's job and is covered in portal/test/engagementTracking.test.js.
import { render, waitFor } from '@testing-library/react-native'
import { TodaysDrillCard } from '../components/TodaysDrillCard'

const mockTrack = jest.fn((..._args: unknown[]) => Promise.resolve('skipped:off'))
jest.mock('../lib/engagement', () => ({
  trackEngagement: (...args: unknown[]) => mockTrack(...args),
}))

const DRILL = '55555555-5555-4555-8555-555555555555'
const base = { estimatedMinutes: 10, targetAcsTasks: [], onPress: () => {} }

beforeEach(() => mockTrack.mockClear())

// Passive effects run after render() returns, hence waitFor.
it('records an impression for a pending or in-progress drill with its surface', async () => {
  const { rerender } = await render(<TodaysDrillCard {...base} status="pending" drillId={DRILL} surface="native_home" />)
  await waitFor(() => expect(mockTrack).toHaveBeenLastCalledWith('daily_drill_shown', { drill_id: DRILL, surface: 'native_home', status: 'pending' }))
  await rerender(<TodaysDrillCard {...base} status="in_progress" drillId={DRILL} surface="native_practice" />)
  await waitFor(() => expect(mockTrack).toHaveBeenLastCalledWith('daily_drill_shown', { drill_id: DRILL, surface: 'native_practice', status: 'in_progress' }))
})

it('records nothing for a completed drill or when the screen gives no id', async () => {
  await render(<TodaysDrillCard {...base} status="completed" drillId={DRILL} surface="native_home" />)
  await render(<TodaysDrillCard {...base} status="pending" />)
  await render(<TodaysDrillCard {...base} status="pending" drillId={DRILL} surface="native_home" />) // control: this one does fire
  await waitFor(() => expect(mockTrack).toHaveBeenCalledTimes(1))
  expect(mockTrack).toHaveBeenCalledWith('daily_drill_shown', { drill_id: DRILL, surface: 'native_home', status: 'pending' })
})
