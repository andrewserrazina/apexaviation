// AA-UX-002 native adapter for the shared engagement core
// (../../../shared/engagement/core.js + dictionary.json, also used by web).
//
// KILL SWITCH: EXPO_PUBLIC_ENGAGEMENT_TRACKING, read at build time.
//   unset / 'off'  default: trackEngagement() returns at once, no storage, no network
//   'dry_run'      validate + dedupe + console.info only, never sent
//   'on'           insert into public.analytics_events (first party only)
// Turning it on needs owner approval and a new build; nothing in this file
// sends data to a third party.
//
// Native modules (AsyncStorage, NetInfo, expo-constants, the Supabase
// client) are loaded lazily, only when the switch is not 'off'. With the
// switch off, importing this file costs nothing and pulls in nothing, which
// also keeps every existing screen test independent of it.
//
// Writes are fire-and-forget and never block study. Failed inserts are kept
// in a bounded AsyncStorage queue and replayed on the next successful send,
// when the app returns to the foreground, or when connectivity returns.
import { Platform } from 'react-native'
import { createTracker, resolveMode, type EngagementProps, type Tracker } from '../../../shared/engagement/core'
import dictionary from '../../../shared/engagement/dictionary.json'
import { generateReviewIdempotencyKey } from '../reviewIdempotencyKey'

export function engagementMode() {
  return resolveMode(process.env.EXPO_PUBLIC_ENGAGEMENT_TRACKING)
}

let tracker: Tracker | null = null
let listenersAttached = false

/* eslint-disable @typescript-eslint/no-require-imports -- lazy by design, see header */
// CommonJS interop: some builds (and jest mocks) expose the module itself, others under .default.
function lazyDefault<T>(mod: { default?: T } & T): T {
  return mod.default ?? mod
}

function getTracker(): Tracker {
  if (tracker) return tracker
  const AsyncStorage = lazyDefault<typeof import('@react-native-async-storage/async-storage').default>(require('@react-native-async-storage/async-storage'))
  const Constants = lazyDefault<typeof import('expo-constants').default>(require('expo-constants'))
  const { supabase } = require('../supabase') as typeof import('../supabase')
  tracker = createTracker({
    dictionary,
    platform: Platform.OS === 'android' ? 'android' : 'ios',
    getMode: engagementMode,
    getProfileId: async () => {
      const { data } = await supabase.auth.getSession()
      return data.session?.user.id ?? null
    },
    insert: async (row) => {
      const { error } = await supabase.from('analytics_events').insert(row)
      if (error) throw error
    },
    storage: { get: (key) => AsyncStorage.getItem(key), set: (key, value) => AsyncStorage.setItem(key, value) },
    newId: generateReviewIdempotencyKey,
    appVersion: Constants.expoConfig?.version ?? null,
    log: (message, data) => { if (engagementMode() === 'dry_run') console.info(message, data) },
    queueEnabled: true,
  })
  return tracker
}

function attachReplayListeners(t: Tracker) {
  if (listenersAttached) return
  listenersAttached = true
  const { AppState } = require('react-native') as typeof import('react-native')
  const NetInfo = lazyDefault<typeof import('@react-native-community/netinfo').default>(require('@react-native-community/netinfo'))
  AppState.addEventListener('change', (state) => { if (state === 'active') void t.flush() })
  NetInfo.addEventListener((net) => { if (net.isConnected) void t.flush() })
}
/* eslint-enable @typescript-eslint/no-require-imports */

// Fire-and-forget. Never throws; returns the core's result string for tests.
export function trackEngagement(name: string, props?: EngagementProps): Promise<string> {
  if (engagementMode() === 'off') return Promise.resolve('skipped:off')
  try {
    const t = getTracker()
    if (engagementMode() === 'on') attachReplayListeners(t)
    return t.track(name, props)
  } catch {
    return Promise.resolve('skipped:error')
  }
}

// Expo Router segments -> the dictionary's route pattern. Groups like
// "(app)" are dropped and dynamic segments stay as their [param] pattern,
// so parameter VALUES (session ids, module ids) are never recorded.
export function routeFromSegments(segments: readonly string[]): string | null {
  if (segments[0] && segments[0] !== '(app)') return null
  const parts = segments.filter((s) => !(s.startsWith('(') && s.endsWith(')')) && s !== 'index')
  return parts.length ? parts.join('/') : 'index'
}

// Client kind (Practice tab buttons) -> dictionary practice mode.
export function practiceModeForKind(kind: string): 'adhoc' | 'weak_area' | 'checkride' | 'rapidfire' {
  if (kind === 'weak_area') return 'weak_area'
  if (kind === 'checkride') return 'checkride'
  if (kind === 'rapid_fire') return 'rapidfire'
  return 'adhoc'
}

// Test-only: forget the singleton so each test gets a fresh session.
export function __resetEngagementForTests() {
  tracker = null
  listenersAttached = false
}
