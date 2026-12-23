#!/usr/bin/env node
// APEX-ACS-004 additive source-index extension.
//
// content/checkride-prep/sources/index.json was generated for the parts the
// ACS references most (1, 61, 68, 71, 91, 830). The ACS-003 source audit found
// content that relies on other parts (39, 43, 47, 67, 93, 119, 121, 135, 136,
// 141, 142). This script adds the section list of those parts from the official
// eCFR at the SAME issue date the index already records, and records where each
// addition came from under `supplements`. It never edits existing entries.
//
// Usage: node scripts/acs/extend_source_index.mjs [--check]
//   (no flag)  fetch eCFR and write index.json
//   --check    verify index.json already contains every section eCFR lists (network)
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const INDEX_PATH = join(ROOT, 'content/checkride-prep/sources/index.json')
export const PARTS = [39, 43, 47, 67, 93, 119, 121, 135, 136, 141, 142]

export function parseSections(xml, part) {
  const out = {}
  const re = /<DIV8 N="([\d.]+[a-z]?)" TYPE="SECTION"[^>]*>\s*<HEAD>([^<]*)<\/HEAD>/g
  for (const m of xml.matchAll(re)) {
    const title = m[2].replace(/&#x[0-9A-Fa-f]+;/g, ' ').replace(/^\s*[\d.]+[a-z]?\s+/, '').replace(/\.\s*$/, '').trim()
    if (!title || /^\[?reserved\]?$/i.test(title)) continue
    if (m[1].split('.')[0] === String(part)) out[`14 CFR ${m[1]}`] = title
  }
  return out
}

async function fetchPart(date, part) {
  const url = `https://www.ecfr.gov/api/versioner/v1/full/${date}/title-14.xml?part=${part}`
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url)
    if (res.ok) return { url, sections: parseSections(await res.text(), part) }
    if (attempt === 4 || res.status < 500) throw new Error(`${url}: HTTP ${res.status}`)
    await new Promise((r) => setTimeout(r, 2000 * attempt))
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const index = JSON.parse(readFileSync(INDEX_PATH, 'utf8'))
  const date = index.editions.ecfr_title_14_issue_date
  const check = process.argv.includes('--check')
  let added = 0
  let missing = 0
  const supplements = index.supplements ?? []
  for (const part of PARTS) {
    const { url, sections } = await fetchPart(date, part)
    const keys = Object.keys(sections)
    if (!keys.length) throw new Error(`part ${part}: no sections parsed`)
    const absent = keys.filter((k) => !(k in index.cfr))
    if (check) { missing += absent.length; continue }
    for (const k of absent) index.cfr[k] = sections[k]
    added += absent.length
    if (absent.length && !supplements.some((s) => s.part === part)) {
      supplements.push({ part: `14 CFR part ${part}`, source: url, issueDate: date, retrieved: new Date().toISOString().slice(0, 10), sections: keys.length })
    }
  }
  if (check) {
    console.log(missing ? `index is missing ${missing} sections` : 'index contains every section eCFR lists for the supplement parts')
    process.exit(missing ? 1 : 0)
  }
  index.supplements = supplements
  writeFileSync(INDEX_PATH, JSON.stringify(index, null, 1) + '\n')
  console.log(`added ${added} sections; index now has ${Object.keys(index.cfr).length}`)
}
