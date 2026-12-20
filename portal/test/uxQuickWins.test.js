// AA-UX-004 (#411): Phase 1 learning-UX quick wins behind ux_quick_wins_v1.
//
// Covers: the flag ships off and only an explicit preview turns it on; with
// it off the Training Plan is exactly what production shows today; with it
// on a free member's plan holds no paywall task (upgrade is a separate
// card), the plan's weak area always equals the Home Weak Areas widget's
// first row with an honest basis label, nav semantics, and the Systems Lab
// "Back to Learn" link.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '../..')
const require = createRequire(import.meta.url)
const UXQW = require(path.join(ROOT, 'site/ux-quick-wins.js'))
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')
const source = read('site/portal-stable.js')
const portalHtml = read('site/portal.html')

function findMatchingBrace(src, open) {
  let depth = 0
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++
    else if (src[i] === '}') { depth--; if (depth === 0) return i }
  }
  throw new Error('unbalanced')
}
function extractFunction(name) {
  const start = source.indexOf(`function ${name}(`)
  if (start === -1) throw new Error(`missing ${name}`)
  const open = source.indexOf('{', source.indexOf(')', start))
  return source.slice(start, findMatchingBrace(source, open) + 1)
}

function memoryStorage() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }
}

// ── Training Plan harness: the real computeTrainingPlan() from
// portal-stable.js, run against stubbed portal state. ──────────────────
const RANK = { none: 0, limited: 1, developing: 2, strong: 3 }
const rankWeakAreas = new Function('READINESS_SUFFICIENCY_RANK', `${extractFunction('rankWeakAreas')}; return rankWeakAreas;`)(RANK)
const PLAN_GLOBALS = [
  'UX_QW', 'UXQW', 'member', 'checkrideDate', 'qotdQuestion', 'studied', 'latestReadinessSnapshot', 'SCENARIOS',
  'myAiDpeSessions', 'CHALLENGE_DAYS', 'SYSTEMS_LABS', 'labAttempts', 'loggedEventTypes', 'CATEGORY_META', 'calls',
]
const planFactory = new Function(...PLAN_GLOBALS, `
  var READINESS_SUFFICIENCY_RANK = ${JSON.stringify(RANK)};
  var document = { getElementById: function () { return null; } };
  var window = { location: {} };
  function showSection(id) { calls.push('section:' + id); }
  function openUnlockModal() { calls.push('PAYWALL'); }
  function goToCategory(cat) { calls.push('category:' + cat); }
  function openReviewSession() { calls.push('review'); }
  function upcomingRegisteredClass() { return null; }
  function computeReadiness() { return 42; }
  function dueReviewItems() { return []; }
  function truncate(t) { return t; }
  function categoryPct(cat) { return CATEGORY_META[cat].pct; }
  function challengeCurrentDay() {
    for (var i = 0; i < CHALLENGE_DAYS.length; i++) if (!loggedEventTypes['challenge_day_' + CHALLENGE_DAYS[i].day + '_completed']) return CHALLENGE_DAYS[i].day;
    return null;
  }
  ${extractFunction('weakestCategory')}
  ${extractFunction('snapshotWeakestCategory')}
  ${extractFunction('rankWeakAreas')}
  ${extractFunction('coverageWeakAreaRows')}
  ${extractFunction('computeTrainingPlan')}
  ${extractFunction('computeFreeTrainingPlan')}
  return computeTrainingPlan;
`)

const CATEGORY_META = {
  weather: { label: 'Weather', pct: 0.3 },
  airspace: { label: 'Airspace', pct: 0.6 },
  performance: { label: 'Performance', pct: 0.9 },
}
const SNAPSHOT = {
  category_breakdown: [
    { category: 'weather', label: 'Weather', score: 70, evidence_level: 'developing' },
    { category: 'airspace', label: 'Airspace', score: 85, evidence_level: 'limited' },
    { category: 'performance', label: 'Performance', score: null, evidence_level: 'none' },
  ],
}
const ALL_STRONG = { category_breakdown: [{ category: 'weather', label: 'Weather', score: 95, evidence_level: 'strong' }] }

