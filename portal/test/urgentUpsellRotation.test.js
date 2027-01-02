// OPS01-R3 lifecycle-email source reconciliation: deterministic regression
// tests for the urgent checkride-prep upsell reservation/rotation feature
// ported into send-lifecycle-emails/index.ts from the live-only v71
// deployed source (see docs/lifecycle-email-reconciliation/). Same
// brace-matching + new Function/AsyncFunction extraction convention as
// emailLifecycle.test.js and globalSendCapAndRecoverySafety.test.js --
// this file is a Deno Edge Function with top-level remote imports that
// can't be imported directly under Node/vitest, so the real logic is
// extracted from the actual source text and executed, not
// hand-reimplemented. No real email, database, or cron is ever touched;
// every supabase/processCheckrideUpsell dependency below is mocked.
import { describe, it, expect, vi, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const LIFECYCLE_PATH = path.join(REPO_ROOT, 'portal/supabase/functions/send-lifecycle-emails/index.ts')
const lifecycleSource = readFileSync(LIFECYCLE_PATH, 'utf8')

function findMatchingBrace(source, openIdx) {
  let depth = 0
  for (let i = openIdx; i < source.length; i++) {
    if (source[i] === '{') depth++
    else if (source[i] === '}') { depth--; if (depth === 0) return i }
  }
  throw new Error('No matching closing brace found')
}

function extractFunctionBody(source, functionMarker) {
  const startIdx = source.indexOf(functionMarker)
  if (startIdx === -1) throw new Error(`Function not found: ${functionMarker}`)
  const braceOpen = source.indexOf('{', startIdx + functionMarker.length - 1)
  const braceClose = findMatchingBrace(source, braceOpen)
  return source.slice(braceOpen + 1, braceClose)
}

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor

// Extracts the whole urgent-upsell reservation block: from the rotation
// sort (`const rotationDay = ...`) through the closing brace of its own
// `for (const profile of rotatedProfiles) { ... }` loop -- i.e. exactly
// the code this reconciliation ported from live v71, not a
// reimplementation of it.
function extractRotationBlock() {
  const startMarker = 'const rotationDay = Math.floor(Date.now() / 86400000)'
  const startIdx = lifecycleSource.indexOf(startMarker)
  if (startIdx === -1) throw new Error('Rotation block start marker not found')
  const loopMarker = 'for (const profile of rotatedProfiles) {'
  const loopIdx = lifecycleSource.indexOf(loopMarker, startIdx)
  if (loopIdx === -1) throw new Error('Rotation loop marker not found after rotation sort')
  const braceOpen = lifecycleSource.indexOf('{', loopIdx)
  const braceClose = findMatchingBrace(lifecycleSource, braceOpen)
  return lifecycleSource.slice(startIdx, braceClose + 1).replace(/: any\b/g, '')
}
const rotationBlockSource = extractRotationBlock()
// Sanity check at module load: fail loudly (not with a confusing syntax
// error deep in a test) if the ported block's shape ever changes.
if (!rotationBlockSource.includes('results.urgent_upsell_sent >= 3')) {
  throw new Error('Rotation block extraction did not capture the expected reserved-slot check -- update the markers above')
}

function buildRotationRunner({ successCap = 1000, failureCap = 1000 } = {}) {
  const preamble = `
    const GLOBAL_SEND_SUCCESS_CAP = ${successCap}
    const GLOBAL_SEND_FAILURE_CAP = ${failureCap}
    const member = {}
  `
  const run = new AsyncFunction('supabase', 'profiles', 'results', 'processCheckrideUpsell', `${preamble}\n${rotationBlockSource}`)
  return (supabase, profiles, results, mock) =>
    run(supabase, profiles, results, (sb, _member, profile, res) => mock(sb, profile, res))
}

function freshResults(sendBudget) {
  return { checkride_upsell: 0, errors: [], __sendBudget: sendBudget }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Urgent checkride-prep upsell reservation: eligibility filtering', () => {
  const runRotation = buildRotationRunner()

  function alwaysSends() {
    return vi.fn(async (_supabase, _profile, results) => { results.checkride_upsell++ })
  }

  it('skips a profile with no email', async () => {
    const mock = alwaysSends()
    const results = freshResults()
    await runRotation({}, [{ id: '1', checkride_timing: 'within_14_days' }], results, mock)
    expect(mock).not.toHaveBeenCalled()
    expect(results.urgent_upsell_attempted).toBe(0)
  })

  it('skips a profile with email_marketing_opt_out set', async () => {
    const mock = alwaysSends()
    const results = freshResults()
    await runRotation({}, [{ id: '1', email: 'a@example.com', email_marketing_opt_out: true, checkride_timing: 'within_14_days' }], results, mock)
    expect(mock).not.toHaveBeenCalled()
  })

  it('skips a profile that has already unlocked Checkride Prep', async () => {
    const mock = alwaysSends()
    const results = freshResults()
    await runRotation({}, [{ id: '1', email: 'a@example.com', checkride_prep_unlocked: true, checkride_timing: 'within_14_days' }], results, mock)
    expect(mock).not.toHaveBeenCalled()
  })

  it('skips a profile outside the within_14_days/within_30_days reservation window', async () => {
    const mock = alwaysSends()
    const results = freshResults()
    await runRotation({}, [
      { id: '1', email: 'a@example.com', checkride_timing: 'within_60_days' },
      { id: '2', email: 'b@example.com', checkride_timing: 'not_scheduled' },
      { id: '3', email: 'c@example.com', checkride_timing: null },
    ], results, mock)
    expect(mock).not.toHaveBeenCalled()
    expect(results.urgent_upsell_attempted).toBe(0)
  })

  it('attempts an eligible within_14_days profile and an eligible within_30_days profile', async () => {
    const mock = alwaysSends()
    const results = freshResults()
    await runRotation({}, [
      { id: '1', email: 'a@example.com', checkride_timing: 'within_14_days' },
      { id: '2', email: 'b@example.com', checkride_timing: 'within_30_days' },
    ], results, mock)
    expect(mock).toHaveBeenCalledTimes(2)
    expect(results.urgent_upsell_attempted).toBe(2)
    expect(results.urgent_upsell_sent).toBe(2)
  })
})

