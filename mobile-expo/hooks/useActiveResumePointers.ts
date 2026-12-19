// AA-UX-004 F10: loads the two local resume pointers (ad-hoc practice and
// AI oral practice) for Home's Continue Studying card. Best-effort: both
// loaders never throw and return null on any problem, so a storage failure
// only means Continue Studying falls through to the next target.
//
// refreshKey: pass Home's bootstrap data object. Home already refreshes
// bootstrap whenever it regains focus, so keying on it re-reads the
// pointers after a session finishes (which clears its pointer) without a
// second focus listener.
import { useCallback, useEffect, useState } from 'react'
import type { ActivePracticeSession } from '../lib/activePracticeStorage'
import type { ActiveOralSession } from '../lib/activeOralSessionStorage'

export interface ActiveResumePointers {
  loaded: boolean
  activePractice: ActivePracticeSession | null
  activeOral: ActiveOralSession | null
}

export function useActiveResumePointers(userId: string | null, enabled: boolean, refreshKey?: unknown): ActiveResumePointers {
  const [state, setState] = useState<ActiveResumePointers>({ loaded: false, activePractice: null, activeOral: null })

  const load = useCallback(async () => {
    // Disabled (flag off, free member, bootstrap not ready): do nothing at
    // all, so flag-off Home renders exactly as before.
    if (!enabled) return
    if (!userId) {
      setState({ loaded: true, activePractice: null, activeOral: null })
      return
    }
    // Required lazily (Metro inline require) so flag-off Home never loads
    // the storage modules at all.
    /* eslint-disable @typescript-eslint/no-require-imports */
    const practiceStorage = require('../lib/activePracticeStorage') as typeof import('../lib/activePracticeStorage')
    const oralStorage = require('../lib/activeOralSessionStorage') as typeof import('../lib/activeOralSessionStorage')
    /* eslint-enable @typescript-eslint/no-require-imports */
    const [activePractice, activeOral] = await Promise.all([
      practiceStorage.loadActivePracticeSession(userId),
      oralStorage.loadActiveOralSession(userId),
    ])
    setState({ loaded: true, activePractice, activeOral })
    // refreshKey is a deliberate re-run trigger, not read inside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, userId, refreshKey])

  useEffect(() => {
    // Same load-on-mount shape as the Practice hub's loadActive(); see the
    // repo-wide note there about react-hooks/set-state-in-effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load()
  }, [load])

  return state
}
