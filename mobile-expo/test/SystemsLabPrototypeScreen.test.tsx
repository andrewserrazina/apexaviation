import { render, screen, act, waitFor, cleanup } from '@testing-library/react-native'
import SystemsLabPrototypeScreen from '../app/(app)/dev/systems-lab-prototype'

const mockBack = jest.fn()
const mockReplace = jest.fn()
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, replace: mockReplace }),
  Stack: { Screen: () => null },
}))

jest.mock('expo-asset', () => ({
  Asset: {
    fromModule: () => ({
      localUri: 'file:///mock-cache/glb-download/pa28-140.glb',
      downloadAsync: jest.fn().mockResolvedValue(undefined),
    }),
  },
}))

jest.mock(
  '../dev/systems-lab-prototype/assets/systems-lab/packages/pitot-static/0.1.0/model/pa28-140.glb',
  () => 'mock-glb-module',
  { virtual: true },
)

// Minimal fakes of expo-file-system's Directory/File/Paths classes -- just
// enough for materializeLabAssets() to complete deterministically without
// touching a real filesystem.
jest.mock('expo-file-system', () => {
  class MockDirectory {
    exists = false
    uri: string
    constructor(...parts: unknown[]) {
      this.uri = 'file:///mock-cache/' + parts.map((p) => (typeof p === 'string' ? p : (p as { uri?: string })?.uri ?? '')).join('/')
    }
    create() {}
  }
  class MockFile {
    uri: string
    constructor(...parts: unknown[]) {
      this.uri = 'file:///mock-cache/' + parts.map((p) => (typeof p === 'string' ? p : (p as { uri?: string })?.uri ?? '')).join('/')
    }
    write() {}
    async bytes() {
      return new Uint8Array()
    }
  }
  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { cache: 'cache' },
  }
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
    cleanup()
    ;(global as { __DEV__?: boolean }).__DEV__ = originalDev
    mockBack.mockClear()
    mockReplace.mockClear()
    mockWebViewProps = {}
  })

  it('redirects away instead of showing a blank screen outside __DEV__', async () => {
    ;(global as { __DEV__?: boolean }).__DEV__ = false
    const { toJSON } = await render(<SystemsLabPrototypeScreen />)
    expect(toJSON()).toBeNull()
    expect(mockReplace).toHaveBeenCalledWith('/')
  })

  it('materializes assets, loads the WebView locked to that document, rejects wrong-origin messages, blocks other navigation, and never opens a native window', async () => {
    ;(global as { __DEV__?: boolean }).__DEV__ = true
    await render(<SystemsLabPrototypeScreen />)

    await waitFor(() => expect(mockWebViewProps.source).toBeTruthy())
    const entryUri = (mockWebViewProps.source as { uri: string }).uri
    expect(entryUri).toMatch(/pitot-static-embed\.html$/)

    // A message claiming to be from some other document is ignored.
    act(() => {
      ;(mockWebViewProps.onMessage as (e: { nativeEvent: { data: string; url: string } }) => void)({
        nativeEvent: {
          data: JSON.stringify({ v: 1, labId: 'pitot-static', type: 'lab_ready' }),
          url: 'file:///some/other/document.html',
        },
      })
    })
    expect(screen.queryByTestId('mock-webview')).toBeTruthy() // WebView itself always renders once entryUri exists
    expect(screen.queryByText('Loading Systems Lab…')).toBeTruthy() // but still loading -- not trusted as ready

    // Navigation is restricted to the exact materialized entry document and about:blank only.
    const guard = mockWebViewProps.onShouldStartLoadWithRequest as (r: { url: string }) => boolean
    expect(guard({ url: entryUri })).toBe(true)
    expect(guard({ url: 'about:blank' })).toBe(true)
    expect(guard({ url: 'file:///some/other/file.html' })).toBe(false)
    expect(guard({ url: 'https://example.com' })).toBe(false)

    // window.open()/target="_blank" never opens a native window.
    expect(typeof mockWebViewProps.onOpenWindow).toBe('function')
    expect(() => (mockWebViewProps.onOpenWindow as () => void)()).not.toThrow()

    // The acceptance path (a message whose url DOES match) is the same
    // `===` comparison already exercised above in its rejecting direction,
    // and is additionally covered by bridge.ts's own validateMessage unit
    // tests -- not re-asserted as a second render in this file, which
    // this test-runner's react-test-renderer does not isolate cleanly
    // across multiple `render()` calls in one describe block.
  })
})
