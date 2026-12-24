// AA-UX-002: unified engagement tracking (shared/engagement, site/engagement-*.js,
// portal-stable.js wiring). Covers the issue #401 test plan: kill switch,
// duplicate prevention, no PII, no conversion events from clients,
// web/native dictionary parity, offline replay, and "analytics write
// failure never blocks studying".
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { buildWebCore } from '../../scripts/sync-engagement-web.mjs'

const require = createRequire(import.meta.url)
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8')
const core = require('../../shared/engagement/core.js')
const dictionary = JSON.parse(read('shared/engagement/dictionary.json'))

const USER = '11111111-1111-4111-8111-111111111111'
const ATTEMPT = '33333333-3333-4333-8333-333333333333'

function memoryStorage() {
  const map = new Map()
  return { map, get: (k) => (map.has(k) ? map.get(k) : null), set: (k, v) => { map.set(k, v) } }
}

function makeTracker(overrides = {}) {
  let n = 0
  const inserts = []
  const options = {
    dictionary,
    platform: 'web',
    getMode: () => 'on',
    getProfileId: () => Promise.resolve(USER),
    insert: vi.fn((row) => { inserts.push(row); return Promise.resolve() }),
    storage: memoryStorage(),
    newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
    ...overrides,
  }
  return { tracker: core.createTracker(options), options, inserts }
}

describe('dictionary', () => {
  it('lists every web portal section, and only those', () => {
    const html = read('site/portal.html')
    const sections = [...html.matchAll(/id="section-([a-z0-9-]+)"/g)].map((m) => m[1]).sort()
    expect([...dictionary.events.portal_section_viewed.properties.section.values].sort()).toEqual(sections)
  })

  it('lists every native (app) route pattern, and only those', () => {
    const base = path.join(ROOT, 'mobile-expo/app/(app)')
    const routes = []
    const walk = (dir) => {
      for (const name of readdirSync(dir)) {
        const full = path.join(dir, name)
        if (statSync(full).isDirectory()) { walk(full); continue }
        if (!name.endsWith('.tsx') || name === '_layout.tsx') continue
        const rel = path.relative(base, full).split(path.sep).join('/').replace(/\.tsx$/, '').replace(/\/index$/, '')
        routes.push(rel)
      }
    }
    walk(base)
    expect([...dictionary.events.app_screen_viewed.properties.route.values].sort()).toEqual(routes.sort())
  })

  it('declares no free-text property types and no PII-like property names', () => {
    const banned = /email|name|phone|answer|text|message|transcript|ip|device_id|address/i
    for (const [event, def] of Object.entries(dictionary.events)) {
      for (const [prop, spec] of Object.entries(def.properties)) {
        expect(['enum', 'boolean', 'integer', 'slug', 'uuid'], `${event}.${prop}`).toContain(spec.type)
        expect(prop, `${event}.${prop}`).not.toMatch(banned)
      }
      for (const req of def.required) expect(def.properties, `${event} requires ${req}`).toHaveProperty(req)
      for (const key of def.dedupe.keys) expect(def.properties, `${event} dedupes on ${key}`).toHaveProperty(key)
    }
  })

  it('has no client-emittable purchase, checkout or registration event', () => {
    for (const [event, def] of Object.entries(dictionary.events)) {
      if (def.source !== 'client') continue
      expect(event).not.toMatch(/purchase|checkout|registration|conversion|refund/)
    }
    expect(dictionary.events.purchase_verified.source).toBe('server_derived')
  })
})