function plan({ flag, unlocked, snapshot = null, trainingStage = 'checkride_soon', qotd = true, loggedEvents = {}, attempts = [] }) {
  const calls = []
  const compute = planFactory(
    flag, UXQW, { id: 'm1', checkridePrepUnlocked: unlocked, trainingStage }, null,
    qotd ? { id: 'q1' } : null, {}, snapshot, [{ id: 's1', title: 'Engine roughness', category: 'performance' }],
    [], [{ day: 1, title: 'Documents & Eligibility' }, { day: 2, title: 'Weather' }],
    [{ id: 'pitot-static', title: 'Pitot-Static System', href: '/systems-lab/pitot-static', listed: true }],
    attempts, loggedEvents, CATEGORY_META, calls,
  )
  const result = compute()
  return { result, calls }
}
function runEveryTask(p) {
  p.result.tasks.forEach((t) => t.go())
  return p.calls
}

const PREVIEW = 'claude-aa-ux-004-quick-wins.apexadvantage.pages.dev'
const flagAt = (search, storage, host = PREVIEW) => UXQW.resolveFlag(search, storage, undefined, host)

describe('ux_quick_wins_v1 flag', () => {
  it('ships off', () => {
    expect(UXQW.SHIPPED_DEFAULT).toBe(false)
    expect(flagAt('', memoryStorage())).toBe(false)
    expect(flagAt('', null)).toBe(false)
  })

  it('turns on only for an explicit per-tab preview, and =0 clears it', () => {
    const storage = memoryStorage()
    expect(flagAt('?ux_quick_wins_v1=1', storage)).toBe(true)
    expect(flagAt('', storage)).toBe(true) // same tab, next page
    expect(flagAt('?ux_quick_wins_v1=0', storage)).toBe(false)
    expect(flagAt('', storage)).toBe(false)
    for (const v of ['true', 'on', 'yes', '']) expect(flagAt(`?ux_quick_wins_v1=${v}`, memoryStorage())).toBe(false)
  })

  it('survives blocked storage', () => {
    const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
    expect(flagAt('?ux_quick_wins_v1=1', blocked)).toBe(true)
    expect(flagAt('', blocked)).toBe(false)
  })

  // Owner decision 1 (PR #412): the URL override is a QA convenience on
  // preview hosts only; a query parameter never switches production.
  it('honours the override only on preview and local hosts', () => {
    for (const host of [PREVIEW, '4cf64c89.apexadvantage.pages.dev', 'localhost', '127.0.0.1', 'portal.localhost']) {
      expect(flagAt('?ux_quick_wins_v1=1', memoryStorage(), host)).toBe(true)
    }
    for (const host of ['apexaviationtx.com', 'www.apexaviationtx.com', 'apexadvantage.pages.dev', 'evil-apexadvantage.pages.dev.example.com', 'xapexadvantage.pages.dev', '', undefined]) {
      const storage = memoryStorage()
      expect(UXQW.resolveFlag('?ux_quick_wins_v1=1', storage, undefined, host)).toBe(false)
      expect(storage.getItem(UXQW.STORAGE_KEY)).toBeNull() // nothing remembered either
    }
  })

  it('ignores a preview choice stored in the tab once on a production host', () => {
    const storage = memoryStorage()
    storage.setItem(UXQW.STORAGE_KEY, '1')
    expect(flagAt('', storage, 'apexaviationtx.com')).toBe(false)
    expect(flagAt('', storage, PREVIEW)).toBe(true)
  })

  it('production activation stays the SHIPPED_DEFAULT switch, independent of the URL', () => {
    expect(UXQW.resolveFlag('', null, true, 'apexaviationtx.com')).toBe(true)
    expect(UXQW.resolveFlag('?ux_quick_wins_v1=0', memoryStorage(), true, 'apexaviationtx.com')).toBe(true)
  })

  it('portal-stable.js reads the flag once and fails closed when the module is missing', () => {
    expect(source).toContain('var UXQW = window.ApexUxQuickWins || null;')
    expect(source).toContain('var UX_QW = !!(UXQW && UXQW.isEnabled());')
    // the free plan is only reachable behind the flag
    expect(source).toContain('if (!unlocked && UX_QW) return computeFreeTrainingPlan(')
  })

  it('portal.html and the Systems Lab hub load the module before using it', () => {
    expect(portalHtml.indexOf('ux-quick-wins.js')).toBeGreaterThan(-1)
    expect(portalHtml.indexOf('<script src="ux-quick-wins.js')).toBeLessThan(portalHtml.indexOf('<script src="portal-stable.js'))
    expect(portalHtml.indexOf('<script src="ux-quick-wins.js')).toBeGreaterThan(-1)
    const hub = read('site/systems-lab/index.html')
    expect(hub.indexOf('/ux-quick-wins.js')).toBeLessThan(hub.indexOf('ApexUxQuickWins.showLabBackLink'))
  })
})

