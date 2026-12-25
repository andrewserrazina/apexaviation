// APEX-ADV-DASH-002 -- Student Training Command Center.
//
// Covers (1) the pure decision module site/portal-command-center.js
// (hero action, progress states, tool access states), (2) the real shipped
// onboarding / referral / render code extracted from site/portal-stable.js
// and run against the real site/portal.html markup in jsdom, and (3)
// source-level guards that access control, entitlement flags, gated
// sections and analytics event names did not change.
//
// portal-stable.js is a classic browser IIFE with no exports, so (like the
// other portal tests) functions are extracted from the actual file and run
// with their closed-over variables supplied as parameters.
import { describe, it, expect, beforeEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import CC from '../../site/portal-command-center.js'

const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site')
const read = (name) => readFileSync(path.join(SITE, name), 'utf8').replace(/\r\n/g, '\n')
const js = read('portal-stable.js')
const html = read('portal.html')
const css = read('portal.css')

function extractFunction(source, signature) {
  const start = source.indexOf(signature)
  if (start === -1) throw new Error(`${signature} not found in site/portal-stable.js`)
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i++) {
    if (source[i] === '{') depth++
    else if (source[i] === '}') { depth--; if (depth === 0) return source.slice(start, i + 1) }
  }
  throw new Error(`unbalanced braces for ${signature}`)
}

// The first-session onboarding card exactly as shipped in portal.html.
function onboardingCardHtml() {
  const start = html.indexOf('<div class="cc-setup" id="welcomeOnboardingCard"')
  const end = html.indexOf('<div class="portal-my-training__preclass" id="trainingPlanPreclassBanner"')
  return html.slice(start, end)
}

const task = (label, extra = {}) => ({ label, done: false, ...extra })
const readySnapshot = (over = {}) => ({
  overall_score: 62.4, evidence_level: 'moderate', assessable_task_count: 40, strong_task_count: 12,
  evidenced_task_count: 25, total_attempts: 60, ...over
})
const unlockedAccess = (over = {}) => ({ unlocked: true, accessKnown: true, snapshotStatus: 'ready', snapshot: readySnapshot(), ...over })
const lockedAccess = (over = {}) => ({ unlocked: false, accessKnown: true, snapshotStatus: 'idle', snapshot: null, ...over })

/* ───────────────────────── header ───────────────────────── */
describe('compact header', () => {
  it('uses the first name and falls back gracefully when the name is missing', () => {
    expect(CC.welcomeHeading('Amelia Earhart')).toBe('Welcome back, Amelia.')
    expect(CC.welcomeHeading('  ')).toBe('Welcome back.')
    expect(CC.welcomeHeading(undefined)).toBe('Welcome back.')
    expect(CC.welcomeHeading(null)).toBe('Welcome back.')
  })

  it('maps every real onboarding stage value to a label and returns null for unknown/missing', () => {
    ;['just_starting', 'pre_solo', 'cross_country', 'preparing_for_written', 'written_passed', 'checkride_preparation']
      .forEach((v) => expect(CC.stageLabel(v)).toBeTruthy())
    expect(CC.stageLabel(null)).toBeNull()
    expect(CC.stageLabel('made_up')).toBeNull()
  })

  it('stage labels match the onboarding buttons in portal.html (no invented stages)', () => {
    const values = [...onboardingCardHtml().matchAll(/data-value="([a-z_]+)"/g)].map((m) => m[1])
    const stageValues = values.slice(0, 6)
    expect(stageValues.sort()).toEqual(Object.keys(CC.STAGE_LABELS).sort())
  })
})

/* ───────────────────────── onboarding state ───────────────────────── */
describe('onboardingState', () => {
  it('new user: nothing answered', () => expect(CC.onboardingState({})).toBe('not_started'))
  it('partially onboarded: stage answered, focus not', () => {
    expect(CC.onboardingState({ trainingStage: 'pre_solo' })).toBe('partial')
  })
  it('complete: both answered', () => {
    expect(CC.onboardingState({ trainingStage: 'pre_solo', primaryFocusArea: 'weather' })).toBe('complete')
  })
  it('treats a missing member as not started', () => expect(CC.onboardingState(null)).toBe('not_started'))
})

