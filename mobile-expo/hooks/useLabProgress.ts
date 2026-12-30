import { useCallback, useRef, useState } from 'react'
import { useFocusEffect } from 'expo-router'
import { useIsOnline } from './useIsOnline'
import { localProgress, sync } from '../lib/systemsLab/progress'

type Snapshot = Awaited<ReturnType<typeof localProgress>>

export function useLabProgress(user: string, enabled = true) {
  const online = useIsOnline()
  const [data, setData] = useState<Snapshot>()
  const [warning, setWarning] = useState('')
  const generation = useRef(0)
  const refresh = useCallback(async () => {
    if (!enabled) return
    const id = ++generation.current
    const current = () => id === generation.current
    const offline = async () => {
      const local = await localProgress(user)
      if (!current()) return
      setData(local)
      setWarning('Using device progress. Reconnect or sign in again to sync.')
    }
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
      if (!online) return await offline()
      const result = await Promise.race([
        sync(user),
        new Promise<never>((_, reject) => { timer = setTimeout(reject, 6500) }),
      ]).catch(() => null)
      if (!current()) return
      if (!result) return await offline()
      setData(result)
      setWarning(result.pending ? 'Changes waiting to sync.' : '')
    } catch {
      if (current()) setWarning('Could not read device progress. Check available storage.')
    } finally {
      clearTimeout(timer)
    }
  }, [online, user, enabled])
  useFocusEffect(useCallback(() => {
    if (!enabled) return
    void refresh()
    return () => { generation.current++ }
  }, [refresh]))
  return { data, warning, refresh }
}