describe('Training Plan, flag off (current production behaviour)', () => {
  it('free member: unchanged task list, including the two paywall tasks', () => {
    const p = plan({ flag: false, unlocked: false })
    expect(p.result.tasks.map((t) => t.label)).toEqual([
      "Answer today's oral exam question", 'Unlock the Checkride Prep System', 'Try your first training scenario',
    ])
    expect(runEveryTask(p).filter((c) => c === 'PAYWALL')).toHaveLength(2)
    expect(p.result.upgrade).toBeUndefined()
  })

  it('free early-stage member: unchanged Private Instruction task', () => {
    const p = plan({ flag: false, unlocked: false, trainingStage: 'pre_solo' })
    expect(p.result.tasks.map((t) => t.label)).toEqual([
      "Answer today's oral exam question", 'Unlock the Checkride Prep System', 'Explore 1-on-1 Private Instruction',
    ])
  })

  it('paid member: unchanged labels', () => {
    const p = plan({ flag: false, unlocked: true, snapshot: SNAPSHOT })
    expect(p.result.primaryFocus.cat).toBe('performance')
    expect(p.result.tasks[1].label).toBe('Review Performance (0% complete)')
    expect(p.result.focusBasis).toBeNull()
  })

  it('documents the contradiction the flag fixes: all-strong evidence still names a coverage "weak" area', () => {
    const p = plan({ flag: false, unlocked: true, snapshot: ALL_STRONG })
    expect(p.result.primaryFocus.cat).toBe('weather')
    expect(rankWeakAreas(ALL_STRONG, [], 3).areas).toEqual([]) // Home says nothing is weak
  })
})

