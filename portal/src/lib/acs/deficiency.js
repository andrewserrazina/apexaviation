// Knowledge test report deficiency codes -> ACS elements.
//
// Resolution never guesses. Each code comes back with an explicit status;
// only `resolved` and `resolved_parent` identify an element, and any
// normalisation of the typed code is reported.
//
// This workflow helps a student study. It does not satisfy, and must not be
// presented as satisfying, any instructor review or endorsement.

import { isLegacyLearningStatementCode, normalizeAcsInput, splitCodeList } from './identifiers.js'
import { publicationForPrefix } from './publications.js'

export const RESOLUTION_MESSAGES = {
  resolved: 'Matched an ACS element in this publication.',
  resolved_parent: 'Matched an element that has sub-elements. Review each sub-element.',
  task_level: 'This identifies a whole Task, not one element. Choose the element from your report.',
  other_publication: 'This code belongs to a different ACS. Switch programs to review it; Apex did not change it for you.',
  not_in_publication: 'Well formed, but not found in this ACS revision. It may come from a different revision of the ACS; check the revision printed on your report.',
  legacy_format: 'This looks like a learning statement code from an older knowledge test report. Apex cannot map those to ACS elements automatically; ask your instructor.',
  outside_program_scope: 'This element is in the ACS, but in a Task for a different aircraft class than this program covers.',
  unknown_publication: 'The prefix does not match any ACS publication Apex supports.',
  invalid: 'Not a recognisable ACS code. Codes look like PA.I.B.K3a.',
}

export function resolveDeficiencyCode(raw, model) {
  const base = { input: String(raw ?? '').trim(), normalized: null, changes: [], element: null, candidates: [] }
  const out = (status, extra = {}) => ({ ...base, ...extra, status, message: RESOLUTION_MESSAGES[status] })

  if (isLegacyLearningStatementCode(raw)) return out('legacy_format')
  const { parsed, changes } = normalizeAcsInput(raw)
  if (!parsed) return out('invalid')
  const normalized = parsed.code
  const meta = { normalized, changes }

  const prefix = model.publication.codePrefix
  if (parsed.prefix !== prefix) {
    const other = publicationForPrefix(parsed.prefix)
    return other ? out('other_publication', { ...meta, otherPublication: other.id }) : out('unknown_publication', meta)
  }
  const excluded = model.excludedTasks.find((t) => t.code === parsed.taskCode)
  if (excluded) return out('outside_program_scope', { ...meta, excludedTask: excluded })
  if (parsed.level === 'task') {
    const task = model.tasks.get(normalized)
    if (!task) return out('not_in_publication', meta)
    const candidates = [...model.elements.values()].filter((e) => e.taskCode === normalized && !e.hasSubElements).map((e) => e.code)
    return out('task_level', { ...meta, task, candidates })
  }
  const element = model.elements.get(normalized)
  if (!element) return out('not_in_publication', meta)
  if (element.hasSubElements) return out('resolved_parent', { ...meta, element, candidates: element.childCodes })
  return out('resolved', { ...meta, element })
}

/** Resolve a pasted list. Duplicate inputs that resolve to the same code are collapsed. */
export function resolveDeficiencyList(text, model) {
  const seen = new Set()
  const results = []
  for (const raw of splitCodeList(text)) {
    const r = resolveDeficiencyCode(raw, model)
    const key = r.normalized ?? r.input
    if (seen.has(key)) continue
    seen.add(key)
    results.push(r)
  }
  return results
}

export const REMEDIATION_STATUSES = [
  { key: 'open', label: 'Not started' },
  { key: 'studying', label: 'Studying' },
  { key: 'self_reported_complete', label: 'I have reviewed this (self-reported)' },
]