/* ───────────────────────── hero selection ───────────────────────── */
describe('selectFlightPlanAction (Today\'s Flight Plan)', () => {
  const freeTasks = [task('Answer today\'s oral exam question'), task('Unlock the Checkride Prep System', { locked: true }), task('Try your first training scenario', { locked: true })]

  it('new user: prioritizes onboarding and still names the first real task', () => {
    const hero = CC.selectFlightPlanAction({ onboarding: 'not_started', tasks: freeTasks, unlocked: false, hasHistory: false })
    expect(hero.kind).toBe('onboarding')
    expect(hero.action).toBe('onboarding')
    expect(hero.ctaLabel).toMatch(/Finish Setup/)
    expect(hero.nextTaskLabel).toBe('Answer today\'s oral exam question')
  })

  it('partially onboarded: asks for the one remaining question', () => {
    const hero = CC.selectFlightPlanAction({ onboarding: 'partial', tasks: freeTasks, unlocked: false, hasHistory: false })
    expect(hero.kind).toBe('onboarding')
    expect(hero.title).toMatch(/Finish/)
    expect(hero.why).toMatch(/One more question/)
  })

  it('onboarded student with no training history gets a meaningful first action (never a locked one)', () => {
    const hero = CC.selectFlightPlanAction({ onboarding: 'complete', tasks: freeTasks, unlocked: false, hasHistory: false })
    expect(hero.kind).toBe('first_action')
    expect(hero.action).toBe('task')
    expect(hero.taskIndex).toBe(0)
    expect(hero.title).toBe('Answer today\'s oral exam question')
    expect(hero.why).toMatch(/first step/i)
  })

  it('returning student: uses the plan\'s own first incomplete task and its explanation', () => {
    const tasks = [task('Answer today\'s oral exam question', { done: true }), task('Review Weather (40% complete)'), task('Run an AI DPE Practice round')]
    const hero = CC.selectFlightPlanAction({ onboarding: 'complete', tasks, unlocked: true, hasHistory: true, whyText: 'Weather is currently your lowest-performing ACS category.' })
    expect(hero.kind).toBe('task')
    expect(hero.taskIndex).toBe(1)
    expect(hero.title).toBe('Review Weather (40% complete)')
    expect(hero.why).toBe('Weather is currently your lowest-performing ACS category.')
  })

  it('locked-only work remaining: explains access and offers an available alternative, not the upsell as the CTA', () => {
    const tasks = [task('Answer today\'s oral exam question', { done: true }), task('Unlock the Checkride Prep System', { locked: true }), task('Try your first training scenario', { locked: true })]
    const hero = CC.selectFlightPlanAction({ onboarding: 'complete', tasks, unlocked: false, hasHistory: true })
    expect(hero.kind).toBe('locked_alternative')
    expect(hero.action).toBe('free-resources')
    expect(hero.lockNote).toMatch(/Checkride Prep/)
    expect(hero.why).toMatch(/Checkride Prep/)
  })

  it('free early-stage student still gets the real available Private Instruction task after the free question', () => {
    const tasks = [task('Answer today\'s oral exam question', { done: true }), task('Unlock the Checkride Prep System', { locked: true }), task('Explore 1-on-1 Private Instruction')]
    const hero = CC.selectFlightPlanAction({ onboarding: 'complete', tasks, unlocked: false, hasHistory: true })
    expect(hero.action).toBe('task')
    expect(hero.title).toBe('Explore 1-on-1 Private Instruction')
  })

  it('paid student with everything done: complete state pointing at the real question bank', () => {
    const tasks = [task('All ACS areas complete', { done: true }), task('Scenario Training complete', { done: true })]
    const hero = CC.selectFlightPlanAction({ onboarding: 'complete', tasks, unlocked: true, hasHistory: true, whyText: 'You\'re fully caught up.' })
    expect(hero.kind).toBe('complete')
    expect(hero.action).toBe('dpe-library')
  })

  it('recommendation updates when student data changes (pure function of current tasks)', () => {
    const before = [task('Review Weather'), task('Review Airspace')]
    const after = [task('Review Weather', { done: true }), task('Review Airspace')]
    const input = { onboarding: 'complete', unlocked: true, hasHistory: true }
    expect(CC.selectFlightPlanAction({ ...input, tasks: before }).title).toBe('Review Weather')
    expect(CC.selectFlightPlanAction({ ...input, tasks: after }).title).toBe('Review Airspace')
  })
})

describe('task summary and plan progress', () => {
  it('excludes locked upsell tasks from today\'s task counts', () => {
    const tasks = [task('a', { done: true }), task('b'), task('c', { locked: true })]
    expect(CC.summarizeTasks(tasks)).toEqual({ total: 2, done: 1, remaining: 1 })
    expect(CC.planProgressState(tasks)).toMatchObject({ state: 'in_progress', done: 1, total: 2, pct: 50 })
  })
  it('reports not started and no tasks distinctly', () => {
    expect(CC.planProgressState([task('a')])).toMatchObject({ state: 'not_started', label: '0 of 1 done' })
    expect(CC.planProgressState([])).toMatchObject({ state: 'not_started', total: 0 })
  })
  it('reports complete', () => {
    expect(CC.planProgressState([task('a', { done: true })])).toMatchObject({ state: 'complete', pct: 100 })
  })
})

/* ───────────────────────── progress states ───────────────────────── */
describe('ACS Mastery state', () => {
  it('Locked when the student has no Checkride Prep access', () => {
    expect(CC.acsMasteryState(lockedAccess())).toMatchObject({ state: 'locked', label: 'Locked' })
  })
  it('Unavailable (not Locked) when access could not be verified', () => {
    expect(CC.acsMasteryState(lockedAccess({ accessKnown: false })).state).toBe('unavailable')
  })
  it('Loading while the snapshot is in flight; Unavailable when it failed', () => {
    expect(CC.acsMasteryState(unlockedAccess({ snapshotStatus: 'loading', snapshot: null })).state).toBe('loading')
    expect(CC.acsMasteryState(unlockedAccess({ snapshotStatus: 'idle', snapshot: null })).state).toBe('loading')
    expect(CC.acsMasteryState(unlockedAccess({ snapshotStatus: 'unavailable', snapshot: null })).state).toBe('unavailable')
  })
  it('Not started when no ACS task has any evidence', () => {
    const s = CC.acsMasteryState(unlockedAccess({ snapshot: readySnapshot({ evidenced_task_count: 0, strong_task_count: 0 }) }))
    expect(s.state).toBe('not_started')
    expect(s.pct).toBe(0)
  })
  it('Not enough data when task counts are absent', () => {
    const s = CC.acsMasteryState(unlockedAccess({ snapshot: { overall_score: 40, evidence_level: 'low', evidenced_task_count: 3 } }))
    expect(s.state).toBe('not_enough_data')
  })
  it('in_progress reports the real strong/assessable counts, never a made-up number', () => {
    const s = CC.acsMasteryState(unlockedAccess())
    expect(s).toMatchObject({ state: 'in_progress', strong: 12, assessable: 40, pct: 30, label: '12 of 40 ACS tasks' })
    expect(s.detail).toMatch(/Strong evidence/)
  })
})