describe('Training Plan, flag on: free member (F5)', () => {
  it('no plan task leads to a paywall; the upgrade is a separate, labelled card', () => {
    for (const trainingStage of ['checkride_soon', 'pre_solo', 'just_starting', null]) {
      const p = plan({ flag: true, unlocked: false, trainingStage })
      expect(runEveryTask(p)).not.toContain('PAYWALL')
      expect(p.result.tasks.every((t) => !/unlock|upgrade|checkride prep system/i.test(t.label))).toBe(true)
      expect(p.result.upgrade.eyebrow).toBe('Optional upgrade')
      expect(p.result.upgrade.label).toBe('Unlock Checkride Prep')
      p.result.upgrade.go()
      expect(p.calls).toContain('PAYWALL')
    }
  })

  it('holds only free activities: QOTD, the 7-Day Challenge, the listed Systems Lab, Free Resources', () => {
    const p = plan({ flag: true, unlocked: false })
    expect(p.result.tasks.map((t) => t.type)).toEqual(['free_qotd', 'free_challenge', 'free_lab', 'free_free_resources'])
    expect(p.result.tasks[1].label).toBe('Start the free 7-Day Checkride Challenge: Day 1, Documents & Eligibility')
    expect(runEveryTask(p)).toEqual(['section:dashboard', 'section:dashboard', 'section:free-resources'])
  })

  it('follows real progress: challenge day, finished challenge, passed lab', () => {
    const started = plan({ flag: true, unlocked: false, loggedEvents: { challenge_started: true, challenge_day_1_completed: true } })
    expect(started.result.tasks[1].label).toBe('Continue the free 7-Day Checkride Challenge: Day 2, Weather')
    const finished = plan({ flag: true, unlocked: false, loggedEvents: { challenge_day_1_completed: true, challenge_day_2_completed: true } })
    expect(finished.result.tasks.map((t) => t.type)).not.toContain('free_challenge')
    const passed = plan({ flag: true, unlocked: false, attempts: [{ lab_id: 'pitot-static', passed: true }] })
    expect(passed.result.tasks.find((t) => t.type === 'free_lab').done).toBe(true)
  })

  // Owner decisions 2 and 3 (PR #412).
  it('upgrade card says it is optional, lists only what the entitlement unlocks, and holds nothing else', () => {
    for (const trainingStage of ['just_starting', 'pre_solo', 'checkride_soon']) {
      const p = plan({ flag: true, unlocked: false, trainingStage })
      const u = p.result.upgrade
      expect(u.detail).toMatch(/^You don't need it to finish today's plan: everything above is free\./)
      expect(u.detail).toContain('DPE Question Bank, Scenarios, AI Oral Practice and Readiness')
      expect(u.detail).not.toMatch(/Study Packs|Private Instruction|lifetime|\$/)
      expect(Object.keys(u).sort()).toEqual(['detail', 'eyebrow', 'go', 'label'])
      expect(JSON.stringify(p.result.tasks.map((t) => t.label))).not.toMatch(/Private Instruction/)
    }
  })

  it('the card renderer has no secondary link, and Private Instruction stays its own nav item', () => {
    expect(extractFunction('renderPlanUpgradeCard')).not.toMatch(/secondary|private-instruction/)
    expect(portalHtml).toMatch(/<button class="portal-nav__item" data-section="private-instruction">/)
  })

  it('does not change a paid member’s access: unlocked members never get the free plan', () => {
    const p = plan({ flag: true, unlocked: true, snapshot: SNAPSHOT })
    expect(p.result.unlocked).toBe(true)
    expect(p.result.upgrade).toBeUndefined()
  })
})

describe('Training Plan, flag on: one weak area (F3)', () => {
  it('evidence snapshot: plan focus equals the Home Weak Areas first row, labelled as answer-based', () => {
    const p = plan({ flag: true, unlocked: true, snapshot: SNAPSHOT })
    const home = rankWeakAreas(SNAPSHOT, [], 3)
    expect(p.result.primaryFocus.cat).toBe(home.areas[0].cat)
    expect(p.result.focusBasis).toBe('evidence')
    expect(p.result.tasks[1].label).toBe('Practice Performance (least evidence of readiness so far)')
    expect(p.result.whyText).toBe('Performance has the least evidence of readiness in your answers.')
  })

  it('no snapshot: coverage fallback, labelled honestly, still equal to the Home widget', () => {
    const p = plan({ flag: true, unlocked: true, snapshot: null })
    const coverageRows = Object.keys(CATEGORY_META).map((cat) => ({ cat, label: CATEGORY_META[cat].label, pct: CATEGORY_META[cat].pct }))
    expect(p.result.primaryFocus.cat).toBe(rankWeakAreas(null, coverageRows, 3).areas[0].cat)
    expect(p.result.focusBasis).toBe('coverage')
    expect(p.result.tasks[1].label).toBe('Review Weather (30% of questions studied)')
    expect(p.result.whyText).toMatch(/least-studied ACS area \(based on questions marked studied, not answers\)/)
  })

  it('all-strong evidence: no "weak" area anywhere, matching Home', () => {
    const p = plan({ flag: true, unlocked: true, snapshot: ALL_STRONG })
    expect(p.result.primaryFocus).toBeNull()
    expect(p.result.whyText).toBe('Strong evidence in every assessed ACS area. Keep it fresh with review.')
    expect(p.result.focusBasis).toBe('evidence')
    expect(p.result.tasks[1].label).toBe('Strong evidence in every assessed ACS area')
    expect(plan({ flag: false, unlocked: true, snapshot: null }).result.tasks.map((t) => t.label)).not.toContain('Strong evidence in every assessed ACS area')
  })
})