describe('Urgent checkride-prep upsell reservation: reserved send-slot allocation', () => {
  const runRotation = buildRotationRunner()

  it('stops after 3 successful sends even with far more eligible profiles', async () => {
    const mock = vi.fn(async (_supabase, _profile, results) => { results.checkride_upsell++ })
    const results = freshResults()
    const profiles = Array.from({ length: 10 }, (_, i) => ({ id: String(i), email: `p${i}@example.com`, checkride_timing: 'within_14_days' }))
    await runRotation({}, profiles, results, mock)
    expect(results.urgent_upsell_sent).toBe(3)
    expect(results.urgent_upsell_attempted).toBe(3)
    expect(mock).toHaveBeenCalledTimes(3)
  })

  it('does not stop at 3 when processCheckrideUpsell never actually converts an attempt into a send (e.g. every profile is already mid-schedule and not due) -- only SENDS are capped, not attempts', async () => {
    // Simulates every eligible profile hitting processCheckrideUpsell's own
    // internal "not due yet" / hasMilestoneFired no-op path: the real
    // function returns without incrementing results.checkride_upsell.
    const mock = vi.fn(async () => {})
    const results = freshResults()
    const profiles = Array.from({ length: 7 }, (_, i) => ({ id: String(i), email: `p${i}@example.com`, checkride_timing: 'within_14_days' }))
    await runRotation({}, profiles, results, mock)
    expect(results.urgent_upsell_sent).toBe(0)
    expect(results.urgent_upsell_attempted).toBe(7)
    expect(mock).toHaveBeenCalledTimes(7)
  })
})

