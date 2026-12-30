import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { AppState } from 'react-native'
import PitotStatic from '../app/(app)/library/systems-lab/pitot-static'
import Discovery from '../app/(app)/library/systems-lab'

const mockUri = 'file:///cache/pitot.html'
const mockInject = jest.fn()
const mockRefresh = jest.fn()
const mockPush = jest.fn()
const mockDismiss = jest.fn()
const mockTrack = jest.fn()
const mockSave = jest.fn()
const mockPrepare = jest.fn()
let mockUser = 'user'
let mockLabAccess = true
let mockFocus: () => () => void
let mockProps: {
  onMessage: (e: { nativeEvent: { url: string; data: string } }) => void
  onShouldStartLoadWithRequest: (r: { url: string }) => boolean
  onContentProcessDidTerminate: () => void
  source: { uri: string }
}
jest.mock('expo-router', () => ({
  router: { push: (...args: unknown[]) => mockPush(...args), dismissTo: (...args: unknown[]) => mockDismiss(...args) },
  useFocusEffect: (fn: () => () => void) => { mockFocus = fn },
}))
jest.mock('../contexts/AuthContext', () => ({ useAuth: () => ({ session: mockUser ? { user: { id: mockUser } } : null }) }))
jest.mock('../hooks/useLabProgress', () => ({
  useLabProgress: () => ({ data: { step: 3, completed: false, passed: true }, refresh: mockRefresh }),
}))
jest.mock('../lib/systemsLab/assets', () => ({ prepareLab: () => mockPrepare() }))
jest.mock('../lib/systemsLab/progress', () => ({
  track: (...args: unknown[]) => mockTrack(...args),
  saveStep: (...args: unknown[]) => mockSave(...args),
  saveView: async () => {},
}))
jest.mock('../hooks/useCheckridePrepPurchase', () => ({}))
jest.mock('../contexts/BootstrapContext', () => ({
  useBootstrapContext: () => ({ data: { access: { systems_lab_access: mockLabAccess } } }),
}))
jest.mock('react-native-webview', () => {
  const React = require('react')
  const { View } = require('react-native')
  return React.forwardRef((props: typeof mockProps, ref: unknown) => {
    mockProps = props
    React.useImperativeHandle(ref, () => ({ injectJavaScript: mockInject }))
    return React.createElement(View, { testID: 'lab' })
  })
})

beforeEach(() => {
  jest.clearAllMocks()
  mockUser = 'user'
  mockLabAccess = true
  mockPrepare.mockResolvedValue(mockUri)
  mockSave.mockResolvedValue(undefined)
})

it('locks the native lab before preparing interactive assets when the server denies access', async () => {
  mockLabAccess = false
  await render(<PitotStatic />)
  expect(screen.queryByTestId('lab')).toBeNull()
  expect(mockPrepare).not.toHaveBeenCalled()
})
it('does not mount a lab or prepare an asset for a signed-out deep link', async () => {
  mockUser = ''
  await render(<PitotStatic />)
  expect(mockPrepare).not.toHaveBeenCalled()
  expect(screen.queryByTestId('lab')).toBeNull()
})

it('shows saved progress and opens only the released static route', async () => {
  await render(<Discovery />)
  expect(screen.getByText('Continue at step 4 of 8')).toBeTruthy()
  expect(screen.getByText('Knowledge check passed')).toBeTruthy()
  await fireEvent.press(screen.getByText('Continue Learning'))
  expect(mockPush).toHaveBeenCalledWith('/(app)/library/systems-lab/pitot-static')
})

it('locks the document, restores guided position, deduplicates completion and recovers after termination', async () => {
  await render(<PitotStatic />)
  await screen.findByTestId('lab')
  expect(mockProps.source).toEqual({ uri: mockUri })
  for (const url of ['https://example.com', 'file:///secret', 'about:blank', 'javascript:void(0)', mockUri + '#review']) {
    expect(mockProps.onShouldStartLoadWithRequest({ url })).toBe(false)
  }
  expect(mockProps.onShouldStartLoadWithRequest({ url: mockUri })).toBe(true)
  const send = (seq: number, type: string, step?: number) => mockProps.onMessage({ nativeEvent: { url: mockUri,
    data: JSON.stringify({ v: 2, lab: 'pitot-static', version: '0.1.0', seq, type, step }) } })
  await act(async () => {
    send(1, 'loaded')
    send(2, 'step', 3)
    send(3, 'ready')
    send(4, 'step', 7)
    send(4, 'step', 7)
  })
  expect(mockInject).toHaveBeenCalledWith('window.labStart(3,true);true;')
  expect(mockSave).toHaveBeenCalledTimes(1)
  expect(mockTrack.mock.calls.map(call => call[1])).toEqual(['lesson_resumed', 'opened', 'lesson_completed'])
  await act(async () => mockProps.onContentProcessDidTerminate())
  expect(screen.queryByTestId('lab')).toBeNull()
  await fireEvent.press(screen.getByText('Try again'))
  await waitFor(() => expect(mockPrepare).toHaveBeenCalledTimes(2))
  await fireEvent.press(screen.getByText('‹ Systems Lab'))
  expect(mockDismiss).toHaveBeenCalledWith('/(app)/library/systems-lab')
})

it('pauses on background and blur, resumes on foreground and removes the listener', async () => {
  const spy = jest.spyOn(AppState, 'addEventListener')
  const old = AppState.currentState
  try {
    await render(<PitotStatic />)
    await screen.findByTestId('lab')
    AppState.currentState = 'active'
    const blur = mockFocus()
    const notify = spy.mock.calls.at(-1)![1] as (state: string) => void
    expect(mockInject).toHaveBeenLastCalledWith('window.labActive?.(true);true;')
    AppState.currentState = 'background'
    notify('background')
    expect(mockInject).toHaveBeenLastCalledWith('window.labActive?.(false);true;')
    AppState.currentState = 'active'
    notify('active')
    expect(mockInject).toHaveBeenLastCalledWith('window.labActive?.(true);true;')
    blur()
    expect(mockInject).toHaveBeenLastCalledWith('window.labActive?.(false);true;')
  } finally {
    spy.mockRestore()
    AppState.currentState = old
  }
})
