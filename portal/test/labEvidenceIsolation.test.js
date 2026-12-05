// P4 guard: Systems Lab participation must never change ACS readiness (owner priority 7, 2026-11-30).
//
// Readiness reads only task_evidence, which only service-role functions write, from server-scored
// practice, Ground School quizzes and review outcomes. Lab knowledge checks are browser-scored
// self-checks. These tests fail if any SQL, edge function or the portal's readiness code starts reading
// lab data.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(__dirname, '../..')
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n')

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue
    const p = path.join(dir, name)
    if (statSync(p).isDirectory()) walk(p, exts, out)
    else if (exts.some((e) => name.endsWith(e))) out.push(p)
  }
  return out
}

const LAB_MARKERS = /systems_lab_attempts|lab-pitot-static|lab-o360|systems-lab/i
const sqlFiles = [
  ...readdirSync(path.join(REPO, 'portal')).filter((f) => f.endsWith('.sql')).map((f) => path.join(REPO, 'portal', f)),
  ...walk(path.join(REPO, 'supabase'), ['.sql']),
]
const functionFiles = walk(path.join(REPO, 'portal/supabase/functions'), ['.ts', '.sql'])

const LAB_MIGRATIONS = ['supabase-portal-schema-v168-systems-lab-attempts.sql', 'supabase-portal-schema-v169-systems-lab-progress.sql']

describe('lab data never reaches readiness', () => {
  it('only the v168 and v169 migrations mention Systems Lab tables in SQL', () => {
    const hits = sqlFiles.filter((f) => LAB_MARKERS.test(read(f))).map((f) => path.basename(f)).sort()
    expect(hits).toEqual(LAB_MIGRATIONS)
  })

  it('no SQL that writes evidence or computes readiness references lab data', () => {
    // v168/v169 are checked by their own test below (their comments explain they never write task_evidence).
    const evidenceSql = sqlFiles.filter((f) => !LAB_MIGRATIONS.includes(path.basename(f)) && /task_evidence|compute_readiness_snapshot/.test(read(f)))
    expect(evidenceSql.length).toBeGreaterThan(5)
    for (const f of evidenceSql) expect(read(f), path.basename(f)).not.toMatch(LAB_MARKERS)
  })

  it('no edge function references lab data (incl. mobile-readiness)', () => {
    expect(functionFiles.length).toBeGreaterThan(10)
    for (const f of functionFiles) expect(read(f), path.relative(REPO, f)).not.toMatch(LAB_MARKERS)
  })

  it.each(LAB_MIGRATIONS)('%s adds no trigger, no function, no evidence write and no member update/delete', (file) => {
    const m = read(path.join(REPO, 'portal', file))
    expect(m).not.toMatch(/create (or replace )?trigger|create (or replace )?function/i)
    expect(m).not.toMatch(/insert into public\.task_evidence|record_task_evidence/i)
    expect(m).not.toMatch(/for (update|delete|all)\b/i)
    expect(m).toMatch(/NOT ACS evidence/)
  })

  it("the portal's fallback readiness formula ignores lessons and labs", () => {
    const js = read(path.join(REPO, 'site/portal-stable.js'))
    const start = js.indexOf('function computeReadiness(')
    const body = js.slice(start, js.indexOf('\n  }\n', start))
    expect(body).toContain('DPE_DATA')
    expect(body).not.toMatch(/lessonComplete|lab-|systems/i)
  })
})