describe('Urgent checkride-prep upsell reservation: global send-cap / resource-limit early exit', () => {
  const runRotation = buildRotationRunner({ successCap: 5, failureCap: 5 })

  it('never attempts a single profile when the global success cap is already exhausted', async () => {
    const mock = vi.fn(async (_supabase, _profile, results) => { results.checkride_upsell++ })
    const results = freshResults({ successes: 5, failures: 0 })
    const profiles = [{ id: '1', email: 'a@example.com', checkride_timing: 'within_14_days' }]
    await runRotation({}, profiles, results, mock)
    expect(mock).not.toHaveBeenCalled()
    expect(results.urgent_upsell_attempted).toBe(0)
  })

  it('never attempts a single profile when the global failure cap is already exhausted', async () => {
    const mock = vi.fn(async (_supabase, _profile, results) => { results.checkride_upsell++ })
    const results = freshResults({ successes: 0, failures: 5 })
    const profiles = [{ id: '1', email: 'a@example.com', checkride_timing: 'within_14_days' }]
    await runRotation({}, profiles, results, mock)
    expect(mock).not.toHaveBeenCalled()
  })

  it('stops mid-run the moment the budget crosses the cap, so it never over-processes the remaining eligible backlog (the same resource-limit rationale as the Stage 5 fix)', async () => {
    const results = freshResults({ successes: 4, failures: 0 })
    // Each simulated send pushes the shared budget over the cap after the
    // first one -- the loop must break before touching the 2nd/3rd profile.
    const mock = vi.fn(async (_supabase, _profile, r) => {
      r.checkride_upsell++
      r.__sendBudget.successes++
    })
    const profiles = Array.from({ length: 5 }, (_, i) => ({ id: String(i), email: `p${i}@example.com`, checkride_timing: 'within_14_days' }))
    await runRotation({}, profiles, results, mock)
    expect(mock).toHaveBeenCalledTimes(1)
    expect(results.urgent_upsell_attempted).toBe(1)
  })
})

describe('Urgent checkride-prep upsell reservation: daily rotation / anti-starvation', () => {
  const runRotation = buildRotationRunner()

  it('within_14_days profiles always win the reservation over within_30_days profiles, regardless of rotation day', async () => {
    const seenOrder = []
    const mock = vi.fn(async (_supabase, profile, results) => { seenOrder.push(profile.checkride_timing); results.checkride_upsell++ })
    const results = freshResults()
    const profiles = [
      { id: 'a', email: 'a@example.com', checkride_timing: 'within_30_days' },
      { id: 'b', email: 'b@example.com', checkride_timing: 'within_14_days' },
      { id: 'c', email: 'c@example.com', checkride_timing: 'within_30_days' },
      { id: 'd', email: 'd@example.com', checkride_timing: 'within_14_days' },
    ]
    await runRotation({}, profiles, results, mock)
    // Only 3 slots and 2 within_14_days + 2 within_30_days profiles: both
    // within_14_days profiles must be processed before the single
    // within_30_days slot that's left.
    expect(seenOrder.slice(0, 2).sort()).toEqual(['within_14_days', 'within_14_days'])
  })

  it('which eligible profiles fill the 3 reserved slots changes across different rotation days -- it is not a fixed ascending-id order', async () => {
    // Realistic (longer, non-sequential-looking) ids -- the rotation hash
    // mixes in every character of the id, so single-digit ids like '0'..'7'
    // barely perturb the seed and under-represent real UUID-shaped ids.
    const profiles = Array.from({ length: 8 }, (_, i) => ({ id: `profile-${i}-uuid-aaaa-bbbb-cccc`, email: `p${i}@example.com`, checkride_timing: 'within_14_days' }))

    async function runOnDay(daySeed) {
      vi.spyOn(Date, 'now').mockReturnValue(daySeed * 86400000)
      const processed = []
      const mock = vi.fn(async (_supabase, profile, results) => { processed.push(profile.id); results.checkride_upsell++ })
      const results = freshResults()
      await runRotation({}, profiles, results, mock)
      vi.restoreAllMocks()
      return processed
    }

    const day1 = await runOnDay(19700)
    const day2 = await runOnDay(19999)
    const day3 = await runOnDay(20500)

    expect(day1).toHaveLength(3)
    expect(day2).toHaveLength(3)
    // Across these three sampled days, the set of 3 winning ids must not
    // be identical every time -- a fixed ascending-id order (e.g. always
    // ['0','1','2']) would fail this, which is exactly the starvation bug
    // the daily rotation exists to prevent.
    const allIdentical = [day1, day2, day3].every((d) => JSON.stringify([...d].sort()) === JSON.stringify([...day1].sort()))
    expect(allIdentical).toBe(false)
  })
})

