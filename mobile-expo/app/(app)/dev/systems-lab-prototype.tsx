// MOB03A feasibility prototype — DEVELOPMENT ONLY.
//
// Not linked from any navigation, tab, or menu. Reachable only via direct
// deep link (apexadvantage://dev/systems-lab-prototype) during local
// development, and this guard additionally refuses to render outside
// __DEV__, so it cannot reach production users even if a link to it were
// ever added by mistake. No entitlement check, no billing, no production
// progress write: see bridge.ts's header comment and the mockProgress
// state below.
import { useCallback, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Asset } from 'expo-asset'
import WebView, { type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview'

import { AppText } from '../../../components/AppText'
import { LoadingState, ErrorState } from '../../../components/StateViews'
import { INJECTED_BRIDGE_JS, validateMessage, type LabMessage } from '../../../dev/systems-lab-prototype/bridge'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const EMBED_HTML_MODULE = require('../../../dev/systems-lab-prototype/assets/systems-lab/pitot-static-embed.html')

type ScreenState = 'loading' | 'ready' | 'error'

// Local, in-memory only -- never read from or written to Supabase/production.
// A real integration (MOB03B+) would replace this with the real progress
// adapter described in docs/apex-advantage-membership/04_AUTH_AND_PROGRESS_SYNC.md,
// behind its own entitlement check -- neither of which this prototype touches.
interface MockProgress {
  lastTab: string | null
  lastQuizResult: { score: number; total: number; passed: boolean } | null
}

export default function SystemsLabPrototypeScreen() {
  const router = useRouter()
  const webviewRef = useRef<WebView>(null)
  const [screenState, setScreenState] = useState<ScreenState>('loading')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [mockProgress, setMockProgress] = useState<MockProgress>({ lastTab: null, lastQuizResult: null })

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    const msg: LabMessage | null = validateMessage(event.nativeEvent.data)
    if (!msg) return // Unknown/malformed/unexpected-version messages are silently dropped, not trusted.

    switch (msg.type) {
      case 'lab_ready':
        setScreenState('ready')
        return
      case 'lab_init_failed':
        setScreenState('error')
        setErrorMessage(msg.message)
        return
      case 'lesson_navigation':
        setMockProgress((p) => ({ ...p, lastTab: msg.tab }))
        return
      case 'progress_notification':
        // Mock only. The WebView's reported score is NEVER treated as
        // authoritative ACS evidence or written anywhere production reads.
        setMockProgress((p) => ({
          ...p,
          lastQuizResult: { score: msg.score, total: msg.total, passed: msg.passed },
        }))
        return
      case 'native_close_request':
        router.back()
        return
    }
  }, [router])

  const handleShouldStartLoadWithRequest = useCallback((request: WebViewNavigation) => {
    // Bundled local content never needs to navigate anywhere else. Block
    // everything except the initial local load of the embed page itself.
    return request.url.startsWith('file://') || request.url === 'about:blank'
  }, [])

  const handleRetry = useCallback(() => {
    setScreenState('loading')
    setErrorMessage(null)
    webviewRef.current?.reload()
  }, [])

  const handleWebViewError = useCallback(() => {
    setScreenState('error')
    setErrorMessage('The prototype WebView failed to load.')
  }, [])

  if (!__DEV__) {
    // Extra guard beyond "not linked anywhere": refuses to render at all
    // in a production build, even if reached by a stray deep link.
    return null
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <Stack.Screen
        options={{
          title: 'Systems Lab (dev prototype)',
          headerBackVisible: true,
        }}
      />
      {screenState === 'error' ? (
        <ErrorState message={errorMessage ?? 'Something went wrong.'} onRetry={handleRetry} />
      ) : (
        <View style={styles.webviewContainer}>
          {screenState === 'loading' ? (
            <View style={styles.loadingOverlay}>
              <LoadingState label="Loading Systems Lab…" />
            </View>
          ) : null}
          <WebView
            ref={webviewRef}
            source={{ uri: Asset.fromModule(EMBED_HTML_MODULE).uri }}
            originWhitelist={['file://', 'about:*']}
            onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures={false}
            bounces={false}
            onMessage={handleMessage}
            injectedJavaScriptBeforeContentLoaded={INJECTED_BRIDGE_JS}
            onError={handleWebViewError}
            onHttpError={handleWebViewError}
            onContentProcessDidTerminate={handleWebViewError}
            style={styles.webview}
          />
        </View>
      )}
      {__DEV__ && screenState === 'ready' ? (
        <View style={styles.devBar}>
          <AppText style={styles.devBarText}>
            dev: last tab {mockProgress.lastTab ?? '—'} · last quiz{' '}
            {mockProgress.lastQuizResult
              ? `${mockProgress.lastQuizResult.score}/${mockProgress.lastQuizResult.total} (${mockProgress.lastQuizResult.passed ? 'passed' : 'not passed'})`
              : '—'}
          </AppText>
        </View>
      ) : null}
    </SafeAreaView>
  )
}

// Background/foreground pausing of the WebView's render loop is not
// implemented in this feasibility prototype -- it requires a native->lab
// lifecycle message the embedded app.js does not yet accept (a future
// embed-mode addition per docs/apex-advantage-membership/03_NATIVE_SYSTEMS_LAB.md
// §3, not something this prototype adds to the reused asset). The OS
// suspends the WebView by default; this is a disclosed limitation, not a
// silent gap -- see the owner device-testing checklist in the PR description.

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#0B1F3A' },
  webviewContainer: { flex: 1 },
  webview: { flex: 1, backgroundColor: '#0B1F3A' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0B1F3A',
  },
  devBar: { paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#162C4F' },
  devBarText: { fontSize: 11, color: 'rgba(255,255,255,0.6)' },
})
