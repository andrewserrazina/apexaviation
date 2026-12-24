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
export const PARTS = [5, 39, 43, 47, 67, 93, 110, 119, 121, 135, 136, 141, 142]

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

// APEX-ACS-004: primary sources that are not CFR sections. Each is fetched, must contain the
// listed phrases (so a moved or rewritten page fails loudly), and is recorded with a SHA-256
// of the retrieved text. The index holds provenance only, never the source text.
export const NON_CFR = [
  {
    bucket: 'faa_publications',
    ref: 'FAA Aeromedical Advisory: Hypothermia and Hyperthermia',
    meta: { title: "Aeromedical Advisory: A Pilot's Guide to Hypothermia and Hyperthermia", author: 'Dr. Susan Northrup, FAA Federal Air Surgeon', publisher: 'Federal Aviation Administration', pageLastUpdated: '2026-07-01' },
    url: 'https://www.faa.gov/blog/clearedfortakeoff/aeromedical-advisory-pilots-guide-hypothermia-and-hyperthermia',
    kind: 'html',
    phrases: ['Even mild hypothermia can compromise safety of flight', 'pulse oximeter', 'precautionary landing', 'Carry at least some survival equipment'],
  },
  {
    bucket: 'additional_advisory_circulars',
    ref: 'AC 120-76E',
    meta: { title: 'Authorization for Use of Electronic Flight Bags', date: '2024-06-12', status: 'guidance, not a regulation' },
    url: 'https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC_120-76E_FAA_Web.pdf',
    kind: 'pdf',
    phrases: ['AC No: 120-76E', 'part 91K, 121, 125, or 135', 'A061'],
  },
  {
    bucket: 'additional_advisory_circulars',
    ref: 'AC 120-12A',
    meta: { title: 'Private Carriage Versus Common Carriage of Persons or Property', date: '1986-04-24', status: 'guidance, not a regulation; 1986 scanned (OCR) document, currency not verified', note: 'The URL with a plus sign (AC+120-12A.pdf) returns HTTP 404; the percent-encoded URL below was retrieved.' },
    url: 'https://www.faa.gov/documentLibrary/media/Advisory_Circular/AC%20120-12A.pdf',
    kind: 'pdf',
    phrases: ['There are four elements in defining a common carrier', 'Private carriage for hire is carriage for one or several selected customers', 'holds itself out'],
  },
  {
    bucket: 'faa_legal_interpretations',
    ref: 'FAA Legal Interpretation: Walden (Aerial Banners), 2011-01-20',
    meta: { title: 'FAA Office of the Chief Counsel letter to Gregory S. Walden (Aerial Banners)', date: '2011-01-20', status: 'legal interpretation on banner towing; cited only for the general operational control point' },
    url: 'https://www.faa.gov/media/13926',
    kind: 'pdf',
    phrases: ['exercise of authority over initiating, conducting or terminating a flight', 'fact-specific inquiry', 'complete control over the phases of aircraft operation'],
  },
]

async function fetchNonCfr(src) {
  const res = await fetch(src.url)
  if (!res.ok) throw new Error(`${src.url}: HTTP ${res.status}`)
  let text
  if (src.kind === 'pdf') {
    const { mkdtempSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { execFileSync } = await import('node:child_process')
    const dir = mkdtempSync(join(tmpdir(), 'acs-src-'))
    writeFileSync(join(dir, 'a.pdf'), Buffer.from(await res.arrayBuffer()))
    text = execFileSync('pdftotext', ['-layout', join(dir, 'a.pdf'), '-'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  } else {
    text = (await res.text()).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')
  }
  const flat = text.replace(/\s+/g, ' ').replace(/[\u2018\u2019]/g, "'")
  for (const p of src.phrases) if (!flat.includes(p)) throw new Error(`${src.url}: expected text not found: ${p}`)
  const { createHash } = await import('node:crypto')
  return { sha256: createHash('sha256').update(flat).digest('hex') }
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
  for (const src of NON_CFR) {
    const { sha256 } = await fetchNonCfr(src)
    index[src.bucket] ??= {}
    if (check) { if (!(src.ref in index[src.bucket])) missing++; continue }
    if (!(src.ref in index[src.bucket])) {
      index[src.bucket][src.ref] = { ...src.meta, url: src.url, retrieved: new Date().toISOString().slice(0, 10), textSha256: sha256, textChecks: src.phrases }
      added++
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
