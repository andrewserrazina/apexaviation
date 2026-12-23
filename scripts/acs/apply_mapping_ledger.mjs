#!/usr/bin/env node
// APEX-ACS-003: apply (or check) the 'reuse' rows of a mapping ledger.
// Adds each listed ACS code to the item's own acs array by editing only that
// array in the source text, so the diff shows nothing else. Idempotent. Never
// touches 'ambiguous' rows, which stay out of coverage until a reviewer accepts them.
// Usage: node scripts/acs/apply_mapping_ledger.mjs <program> [--check]
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadCertificate } from '../checkride/validate.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const key = process.argv[2]
const check = process.argv.includes('--check')
const ledger = JSON.parse(readFileSync(join(ROOT, `content/acs-mappings/${key}.json`), 'utf8'))
const byId = new Map(loadCertificate(key).map((e) => [e.item.id, e]))
const texts = new Map()
let missing = 0
let changed = 0

function addCodes(text, id, codes) {
  const at = text.indexOf(`"id": "${id}"`)
  if (at < 0) throw new Error(`id ${id} not found in text`)
  const re = /"acs": \[([\s\S]*?)\]/g
  re.lastIndex = at
  const m = re.exec(text)
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const body = m[1]
  const indent = body.match(/\n([ \t]*)"/)?.[1] ?? '   '
  const closing = body.match(/\n([ \t]*)$/)?.[1] ?? '  '
  const kept = body.replace(/\s+$/, '')
  const added = codes.map((c) => `${eol}${indent}"${c}"`).join(',')
  return text.slice(0, m.index) + `"acs": [${kept},${added}${eol}${closing}]` + text.slice(m.index + m[0].length)
}

for (const row of ledger.reuse) {
  const hit = byId.get(row.item)
  if (!hit) { console.error(`ledger item not found: ${row.item}`); missing++; continue }
  const absent = row.add.filter((c) => !hit.item.acs.includes(c))
  if (!absent.length) continue
  changed += absent.length
  if (check) { console.error(`${row.item} lacks ${absent.join(', ')}`); continue }
  const text = texts.get(hit.file) ?? readFileSync(hit.file, 'utf8')
  texts.set(hit.file, addCodes(text, row.item, absent))
}
for (const [file, text] of texts) { JSON.parse(text); writeFileSync(file, text) }
console.log(`${check ? 'unapplied' : 'applied'} mapping codes: ${changed}; missing items: ${missing}`)
process.exit(missing || (check && changed) ? 1 : 0)