describe('core: validation and privacy', () => {
  it('drops undeclared properties (answers, emails, names never leave the device)', () => {
    const res = core.validateEvent(dictionary, 'practice_session_completed', {
      mode: 'checkride', attempt_id: ATTEMPT, answer: 'Four forces', email: 'x@y.z', full_name: 'Pilot',
    })
    expect(res).toEqual({ ok: true, properties: { mode: 'checkride', attempt_id: ATTEMPT } })
  })

  it('rejects free text or an email in a slug field instead of sending it', () => {
    expect(core.validateEvent(dictionary, 'learning_content_started', { content_type: 'module_workbook', content_id: 'my notes here' }).ok).toBe(false)
    expect(core.validateEvent(dictionary, 'learning_content_started', { content_type: 'module_workbook', content_id: 'pilot@example.com' }).ok).toBe(false)
    expect(core.validateEvent(dictionary, 'learning_content_started', { content_type: 'module_workbook', content_id: 'PPL-M07' }).ok).toBe(true)
  })

  it('rejects unknown events, server-derived events and Systems Lab events', () => {
    expect(core.validateEvent(dictionary, 'purchase_completed', {}).reason).toBe('unknown_event')
    expect(core.validateEvent(dictionary, 'purchase_verified', {}).reason).toBe('not_client_event')
    expect(core.validateEvent(dictionary, 'systems_lab_opened', {}).reason).toBe('not_client_event')
    expect(core.validateEvent(dictionary, 'systems_lab_lesson_completed', {}).reason).toBe('not_client_event')
  })

  it('rejects out-of-enum and out-of-range values and missing required properties', () => {
    expect(core.validateEvent(dictionary, 'portal_section_viewed', { section: 'not-a-section', entry: 'nav' }).ok).toBe(false)
    expect(core.validateEvent(dictionary, 'practice_session_started', { mode: 'adhoc', question_count: 500 }).ok).toBe(false)
    expect(core.validateEvent(dictionary, 'practice_session_completed', { mode: 'adhoc' }).reason).toBe('missing_property:attempt_id')
  })

  it('unknown modes resolve to off', () => {
    expect(core.resolveMode(undefined)).toBe('off')
    expect(core.resolveMode('ON')).toBe('off')
    expect(core.resolveMode('dry_run')).toBe('dry_run')
  })
})

