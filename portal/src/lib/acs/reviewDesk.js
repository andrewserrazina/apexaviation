// Admin-only instructor review desk helpers (APEX-ACS-004). Pure functions.
//
// Nothing here approves anything. Approval is the existing single-item
// review_checkride_content() call; this module only helps an instructor
// decide what to read first and what to check while reading:
//   - which sources were read against the actual text (the resolution ledger)
//     and which are only known to exist in the source index,
//   - known text conflicts and unresolved source gaps for the item,
//   - what changed since the previous version of the same item,
//   - a transparent priority score with the reasons shown.

export const REVIEW_STATUSES = ['draft', 'in_review', 'changes_requested', 'approved', 'retired']

export function sourceKind(ref = '') {
  if (/^(14|49) CFR /.test(ref)) return 'regulation'
  if (ref.startsWith('AIM ')) return 'aim'
  if (ref.startsWith('FAA-H-')) return 'handbook'
  if (ref.startsWith('AC ')) return 'advisory_circular'
  if (ref.startsWith('FAA-S-ACS-')) return 'acs'
  return 'other'
}

export function programOf(itemKey = '') {
  return ({ PPL: 'private_airplane', IRA: 'instrument_airplane', CAS: 'commercial_asel' })[itemKey.slice(0, 3)] ?? null
}

/** Index the resolution ledger by item id. */
export function indexResolutions(resolutions) {
  const verified = new Map()
  for (const r of resolutions?.rows ?? []) {
    // An item can have several rows (one per source batch); keep every checked ref and note.
    const prev = verified.get(r.item)
    verified.set(r.item, {
      refs: new Set([...(prev?.refs ?? []), ...r.add]),
      checkedAgainst: [prev?.checkedAgainst, r.verifiedAgainst].filter(Boolean).join(' | '),
    })
  }
  const conflicts = new Map()
  for (const c of resolutions?.textConflicts ?? []) conflicts.set(c.item, [...(conflicts.get(c.item) ?? []), c])
  const unresolved = new Map()
  for (const u of resolutions?.unresolved ?? []) {
    for (const t of String(u.target).split(/[,\s]+/).filter(Boolean)) unresolved.set(t, [...(unresolved.get(t) ?? []), u])
  }
  return { verified, conflicts, unresolved }
}

/** Per-source verification state. "text_checked" means read against the official text in ACS-004. */
export function sourceChecks(item, ledger) {
  const body = item.body ?? {}
  const checked = ledger.verified.get(item.item_key)?.refs ?? new Set()
  return (body.sources ?? []).map((s) => ({
    ref: s.ref,
    kind: sourceKind(s.ref),
    state: checked.has(s.ref) ? 'text_checked' : 'index_only',
  }))
}

const SCORE = { conflict: 50, unresolvedSource: 40, changedAfterApproval: 35, revision: 25, indexOnly: 5, scenarioOrRisk: 10, hardItem: 10 }

export function reviewPriority(item, ledger, { previousApproved = false } = {}) {
  if (['approved', 'retired'].includes(item.status)) return { score: 0, reasons: [] }
  const reasons = []
  let score = 0
  const add = (points, why) => { score += points; reasons.push(why) }
  if (ledger.conflicts.has(item.item_key)) add(SCORE.conflict, 'Known text conflict with a source')
  if (ledger.unresolved.has(item.item_key)) add(SCORE.unresolvedSource, 'Has an unresolved source gap')
  if (previousApproved) add(SCORE.changedAfterApproval, 'Changed since an approved version')
  if (item.body?.revises) add(SCORE.revision, 'Revises a production question')
  const checks = sourceChecks(item, ledger)
  if (checks.length && checks.every((c) => c.state === 'index_only')) add(SCORE.indexOnly, 'No source checked against its text yet')
  if (['scenarios', 'oral_flows', 'element_guides'].includes(item.collection) || (item.body?.acs ?? []).some((c) => /\.R\d/.test(c))) add(SCORE.scenarioOrRisk, 'Judgment or risk-management content')
  if (item.body?.difficulty === 3) add(SCORE.hardItem, 'Difficulty 3 (judgment or integration)')
  return { score, reasons }
}

const FIELD_ORDER = (a, b) => a.localeCompare(b)
export function changedFields(prev, next) {
  const keys = [...new Set([...Object.keys(prev ?? {}), ...Object.keys(next ?? {})])].sort(FIELD_ORDER)
  return keys.filter((k) => JSON.stringify(prev?.[k]) !== JSON.stringify(next?.[k]))
}

/** Rows from checkride_content_items -> desk rows with checks, priority and revision history. */
export function buildReviewRows(rows, resolutions) {
  const ledger = indexResolutions(resolutions)
  const byKey = new Map()
  for (const r of rows) byKey.set(r.item_key, [...(byKey.get(r.item_key) ?? []), r])
  for (const list of byKey.values()) list.sort((a, b) => a.version - b.version)
  return rows.map((row) => {
    const history = byKey.get(row.item_key)
    const at = history.findIndex((h) => h.id === row.id)
    const previous = at > 0 ? history[at - 1] : null
    const previousApproved = history.slice(0, Math.max(at, 0)).some((h) => h.status === 'approved')
    return {
      ...row,
      program: programOf(row.item_key),
      checks: sourceChecks(row, ledger),
      conflicts: ledger.conflicts.get(row.item_key) ?? [],
      unresolved: ledger.unresolved.get(row.item_key) ?? [],
      checkedAgainst: ledger.verified.get(row.item_key)?.checkedAgainst ?? null,
      revision: { version: row.version, versions: history.length, changed: previous ? changedFields(previous.body, row.body) : [], previousStatus: previous?.status ?? null },
      priority: reviewPriority(row, ledger, { previousApproved }),
    }
  })
}

export const DEFAULT_FILTERS = { status: 'open', collection: 'all', program: 'all', area: 'all', flag: 'all', q: '' }

export function filterRows(rows, f = DEFAULT_FILTERS) {
  const q = f.q.trim().toLowerCase()
  return rows.filter((r) => {
    if (f.status === 'open' ? !['draft', 'in_review', 'changes_requested'].includes(r.status) : f.status !== 'all' && r.status !== f.status) return false
    if (f.collection !== 'all' && r.collection !== f.collection) return false
    if (f.program !== 'all' && r.program !== f.program) return false
    if (f.area !== 'all' && !(r.body?.acs ?? []).some((c) => c.split('.')[1] === f.area)) return false
    if (f.flag === 'conflict' && !r.conflicts.length) return false
    if (f.flag === 'unresolved' && !r.unresolved.length) return false
    if (f.flag === 'unchecked_sources' && !r.checks.some((c) => c.state === 'index_only')) return false
    if (f.flag === 'revised' && !r.revision.changed.length) return false
    if (q && !`${r.item_key} ${r.body?.title ?? ''} ${r.body?.question ?? ''} ${(r.body?.acs ?? []).join(' ')}`.toLowerCase().includes(q)) return false
    return true
  })
}

/** Highest priority first; ties by key so the order is stable. */
export function sortByPriority(rows) {
  return [...rows].sort((a, b) => b.priority.score - a.priority.score || a.item_key.localeCompare(b.item_key))
}

/** What an instructor must confirm before the Approve button enables. */
export const APPROVAL_CHECKLIST = [
  { id: 'read', label: 'I read this item in full.' },
  { id: 'sources', label: 'I checked the cited sources against the content, not only their titles.' },
  { id: 'conflicts', label: 'I resolved or accepted every flagged conflict shown above.' },
]