describe('Urgent checkride-prep upsell reservation: unsubscribe/suppression enforcement', () => {
  const runRotation = buildRotationRunner()

  it('never calls processCheckrideUpsell for an opted-out profile even when every other eligibility rule is met and slots remain open', async () => {
    const mock = vi.fn(async (_supabase, _profile, results) => { results.checkride_upsell++ })
    const results = freshResults()
    const profiles = [
      { id: '1', email: 'opted-out@example.com', email_marketing_opt_out: true, checkride_timing: 'within_14_days' },
      { id: '2', email: 'eligible@example.com', checkride_timing: 'within_14_days' },
    ]
    await runRotation({}, profiles, results, mock)
    expect(mock).toHaveBeenCalledTimes(1)
    expect(mock.mock.calls[0][1].email).toBe('eligible@example.com')
  })
})

// --- Duplicate-send prevention / interaction with the main per-profile
// loop's own (non-urgent) call to the same processCheckrideUpsell, using
// the REAL extracted function, not a mock. ---
describe('Urgent checkride-prep upsell reservation: duplicate-send prevention against the main loop\'s own call', () => {
  const processCheckrideUpsellMarker = 'async function processCheckrideUpsell(supabase: any, data: MemberData, profile: any, results: any) {'
  const rawBody = extractFunctionBody(lifecycleSource, processCheckrideUpsellMarker)
  const body = rawBody.replace(/: PricingPreview/g, '')
  expect(body.length).toBeGreaterThan(0)

  // The real write helpers, extracted the same way -- this test is about
  // proving the ACTUAL dedup mechanism (a sent stage is recorded both in
  // portal_events and in the run's loaded history) prevents a duplicate
  // send, not a hand-reimplementation of it.
  const helper = name => extractFunctionBody(lifecycleSource, `async function ${name}(supabase: any, data: MemberData, profileId: string, type: string) {`)

  function buildProcessCheckrideUpsell() {
    const preamble = `
      const CHECKRIDE_TIMING_SCHEDULES = {
        within_14_days: [1, 3, 6],
        within_30_days: [1, 3, 7, 12],
        within_60_days: [1, 3, 7, 14],
        more_than_60_days: [1, 7, 21],
        not_scheduled: [1, 14, 30],
      }
      const DEFAULT_UPSELL_TIMING_BUCKET = 'within_60_days'
      // Feature off for this test -- not exercising the New Member
      // Activation deferral window here, only the day-schedule dedup.
      function isEligibleForActivationSequence() { return false }
      function checkrideUpsellSubject() { return 'subject' }
      function emailTemplateCheckrideUpsell() { return '<p>template</p>' }
      async function logEmail(supabase, data, profileId, type) { ${helper('logEmail')} }
      async function logEvent(supabase, data, profileId, type) { ${helper('logEvent')} }
      async function markMilestoneSent(supabase, data, profileId, type) { ${helper('markMilestoneSent')} }
      async function sendEmail(supabase, results, to, subject, contentHtml, options) {
        return supabase.__sendEmail(supabase, results, to, subject, contentHtml, options)
      }
    `
    const run = new AsyncFunction('supabase', 'data', 'profile', 'results', `${preamble}\n${body}`)
    return (supabase, profile, results) => run(supabase, supabase.__data, profile, results)
  }

  function makeMockSupabase() {
    const portalEvents = new Set() // profile_id + ':' + event_type
    const sendCalls = []
    return {
      rpc: async (fnName) => {
        if (fnName === 'get_checkride_prep_pricing') return { data: [{ tier: 'standard', amount_cents: 2900, founding_seats_remaining: 0, launch_expires_at: null }], error: null }
        throw new Error(`Unexpected rpc: ${fnName}`)
      },
      from: () => ({ insert: () => Promise.resolve({ error: null }) }),
      __data: {
        hasEvent: (profileId, type) => portalEvents.has(`${profileId}:${type}`),
        addEvent: (profileId, type) => portalEvents.add(`${profileId}:${type}`),
        addEmail: () => {},
      },
      // Real sendEmail() tracks the global cap on `budget.successes`, not
      // on results.checkride_upsell -- that counter is incremented by
      // processCheckrideUpsell itself, once, after a successful send. Do
      // not double-count it here.
      __sendEmail: async (_supabase, _results, _to, _subject, _contentHtml) => {
        sendCalls.push(_to)
        return { error: null }
      },
      _sendCalls: sendCalls,
    }
  }

  it('a profile the urgent-upsell loop already fully handled is a safe no-op when the main loop calls processCheckrideUpsell again for the same profile later in the same run', async () => {
    const run = buildProcessCheckrideUpsell()
    const supabase = makeMockSupabase()
    const results = { checkride_upsell: 0, errors: [] }
    const profile = { id: 'member-1', email: 'member1@example.com', checkride_timing: 'within_14_days', created_at: new Date(Date.now() - 10 * 86400000).toISOString() }

    // 1) Urgent-upsell reservation loop's call.
    await run(supabase, profile, results)
    expect(results.checkride_upsell).toBe(1)
    expect(supabase._sendCalls).toHaveLength(1)

    // 2) The main per-profile loop's own (separate) call to the exact
    // same function for the exact same profile, later in the same run --
    // must NOT send a second email. hasMilestoneFired now finds the
    // portal_events row the first call just wrote.
    await run(supabase, profile, results)
    expect(results.checkride_upsell).toBe(1)
    expect(supabase._sendCalls).toHaveLength(1)
  })

  it('two different eligible profiles each still get exactly one send -- the dedup is keyed per-profile, not a global single-send gate', async () => {
    const run = buildProcessCheckrideUpsell()
    const supabase = makeMockSupabase()
    const results = { checkride_upsell: 0, errors: [] }
    const profileA = { id: 'member-a', email: 'a@example.com', checkride_timing: 'within_14_days', created_at: new Date(Date.now() - 10 * 86400000).toISOString() }
    const profileB = { id: 'member-b', email: 'b@example.com', checkride_timing: 'within_14_days', created_at: new Date(Date.now() - 10 * 86400000).toISOString() }

    await run(supabase, profileA, results)
    await run(supabase, profileB, results)
    expect(results.checkride_upsell).toBe(2)
    expect(supabase._sendCalls.sort()).toEqual(['a@example.com', 'b@example.com'])
  })
})

