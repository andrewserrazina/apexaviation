#!/usr/bin/env node
// APEX-ACS-004: apply (or check) content/acs-sources/resolutions.json.
// Appends the listed sources to each item's own `sources` array by editing only
// that array in the file text, in the array's existing style (inline or one per
// line), so the diff shows nothing else. Idempotent. Text conflicts and
// unresolved rows are never applied; they stay in the ledger for an instructor.
// Usage: node scripts/acs/apply_source_resolutions.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CERTIFICATES, loadCertificate } from '../checkride/validate.mjs'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const check = process.argv.includes('--check')
const ledger = JSON.parse(readFileSync(join(ROOT, 'content/acs-sources/resolutions.json'), 'utf8'))
const byId = new Map()
for (const key of Object.keys(CERTIFICATES)) for (const e of loadCertificate(key)) byId.set(e.item.id, e)
const NOTE = 'APEX-ACS-004 source resolution'

export function appendSources(text, id, refs) {
  const at = text.indexOf(`"id": "${id}"`)
  if (at < 0) throw new Error(`id ${id} not found`)
  const re = /"sources": \[([\s\S]*?)\]/g
  re.lastIndex = at
  const m = re.exec(text)
  const eol = text.includes('\r\n') ? '\r\n' : '\n'
  const body = m[1]
  const entry = (r) => ({ ref: r, note: NOTE })
  let next
  if (!body.includes('\n')) {
    next = `${body.replace(/\s+$/, '')}${refs.map((r) => `, { "ref": ${JSON.stringify(r)}, "note": ${JSON.stringify(NOTE)} }`).join('')} `
  } else {
    const indent = body.match(/\n([ \t]*)\{/)?.[1] ?? '   '
    const closing = body.match(/\n([ \t]*)$/)?.[1] ?? '  '
    const unit = indent.slice(closing.length) || ' '
    const one = (r) => JSON.stringify(entry(r), null, unit).split('\n').map((l) => indent + l).join(eol)
    next = `${body.replace(/\s+$/, '')},${eol}${refs.map(one).join(`,${eol}`)}${eol}${closing}`
  }
  return text.slice(0, m.index) + `"sources": [${next}]` + text.slice(m.index + m[0].length)
}

const texts = new Map()
let missing = 0
let added = 0
for (const row of ledger.rows) {
  const hit = byId.get(row.item)
  if (!hit) { console.error(`ledger item not found: ${row.item}`); missing++; continue }
  const absent = row.add.filter((r) => !hit.item.sources.some((s) => s.ref === r))
  if (!absent.length) continue
  added += absent.length
  if (check) { console.error(`${row.item} lacks ${absent.join(', ')}`); continue }
  texts.set(hit.file, appendSources(texts.get(hit.file) ?? readFileSync(hit.file, 'utf8'), row.item, absent))
}
for (const [file, text] of texts) { JSON.parse(text); writeFileSync(file, text) }
console.log(`${check ? 'unapplied' : 'applied'} source additions: ${added}; missing items: ${missing}`)
process.exit(missing || (check && added) ? 1 : 0)
