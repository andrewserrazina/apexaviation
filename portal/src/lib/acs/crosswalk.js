// Cross-program element crosswalk (APEX-ACS-003).
//
// Private, Instrument and Commercial ACS documents repeat a lot of wording.
// Identical wording is a lead for reusing or adapting Apex content, not proof
// that two standards expect the same depth. Matches here are therefore only
// ever suggestions for an instructor; nothing is mapped automatically.

import { leafElements } from './model.js'

const CLASS_MARKER = /\s*\((?:ASEL|ASES|AMEL|AMES)(?:\s*,\s*(?:ASEL|ASES|AMEL|AMES))*\)\s*$/

/** Lower-case, drop a leading "a. " enumerator, class markers, punctuation and extra space. */
export function normalizeElementText(text) {
  return String(text ?? '')
    .replace(/^\s*[a-z]\.\s+/i, '')
    .replace(CLASS_MARKER, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const taskKey = (el) => normalizeElementText(el.taskTitle)

/**
 * Elements of `from` that have a same-type, same-task-title, identical-text
 * counterpart in `to`. Archived elements never match.
 * @returns {Map<string, string[]>} from-code -> to-codes
 */
export function buildCrosswalk(from, to) {
  const index = new Map()
  for (const el of leafElements(to)) {
    if (/\[archived\]/i.test(el.officialText)) continue
    const key = `${el.type}|${taskKey(el)}|${normalizeElementText(el.officialText)}`
    index.set(key, [...(index.get(key) ?? []), el.code])
  }
  const out = new Map()
  for (const el of leafElements(from)) {
    if (/\[archived\]/i.test(el.officialText)) continue
    const hit = index.get(`${el.type}|${taskKey(el)}|${normalizeElementText(el.officialText)}`)
    if (hit) out.set(el.code, hit)
  }
  return out
}
