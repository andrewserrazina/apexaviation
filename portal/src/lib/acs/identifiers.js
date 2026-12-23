// ACS identifier parsing. Official codes are preserved exactly as the FAA
// prints them (PA.I.B.K3a); any normalisation of user input is reported back
// to the caller so it is never applied silently.
//
// The ACS scheme is: PREFIX.AREA.TASK[.TYPE NUMBER [sub]]
//   PREFIX  two capital letters naming the publication (PA, IR, CA)
//   AREA    Roman numeral Area of Operation
//   TASK    capital letter
//   TYPE    K (knowledge), R (risk management), S (skill)
//   NUMBER  element number
//   sub     lower-case sub-element letter
//
// PTS publications have no element codes; a future PTS-based program must
// supply its own scheme (see docs/acs-002/EXTENDING_PROGRAMS.md).

const ACS_PATTERN = /^([A-Z]{2})\.([IVXL]+)\.([A-Z])(?:\.([KRS])(\d{1,2})([a-z])?)?$/

/** Strict parse of an official code. Returns null when the code is not exactly well formed. */
export function parseAcsCode(code) {
  if (typeof code !== 'string') return null
  const m = code.match(ACS_PATTERN)
  if (!m) return null
  const [, prefix, area, task, type, number, sub] = m
  return {
    code,
    prefix,
    area,
    task,
    type: type || null,
    number: number ? Number(number) : null,
    sub: sub || null,
    level: !type ? 'task' : sub ? 'sub_element' : 'element',
    taskCode: `${prefix}.${area}.${task}`,
    parentCode: sub ? `${prefix}.${area}.${task}.${type}${Number(number)}` : null,
  }
}

/**
 * Lenient parse of something a person typed or copied from a knowledge
 * test report. Returns the parsed code plus a list of the changes made, so
 * the UI can say "interpreted as PA.I.B.K3a".
 */
export function normalizeAcsInput(raw) {
  const input = String(raw ?? '')
  const changes = []
  let s = input.trim()
  if (s !== input) changes.push('trimmed whitespace')
  const compact = s.replace(/\s+/g, '')
  if (compact !== s) changes.push('removed internal spaces')
  s = compact
  const dashed = s.replace(/[-–—_]/g, '.')
  if (dashed !== s) changes.push('read dashes as dots')
  s = dashed.replace(/\.{2,}/g, '.').replace(/\.$/, '')

  const loose = s.match(/^([A-Za-z]{2})\.([IVXLivxl]+)\.([A-Za-z])(?:\.([KRSkrs])(\d{1,2})([A-Za-z])?)?$/)
  if (!loose) return { input, parsed: null, changes }
  const [, prefix, area, task, type, number, sub] = loose
  const rebuilt =
    `${prefix.toUpperCase()}.${area.toUpperCase()}.${task.toUpperCase()}` +
    (type ? `.${type.toUpperCase()}${Number(number)}${sub ? sub.toLowerCase() : ''}` : '')
  if (rebuilt !== s) changes.push('corrected letter case')
  return { input, parsed: parseAcsCode(rebuilt), changes }
}

/** Codes printed on older (pre-ACS) knowledge test reports, e.g. PLT058. */
export function isLegacyLearningStatementCode(raw) {
  return /^\s*PLT\s*-?\d{2,3}\s*$/i.test(String(raw ?? ''))
}

/** Split free text (comma, semicolon, space or newline separated) into candidate codes. */
export function splitCodeList(text) {
  return String(text ?? '')
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

const ROMAN = { I: 1, V: 5, X: 10, L: 50 }
export function romanToNumber(roman) {
  let total = 0
  for (let i = 0; i < roman.length; i++) {
    const v = ROMAN[roman[i]]
    const next = ROMAN[roman[i + 1]]
    total += next > v ? -v : v
  }
  return total
}

const TYPE_ORDER = { K: 0, R: 1, S: 2 }
/** Sort comparator in ACS document order. */
export function compareAcsCodes(a, b) {
  const x = parseAcsCode(a)
  const y = parseAcsCode(b)
  if (!x || !y) return String(a).localeCompare(String(b))
  return (
    x.prefix.localeCompare(y.prefix) ||
    romanToNumber(x.area) - romanToNumber(y.area) ||
    x.task.localeCompare(y.task) ||
    (x.type === null ? -1 : y.type === null ? 1 : TYPE_ORDER[x.type] - TYPE_ORDER[y.type]) ||
    (x.number ?? 0) - (y.number ?? 0) ||
    (x.sub ?? '').localeCompare(y.sub ?? '')
  )
}

/** Stable internal identifier: publication plus official code. */
export function stableElementId(publicationId, code) {
  return `${publicationId}:${code}`
}