// --- Template rendering identity: the urgent-upsell reservation loop and
// the main loop both call the exact same processCheckrideUpsell (and, by
// extension, the exact same checkrideUpsellSubject/
// emailTemplateCheckrideUpsell) -- there is no second, forked copy of any
// of these for the urgent-upsell path to drift from. ---
describe('Urgent checkride-prep upsell reservation: template rendering identity', () => {
  it('there is exactly one processCheckrideUpsell definition in the file (both call sites share it, no forked copy)', () => {
    const matches = lifecycleSource.match(/async function processCheckrideUpsell\(/g) || []
    expect(matches).toHaveLength(1)
  })

  it('there is exactly one checkrideUpsellSubject and one emailTemplateCheckrideUpsell definition', () => {
    expect((lifecycleSource.match(/function checkrideUpsellSubject\(/g) || [])).toHaveLength(1)
    expect((lifecycleSource.match(/function emailTemplateCheckrideUpsell\(/g) || [])).toHaveLength(1)
  })

  it('both call sites invoke processCheckrideUpsell with the identical argument shape (supabase, profile, results)', () => {
    const calls = lifecycleSource.match(/await processCheckrideUpsell\([^)]*\)/g) || []
    expect(calls).toHaveLength(2)
    for (const call of calls) {
      expect(call).toBe('await processCheckrideUpsell(supabase, member, profile, results)')
    }
  })
})
