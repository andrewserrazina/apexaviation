// P5: Systems Labs on the Progress page and the weak-area link (docs/PROGRESS_INTEGRATION_PLAN.md).
// Lab results are self-checks: shown to the student, never part of readiness.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const js = readFileSync(path.resolve(__dirname, '../../site/portal-stable.js'), 'utf8').replace(/\r\n/g, '\n')

function fnSource(name) {
  const start = js.indexOf(`function ${name}(`)
  if (start === -1) throw new Error(`missing ${name}`)
  const open = js.indexOf('{', js.indexOf(')', start))
  let d = 0
  for (let i = open; i < js.length; i++) {
    if (js[i] === '{') d++
    else if (js[i] === '}' && --d === 0) return js.slice(start, i + 1)
  }
  throw new Error('unbalanced')
}
const registry = (() => {
  const s = js.indexOf('var SYSTEMS_LABS = [')
  // eslint-disable-next-line no-new-func
  return new Function(`return ${js.slice(js.indexOf('[', s), js.indexOf('];', s) + 1)}`)()
})()
// eslint-disable-next-line no-new-func
const summarize = new Function(`${fnSource('summarizeSystemsLabs')}; return summarizeSystemsLabs;`)()

const at = (iso) => ({ completed_at: iso })
const attempts = [
  { lab_id: 'pitot-static', score: 4, total: 6, passed: false, ...at('2026-12-01T10:00:00Z') },
  { lab_id: 'pitot-static', score: 6, total: 6, passed: true, ...at('2026-11-30T10:00:00Z') },
]

describe('Systems Labs registry', () => {
  it('lists the two labs with their real pages; the candidate engine lab is unlisted', () => {
    expect(registry.map((l) => [l.id, l.href, l.listed])).toEqual([
      ['pitot-static', '/systems-lab/pitot-static', true],
      ['o360-four-stroke', '/systems-lab/o360-engine', false],
    ])
    expect(registry.every((l) => l.category === 'aircraft-systems')).toBe(true)
  })
})

describe('summarizeSystemsLabs()', () => {
  it('always shows listed labs; an unlisted lab appears only once the member has used it', () => {
    expect(summarize(registry, [], {}).map((r) => r.id)).toEqual(['pitot-static'])
    expect(summarize(registry, [], { 'lab-o360-four-stroke': 1700000000000 }).map((r) => r.id)).toEqual(['pitot-static', 'o360-four-stroke'])
    expect(summarize(registry, [{ lab_id: 'o360-four-stroke', score: 7, total: 7, passed: true, ...at('2026-12-01T00:00:00Z') }], {}).map((r) => r.id))
      .toEqual(['pitot-static', 'o360-four-stroke'])
  })

  it('reports the newest attempt, the attempt count and whether it was ever passed', () => {
    const [pitot] = summarize(registry, attempts, { 'lab-pitot-static': 123 })
    expect(pitot).toMatchObject({
      attempts: 2, everPassed: true, viewedAt: 123,
      latest: { score: 4, total: 6, passed: false, at: Date.parse('2026-12-01T10:00:00Z') },
    })
  })

  it('a lab never opened has no result', () => {
    expect(summarize(registry, [], {})[0]).toMatchObject({ attempts: 0, latest: null, viewedAt: null, everPassed: false })
  })
})

describe('loading and display', () => {
  it('reads only this member\'s rows from systems_lab_attempts, and a failure never throws', async () => {
    const src = fnSource('loadSystemsLabAttempts')
    expect(src).toContain(".from('systems_lab_attempts')")
    expect(src).toContain(".eq('profile_id', member.id)")
    expect(src).not.toMatch(/\.rpc\(|insert|upsert|update|delete/)
    const calls = []
    const chain = { select: () => chain, eq: (...a) => { calls.push(a); return chain }, order: () => chain, limit: () => Promise.resolve({ error: { message: 'relation does not exist' } }) }
    // eslint-disable-next-line no-new-func
    const load = new Function('member', 'apexSupabase', 'console', `var labAttempts = ['kept']; ${src}; return loadSystemsLabAttempts().then(() => labAttempts);`)
    expect(await load({ id: 'u1' }, { from: () => chain }, { warn: () => {} })).toEqual(['kept'])
    expect(calls).toEqual([['profile_id', 'u1']])
  })

  it('loads after the dashboard renders and refreshes the Progress page only when there are results', () => {
    expect(fnSource('initPortalData')).toContain('loadSystemsLabAttempts().then(function () { if (labAttempts.length) renderProgress(); });')
  })

  it('the Progress card says lab checks do not count toward readiness', () => {
    const progress = fnSource('renderProgress')
    expect(progress).toContain('summarizeSystemsLabs(SYSTEMS_LABS, labAttempts, lastViewed)')
    expect(progress).toContain('They are not counted toward your readiness score.')
  })

  it('readiness never reads lab results', () => {
    for (const fn of ['computeReadiness', 'rankWeakAreas', 'snapshotWeakestCategory', 'demonstratedLine']) {
      expect(fnSource(fn), fn).not.toMatch(/labAttempts|SYSTEMS_LABS|systems_lab/)
    }
  })

  it('the Aircraft Systems weak area links to listed labs only', () => {
    const weak = fnSource('renderWeakAreas')
    expect(weak).toContain('SYSTEMS_LABS.filter(function (lab) { return lab.listed && lab.category === c.cat; })')
    expect(weak).toContain('>Systems Lab</a>')
  })
})
