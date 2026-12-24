#!/usr/bin/env node
// Prints the review priority report for content/checkride-prep: structure,
// citation checks, near-duplicates, ACS coverage and queue sizes. Item ids
// only, no answers. It does not approve anything.
//
// Usage: node scripts/checkride/review_report.mjs
import { CERTIFICATES, coverage, validateAll, verifySource, CONTENT_ROOT } from './validate.mjs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { analyzeQueue, FLAGS } from '../../portal/src/lib/checkrideReviewFlags.js'

const index = JSON.parse(readFileSync(join(CONTENT_ROOT, 'sources', 'index.json'), 'utf8'))
const results = validateAll()

for (const key of Object.keys(CERTIFICATES)) {
  const { entries, acs, errors } = results[key]
  const rows = entries.map((e) => ({ collection: e.collection, item_key: e.item.id, status: 'draft', body: e.item }))
  const queue = analyzeQueue(rows)
  const badRefs = entries.flatMap((e) => (e.item.sources ?? []).filter((s) => !verifySource(s.ref, index, key)).map((s) => `${e.item.id}: ${s.ref}`))
  const cov = coverage(entries, acs)
  const kr = cov.filter((c) => c.type !== 'S')
  console.log(`\n## ${key}: ${rows.length} items`)
  console.log(`Structural errors: ${errors.length}. Citations not found in the source index: ${badRefs.length}.`)
  console.log(`Knowledge and risk elements cited: ${kr.filter((c) => c.items.length).length} of ${kr.length}.`)
  console.log(`Queue: tier 1 ${queue.filter((i) => i.tier === 1).length}, tier 2 ${queue.filter((i) => i.tier === 2).length}, tier 3 ${queue.filter((i) => i.tier === 3).length}.`)
  for (const flag of Object.keys(FLAGS)) {
    const hit = queue.filter((i) => i.flags.includes(flag))
    if (hit.length) console.log(`- ${FLAGS[flag].label}: ${hit.length}${FLAGS[flag].weight >= 50 ? ` (${hit.map((i) => i.item_key).slice(0, 40).join(', ')})` : ''}`)
  }
}
