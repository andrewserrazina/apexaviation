// Content coverage and mapping-quality reports. Shared by the admin
// coverage dashboard and scripts/acs/coverage_report.mjs.
//
// "Covered" means at least one item cites the element. It is a mapping
// count, not a technical approval of depth or accuracy.

import { PRACTICE_COLLECTIONS } from './contentIndex.js'
import { compareAcsCodes } from './identifiers.js'
import { leafElements } from './model.js'

export const CONTENT_STATUSES = ['draft', 'in_review', 'changes_requested', 'approved', 'retired']

const ASEL_CLASS_LIST = /\(((?:ASEL|ASES|AMEL|AMES)(?:,\s*(?:ASEL|ASES|AMEL|AMES))*)\)\s*$/

/**
 * Elements the FAA text itself takes out of an airplane single-engine land
 * oral program. Derived from the official wording only: an element whose text
 * is "[Archived]", or whose text ends with an aircraft-class list that does not
 * include ASEL. Anything else needs a human decision (see ledger `blocked`).
 * @returns {'archived'|'not_asel'|null}
 */
export function elementApplicability(element) {
  const text = String(element?.officialText ?? '')
  if (/\[Archived\]/i.test(text)) return 'archived'
  const classes = text.match(ASEL_CLASS_LIST)
  if (classes && !classes[1].split(',').map((c) => c.trim()).includes('ASEL')) return 'not_asel'
  return null
}

const words = (s) => new Set(String(s ?? '').toLowerCase().match(/[a-z0-9]{3,}/g) || [])
export function similarity(a, b) {
  const x = words(a)
  const y = words(b)
  const inter = [...x].filter((w) => y.has(w)).length
  return inter / (x.size + y.size - inter || 1)
}

function emptyStatusCounts() {
  return Object.fromEntries(CONTENT_STATUSES.map((s) => [s, 0]))
}

/**
 * @param model   canonical ACS model
 * @param index   buildContentIndex(items, model)
 * @param options { registry, duplicateThreshold }
 */
export function coverageReport(model, index, options = {}) {
  const { registry = null, duplicateThreshold = 0.6, blocked = {} } = options
  const items = [...index.byKey.values()]
  const leaves = leafElements(model)

  const practiceFor = (code) => (index.byCode.get(code) ?? []).filter((l) => PRACTICE_COLLECTIONS.includes(l.item.collection))
  const elementRows = leaves.map((el) => {
    const links = practiceFor(el.code)
    const collections = new Set(links.map((l) => l.item.collection))
    const guides = (index.byCode.get(el.code) ?? []).filter((l) => l.item.collection === 'element_guides').length
    const resources = registry ? registry.resources.filter((r) => r.acs.includes(el.code) || r.acs.includes(el.taskCode)).length : 0
    return { code: el.code, type: el.type, area: el.area, taskCode: el.taskCode, practice: links.length, collections: [...collections], guides, resources }
  })

  const byType = {}
  for (const t of ['K', 'R', 'S']) {
    const rows = elementRows.filter((r) => r.type === t)
    byType[t] = { elements: rows.length, withPractice: rows.filter((r) => r.practice).length, withGuide: rows.filter((r) => r.guides).length }
  }

  const byArea = model.areas.map((area) => {
    const rows = elementRows.filter((r) => r.area === area.area)
    return {
      area: area.area,
      title: area.title,
      tasks: area.taskCodes.map((tc) => {
        const tr = rows.filter((r) => r.taskCode === tc)
        const t = { taskCode: tc, title: model.tasks.get(tc).title }
        for (const type of ['K', 'R', 'S']) {
          const of = tr.filter((r) => r.type === type)
          t[type] = { elements: of.length, withPractice: of.filter((r) => r.practice).length }
        }
        return t
      }),
      K: count(rows, 'K'),
      R: count(rows, 'R'),
      S: count(rows, 'S'),
    }
  })

  const statusByCollection = {}
  for (const it of items) {
    const s = it.status ?? 'approved'
    statusByCollection[it.collection] ??= emptyStatusCounts()
    statusByCollection[it.collection][s] = (statusByCollection[it.collection][s] ?? 0) + 1
  }

  const unpracticed = elementRows.filter((r) => r.type !== 'S' && r.practice === 0)
  const excluded = []
  const withoutPractice = []
  for (const r of unpracticed) {
    const kind = elementApplicability(model.elements.get(r.code)) ?? (blocked[r.code] ? 'blocked' : null)
    if (kind) excluded.push({ code: r.code, kind, reason: kind === 'blocked' ? blocked[r.code] : null })
    else withoutPractice.push(r.code)
  }
  const lowDiversity = elementRows
    .filter((r) => r.type !== 'S' && r.practice > 0 && (r.practice < 2 || r.collections.length < 2))
    .map((r) => ({ code: r.code, practice: r.practice, collections: r.collections }))

  const flagged = []
  for (const it of items) {
    const codes = it.body?.acs ?? []
    const els = codes.map((c) => model.elements.get(c)).filter(Boolean)
    if (!codes.length) flagged.push({ key: it.key, reason: 'No ACS mapping.' })
    if (it.collection === 'questions' && els[0]?.type === 'S') {
      flagged.push({ key: it.key, reason: `Oral question has a skill element (${els[0].code}) as its primary mapping; confirm the assessment method.` })
    }
    const areas = new Set(els.map((e) => e.area))
    if (areas.size > 3) flagged.push({ key: it.key, reason: `Maps to ${areas.size} different Areas of Operation; check the mapping is meaningful.` })
    for (const e of els) {
      if (e.hasSubElements) flagged.push({ key: it.key, reason: `Maps to ${e.code}, which has sub-elements; a sub-element may be more precise.` })
    }
  }

  const questions = items.filter((i) => i.collection === 'questions')
  const duplicates = []
  for (let i = 0; i < questions.length; i++) {
    for (let j = i + 1; j < questions.length; j++) {
      const s = similarity(questions[i].body.question, questions[j].body.question)
      if (s >= duplicateThreshold) duplicates.push({ a: questions[i].key, b: questions[j].key, similarity: Math.round(s * 100) / 100 })
    }
  }

  const missingSources = items.filter((i) => !Array.isArray(i.body?.sources) || i.body.sources.length === 0).map((i) => i.key)

  const legacyCrosswalk = questions
    .filter((q) => q.body.revises)
    .map((q) => ({ legacyId: q.body.revises, revisedBy: q.key, proposedCodes: q.body.acs, status: q.status ?? 'approved' }))
    .sort((a, b) => a.legacyId.localeCompare(b.legacyId, 'en', { numeric: true }))

  return {
    publication: model.publication.id,
    programKey: model.program.key,
    totals: {
      items: items.length,
      leafElements: leaves.length,
      practiceItems: items.filter((i) => PRACTICE_COLLECTIONS.includes(i.collection)).length,
    },
    byType,
    byArea,
    statusByCollection,
    withoutPractice: withoutPractice.sort(compareAcsCodes),
    // Unpracticed K/R leaves that are not content gaps: FAA-archived, not ASEL, or blocked on a source.
    excluded: excluded.sort((a, b) => compareAcsCodes(a.code, b.code)),
    lowDiversity,
    flagged,
    duplicates,
    missingSources,
    orphanMappings: index.orphans,
    orphanResources: registry?.orphans ?? [],
    legacyCrosswalk,
  }
}

function count(rows, type) {
  const of = rows.filter((r) => r.type === type)
  return { elements: of.length, withPractice: of.filter((r) => r.practice).length }
}
