#!/usr/bin/env node
// APEX-ACS-003 source audit. validate.mjs proves every cited source exists in
// the source index. This asks the reverse question: does the item's own text
// lean on a rule that its sources do not cite, or on a rule the index cannot
// verify at all? Findings are prompts for a technical reviewer, not errors.
// Usage: node scripts/acs/source_audit.mjs [program ...] [--json]
import { readFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CERTIFICATES, loadCertificate } from '../checkride/validate.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const INDEX = JSON.parse(readFileSync(join(ROOT, 'content/checkride-prep/sources/index.json'), 'utf8'))
const INDEXED_PARTS = new Set([...new Set(Object.keys(INDEX.cfr).map((k) => k.replace(/^\d+ CFR /, '').split('.')[0]))])

const SUPPLEMENT_PARTS = new Set((INDEX.supplements ?? []).map((s) => s.part.replace('14 CFR part ', '')))
const SECTION = /\b(61|68|71|91|830)\.(\d{1,3}[a-z]?)\b(?!\s*(?:percent|degrees|knots|nm|miles))/g
const AIM = /\bAIM (\d{1,2}-\d{1,2}-\d{1,2})\b/g
const PART = /\b[Pp]arts? (\d{1,3})\b/g

export function textOf(item) {
  const { sources, id, acs, ...rest } = item
  const parts = []
  const walk = (v) => {
    if (typeof v === 'string') parts.push(v)
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  walk(rest)
  return parts.join('\n')
}

export function auditItem(item) {
  const text = textOf(item)
  const cited = (item.sources ?? []).map((s) => s.ref)
  const findings = []
  for (const m of text.matchAll(SECTION)) {
    const sec = `${m[1]}.${m[2].replace(/[a-z]$/, '')}`
    if (!cited.some((c) => c.includes(`CFR ${sec}`))) findings.push({ kind: 'rule_not_cited', detail: `text mentions ${m[1]}.${m[2]}` })
  }
  for (const m of text.matchAll(AIM)) if (!cited.includes(`AIM ${m[1]}`)) findings.push({ kind: 'aim_not_cited', detail: `text mentions AIM ${m[1]}` })
  for (const m of text.matchAll(PART)) {
    // one- and two-digit parts that are not supplements (part 1, part 91) are common prose, not reliance
    if (m[1].length < 2 && !SUPPLEMENT_PARTS.has(m[1])) continue
    if (!INDEXED_PARTS.has(m[1])) findings.push({ kind: 'unindexed_part', detail: `text relies on part ${m[1]}, which the source index does not contain` })
    // APEX-ACS-004: an indexed part must also be cited, not merely mentioned.
    else if (SUPPLEMENT_PARTS.has(m[1]) && !cited.some((c) => new RegExp(`CFR ${m[1]}\\.`).test(c))) findings.push({ kind: 'part_not_cited', detail: `text relies on part ${m[1]}, but no source cites a section of it` })
  }
  const seen = new Set()
  return findings.filter((f) => (seen.has(f.detail) ? false : seen.add(f.detail)))
}

export function auditProgram(key) {
  return loadCertificate(key).flatMap(({ collection, item }) => auditItem(item).map((f) => ({ program: key, id: item.id, collection, ...f })))
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const keys = process.argv.slice(2).filter((a) => a in CERTIFICATES)
  const rows = (keys.length ? keys : Object.keys(CERTIFICATES)).flatMap(auditProgram)
  if (process.argv.includes('--json')) console.log(JSON.stringify(rows, null, 2))
  else {
    const kinds = rows.reduce((c, r) => ({ ...c, [r.kind]: (c[r.kind] || 0) + 1 }), {})
    console.log(`source audit findings: ${rows.length}`, JSON.stringify(kinds))
    for (const r of rows) console.log(`${r.id}\t${r.kind}\t${r.detail}`)
    // APEX-ACS-004: citing a source is not the same as the text agreeing with it.
    const res = JSON.parse(readFileSync(join(ROOT, 'content/acs-sources/resolutions.json'), 'utf8'))
    console.log(`resolution ledger: ${res.rows.length} rows applied, ${res.textConflicts.length} text conflicts awaiting an instructor, ${res.unresolved.length} unresolved`)
    for (const c of res.textConflicts) console.log(`${c.item}\ttext_conflict\t${c.field}: ${c.issue.slice(0, 110)}`)
    for (const u of res.unresolved) console.log(`${u.target}\tunresolved\t${u.kind}`)
  }
}
