import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState, StyleSheet, View } from 'react-native'
import { router, useFocusEffect } from 'expo-router'
import WebView, { type WebViewMessageEvent } from 'react-native-webview'
import { Screen } from '../../../../components/Screen'
import { Button } from '../../../../components/Button'
import { ErrorState, LoadingState } from '../../../../components/StateViews'
import { colors } from '../../../../constants/theme'
import { useAuth } from '../../../../contexts/AuthContext'
import { useBootstrapContext } from '../../../../contexts/BootstrapContext'
import { useLabProgress } from '../../../../hooks/useLabProgress'
import { prepareLab } from '../../../../lib/systemsLab/assets'
import { receiver } from '../../../../lib/systemsLab/bridge'
import { saveQuiz, saveStep, saveView, track } from '../../../../lib/systemsLab/progress'
import release from '../../../../systems-lab/release.json'

export default function PitotStatic() {
  const user = useAuth().session?.user.id
  const [retry, setRetry] = useState(0)
  if (!user) return null
  return (
    <Screen scroll={false} padded={false}>
      <Button label="‹ Systems Lab" variant="ghost" onPress={() => router.dismissTo('/(app)/library/systems-lab')} />
      <Player key={user + '-' + retry} user={user} retry={() => setRetry(n => n + 1)} />
    </Screen>
  )
}

function Player({ user, retry }: { user: string; retry: () => void }) {
  const web = useRef<WebView>(null)
  const focused = useRef(false)
  const started = useRef(false)
  const completed = useRef(false)
  const [uri, setUri] = useState('')
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const access = useBootstrapContext().data?.access
  const denied = access?.systems_lab_access === false
  const { data, warning, refresh } = useLabProgress(user, !denied)
  const receive = useMemo(() => receiver(uri), [uri])
  const source = useMemo(() => ({ uri }), [uri])

  useEffect(() => {
    let mounted = true
    if (denied) return () => { mounted = false }
    prepareLab().then(path => { if (mounted) setUri(path) }, () => { if (mounted) setFailed(true) })
    return () => { mounted = false }
  }, [denied])
  useEffect(() => {
    if (ready || failed) return
    const timeout = setTimeout(() => setFailed(true), 20000)
    return () => clearTimeout(timeout)
  }, [ready, failed])

  const motion = useCallback(() => {
    const run = focused.current && AppState.currentState === 'active'
    web.current?.injectJavaScript(run ? 'window.labActive?.(true);true;' : 'window.labActive?.(false);true;')
  }, [])
  useFocusEffect(useCallback(() => {
    focused.current = true
    motion()
    const listener = AppState.addEventListener('change', state => {
      motion()
      if (state === 'active') void refresh()
    })
    return () => {
      focused.current = false
      listener.remove()
      motion()
    }
  }, [motion, refresh]))

  const persist = (operation: Promise<unknown>) => {
    operation.then(() => { setStorageError(false); void refresh() }, () => setStorageError(true))
  }
  const message = ({ nativeEvent }: WebViewMessageEvent) => {
    const event = receive(nativeEvent.url, nativeEvent.data)
    if (!event || !data) return
    switch (event.type) {
      case 'loaded': {
        completed.current = data.completed
        // Only a bounded native integer and a boolean enter a fixed invocation.
        const step = data.step
        web.current?.injectJavaScript(`window.labStart(${step},${step > 0 || data.completed});true;`)
        motion()
        break
      }
      case 'failed': setFailed(true); break
      case 'ready':
        setReady(true)
        void track(user, 'opened')
        persist(saveView(user))
        break
      case 'step':
        if (!started.current) {
          started.current = true
          void track(user, event.step ? 'lesson_resumed' : 'lesson_started')
          // Merely reopening a saved lesson must not overwrite a newer web position.
          if (event.step === data.step && (event.step > 0 || data.completed)) break
        }
        if (!completed.current && event.step === release.steps - 1) {
          completed.current = true
          void track(user, 'lesson_completed')
        }
        persist(saveStep(user, event.step))
        break
      case 'quiz':
        persist(saveQuiz(user, event.results))
        void track(user, 'quiz_completed')
        break
    }
  }
  const fail = () => setFailed(true)
  if (denied) return <ErrorState message="Systems Lab is included with Apex Advantage All-Access at $19.99/month. Existing standalone purchases and saved records are preserved." />
  if (failed || (!data && warning)) return <ErrorState message="The lab could not load. Check device storage and try again." onRetry={retry} />
  return (
    <View style={styles.fill}>
      {storageError ? <ErrorState message="Device save failed. Check storage before continuing." /> : null}
      {warning ? <Button label={warning + ' Retry'} variant="secondary" onPress={refresh} /> : null}
      {uri && data ? (
        <WebView
          ref={web}
          source={source}
          // RN WebView sends non-whitelisted URLs to Linking before calling the
          // predicate. Route ALL schemes through our exact-match denial instead.
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={request => request.url === uri}
          onOpenWindow={() => {}}
          allowingReadAccessToURL={uri}
          allowFileAccess
          allowFileAccessFromFileURLs={false}
          allowUniversalAccessFromFileURLs={false}
          sharedCookiesEnabled={false}
          thirdPartyCookiesEnabled={false}
          javaScriptCanOpenWindowsAutomatically={false}
          allowsBackForwardNavigationGestures={false}
          domStorageEnabled={false}
          incognito
          onMessage={message}
          onError={fail}
          onHttpError={fail}
          onRenderProcessGone={fail}
          onContentProcessDidTerminate={fail}
          style={styles.fill}
        />
      ) : null}
      {!ready ? <View style={styles.loading}><LoadingState label="Preparing Pitot-Static…" /></View> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.background },
  loading: { ...StyleSheet.absoluteFill, backgroundColor: colors.background },
})
