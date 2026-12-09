import { render, screen, act } from '@testing-library/react-native'
import SystemsLabPrototypeScreen from '../app/(app)/dev/systems-lab-prototype'

const mockBack = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack }),
  Stack: { Screen: () => null },
}))

jest.mock('expo-asset', () => ({
  Asset: { fromModule: () => ({ uri: 'file:///mock/pitot-static-embed.html' }) },
}))

jest.mock('../dev/systems-lab-prototype/assets/systems-lab/pitot-static-embed.html', () => 'mock-html-module', {
  virtual: true,
})

// This prototype has nothing to do with entitlement -- these two mocks
// exist only to avoid the real BootstrapContext -> ... -> AsyncStorage
// import chain reachable through StateViews.tsx's CheckridePrepPaywall
// import (used by ErrorState's sibling export, not by this screen).
jest.mock('../hooks/useCheckridePrepPurchase', () => ({
  useCheckridePrepPurchase: () => ({
    state: 'idle',
    product: null,
    errorMessage: null,
    purchase: jest.fn(),
    restore: jest.fn(),
  }),
}))
jest.mock('../contexts/BootstrapContext', () => ({
  useBootstrapContext: () => ({ data: null, refresh: jest.fn() }),
}))

let mockWebViewProps: Record<string, unknown> = {}
jest.mock('react-native-webview', () => {
  const React = require('react')
  const MockWebView = React.forwardRef((props: Record<string, unknown>, _ref: unknown) => {
    mockWebViewProps = props
    const { View } = require('react-native')
    return React.createElement(View, { testID: 'mock-webview' })
  })
  return { __esModule: true, default: MockWebView }
})

describe('SystemsLabPrototypeScreen', () => {
  const originalDev = (global as { __DEV__?: boolean }).__DEV__

  afterEach(() => {
    ;(global as { __DEV__?: boolean }).__DEV__ = originalDev
    mockBack.mockClear()
    mockWebViewProps = {}
  })

  it('renders nothing outside __DEV__ (never reaches production users)', async () => {
    ;(global as { __DEV__?: boolean }).__DEV__ = false
    const { toJSON } = await render(<SystemsLabPrototypeScreen />)
    expect(toJSON()).toBeNull()
  })

  it('shows a loading state, then the WebView once the lab posts lab_ready', async () => {
    ;(global as { __DEV__?: boolean }).__DEV__ = true
    await render(<SystemsLabPrototypeScreen />)
    expect(screen.getByText('Loading Systems Lab…')).toBeTruthy()

    const data = JSON.stringify({ v: 1, labId: 'pitot-static', type: 'lab_ready' })
    act(() => {
      ;(mockWebViewProps.onMessage as (e: { nativeEvent: { data: string } }) => void)({ nativeEvent: { data } })
    })
    expect(screen.getByTestId('mock-webview')).toBeTruthy()
  })
})
