// AA-UX-004 F10: Home's resume-pointer hook reads nothing when disabled
// (flag off) and reads only the signed-in learner's own pointers when on.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'))

import AsyncStorage from '@react-native-async-storage/async-storage'
import { renderHook, waitFor } from '@testing-library/react-native'
import { useActiveResumePointers } from '../hooks/useActiveResumePointers'

// A stable refresh key, like Home's bootstrap data object.
const KEY = {}
const practice = { sessionId: 'ps1', userId: 'u1', kind: 'quick', title: 'Quick practice', startedAt: '2026-12-18T00:00:00Z', sessionSize: 5 }

describe('useActiveResumePointers', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
    ;(AsyncStorage.getItem as jest.Mock).mockClear()
  })

  it('disabled: never touches storage and stays unloaded', async () => {
    const { result } = await renderHook(() => useActiveResumePointers('u1', false, KEY))
    expect(result.current.loaded).toBe(false)
    expect(AsyncStorage.getItem).not.toHaveBeenCalled()
  })

  it('enabled: loads this learner’s practice pointer and ignores another learner’s', async () => {
    await AsyncStorage.setItem('apex-advantage-active-practice:u1', JSON.stringify(practice))
    await AsyncStorage.setItem('apex-advantage-active-oral:u2', JSON.stringify({ sessionId: 'os2', userId: 'u2', startedAt: 'x' }))
    const { result } = await renderHook(() => useActiveResumePointers('u1', true, KEY))
    await waitFor(() => expect(result.current.loaded).toBe(true))
    expect(result.current.activePractice?.sessionId).toBe('ps1')
    expect(result.current.activeOral).toBeNull()
  })
})
