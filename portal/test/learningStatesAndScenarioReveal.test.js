// P1 learning-state wording and P2 scenario reveal gate (docs/PROGRESS_INTEGRATION_PLAN.md).
//
// P2 also fixes a live bug: touchLastViewed() sent first_viewed_at for scenarios, but
// portal_scenario_progress has no such column (verified against the production schema on
// 2026-12-01), so PostgREST rejected the whole write and scenario reveals were not saved.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const read = (rel) => readFileSync(path.resolve(__dirname, '../../', rel), 'utf8').replace(/\r\n/g, '\n')
const js = read('site/portal-stable.js')
const html = read('site/portal.html')
const schema = read('site/supabase-portal-schema.sql')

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

// Run touchLastViewed() with stubbed collaborators and capture the row it would write.
function runTouch(id) {
  const writes = []
  const progressTableFor = new Function(`${fnSource('progressTableFor')}; return progressTableFor;`)()
  // eslint-disable-next-line no-new-func
  const touch = new Function('lastViewed', 'viewCounts', 'firstViewed', 'progressTableFor', 'upsertRow', 'bumpStudyDay',
    `${fnSource('touchLastViewed')}; return touchLastViewed;`)(
    {}, {}, {}, progressTableFor, (table, idField, rowId, patch) => writes.push({ table, patch }), () => {})
  touch(id)
  return writes[0]
}

describe('P2: scenario reveal writes match the table', () => {
  it('the committed scenario schema has no first_viewed_at column', () => {
    const block = schema.slice(schema.indexOf('create table public.portal_scenario_progress'), schema.indexOf('alter table public.portal_scenario_progress'))
    expect(block).toContain('viewed_count')
    expect(block).not.toContain('first_viewed_at')
  })

  it('a scenario reveal never sends first_viewed_at (it made PostgREST reject the write)', () => {
    const w = runTouch('scenario-engine-failure')
    expect(w.table).toBe('portal_scenario_progress')
    expect(w.patch).toHaveProperty('viewed_count', 1)
    expect(w.patch).toHaveProperty('last_viewed_at')
    expect(w.patch).not.toHaveProperty('first_viewed_at')
  })

  it('questions still record first_viewed_at; lessons record last_viewed_at only', () => {
    expect(runTouch('q-airspace-1').patch).toHaveProperty('first_viewed_at')
    expect(runTouch('lesson-weather').patch).toEqual({ last_viewed_at: expect.any(String) })
  })
})

describe('P2: "Mark as reviewed" only after the model answer is revealed', () => {
  const render = fnSource('renderScenarios')

  it('revealed means viewed_count > 0, which only the reveal toggle writes for scenarios', () => {
    // eslint-disable-next-line no-new-func
    const revealed = new Function('viewCounts', `${fnSource('scenarioRevealed')}; return scenarioRevealed;`)({ a: 2, b: 0 })
    expect(revealed('a')).toBe(true)
    expect(revealed('b')).toBe(false)
    expect(revealed('c')).toBe(false)
    const codeLines = js.split('\n').filter((l) => !l.trim().startsWith('//'))
    expect(codeLines.filter((l) => l.includes('touchLastViewed(s.id)'))).toHaveLength(1)
    expect(render).toContain('touchLastViewed(s.id)')
  })

  it('the checkbox is disabled until revealed, but never taken away from an already-reviewed scenario', () => {
    expect(render).toContain('var canMark = isStudied || revealed;')
    expect(render).toContain("(canMark ? '' : ' disabled')")
    expect(render).toContain('Reveal and compare with the model answer first.')
  })

  it('revealing enables the checkbox and hides the hint', () => {
    const toggle = render.slice(render.indexOf(".portal-scenario-card__toggle').addEventListener"))
    expect(toggle).toMatch(/if \(expanded\) \{\s*touchLastViewed\(s\.id\);\s*var box = card\.querySelector\('\[data-studied\]'\);\s*box\.disabled = false;/)
    expect(toggle).toContain("card.querySelector('[data-reveal-hint]').hidden = true")
  })
})

describe('P1: progress wording separates "marked by you" from "shown by your answers"', () => {
  const progress = fnSource('renderProgress')

  it('tracks say marked, not just studied/reviewed/complete', () => {
    expect(progress).toContain("% marked complete</span>")
    expect(progress).toContain("' marked studied</span>")
    expect(progress).toContain("' marked reviewed</span>")
  })

  it('the Progress page explains both states and shows demonstrated evidence when known', () => {
    expect(progress).toContain('How progress is counted')
    expect(js).toContain("marked: 'Marked by you: Studied, Reviewed and Complete show what you have checked off.'")
    expect(js).toContain("demonstrated: 'Shown by your answers: practice answers are the evidence behind your readiness score.'")
    // eslint-disable-next-line no-new-func
    const line = (snap) => new Function('latestReadinessSnapshot', `${fnSource('demonstratedLine')}; return demonstratedLine();`)(snap)
    expect(line(null)).toBe('')
    expect(line({ strong_task_count: null, assessable_task_count: 19 })).toBe('')
    expect(line({ strong_task_count: 4, assessable_task_count: 19 })).toBe('Demonstrated so far: strong evidence on 4 of 19 ACS tasks.')
  })

  it('the Progress page refreshes when the readiness snapshot arrives', () => {
    expect(fnSource('applyReadinessSnapshot')).toContain('if (progressTracksEl) renderProgress();')
  })

  it('the ACS Coverage Map and the fallback readiness caption say what their numbers are', () => {
    expect(html).toContain('Percentages show questions you have marked studied, not knowledge demonstrated in your answers.')
    expect(html).toContain('An estimate from what you have marked studied and reviewed, your streak and study time, not from your answers.')
  })
})
