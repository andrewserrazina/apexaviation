// Loads one program's ACS model, served content and the student's records
// once, and shares them with every ACS page through context, so moving
// between the explorer, an element and a practice session does not refetch.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Outlet, useParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { canLoadProgram, loadProgram } from '../../lib/acs/loadAcs'
import { buildContentIndex } from '../../lib/acs/contentIndex'
import { computeAllMastery } from '../../lib/acs/mastery'
import * as client from '../../lib/acs/acsClient'

const AcsContext = createContext(null)

export function useAcs() {
  const ctx = useContext(AcsContext)
  if (!ctx) throw new Error('useAcs must be used inside AcsWorkspace')
  return ctx
}

const EMPTY_RECORDS = { available: false, selfRatings: [], attempts: [], bookmarks: [], deficiencies: [], instructorAssessments: [] }

/** Pure: everything derived from loaded data. Exported for tests. */
export function deriveWorkspace({ model, items, records, now = Date.now() }) {
  const index = buildContentIndex(items, model)
  const bookmarkedCodes = new Set(records.bookmarks.filter((b) => b.target_type === 'element').map((b) => b.target_key))
  const bookmarkedItems = new Set(records.bookmarks.filter((b) => b.target_type === 'item').map((b) => b.target_key))
  const mastery = computeAllMastery(model, index, {
    attempts: records.attempts,
    selfRatings: records.selfRatings,
    deficiencies: records.deficiencies,
    instructorAssessments: records.instructorAssessments,
    bookmarkedCodes: [...bookmarkedCodes],
  }, now)
  const deficiencyCodes = new Set(records.deficiencies.filter((d) => d.element_code && d.remediation_status !== 'self_reported_complete').map((d) => d.element_code))
  return { index, mastery, bookmarkedCodes, bookmarkedItems, deficiencyCodes }
}

export function AcsWorkspaceProvider({ programKey, userId, services = client, children }) {
  const [state, setState] = useState({ status: 'loading', error: null })
  const [program, setProgram] = useState(null)
  const [content, setContent] = useState({ mode: 'unavailable', items: [] })
  const [records, setRecords] = useState(EMPTY_RECORDS)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let current = true
    setState({ status: 'loading', error: null })
    setRecords(EMPTY_RECORDS) // never show one program's records under another
    Promise.all([
      loadProgram(programKey),
      services.loadProgramContent(programKey),
      services.loadAcsRecords(userId, programKey).catch((e) => ({ ...EMPTY_RECORDS, error: e.message })),
    ])
      .then(([p, c, r]) => {
        if (!current) return
        setProgram(p)
        setContent(c)
        setRecords(r)
        setState({ status: 'ready', error: null })
      })
      .catch((e) => { if (current) setState({ status: 'error', error: e.message || 'Could not load the ACS.' }) })
    return () => { current = false }
  }, [programKey, userId, services, reloadKey])

  const derived = useMemo(
    () => (program ? deriveWorkspace({ model: program.model, items: content.items, records }) : null),
    [program, content.items, records],
  )

  const recordAttempt = useCallback(async (item, result) => {
    // Without V196 nothing can be saved; keep the attempt for this visit only.
    const row = records.available
      ? await services.recordAttempt(userId, programKey, item, result)
      : { item_key: item.key, collection: item.collection, acs_codes: item.body.acs, outcome: result.outcome, confidence: result.confidence ?? null, created_at: new Date().toISOString(), unsaved: true }
    setRecords((r) => ({ ...r, attempts: [...r.attempts, row] }))
    return row
  }, [services, userId, programKey, records.available])

  const toggleBookmark = useCallback(async (targetType, targetKey) => {
    const on = !records.bookmarks.some((b) => b.target_type === targetType && b.target_key === targetKey)
    await services.setBookmark(userId, programKey, targetType, targetKey, on)
    setRecords((r) => ({
      ...r,
      bookmarks: on
        ? [...r.bookmarks, { target_type: targetType, target_key: targetKey, created_at: new Date().toISOString() }]
        : r.bookmarks.filter((b) => !(b.target_type === targetType && b.target_key === targetKey)),
    }))
  }, [services, userId, programKey, records.bookmarks])

  const addDeficiency = useCallback(async (resolution) => {
    const row = await services.addDeficiency(userId, programKey, program.model.publication.id, resolution)
    setRecords((r) => ({ ...r, deficiencies: [...r.deficiencies, row] }))
  }, [services, userId, programKey, program])

  const updateDeficiency = useCallback(async (id, patch) => {
    const row = await services.updateDeficiency(id, patch)
    setRecords((r) => ({ ...r, deficiencies: r.deficiencies.map((d) => (d.id === id ? row : d)) }))
  }, [services])

  const removeDeficiency = useCallback(async (id) => {
    await services.deleteDeficiency(id)
    setRecords((r) => ({ ...r, deficiencies: r.deficiencies.filter((d) => d.id !== id) }))
  }, [services])

  const value = useMemo(() => ({
    programKey,
    status: state.status,
    error: state.error,
    reload: () => setReloadKey((k) => k + 1),
    model: program?.model ?? null,
    resources: program?.resources ?? null,
    ledger: program?.ledger ?? null,
    contentMode: content.mode,
    items: content.items,
    records,
    ...derived,
    actions: { recordAttempt, toggleBookmark, addDeficiency, updateDeficiency, removeDeficiency },
  }), [programKey, state, program, content, records, derived, recordAttempt, toggleBookmark, addDeficiency, updateDeficiency, removeDeficiency])

  return <AcsContext.Provider value={value}>{children}</AcsContext.Provider>
}

/** Route element for /acs/:programKey/*. */
export default function AcsWorkspace() {
  const { programKey } = useParams()
  const { user } = useAuth()
  if (!canLoadProgram(programKey)) {
    return <AcsContext.Provider value={{ programKey, status: 'unknown_program', error: null }}><Outlet /></AcsContext.Provider>
  }
  return (
    <AcsWorkspaceProvider programKey={programKey} userId={user.id}>
      <Outlet />
    </AcsWorkspaceProvider>
  )
}
