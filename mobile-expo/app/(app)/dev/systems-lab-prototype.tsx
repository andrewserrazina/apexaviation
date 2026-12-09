// MOB03A feasibility prototype — DEVELOPMENT ONLY.
//
// Not linked from any navigation, tab, or menu. Reachable only via direct
// deep link (apexadvantage://dev/systems-lab-prototype) during local
// development. No entitlement check, no billing, no production progress
// write: see bridge.ts's header comment and the mockProgress state below.
//
// MOB03A-R1 correction: Metro's default `resolver.assetExts` includes
// `.html` but not `.js`/`.css`/`.json` (those are `sourceExts` -- parsed as
// code, not copied as files) and not `.glb` at all. Verified directly
// (not assumed from a plain `expo export`): the bundled HTML entry showed
// up in Metro's own asset list, but none of app.js/lib/*.js/systems-lab.css
// /content/*.json/vendor/three/* ever did -- on a real device the WebView
// would load a shell that 404s on every script, style and model it needs.
// `app.json`'s `assetBundlePatterns` does not fix this either: a local
// `expo prebuild` was inspected directly and produced zero references to
// any of these files anywhere in the generated native project.
//
// Fix: every affected TEXT file is embedded as a string at build time
// (dev/systems-lab-prototype/generate-embedded-assets.js ->
// embedded-assets.generated.ts, a real Metro-native mechanism -- no custom
// resolver) and the one genuine binary asset (the GLB) is require()'d
// after adding `.glb` to assetExts (metro.config.js). On mount, this
// screen writes all of it out to a real on-device directory via
// expo-file-system, recreating pitot-static-embed.html's expected relative
// layout, and only then points the WebView at that materialized location.
import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Stack, useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Asset } from 'expo-asset'
import { Directory, File, Paths } from 'expo-file-system'
import WebView, { type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview'

import { AppText } from '../../../components/AppText'
import { LoadingState, ErrorState } from '../../../components/StateViews'
import { INJECTED_BRIDGE_JS, validateMessage, type LabMessage } from '../../../dev/systems-lab-prototype/bridge'
import { EMBEDDED_TEXT_ASSETS } from '../../../dev/systems-lab-prototype/embedded-assets.generated'

// eslint-disable-next-line @typescript-eslint/no-var-requires
const GLB_MODULE = require('../../../dev/systems-lab-prototype/assets/systems-lab/packages/pitot-static/0.1.0/model/pa28-140.glb')
const GLB_RELATIVE_PATH = 'packages/pitot-static/0.1.0/model/pa28-140.glb'
const ENTRY_RELATIVE_PATH = 'pitot-static-embed.html'

type ScreenState = 'preparing' | 'loading' | 'ready' | 'error'

// Local, in-memory only -- never read from or written to Supabase/production.
// A real integration (MOB03B+) would replace this with the real progress
// adapter described in docs/apex-advantage-membership/04_AUTH_AND_PROGRESS_SYNC.md,
// behind its own entitlement check -- neither of which this prototype touches.
interface MockProgress {
  lastTab: string | null
  lastQuizResult: { score: number; total: number; passed: boolean } | null
}

/** Writes every embedded text file plus the GLB into a fresh on-device directory, recreating pitot-static-embed.html's relative layout. Returns the file:// uri to load. */
async function materializeLabAssets(): Promise<string> {
  const root = new Directory(Paths.cache, 'systems-lab-prototype', 'systems-lab')
  if (!root.exists) root.create({ intermediates: true, idempotent: true })

  for (const [relPath, content] of Object.entries(EMBEDDED_TEXT_ASSETS)) {
    const segments = relPath.split('/')
    const name = segments.pop() as string
    let dir = root
    for (const segment of segments) {
      dir = new Directory(dir, segment)
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true })
    }
    const file = new File(dir, name)
    file.write(content)
  }

  const glbAsset = Asset.fromModule(GLB_MODULE)
  await glbAsset.downloadAsync()
  if (!glbAsset.localUri) throw new Error('GLB asset has no local URI after download')
  const glbSegments = GLB_RELATIVE_PATH.split('/')
  const glbName = glbSegments.pop() as string
  let glbDir = root
  for (const segment of glbSegments) {
    glbDir = new Directory(glbDir, segment)
    if (!glbDir.exists) glbDir.create({ intermediates: true, idempotent: true })
  }
  const sourceGlb = new File(glbAsset.localUri)
  const bytes = await sourceGlb.bytes()
  const destGlb = new File(glbDir, glbName)
  destGlb.write(bytes)

  return new File(root, ENTRY_RELATIVE_PATH).uri
}

export default function SystemsLabPrototypeScreen() {
  const router = useRouter()
  const webviewRef = useRef<WebView>(null)
  const [screenState, setScreenState] = useState<ScreenState>('preparing')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [entryUri, setEntryUri] = useState<string | null>(null)
  const [mockProgress, setMockProgress] = useState<MockProgress>({ lastTab: null, lastQuizResult: null })

  useEffect(() => {
    if (!__DEV__) return
    let cancelled = false
    materializeLabAssets()
      .then((uri) => {
        if (cancelled) return
        setEntryUri(uri)
        setScreenState('loading')
      })
      .catch((err) => {
        if (cancelled) return
        setScreenState('error')
        setErrorMessage(err instanceof Error ? err.message : 'Could not prepare the Systems Lab prototype files.')
      })
    return () => {
      cancelled = true
    }
  }, [])

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      // Only trust a message if the WebView's own current document is the
      // exact materialized entry file this screen loaded -- not an error
      // page, not about:blank, not anything reached by some other path.
      if (!entryUri || event.nativeEvent.url !== entryUri) return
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
    },
    [router, entryUri],
  )

  const handleShouldStartLoadWithRequest = useCallback(
    (request: WebViewNavigation) => {
      // Bundled local content never needs to navigate anywhere else. Only
      // the one materialized entry document (and about:blank, the WebView's
      // own initial state) may load -- not merely "any file:// URL", which
      // would still let a compromised/future page navigate to some other
      // on-device file.
      return request.url === entryUri || request.url === 'about:blank'
    },
    [entryUri],
  )

  // window.open()/target="_blank" inside the WebView must not open a new
  // native window or hand off to Safari. The bundled page has no such
  // links today, but this is a fail-closed default, not a no-op left to
  // chance.
  const handleOpenWindow = useCallback(() => {}, [])

  const handleRetry = useCallback(() => {
    setScreenState('loading')
    setErrorMessage(null)
    webviewRef.current?.reload()
  }, [])

  const handleWebViewError = useCallback(() => {
    setScreenState('error')
    setErrorMessage('The prototype WebView failed to load.')
  }, [])

  useEffect(() => {
    if (__DEV__) return
    // Never a bare blank screen in production, even reached by a stray
    // deep link: leave immediately rather than rendering nothing.
    router.replace('/')
  }, [router])

  if (!__DEV__) {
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
          {screenState !== 'ready' ? (
            <View style={styles.loadingOverlay}>
              <LoadingState
                label={screenState === 'preparing' ? 'Preparing Systems Lab files…' : 'Loading Systems Lab…'}
              />
            </View>
          ) : null}
          {entryUri ? (
            <WebView
              ref={webviewRef}
              source={{ uri: entryUri }}
              originWhitelist={['file://', 'about:*']}
              onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
              onOpenWindow={handleOpenWindow}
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
          ) : null}
        </View>
      )}
      {screenState === 'ready' ? (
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