describe('navigation accessibility (F17)', () => {
  function portalDom() {
    return new JSDOM(portalHtml.replace(/<script[\s\S]*?<\/script>/g, '')).window.document
  }

  it('flag off: the static nav markup is untouched', () => {
    const doc = portalDom()
    expect(doc.querySelector('.portal-nav').getAttribute('aria-label')).toBeNull()
    expect(doc.querySelectorAll('[data-locked-note]')).toHaveLength(0)
  })

  it('names the nav, hides decorative icons and announces locked items', () => {
    const doc = portalDom()
    UXQW.enhanceNav(doc, false)
    expect(doc.querySelector('.portal-nav').getAttribute('aria-label')).toBe('Portal sections')
    const icons = [...doc.querySelectorAll('.portal-nav__item svg')]
    expect(icons.length).toBeGreaterThan(10)
    expect(icons.every((s) => s.getAttribute('aria-hidden') === 'true')).toBe(true)
    const gated = [...doc.querySelectorAll('.portal-nav__item[data-gated="true"]')]
    expect(gated.length).toBe(9)
    for (const item of gated) expect(item.textContent.replace(/\s+/g, ' ')).toMatch(/\(locked: part of Checkride Prep\)$/)
    expect(doc.querySelector('.portal-nav__item.active').getAttribute('aria-current')).toBe('page')
  })

  it('is idempotent and removes locked notes after unlock', () => {
    const doc = portalDom()
    UXQW.enhanceNav(doc, false)
    UXQW.enhanceNav(doc, false)
    expect(doc.querySelectorAll('[data-locked-note]')).toHaveLength(9)
    UXQW.enhanceNav(doc, true)
    expect(doc.querySelectorAll('[data-locked-note]')).toHaveLength(0)
  })

  it('moves focus to the new section heading', () => {
    const doc = portalDom()
    const h = UXQW.focusSectionHeading(doc, 'free-resources')
    expect(h.tagName).toBe('H1')
    expect(h.getAttribute('tabindex')).toBe('-1')
    expect(doc.activeElement).toBe(h)
    expect(UXQW.focusSectionHeading(doc, 'no-such-section')).toBeNull()
  })

  it('names the unlabelled checkride date field and restores its focus ring (flag on only)', () => {
    const doc = portalDom()
    const input = doc.getElementById('checkrideDateInput')
    expect(input.getAttribute('aria-label')).toBeNull() // flag off: as today
    UXQW.labelControls(doc)
    UXQW.labelControls(doc)
    expect(input.getAttribute('aria-label')).toBe('Expected checkride date')
    expect(input.classList.contains('portal-focus-ring')).toBe(true)
  })

  it('makes clickable plan rows keyboard-operable', () => {
    const doc = new JSDOM('<div id="p"><div data-plan-idx="0">A</div></div>').window.document
    const row = doc.querySelector('[data-plan-idx]')
    const click = vi.fn()
    row.addEventListener('click', click)
    UXQW.makeRowsOperable(doc.getElementById('p'), '[data-plan-idx]')
    UXQW.makeRowsOperable(doc.getElementById('p'), '[data-plan-idx]')
    expect(row.getAttribute('role')).toBe('button')
    expect(row.getAttribute('tabindex')).toBe('0')
    row.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    row.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown', { key: ' ', bubbles: true }))
    expect(click).toHaveBeenCalledTimes(2) // one listener, not two
  })
})

