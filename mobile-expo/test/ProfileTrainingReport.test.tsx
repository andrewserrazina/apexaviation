// AA-UX-004 (#411, owner QA on PR #412): with ux_quick_wins_v1 on, Home's
// Continue Studying opens an activity instead of the Training Report, so
// Profile's button becomes the report's entry point. It must not depend
// on the flag.
import { render, screen, fireEvent } from '@testing-library/react-native'
import ProfileScreen from '../app/(app)/profile'

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Stack: { Screen: () => null },
}))
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({ user: { email: 'qa-paid@example.test' }, signOut: jest.fn() }),
}))
jest.mock('../components/notifications/NotificationsSection', () => ({ NotificationsSection: () => null }))
jest.mock('../components/notifications/DevNotificationTest', () => ({ DevNotificationTest: () => null }))
jest.mock('../lib/uxFlags', () => ({ isUxQuickWinsEnabled: jest.fn() }))

const { isUxQuickWinsEnabled } = jest.requireMock('../lib/uxFlags') as { isUxQuickWinsEnabled: jest.Mock }
const push = () => (jest.requireMock('expo-router') as { router: { push: jest.Mock } }).router.push

describe('Profile keeps the Training Report reachable in both flag states', () => {
  beforeEach(() => push().mockClear())

  it.each([false, true])('ux_quick_wins_v1 %s: Open Training Report navigates to the report', async (on) => {
    isUxQuickWinsEnabled.mockReturnValue(on)
    await render(<ProfileScreen />)
    fireEvent.press(screen.getByText('Open Training Report'))
    expect(push()).toHaveBeenCalledWith('/(app)/training-report')
  })
})