describe('Checkride Readiness state', () => {
  it('never implies readiness on low evidence: Not enough data, number demoted to an early estimate', () => {
    const r = CC.readinessState(unlockedAccess({ snapshot: readySnapshot({ evidence_level: 'low', overall_score: 91 }) }))
    expect(r.state).toBe('not_enough_data')
    expect(r.label).toBe('Not enough data')
    expect(r.detail).toMatch(/Early estimate: 91%/)
  })
  it('shows an estimate with its evidence level and disclaimer when evidence is moderate or high', () => {
    const r = CC.readinessState(unlockedAccess())
    expect(r).toMatchObject({ state: 'estimate', label: '62%', evidence: 'Moderate evidence' })
    expect(r.detail).toMatch(/not a checkride guarantee/)
    expect(CC.readinessState(unlockedAccess({ snapshot: readySnapshot({ evidence_level: 'high', overall_score: 95 }) })).evidence).toBe('Strong evidence')
  })
  it('Locked without entitlement; Unavailable when access unknown', () => {
    expect(CC.readinessState(lockedAccess()).state).toBe('locked')
    expect(CC.readinessState(lockedAccess({ accessKnown: false })).state).toBe('unavailable')
  })
  it('no verdict wording ("ready"/"pass") anywhere in readiness output', () => {
    const all = [lockedAccess(), unlockedAccess(), unlockedAccess({ snapshot: readySnapshot({ evidence_level: 'low' }) }), unlockedAccess({ snapshot: readySnapshot({ evidence_level: 'high', overall_score: 99 }) })]
      .map((a) => JSON.stringify(CC.readinessState(a))).join(' ')
    expect(all).not.toMatch(/checkride[- ]ready|you(?:'| a)re ready|will pass/i)
  })
  it('checkride countdown label covers unset, future, today and past', () => {
    expect(CC.checkrideLabel(null)).toBe('Checkride date not set')
    expect(CC.checkrideLabel(1)).toBe('Checkride in 1 day')
    expect(CC.checkrideLabel(12)).toBe('Checkride in 12 days')
    expect(CC.checkrideLabel(0)).toBe('Checkride is today')
    expect(CC.checkrideLabel(-3)).toBe('Checkride date has passed')
  })
})

/* ───────────────────────── tools ───────────────────────── */
describe('trainingTools (locked and unreleased features)', () => {
  const byId = (tools, id) => tools.find((t) => t.id === id)
  const base = { labRows: [], tasks: [task('a')] }

  it('always returns the five flagship tools in order', () => {
    const tools = CC.trainingTools({ ...unlockedAccess(), ...base, dpeTotal: 300, dpeStudied: 10 })
    expect(tools.map((t) => t.id)).toEqual(['acs-mastery', 'systems-lab', 'dpe-question-bank', 'ask-andrew', 'daily-plan'])
  })

  it('student without paid entitlements: gated tools are Locked and open the unlock flow, free tools stay open', () => {
    const tools = CC.trainingTools({ ...lockedAccess(), ...base, dpeTotal: 0, dpeStudied: 0 })
    expect(byId(tools, 'dpe-question-bank')).toMatchObject({ status: 'locked', target: { type: 'unlock' }, meta: null, progress: null })
    expect(byId(tools, 'acs-mastery')).toMatchObject({ status: 'locked', target: { type: 'unlock' } })
    expect(byId(tools, 'systems-lab')).toMatchObject({ status: 'available', target: { type: 'href', value: '/systems-lab/' } })
    expect(byId(tools, 'daily-plan').status).toBe('available')
  })

  it('student with standalone Checkride Prep purchase: gated tools link to real sections with real counts', () => {
    const tools = CC.trainingTools({ ...unlockedAccess(), ...base, dpeTotal: 312, dpeStudied: 48 })
    expect(byId(tools, 'dpe-question-bank')).toMatchObject({ status: 'available', target: { type: 'section', value: 'dpe-library' }, meta: '48 of 312 marked studied' })
    expect(byId(tools, 'dpe-question-bank').progress).toMatchObject({ value: 48, max: 312 })
    expect(byId(tools, 'acs-mastery')).toMatchObject({ status: 'available', target: { type: 'section', value: 'progress' } })
  })

  it('does not show fake progress when the question bank has not loaded or nothing is studied', () => {
    const none = byId(CC.trainingTools({ ...unlockedAccess(), ...base, dpeTotal: 0, dpeStudied: 0 }), 'dpe-question-bank')
    expect(none.progress).toBeNull()
    expect(none.meta).toBe('Question count unavailable')
    const fresh = byId(CC.trainingTools({ ...unlockedAccess(), ...base, dpeTotal: 300, dpeStudied: 0 }), 'dpe-question-bank')
    expect(fresh.meta).toBe('Not started · 300 questions')
  })

  it('access that could not be verified is Unavailable, never presented as a purchase prompt', () => {
    const tools = CC.trainingTools({ ...lockedAccess({ accessKnown: false }), ...base })
    expect(byId(tools, 'dpe-question-bank')).toMatchObject({ status: 'unavailable', target: { type: 'none' } })
    expect(byId(tools, 'acs-mastery').status).toBe('unavailable')
  })

  it('Ask Andrew is unreleased to students: not a link, not "available", no live-response promise', () => {
    ;[lockedAccess(), unlockedAccess()].forEach((access) => {
      const tile = byId(CC.trainingTools({ ...access, ...base, isAdmin: false }), 'ask-andrew')
      expect(tile.name).toBe('Ask Andrew')
      expect(tile.status).toBe('unavailable')
      expect(tile.statusLabel).toBe('Not yet available')
      expect(tile.target).toEqual({ type: 'none' })
      expect(tile.description).not.toMatch(/live|instant|24\/7|real-time|chat with/i)
    })
  })

  it('Ask Andrew only mentions the per-question form when the student can actually reach the question bank', () => {
    const paid = byId(CC.trainingTools({ ...unlockedAccess(), ...base }), 'ask-andrew')
    const free = byId(CC.trainingTools({ ...lockedAccess(), ...base }), 'ask-andrew')
    expect(paid.description).toMatch(/DPE Question Bank/)
    expect(free.description).not.toMatch(/Question Bank/)
  })

  it('Ask Andrew opens the existing section only for admins, labelled as a preview', () => {
    const tile = byId(CC.trainingTools({ ...unlockedAccess(), ...base, isAdmin: true }), 'ask-andrew')
    expect(tile).toMatchObject({ status: 'preview', statusLabel: 'Admin preview', target: { type: 'section', value: 'ask-andrew' } })
  })

  it('Systems Lab reports only real self-check results', () => {
    const rows = [{ listed: true, attempts: 0, everPassed: false }]
    expect(byId(CC.trainingTools({ ...lockedAccess(), ...base, labRows: rows }), 'systems-lab').meta).toBe('Not started')
    expect(byId(CC.trainingTools({ ...lockedAccess(), ...base, labRows: [{ listed: true, attempts: 2, everPassed: false }] }), 'systems-lab').meta).toBe('Self-check attempted')
    expect(byId(CC.trainingTools({ ...lockedAccess(), ...base, labRows: [{ listed: true, attempts: 2, everPassed: true }] }), 'systems-lab').meta).toBe('1 of 1 self-check passed')
    // unlisted prototype labs are ignored
    expect(byId(CC.trainingTools({ ...lockedAccess(), ...base, labRows: [{ listed: false, attempts: 5, everPassed: true }] }), 'systems-lab').meta).toBe('Not started')
  })

  it('every tile with a destination has a working target type; every other tile is clearly not a control', () => {
    const tools = CC.trainingTools({ ...unlockedAccess(), ...base, dpeTotal: 10, dpeStudied: 1, isAdmin: false })
    tools.forEach((t) => {
      expect(['section', 'href', 'anchor', 'unlock', 'none']).toContain(t.target.type)
      if (t.target.type === 'none') expect(t.ctaLabel).toBeNull()
      else expect(t.ctaLabel).toBeTruthy()
      expect(t.statusLabel).toBeTruthy()
    })
  })

  it('every section a tile can target exists in portal.html (no dead destinations)', () => {
    const tools = [
      ...CC.trainingTools({ ...unlockedAccess(), ...base, dpeTotal: 1, dpeStudied: 0, isAdmin: true }),
    ]
    tools.filter((t) => t.target.type === 'section').forEach((t) => {
      expect(html).toContain(`id="section-${t.target.value}"`)
    })
    expect(html).toContain('id="flightPlanTasks"')
    expect(html).toContain('id="section-free-resources"')
  })
})

/* ───────────────────────── real onboarding code in jsdom ───────────────────────── */
describe('onboarding persistence (real showWelcomeOnboarding() against real markup)', () => {
  let member, updates, updateResult, hooks, track

  function buildEnvironment(initialMember) {
    document.body.innerHTML = onboardingCardHtml() + '<h2 id="welcomeHeading"></h2><p id="welcomeStage"></p>'
    member = { id: 'user-1', name: 'Amelia Earhart', ...initialMember }
    updates = []
    updateResult = { error: null }
    hooks = { renderMyTraining: vi.fn(), renderWelcomeStage: vi.fn(), showSection: vi.fn() }
    track = vi.fn()
    window.apexTrack = track
    const apexSupabase = {
      from: (table) => ({
        update: (values) => ({
          eq: (col, val) => { updates.push({ table, values, col, val }); return Promise.resolve(updateResult) }
        })
      })
    }
    const fnSource = extractFunction(js, 'function showWelcomeOnboarding()')
    // eslint-disable-next-line no-new-func
    const factory = new Function('member', 'apexSupabase', 'firstName', 'renderWelcomeStage', 'renderMyTraining', 'computeTrainingPlan', 'showSection',
      `${fnSource}; return showWelcomeOnboarding;`)
    const run = factory(
      member, apexSupabase, (n) => CC.firstNameOf(n) || '', hooks.renderWelcomeStage, hooks.renderMyTraining,
      () => ({ tasks: [{ label: 'Answer today\'s oral exam question', done: false, go: vi.fn() }] }), hooks.showSection
    )
    run()
  }
  const flush = () => new Promise((r) => setTimeout(r, 0))
  const click = (sel) => document.querySelector(sel).click()

  beforeEach(() => buildEnvironment({}))

  it('shows step 1 for a new student with accessible grouping and unselected options', () => {
    expect(document.getElementById('welcomeOnboardingCard').hidden).toBe(false)
    expect(document.getElementById('welcomeOnboardingStep1').hidden).toBe(false)
    expect(document.getElementById('welcomeOnboardingStep2').hidden).toBe(true)
    const group = document.querySelector('[role="group"][aria-labelledby="onboardingStageLabel"]')
    expect(group).not.toBeNull()
    document.querySelectorAll('[data-onboarding-stage] .cc-option').forEach((b) => {
      expect(b.getAttribute('aria-pressed')).toBe('false')
      expect(b.tagName).toBe('BUTTON')
    })
  })

  it('saves the training stage to profiles.training_stage, marks the selection, and advances only after the write succeeds', async () => {
    click('[data-onboarding-stage] [data-value="pre_solo"]')
    expect(document.querySelector('[data-onboarding-stage] [data-value="pre_solo"]').getAttribute('aria-pressed')).toBe('true')
    expect(document.getElementById('welcomeOnboardingStep2').hidden).toBe(true)
    await flush()
    expect(updates).toEqual([{ table: 'profiles', values: { training_stage: 'pre_solo' }, col: 'id', val: 'user-1' }])
    expect(member.trainingStage).toBe('pre_solo')
    expect(document.getElementById('welcomeOnboardingStep1').hidden).toBe(true)
    expect(document.getElementById('welcomeOnboardingStep2').hidden).toBe(false)
    expect(track).toHaveBeenCalledWith('onboarding_training_goal_saved', { profile_id: 'user-1', training_stage: 'pre_solo' })
    expect(hooks.renderWelcomeStage).toHaveBeenCalled()
    expect(hooks.renderMyTraining).toHaveBeenCalled()
  })

  it('moves keyboard focus to the next question after the stage is saved', async () => {
    click('[data-onboarding-stage] [data-value="pre_solo"]')
    await flush()
    expect(document.activeElement).toBe(document.querySelector('[data-onboarding-focus] .cc-option'))
  })

  it('saves the focus area to profiles.primary_focus_area and presents the first mission', async () => {
    click('[data-onboarding-stage] [data-value="cross_country"]')
    await flush()
    click('[data-onboarding-focus] [data-value="weather"]')
    await flush()
    expect(updates[1]).toEqual({ table: 'profiles', values: { primary_focus_area: 'weather' }, col: 'id', val: 'user-1' })
    expect(member.primaryFocusArea).toBe('weather')
    expect(document.getElementById('welcomeOnboardingStep3').hidden).toBe(false)
    expect(document.getElementById('welcomeOnboardingFirstTaskLabel').textContent).toBe('Answer today\'s oral exam question')
    expect(track).toHaveBeenCalledWith('onboarding_completed', { profile_id: 'user-1', training_stage: 'cross_country', primary_focus_area: 'weather' })
    expect(CC.onboardingState(member)).toBe('complete')
  })

  it('a failed save keeps the step, reverts the selection, announces an error, and does not change member data', async () => {
    updateResult = { error: { message: 'boom' } }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    click('[data-onboarding-stage] [data-value="pre_solo"]')
    await flush()
    spy.mockRestore()
    const err = document.getElementById('welcomeOnboardingError')
    expect(err.hidden).toBe(false)
    expect(err.getAttribute('role')).toBe('alert')
    expect(member.trainingStage).toBeUndefined()
    expect(document.getElementById('welcomeOnboardingStep2').hidden).toBe(true)
    const btn = document.querySelector('[data-onboarding-stage] [data-value="pre_solo"]')
    expect(btn.getAttribute('aria-pressed')).toBe('false')
    expect(btn.disabled).toBe(false)
    expect(track).not.toHaveBeenCalledWith('onboarding_training_goal_saved', expect.anything())
  })

  it('partially onboarded student resumes at the focus question and keeps the earlier answer (nothing re-asked or overwritten)', () => {
    buildEnvironment({ trainingStage: 'written_passed' })
    expect(document.getElementById('welcomeOnboardingStep1').hidden).toBe(true)
    expect(document.getElementById('welcomeOnboardingStep2').hidden).toBe(false)
    expect(updates).toEqual([])
    expect(member.trainingStage).toBe('written_passed')
  })

  it('dismiss hides the card without writing anything, and the hero is re-rendered so it can re-open it', () => {
    click('#welcomeOnboardingDismiss')
    expect(document.getElementById('welcomeOnboardingCard').hidden).toBe(true)
    expect(updates).toEqual([])
    expect(hooks.renderMyTraining).toHaveBeenCalled()
  })

  it('the stored option values are exactly the original onboarding vocabulary', () => {
    const stage = [...document.querySelectorAll('[data-onboarding-stage] [data-value]')].map((b) => b.dataset.value)
    const focus = [...document.querySelectorAll('[data-onboarding-focus] [data-value]')].map((b) => b.dataset.value)
    expect(stage).toEqual(['just_starting', 'pre_solo', 'cross_country', 'preparing_for_written', 'written_passed', 'checkride_preparation'])
    expect(focus).toEqual(['airspace', 'weather', 'aircraft_systems', 'regulations', 'performance', 'weight_balance', 'navigation', 'adm', 'not_sure'])
  })
})

/* ───────────────────────── referral ───────────────────────── */
describe('referral program (real renderReferralPromoBanner() / copyReferralLink())', () => {
  let banner, store

  function runBanner(over = {}) {
    document.body.innerHTML = '<aside id="referralPromoBanner" hidden></aside>'
    banner = document.getElementById('referralPromoBanner')
    const state = { referralCode: 'APEX1234', referrals: [], member: { id: 'u1', checkridePrepUnlocked: false }, ...over }
    const fnSource = extractFunction(js, 'function renderReferralPromoBanner()')
    const localStorageStub = { getItem: (k) => store[k] ?? null }
    // eslint-disable-next-line no-new-func
    const run = new Function('referralCode', 'referrals', 'member', 'referralPromoDismissKey', 'localStorage', 'referralPromoViewTrackedThisSession',
      `${fnSource}; return renderReferralPromoBanner;`)(state.referralCode, state.referrals, state.member, 'apex_referral_promo_dismissed', localStorageStub, false)
    run()
    return banner
  }
  beforeEach(() => { store = {}; window.apexTrack = vi.fn() })

  it('shows for an eligible student with a code, no referrals, no Checkride Prep yet', () => {
    expect(runBanner().hidden).toBe(false)
    expect(window.apexTrack).toHaveBeenCalledWith('referral_promo_banner_viewed', { profile_id: 'u1' })
  })
  it('stays hidden when dismissed, without a code, after a referral exists, or once Checkride Prep is unlocked', () => {
    store.apex_referral_promo_dismissed = '1'
    expect(runBanner().hidden).toBe(true)
    store = {}
    expect(runBanner({ referralCode: null }).hidden).toBe(true)
    expect(runBanner({ referrals: [{ status: 'pending' }] }).hidden).toBe(true)
    expect(runBanner({ member: { id: 'u1', checkridePrepUnlocked: true } }).hidden).toBe(true)
  })

  it('the hidden attribute actually hides the redesigned card (no author display rule overrides it)', () => {
    expect(css).toMatch(/\.cc-referral\[hidden\][^{]*\{\s*display:\s*none;/)
    const tag = html.match(/<aside class="cc-referral"[^>]*>/)[0]
    expect(tag).not.toMatch(/style=/)
  })

  it('copy action still builds the real referral link and fires the unchanged analytics event', async () => {
    const fnSource = extractFunction(js, 'function copyReferralLink(source)')
    const writeText = vi.fn(() => Promise.resolve())
    Object.defineProperty(globalThis.navigator, 'clipboard', { value: { writeText }, configurable: true })
    const toast = vi.fn()
    // eslint-disable-next-line no-new-func
    const copy = new Function('referralCode', 'member', 'toast', `${fnSource}; return copyReferralLink;`)('APEX1234', { id: 'u1' }, toast)
    copy('dashboard_banner')
    expect(window.apexTrack).toHaveBeenCalledWith('referral_link_copied', { profile_id: 'u1', source: 'dashboard_banner' })
    expect(writeText).toHaveBeenCalledWith('https://apexaviationtx.com/contact.html?ref=APEX1234')
    await Promise.resolve(); await Promise.resolve()
    expect(toast).toHaveBeenCalledWith('Referral link copied.')
  })

  it('wiring, ids and reward disclosure are preserved', () => {
    expect(js).toContain("copyReferralLink('dashboard_banner')")
    expect(js).toContain("document.getElementById('referralPromoDismiss')")
    expect(html).toContain('id="referralPromoCopyBtn"')
    expect(html).toContain('id="referralPromoDismiss"')
    expect(html).toMatch(/once a friend enrolls, you get the full Checkride Prep System free/)
    // account-page referral card (ongoing home for referrals) untouched
    expect(html).toContain('id="referralCopyBtn"')
    expect(js).toContain("copyReferralLink('account_page')")
  })
})

/* ───────────────────────── rendered markup (a11y basics) ───────────────────────── */
describe('rendered progress/tool markup', () => {
  function loadRenderers() {
    const start = js.indexOf('var CC_STATUS_TEXT')
    const end = js.indexOf('function renderCommandCenter(plan)')
    const block = js.slice(start, end)
    // eslint-disable-next-line no-new-func
    return new Function(`${block}; return { ccMetricHtml, ccToolHtml, ccMeterHtml };`)()
  }
  const r = loadRenderers()

  function render(htmlString) {
    document.body.innerHTML = htmlString
    return document.body
  }

  it('progress meters expose role, bounds, a name and human-readable value text', () => {
    const body = render(r.ccMeterHtml({ value: 12, max: 40, label: 'ACS tasks with strong evidence' }, 'ACS Mastery'))
    const bar = body.querySelector('[role="progressbar"]')
    expect(bar.getAttribute('aria-label')).toBe('ACS Mastery')
    expect(bar.getAttribute('aria-valuemin')).toBe('0')
    expect(bar.getAttribute('aria-valuemax')).toBe('40')
    expect(bar.getAttribute('aria-valuenow')).toBe('12')
    expect(bar.getAttribute('aria-valuetext')).toBe('12 of 40 ACS tasks with strong evidence')
  })

  it('no meter is drawn without real numbers', () => {
    expect(r.ccMeterHtml(null, 'x')).toBe('')
    expect(r.ccMeterHtml({ value: 0, max: 0 }, 'x')).toBe('')
  })

  it('every metric states its status in text (not color alone), with a heading', () => {
    ;[['locked', 'Locked'], ['not_started', 'Not started'], ['not_enough_data', 'Not enough data'], ['unavailable', 'Unavailable']].forEach(([state, text]) => {
      const body = render(r.ccMetricHtml({ label: 'ACS Mastery', state, value: '—', detail: 'detail' }))
      expect(body.querySelector('h4').textContent).toBe('ACS Mastery')
      expect(body.querySelector('.cc-status').textContent).toContain(text)
    })
  })

  it('interactive tiles are real links/buttons with an accessible name; static tiles are not controls', () => {
    const tools = CC.trainingTools({ ...lockedAccess(), labRows: [], tasks: [task('a')], isAdmin: false })
    const body = render('<ul>' + tools.map(r.ccToolHtml).join('') + '</ul>')
    const items = [...body.querySelectorAll('li')]
    expect(items).toHaveLength(5)
    items.forEach((li) => {
      const control = li.querySelector('a, button')
      const text = li.textContent.replace(/\s+/g, ' ').trim()
      expect(text.length).toBeGreaterThan(10)
      if (control) expect(control.textContent.trim().length).toBeGreaterThan(5)
    })
    // locked DPE tile is a button that opens the unlock flow (not a link into a gated section)
    const dpe = items.find((li) => li.textContent.includes('DPE Question Bank'))
    expect(dpe.querySelector('button[data-cc-action="unlock"]')).not.toBeNull()
    // Ask Andrew is not a control for a student
    const ask = items.find((li) => li.textContent.includes('Ask Andrew'))
    expect(ask.querySelector('a, button')).toBeNull()
    expect(ask.textContent).toContain('Not yet available')
    // Systems Lab is a real same-origin link
    const lab = items.find((li) => li.textContent.includes('Systems Lab'))
    expect(lab.querySelector('a').getAttribute('href')).toBe('/systems-lab/')
  })

  it('escapes injected text in labels', () => {
    const body = render(r.ccMetricHtml({ label: '<img src=x onerror=1>', state: 'locked', value: '"><b>x</b>', detail: '' }))
    expect(body.querySelector('img')).toBeNull()
    expect(body.querySelector('b')).toBeNull()
  })
})

/* ───────────────────────── page structure ───────────────────────── */
describe('dashboard hierarchy (portal.html)', () => {
  const at = (needle) => {
    const i = html.indexOf(needle)
    expect(i, `${needle} missing`).toBeGreaterThan(-1)
    return i
  }
  it('orders: header -> flight plan hero -> progress -> tools -> existing training content -> referral', () => {
    const order = [
      at('class="cc-header"'), at('id="flightPlanHero"'), at('id="trainingProgressOverview"'), at('id="trainingTools"'),
      at('portal-qotd'), at('id="challengeCard"'), at('id="referralPromoBanner"')
    ]
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })
  it('referral sits below the stats at the end of the dashboard section, onboarding sits inside the hero', () => {
    expect(at('id="referralPromoBanner"')).toBeGreaterThan(at('id="statVaultCount"'))
    expect(at('id="referralPromoBanner"')).toBeLessThan(at('id="section-checkride-prep"'))
    const hero = html.slice(at('id="flightPlanHero"'), at('id="trainingProgressOverview"'))
    expect(hero).toContain('id="welcomeOnboardingCard"')
    expect(hero).toContain('id="continueTrainingBtn"')
  })
  it('the old oversized welcome banner and its gradient are gone from the dashboard', () => {
    expect(html).not.toContain('class="portal-welcome"')
  })
  it('heading hierarchy: one h2 for the page, h3 for each major section, no skipped levels in the new blocks', () => {
    const block = html.slice(at('class="cc-header"'), at('id="firstActivationCard"')) + html.slice(at('id="flightPlanHero"'), at('id="readinessPlanCard"'))
    const levels = [...block.matchAll(/<h([2-4])[\s>]/g)].map((m) => Number(m[1]))
    expect(levels[0]).toBe(2)
    levels.forEach((l, i) => { if (i > 0) expect(l - levels[i - 1]).toBeLessThanOrEqual(1) })
  })
  it('hero regions and onboarding are labelled for assistive tech', () => {
    expect(html).toMatch(/<section class="cc-hero" id="flightPlanHero" aria-labelledby="flightPlanHeading">/)
    expect(html).toMatch(/aria-live="polite"/)
    expect(html).toMatch(/id="welcomeOnboardingDismiss" aria-label="Hide setup questions for now"/)
    expect(html).toContain('id="welcomeOnboardingError" role="alert"')
  })
  it('loads the pure module before portal-stable.js', () => {
    expect(html.indexOf('portal-command-center.js')).toBeGreaterThan(-1)
    expect(html.indexOf('portal-command-center.js')).toBeLessThan(html.indexOf('portal-stable.js?'))
  })
})

describe('responsive and accessibility CSS', () => {
  const block = css.slice(css.indexOf('STUDENT TRAINING COMMAND CENTER'))
  it('stacks to one column on phones and two on tablets, with no fixed widths that can overflow', () => {
    expect(block).toMatch(/@media \(max-width: 640px\)[\s\S]*\.cc-progress, \.cc-options \{ grid-template-columns: 1fr; \}/)
    expect(block).toMatch(/@media \(max-width: 1024px\)[\s\S]*\.cc-progress \{ grid-template-columns: repeat\(2/)
    expect(block).toMatch(/\.cc-tools \{[^}]*minmax\(280px, 1fr\)/)
    expect(block).not.toMatch(/[;{]\s*width:\s*\d{3,}px/)
    expect(block).toMatch(/overflow-wrap: anywhere/)
  })
  it('interactive controls have >= 44px targets and visible focus rings', () => {
    expect(block).toMatch(/\.cc-option \{\s*min-height: 44px/)
    expect(block).toMatch(/\.cc-setup__dismiss \{[^}]*width: 44px; height: 44px/)
    expect(block).toMatch(/\.cc-referral__dismiss \{ width: 44px; height: 44px/)
    expect(block).toMatch(/outline: 3px solid var\(--gold-light\)/)
  })
  it('honors reduced motion', () => {
    expect(block).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none/)
    expect(js).toMatch(/prefers-reduced-motion: reduce/)
  })
  it('each cc class that sets display also has a [hidden] rule so hidden elements really hide', () => {
    ;['cc-stage', 'cc-chip', 'cc-note', 'cc-link', 'cc-setup', 'cc-referral', 'cc-hero__why', 'cc-subblock', 'cc-setup__error'].forEach((c) => {
      expect(block).toContain(`.${c}[hidden]`)
    })
  })
  it('text colors on the navy cards keep >= 0.72 alpha white (contrast)', () => {
    const lowAlpha = [...block.matchAll(/(?<![-\w])color: rgba\(255,255,255,(0?\.\d+)\)/g)].map((m) => Number(m[1])).filter((a) => a < 0.7)
    // only the loading placeholder is allowed to be dimmer, and it is still 0.7
    expect(lowAlpha).toEqual([])
  })
  it('selected onboarding option is distinguishable without color (check mark + border + aria-pressed)', () => {
    expect(block).toMatch(/\.cc-option\[aria-pressed="true"\]::before[\s\S]*content: "✓ "/)
  })
})

/* ───────────────────────── access / entitlement preservation ───────────────────────── */
describe('authentication, authorization and entitlement preservation', () => {
  it('gated sections list is unchanged and still enforced in showSection()', () => {
    expect(js).toContain("var GATED_SECTIONS = ['checkride-prep', 'dpe-library', 'ai-dpe-practice', 'scenarios', 'progress', 'vault', 'missions', 'pilot-journey', 'checkride-binder'];")
    expect(js).toContain('if (member && !member.checkridePrepUnlocked && GATED_SECTIONS.indexOf(id) !== -1) {')
    expect(js).toContain("if (id === 'ask-andrew' && member && member.role !== 'admin') id = 'dashboard';")
  })
  it('entitlements still come only from the server-verified get-portal-access result, failing closed', () => {
    const fn = extractFunction(js, 'function loadServerAccess()')
    expect(fn).toContain("'get-portal-access'")
    expect(fn).toContain('member.checkridePrepUnlocked = access.checkridePrep.unlocked === true;')
    expect(fn).toContain('member.hasMembership = access.membership.active === true;')
    expect(fn).toMatch(/member\.checkridePrepUnlocked = false;[\s\S]*member\.hasMembership = false;/)
    expect(extractFunction(js, 'function loadMembershipCapability()')).toContain('member.serverAccessKnown && member.hasMembership === true')
  })
  it('the command center never grants access: it reads member flags and routes through showSection()/openUnlockModal()', () => {
    const cc = read('portal-command-center.js')
    expect(cc).not.toMatch(/checkridePrepUnlocked\s*=|hasMembership\s*=|\.role\s*=|supabase|fetch\(|localStorage/)
    const handler = extractFunction(js, 'function ccHandleAction(e)')
    expect(handler).toContain('openUnlockModal()')
    expect(handler).toContain('showSection(parts[1])')
  })
  it('the new module has no membership/Stripe/checkout code and the 19.99 membership is not surfaced', () => {
    const cc = read('portal-command-center.js')
    expect(cc).not.toMatch(/stripe|checkout|19\.99|subscription|membership/i)
    const dash = html.slice(html.indexOf('id="section-dashboard"'), html.indexOf('id="section-checkride-prep"'))
    expect(dash).not.toMatch(/19\.99/)
  })
  it('student plan tasks keep their original analytics type semantics (no type added to existing tasks)', () => {
    const plan = extractFunction(js, 'function computeTrainingPlan()')
    expect(plan).not.toMatch(/\btype: '(?!ground_school_class|review_queue)/)
    expect(plan.match(/locked: true, go/g)).toHaveLength(2)
  })
  it('only already-existing analytics event names are used by the redesigned render code', () => {
    const rendered = extractFunction(js, 'function renderMyTraining()') + extractFunction(js, 'function showWelcomeOnboarding()')
    const events = new Set([...rendered.matchAll(/apexTrack\('([a-z_]+)'/g)].map((m) => m[1]))
    expect([...events].sort()).toEqual([
      'first_action_presented', 'onboarding_completed', 'onboarding_first_training_started', 'onboarding_focus_area_saved',
      'onboarding_training_goal_saved', 'resume_training_clicked', 'training_plan_action_clicked'
    ])
  })
  it('the portal still redirects unauthenticated visitors (auth guard untouched)', () => {
    expect(js).toContain("window.location.href = 'portal-login.html'")
    expect(js).toContain("'no-session'")
  })
  it('readiness numbers are not recalculated by the redesign: ACS/readiness read the existing snapshot fields only', () => {
    const cc = read('portal-command-center.js')
    expect(cc).toContain('overall_score')
    expect(cc).toContain('strong_task_count')
    expect(cc).toContain('assessable_task_count')
    expect(cc).not.toMatch(/Math\.random|studied\[|DPE_DATA/)
  })
})

describe('snapshot status tracking keeps progress from going stale', () => {
  it('applyReadinessSnapshot re-renders the command center and marks the snapshot ready', () => {
    const fn = extractFunction(js, 'function applyReadinessSnapshot(snapshot)')
    expect(fn).toContain("readinessSnapshotStatus = 'ready'")
    expect(fn).toContain('renderCommandCenter()')
  })
  it('a failed first snapshot load is surfaced as Unavailable, not left as a permanent spinner or a fake zero', () => {
    const fn = extractFunction(js, 'function refreshDashboardReadinessGauge()')
    expect(fn).toContain("readinessSnapshotStatus = 'unavailable'")
    expect(fn).toContain("readinessSnapshotStatus = 'loading'")
  })
  it('dashboard stats and Systems Lab loads re-render the command center', () => {
    expect(extractFunction(js, 'function renderDashboardStats()')).toContain('renderCommandCenter()')
    expect(extractFunction(js, 'function loadSystemsLabAttempts()')).toContain('renderCommandCenter()')
  })
})
