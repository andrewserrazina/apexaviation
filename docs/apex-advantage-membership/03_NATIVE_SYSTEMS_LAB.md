# 03 · Native Systems Lab Integration Design

## 1. Decision: a native shell around the production web runtime

| Option | Verdict |
|---|---|
| **A. Native hub with a WebView lab runtime that loads the production-packaged lab** | **Recommended.** Reuses the one runtime that is validated against APOS fixtures. Released-only content is guaranteed by the production packager. A lab fix ships to web and app at the same moment. |
| B. Lab assets bundled inside the app binary | Works offline, but every lab content change becomes an App Store release. The app could also drift from the APOS-validated web version. Keep this as the fallback for decision D8. |
| C. Reimplement the simulation in React Native (react-three-fiber or expo-gl) | **Rejected.** It would be a second physics and engine implementation that must be kept in parity with APOS. The directive forbids this. |

What APOS owns:
- Models and packages.
- The parity test, which pins the browser port to APOS fixtures.

What the app owns:
- Navigation, the hub, cards, loading and error states, persistence and accessibility outside the canvas.

## 2. Navigation and hub

- **Placement.** Add a **"Labs"** entry. Recommended: a sixth tab with the `cube` icon. Alternative: a card section in Library, if six tabs feel crowded on small phones; that is a UX decision for the owner. The routes are:
  - `app/(app)/labs/index.tsx`, the hub.
  - `app/(app)/labs/[labId].tsx`, the runtime screen, presented as a full-screen stack route with the tab bar hidden.
- **Hub data.** The hub reads the **production** `/systems-lab/content/labs.json`. It shows only labs where `status === 'released'` and only modes where `status === 'released'`. It never applies the preview-host rules, because the native client is never a preview.
  - The app ships with a bundled copy of `labs.json` to cover the first launch with no network.
  - The fetched copy is cached and refreshed through `useOfflineContentCache`.
- **Cards.** Each card shows the number, title, summary, configuration line, ACS chips, available modes and, once progress exists, the last position. Planned labs appear as non-tappable "In development" rows, as they do on web.
- **States.** Use the existing `StateViews` components for loading, error with retry, offline, and "requires a newer app version" (driven by a `min_app_version` field in `labs.json`, added in a later lab PR).

## 3. Runtime screen (WebView)

| Concern | Design |
|---|---|
| Dependency | Add `react-native-webview` at the version Expo SDK 57 expects (`npx expo install`). This is a native module, so it needs a new EAS build. |
| Source | `https://apexaviationtx.com/systems-lab/<lab>?embed=native&mode=<mode>`. Only non-sensitive flags go in the URL. |
| Origin lock | `originWhitelist` lists `https://apexaviationtx.com` only. `onShouldStartLoadWithRequest` sends any other navigation to the system browser. `setSupportMultipleWindows={false}`. |
| WebGL | WKWebView (iOS 16.4+) and Android System WebView both support WebGL 2. The lab already has a no-WebGL fallback (screenshot 14_engine_no_webgl_mobile). The embed passes that state to native so native can show a text alternative. |
| Performance | The pitot GLB is about 1.5 MB (compression is still pending from v0.1). Test on the oldest supported iPhone (iOS 16.4 class) for frame rate, memory and thermals. Pause rendering when the app goes to the background: native sends `{type:'lifecycle', state:'background'}` and the lab stops its `requestAnimationFrame` loop. |
| Touch | `scrollEnabled={false}` on the lab page body. The lab's own orbit, drag and tap handlers work unchanged. Disable bounce and `allowsBackForwardNavigationGestures` so the iOS back-swipe does not fight the 3-D orbit. A native header back button does the exit. |
| Safe areas | The WebView sits inside `SafeAreaView` edges top and bottom. The lab CSS already honours `env(safe-area-inset-*)`, so a viewport-fit of `cover` works. |
| Orientation | The app is portrait-locked. Add `expo-screen-orientation`, unlock landscape **only on the runtime screen**, and lock back to portrait on unmount. The lab has a landscape layout (screenshot 15). |
| Accessibility | Native hub cards get `accessibilityRole="button"` and labels. Inside the WebView, VoiceOver reads the lab's DOM, which includes ARIA from v0.2. A native **"Text version"** button opens the lesson JSON rendered as native text (objectives, steps, check questions). This is the fallback for no WebGL, low power or screen-reader preference. |
| Cleanup | On unmount, native posts `{type:'dispose'}`. The lab's `lib/dispose.js` releases three.js geometries, textures and renderer, and then the WebView unmounts. Set `cacheEnabled` with an HTTP cache, and let Cloudflare headers control freshness. |
| Offline | Hub: cached registry plus a "Labs need a connection" state. Runtime: show the text version from the cached lesson JSON if available, otherwise an offline state. Progress events raised offline are queued natively in `activePracticeStorage` style and flushed on reconnect (04 §4). |
| Errors | Handle `onError`, `onHttpError` and `onContentProcessDidTerminate` (iOS memory kill): show an error state with Reload and Text version, and save the last step natively first. |

## 4. Remote vs bundled (decision D8)

The recommendation is remote, with a text fallback, for these reasons:
- It keeps one release path (Cloudflare, behind the PR #362 packager).
- Instructor-approved fixes reach every student immediately.
- App Store Guideline 4.2 (minimum functionality) is satisfied because the hub, text version, progress and native navigation are real native features, not a bare web wrapper.

**Guideline 2.5.2 note:** the app does not download or execute native code. The web content runs inside WebKit, which is permitted.

## 5. Changes required on the web lab (a separate future PR, not #362)

1. **Embed mode.**
   - Applies when `?embed=native` is present **and** `window.ReactNativeWebView` exists.
   - The lab does not show its own sign-in gate, does not load `portal-supabase.js`, and hides site chrome (nav and footer).
2. **Progress adapter.**
   - `lib/progress.js` already isolates I/O behind `window.apexSupabase`.
   - Add an adapter interface `{ saveLessonPosition, saveAttempt, loadResume }`, with two implementations: Supabase (web, the default) and Bridge (embed). The Bridge adapter calls `ReactNativeWebView.postMessage` and listens for replies (04 §3).
3. **Lifecycle messages.** Handle `pause`, `resume` and `dispose`, and report `webgl_unavailable`.
4. **Analytics.** In embed mode `lib/track.js` sends events to native through the bridge, and native forwards them to the app's existing analytics with the token-free allowlist. Third-party pixels are not loaded in embed mode.

The packager allowlist then gains no new files. Embed mode is code inside the existing `lib/` files.

## 6. Content exposure rules

- Native shows only `status: released` labs and modes from the **production** registry. That registry is itself built from the release allowlist.
- The O-360 lab (`candidate`) and Diagnose modes (`draft`) are **not** reachable from the app, even though the candidate URL exists on the web.
- The native client must never load `*.pages.dev` hosts and never pass `?review`.