describe('core: tracker', () => {
  it("mode 'off' touches neither storage nor network", async () => {
    const storage = { get: vi.fn(), set: vi.fn() }
    const getProfileId = vi.fn()
    const { tracker, options } = makeTracker({ getMode: () => 'off', storage, getProfileId })
    await expect(tracker.track('portal_section_viewed', { section: 'dashboard', entry: 'initial' })).resolves.toBe('skipped:off')
    expect(options.insert).not.toHaveBeenCalled()
    expect(getProfileId).not.toHaveBeenCalled()
    expect(storage.get).not.toHaveBeenCalled()
    expect(storage.set).not.toHaveBeenCalled()
  })

  it('dry_run logs but never inserts', async () => {
    const log = vi.fn()
    const { tracker, options } = makeTracker({ getMode: () => 'dry_run', log })
    await expect(tracker.track('paywall_viewed', { surface: 'web_unlock_modal' })).resolves.toBe('dry_run')
    expect(options.insert).not.toHaveBeenCalled()
    expect(log).toHaveBeenCalled()
  })

  it('adds common properties and uses the signed-in profile id', async () => {
    const { tracker, inserts } = makeTracker()
    await tracker.track('next_action_shown', { rule_id: 'daily_question', action_type: 'daily_question', surface: 'web_home_primary' })
    expect(inserts[0]).toMatchObject({ event_name: 'next_action_shown', profile_id: USER })
    expect(inserts[0].properties).toMatchObject({ schema_version: 1, platform: 'web', session_id: tracker.sessionId })
    expect(inserts[0].properties.client_event_id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('dedupes per session, per consecutive repeat and persistently', async () => {
    const storage = memoryStorage()
    const { tracker, inserts } = makeTracker({ storage })
    await tracker.track('portal_section_viewed', { section: 'progress', entry: 'nav' })
    await tracker.track('portal_section_viewed', { section: 'progress', entry: 'in_app' })
    await tracker.track('next_action_clicked', { rule_id: 'rapid_fire', action_type: 'practice', surface: 'web_home_primary' })
    await tracker.track('next_action_clicked', { rule_id: 'rapid_fire', action_type: 'practice', surface: 'web_home_primary' })
    await tracker.track('practice_session_completed', { mode: 'checkride', attempt_id: ATTEMPT })
    expect(inserts.map((r) => r.event_name)).toEqual(['portal_section_viewed', 'next_action_clicked', 'next_action_clicked', 'practice_session_completed'])

    // A new page load (new tracker, same localStorage) must not re-count the completion.
    const second = makeTracker({ storage })
    await expect(second.tracker.track('practice_session_completed', { mode: 'checkride', attempt_id: ATTEMPT })).resolves.toBe('skipped:duplicate')
    await expect(second.tracker.track('portal_section_viewed', { section: 'progress', entry: 'initial' })).resolves.toBe('sent')

    const nativeLike = makeTracker({ platform: 'ios' })
    await nativeLike.tracker.track('app_screen_viewed', { route: 'practice' })
    await expect(nativeLike.tracker.track('app_screen_viewed', { route: 'practice' })).resolves.toBe('skipped:duplicate')
    await expect(nativeLike.tracker.track('app_screen_viewed', { route: 'acs' })).resolves.toBe('sent')
    await expect(nativeLike.tracker.track('app_screen_viewed', { route: 'practice' })).resolves.toBe('sent')
  })

  it('caps events per session', async () => {
    const { tracker, inserts } = makeTracker()
    const cap = dictionary.limits.max_events_per_session
    for (let i = 0; i < cap + 5; i++) {
      await tracker.track('next_action_clicked', { rule_id: 'rapid_fire', action_type: 'practice', surface: 'web_home_primary' })
    }
    expect(inserts).toHaveLength(cap)
  })

  it('never rejects or throws when auth, storage or insert fail', async () => {
    const broken = makeTracker({
      getProfileId: () => { throw new Error('auth') },
      storage: { get: () => { throw new Error('storage') }, set: () => { throw new Error('storage') } },
      insert: () => { throw new Error('insert') },
    })
    await expect(broken.tracker.track('paywall_viewed', { surface: 'web_unlock_modal' })).resolves.toMatch(/^skipped:/)
    await expect(broken.tracker.track('practice_session_completed', { mode: 'adhoc', attempt_id: ATTEMPT })).resolves.toMatch(/^skipped:/)
    const rejecting = makeTracker({ insert: () => Promise.reject(new Error('500')) })
    await expect(rejecting.tracker.track('paywall_viewed', { surface: 'web_unlock_modal' })).resolves.toBe('skipped:insert_failed')
  })

  it('skips signed-out users rather than sending anonymous rows', async () => {
    const { tracker, options } = makeTracker({ getProfileId: () => Promise.resolve(null) })
    await expect(tracker.track('paywall_viewed', { surface: 'web_unlock_modal' })).resolves.toBe('skipped:signed_out')
    expect(options.insert).not.toHaveBeenCalled()
  })
})

describe('core: offline replay', () => {
  it('replays queued rows once, only for the same profile, and drops expired rows', async () => {
    const storage = memoryStorage()
    let clock = 1_000_000
    let online = false
    const inserts = []
    let profile = USER
    const options = {
      platform: 'ios', storage, queueEnabled: true, now: () => clock,
      getProfileId: () => Promise.resolve(profile),
      insert: (row) => (online ? (inserts.push(row), Promise.resolve()) : Promise.reject(new Error('offline'))),
    }
    const { tracker } = makeTracker(options)
    await expect(tracker.track('app_screen_viewed', { route: 'oral' })).resolves.toBe('queued')
    await expect(tracker.track('app_screen_viewed', { route: 'acs' })).resolves.toBe('queued')

    profile = '44444444-4444-4444-8444-444444444444'
    online = true
    expect(await tracker.flush()).toBe(0)
    expect(JSON.parse(storage.map.get('apx_eng_queue_v1'))).toHaveLength(2)

    profile = USER
    expect(await tracker.flush()).toBe(2)
    expect(await tracker.flush()).toBe(0)
    expect(inserts.map((r) => r.properties.route)).toEqual(['oral', 'acs'])

    online = false
    await tracker.track('app_screen_viewed', { route: 'library' })
    clock += (dictionary.limits.offline_queue_max_age_hours + 1) * 3600000
    online = true
    expect(await tracker.flush()).toBe(0)
    expect(JSON.parse(storage.map.get('apx_eng_queue_v1'))).toEqual([])
  })
})

describe('core: server answers (AA-UX-003, v187)', () => {
  const pgError = (code) => Object.assign(new Error('pg ' + code), { code })

  it('treats a unique client_event_id violation as already delivered, live and on replay', async () => {
    const storage = memoryStorage()
    let answer = pgError('08006') // connection failure: retryable
    const { tracker } = makeTracker({ platform: 'ios', storage, queueEnabled: true, insert: () => Promise.reject(answer) })
    await expect(tracker.track('app_screen_viewed', { route: 'oral' })).resolves.toBe('queued')
    answer = pgError('23505') // the first attempt had actually been stored
    expect(await tracker.flush()).toBe(1)
    expect(JSON.parse(storage.map.get('apx_eng_queue_v1'))).toEqual([])
    await expect(tracker.track('app_screen_viewed', { route: 'acs' })).resolves.toBe('sent')
  })

  it('drops rows the server permanently refuses instead of retrying them for a week', async () => {
    const storage = memoryStorage()
    let answer = pgError('08006')
    const { tracker } = makeTracker({ platform: 'ios', storage, queueEnabled: true, insert: () => Promise.reject(answer) })
    await tracker.track('app_screen_viewed', { route: 'oral' })
    answer = pgError('42501') // RLS refusal
    expect(await tracker.flush()).toBe(0)
    expect(JSON.parse(storage.map.get('apx_eng_queue_v1'))).toEqual([])
    for (const code of ['42501', '23514', '22P02']) {
      answer = pgError(code)
      await expect(tracker.track('app_screen_viewed', { route: code === '42501' ? 'acs' : code === '23514' ? 'library' : 'index' })).resolves.toBe('skipped:rejected')
    }
    expect(JSON.parse(storage.map.get('apx_eng_queue_v1'))).toEqual([])
  })

  it('keeps retrying ordinary failures (no code, network, 5xx)', async () => {
    const storage = memoryStorage()
    const { tracker } = makeTracker({ platform: 'ios', storage, queueEnabled: true, insert: () => Promise.reject(new Error('offline')) })
    await tracker.track('app_screen_viewed', { route: 'oral' })
    expect(await tracker.flush()).toBe(0)
    expect(JSON.parse(storage.map.get('apx_eng_queue_v1'))).toHaveLength(1)
  })
})

describe('core: Daily Drill semantics (AA-UX-003)', () => {
  const DRILL = '55555555-5555-4555-8555-555555555555'

  it('separates impression, start and completion, each once per drill per device', async () => {
    const storage = memoryStorage()
    const first = makeTracker({ platform: 'ios', storage })
    await expect(first.tracker.track('daily_drill_shown', { drill_id: DRILL, surface: 'native_home', status: 'pending' })).resolves.toBe('sent')
    await expect(first.tracker.track('daily_drill_shown', { drill_id: DRILL, surface: 'native_practice', status: 'pending' })).resolves.toBe('skipped:duplicate')
    await expect(first.tracker.track('daily_drill_started', { drill_id: DRILL })).resolves.toBe('sent')
    // A later app session resuming the same drill is not a new start or impression.
    const later = makeTracker({ platform: 'ios', storage })
    await expect(later.tracker.track('daily_drill_shown', { drill_id: DRILL, surface: 'native_home', status: 'in_progress' })).resolves.toBe('skipped:duplicate')
    await expect(later.tracker.track('daily_drill_started', { drill_id: DRILL })).resolves.toBe('skipped:duplicate')
    await expect(later.tracker.track('daily_drill_completed', { drill_id: DRILL })).resolves.toBe('sent')
    await expect(later.tracker.track('daily_drill_completed', { drill_id: DRILL })).resolves.toBe('skipped:duplicate')
  })

  it('never records an impression for a completed drill, and only from native', async () => {
    const { tracker } = makeTracker({ platform: 'ios' })
    await expect(tracker.track('daily_drill_shown', { drill_id: DRILL, surface: 'native_home', status: 'completed' })).resolves.toBe('skipped:invalid_property:status')
    const web = makeTracker({ platform: 'web' })
    await expect(web.tracker.track('daily_drill_shown', { drill_id: DRILL, surface: 'native_home', status: 'pending' })).resolves.toBe('skipped:platform')
  })
})

describe('proof of no PII in client events (AA-UX-003)', () => {
  const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/
  const COMMON = ['schema_version', 'platform', 'client_event_id', 'session_id', 'app_version']

  function sample(def) {
    const props = {}
    for (const [k, spec] of Object.entries(def.properties)) {
      if (spec.type === 'enum') props[k] = spec.values[0]
      else if (spec.type === 'boolean') props[k] = true
      else if (spec.type === 'integer') props[k] = spec.min ?? 1
      else if (spec.type === 'uuid') props[k] = ATTEMPT
      else props[k] = 'module-1'
    }
    return props
  }

  it('every client event, sent with hostile extras, stores only declared keys of safe types', async () => {
    const clientEvents = Object.entries(dictionary.events).filter(([, d]) => d.source === 'client')
    expect(clientEvents.length).toBeGreaterThanOrEqual(12)
    for (const [name, def] of clientEvents) {
      const { tracker, inserts } = makeTracker({ platform: def.platforms[0] })
      const hostile = { ...sample(def), email: 'student@example.com', answer: 'I think the answer is B', full_name: 'Jane Pilot', notes: 'free text', score: 9 }
      await expect(tracker.track(name, hostile), name).resolves.toBe('sent')
      const row = inserts[0]
      expect(Object.keys(row).sort(), name).toEqual(['event_name', 'profile_id', 'properties'])
      expect(row.profile_id).toBe(USER)
      for (const [k, v] of Object.entries(row.properties)) {
        expect([...Object.keys(def.properties), ...COMMON], `${name}.${k}`).toContain(k)
        expect(typeof v === 'string' ? EMAIL.test(v) : false, `${name}.${k}`).toBe(false)
      }
      expect(JSON.stringify(row), name).not.toMatch(/Jane|answer is|free text|example\.com/)
    }
  })
})

describe('cohort queries: QA/staff exclusion coverage (AA-UX-003)', () => {
  const sql = read('docs/ux/AA-UX-002_COHORT_QUERIES.sql')
  // Q0 is the reusable template, not a query.
  const queries = sql.split(/\n(?=-- Q\d+\. )/).filter((q) => /^-- Q[1-9]\d*\. /.test(q))

  it('every query declares a scope', () => {
    expect(queries.length).toBeGreaterThanOrEqual(12)
    for (const q of queries) expect(q, q.slice(0, 40)).toMatch(/--\s+scope: (raw|students) /)
  })

  it("every 'students' query restricts to students and applies the owner exclusion list", () => {
    const students = queries.filter((q) => /scope: students/.test(q))
    expect(students.length).toBeGreaterThanOrEqual(4)
    for (const q of students) {
      const head = q.slice(0, 40)
      expect(q, head).toMatch(/role = 'student'|analytics_is_excluded/)
      expect(q, head).toMatch(/excluded_profiles|analytics_is_excluded/)
    }
  })

  it('commits no real profile id or email address', () => {
    const ids = sql.match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/gi) || []
    expect(ids).toEqual([])
    expect(sql).not.toMatch(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/)
  })
})

describe('web files', () => {
  it('site/engagement-core.js is the generated copy of shared/engagement', () => {
    expect(read('site/engagement-core.js')).toBe(buildWebCore())
  })

  it("ships with the kill switch 'off' (changing it needs owner approval)", () => {
    expect(read('site/engagement-events.js')).toMatch(/var ENGAGEMENT_MODE = 'off';/)
  })

  it('is first party only: no GA4, Meta or apexTrack calls', () => {
    const src = read('site/engagement-events.js') + read('shared/engagement/core.js')
    expect(src).not.toMatch(/\bgtag\(|\bfbq\(|apexTrack\(|apexTrackStandard\(/)
  })

  it('portal.html loads core and adapter before portal-stable.js', () => {
    const html = read('site/portal.html')
    const idx = (s) => html.indexOf('<script src="' + s)
    expect(idx('portal-supabase.js')).toBeGreaterThan(-1)
    expect(idx('engagement-core.js')).toBeGreaterThan(idx('portal-supabase.js'))
    expect(idx('engagement-events.js')).toBeGreaterThan(idx('engagement-core.js'))
    expect(idx('portal-stable.js')).toBeGreaterThan(idx('engagement-events.js'))
  })

  describe('in a browser (jsdom)', () => {
    beforeEach(() => {
      delete window.apexEngagement
      delete window.ApexEngagementCore
      sessionStorage.clear()
      localStorage.clear()
      window.apexSupabase = { auth: { getSession: vi.fn() }, from: vi.fn() }
    })
    const load = () => {
      // eslint-disable-next-line no-new-func
      new Function(read('site/engagement-core.js'))()
      new Function(read('site/engagement-events.js'))()
    }

    it('is a no-op by default', async () => {
      load()
      expect(window.apexEngagement.mode).toBe('off')
      await expect(window.apexEngagement.track('paywall_viewed', { surface: 'web_unlock_modal' })).resolves.toBe('skipped:off')
      expect(window.apexSupabase.from).not.toHaveBeenCalled()
      expect(window.apexSupabase.auth.getSession).not.toHaveBeenCalled()
    })

    it('?apx_engagement=dry_run logs to the console and never writes', async () => {
      window.history.replaceState(null, '', '/portal.html?apx_engagement=dry_run')
      const info = vi.spyOn(console, 'info').mockImplementation(() => {})
      load()
      expect(window.apexEngagement.mode).toBe('dry_run')
      await expect(window.apexEngagement.track('paywall_viewed', { surface: 'web_unlock_modal' })).resolves.toBe('dry_run')
      expect(info).toHaveBeenCalled()
      expect(window.apexSupabase.from).not.toHaveBeenCalled()
      info.mockRestore()
      window.history.replaceState(null, '', '/portal.html')
    })

    it('has no URL override that turns sending on', () => {
      window.history.replaceState(null, '', '/portal.html?apx_engagement=on')
      load()
      expect(window.apexEngagement.mode).toBe('off')
      window.history.replaceState(null, '', '/portal.html')
    })
  })
})

describe('portal-stable.js wiring', () => {
  const src = read('site/portal-stable.js')
  const calls = [...src.matchAll(/engage\('([a-z_]+)', ([^;]*)\);/g)]

  it('only emits dictionary client events with no score, answer or identity properties', () => {
    expect(calls.length).toBeGreaterThanOrEqual(8)
    for (const [, name, props] of calls) {
      expect(dictionary.events[name]?.source, name).toBe('client')
      expect(props, name).not.toMatch(/score|answer|email|full_name|profile_id/)
    }
  })

  it('counts a practice completion only after the RPC succeeded and was not a replay', () => {
    const i = src.indexOf("engage('practice_session_completed'")
    const guard = src.slice(i - 200, i)
    expect(guard).toContain('!rpcRes.error')
    expect(guard).toContain('!row.already_completed')
  })

  it('counts a module completion only after the attempt row saved', () => {
    const i = src.indexOf("engage('learning_content_completed'")
    const before = src.slice(src.lastIndexOf('if (res.error) {', i), i)
    expect(before).toContain('return;')
  })

  it('records the section actually shown, after the access checks', () => {
    const start = src.indexOf('function showSection(id, entry) {')
    const end = src.indexOf('window.apexShowSection = showSection;', start)
    const body = src.slice(start, end)
    expect(body.indexOf("engage('portal_section_viewed'")).toBeGreaterThan(body.indexOf("if (id === 'ask-andrew'"))
  })

  it('leaves Systems Lab (SL-001) code untouched', () => {
    const labDir = path.join(ROOT, 'site/systems-lab')
    const walk = (d) => readdirSync(d).flatMap((n) => {
      const f = path.join(d, n)
      return statSync(f).isDirectory() ? walk(f) : [f]
    })
    for (const f of walk(labDir).filter((f) => /\.(js|html)$/.test(f))) {
      expect(readFileSync(f, 'utf8'), f).not.toMatch(/apexEngagement|ApexEngagementCore/)
    }
  })
})