describe('approved names (F7, owner decision 4)', () => {
  const dom = () => new JSDOM(portalHtml.replace(/<script[\s\S]*?<\/script>/g, '')).window.document
  const navText = (doc, id) => doc.querySelector(`.portal-nav__item[data-section="${id}"]`).textContent.replace(/\s+/g, ' ').trim()

  it('flag off: existing labels unchanged', () => {
    const doc = dom()
    expect(navText(doc, 'ai-dpe-practice')).toBe('AI Oral Exam Practice')
    expect(navText(doc, 'scenarios')).toBe('Scenario Center')
    expect(navText(doc, 'progress')).toBe('Readiness & Analytics')
  })

  it('flag on: applies the five approved names to labels only, keeping ids, icons and badges', () => {
    const doc = dom()
    const before = [...doc.querySelectorAll('.portal-nav__item')].map((el) => [el.getAttribute('data-section'), el.querySelectorAll('svg,span').length])
    UXQW.applyGlossary(doc)
    UXQW.applyGlossary(doc) // idempotent
    UXQW.enhanceNav(doc, false)
    expect(navText(doc, 'dpe-library')).toBe('DPE Question Bank (locked: part of Checkride Prep)')
    expect(navText(doc, 'ai-dpe-practice')).toBe('AI Oral Practice (locked: part of Checkride Prep)')
    expect(navText(doc, 'scenarios')).toBe('Scenarios (locked: part of Checkride Prep)')
    expect(navText(doc, 'progress')).toBe('Readiness (locked: part of Checkride Prep)')
    expect(navText(doc, 'study-packs')).toBe('Study Packs')
    expect(doc.querySelector('#section-dpe-library .portal-header__eyebrow').textContent.trim()).toBe('DPE Question Bank')
    expect(doc.querySelector('#section-ai-dpe-practice h1').textContent.trim()).toBe('AI Oral Practice')
    expect(doc.querySelector('#section-scenarios .portal-header__eyebrow').textContent.trim()).toBe('Scenarios')
    expect(doc.querySelector('#section-progress .portal-header__eyebrow').textContent.trim()).toBe('Readiness')
    const after = [...doc.querySelectorAll('.portal-nav__item')].map((el) => [el.getAttribute('data-section'), el.querySelectorAll('svg,span:not([data-locked-note])').length])
    expect(after).toEqual(before)
  })

  it('touches no route ids, hashes, ?dest= values or event names', () => {
    expect(UXQW.GLOSSARY.map((g) => g[0])).toEqual(['dpe-library', 'ai-dpe-practice', 'scenarios', 'progress', 'study-packs'])
    const src = read('site/ux-quick-wins.js')
    expect(src).not.toMatch(/setAttribute\('data-section'|location\.hash\s*=|['"]\??dest=|logEvent\(|apexTrack/)
  })
})

describe('Systems Lab "Back to Learn" (F14)', () => {
  const hub = read('site/systems-lab/index.html')

  it('is hidden by default and keeps the existing Back to portal link', () => {
    const doc = new JSDOM(hub.replace(/<script[\s\S]*?<\/script>/g, '')).window.document
    const link = doc.querySelector('[data-ux-back-to-learn]')
    expect(link.hidden).toBe(true)
    expect([...doc.querySelectorAll('a.portal-topbar__exit')].some((a) => a.getAttribute('href') === '/portal.html' && /Back to portal/.test(a.textContent))).toBe(true)
  })

  it('flag on: shows an accessible link to the portal Learn alias', () => {
    const doc = new JSDOM(hub.replace(/<script[\s\S]*?<\/script>/g, '')).window.document
    const link = UXQW.showLabBackLink(doc)
    expect(link.hidden).toBe(false)
    expect(link.getAttribute('href')).toBe('/portal.html#learn')
    expect(link.textContent.trim()).toBe('Back to Learn')
  })

  it('#learn resolves to ACS Lessons for paid members and Home for free members (never a paywall)', () => {
    expect(UXQW.resolveLearnSection(true)).toBe('checkride-prep')
    expect(UXQW.resolveLearnSection(false)).toBe('dashboard')
    expect(source).not.toMatch(/id="section-learn"/)
    expect(portalHtml).not.toMatch(/id="section-learn"/) // flag off: unknown hash falls back to Home
  })

  it('does not touch the released lab pages that the SL-001 release gate pins', () => {
    for (const page of ['pitot-static.html', 'o360-engine.html']) {
      expect(read(`site/systems-lab/${page}`)).not.toMatch(/ux-quick-wins|data-ux-back-to-learn/)
    }
  })
})
