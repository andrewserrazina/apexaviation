// AA-UX-003 (#404) step 8: non-writing engagement analytics dry run.
//
// Loads the REAL shipped web scripts (site/engagement-core.js and
// site/engagement-events.js) in jsdom, exactly as portal.html loads them,
// with a recording stand-in for the Supabase client and for fetch, then:
//   1. checks the kill switch: the default is off, ?apx_engagement=on cannot
//      turn sending on, ?apx_engagement=dry_run only logs;
//   2. fires every web event in the dictionary with a valid payload plus
//      hostile extra fields (email, name, answer text, score, profile id);
//   3. fires every native event through the same core with platform ios;
//   4. checks dedupe and the per-session rate cap;
//   5. asserts that NOTHING was written: no Supabase table call, no insert,
//      no fetch, no auth lookup.
//
// Run: node scripts/engagement-dry-run.mjs  (prints a Markdown report;
// exits 1 if any check fails). portal/test/engagementDryRun.test.js runs
// the same function in CI.
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(path.join(REPO, 'portal', 'package.json'))
const read = (rel) => readFileSync(path.join(REPO, rel), 'utf8')

const HOSTILE = {
  email: 'student@example.com',
  name: 'Alex Student',
  answer_text: 'the static port is blocked',
  notes: 'my medical history',
  score: 87,
  profile_id: '6f1c1b1e-2222-4000-8000-000000000002',
}
const HOSTILE_VALUES = Object.values(HOSTILE).map(String)
// A hostile field leaks if its key survives or any stored value equals one
// of the hostile values (exact match: random ids can contain "87").
const leaks = (data) => [
  ...Object.keys(HOSTILE).filter((k) => k in data),
  ...Object.values(data).map(String).filter((v) => HOSTILE_VALUES.includes(v)),
]
const COMMON = ['schema_version', 'platform', 'client_event_id', 'session_id', 'app_version']

function exampleValue(spec) {
  switch (spec.type) {
    case 'enum': return spec.values[0]
    case 'boolean': return true
    case 'integer': return Math.max(spec.min ?? 0, 1)
    case 'uuid': return '0b6f7c1e-3333-4000-8000-000000000003'
    case 'slug': return 'example-slug'
    default: throw new Error('unknown property type ' + spec.type)
  }
}
function examplePayload(def) {
  const props = {}
  for (const [key, spec] of Object.entries(def.properties || {})) props[key] = exampleValue(spec)
  return { ...props, ...HOSTILE }
}

function loadWeb(url) {
  const { JSDOM } = require('jsdom')
  const writes = []
  const logs = []
  const dom = new JSDOM('<!DOCTYPE html><body></body>', { url, runScripts: 'outside-only' })
  const w = dom.window
  w.console.info = (message, data) => logs.push({ message, data })
  w.fetch = (...args) => { writes.push({ kind: 'fetch', args: String(args[0]) }); return Promise.resolve({ ok: true }) }
  w.apexSupabase = {
    from: (table) => { writes.push({ kind: 'table', table }); return { insert: (row) => { writes.push({ kind: 'insert', table, row }); return Promise.resolve({}) } } },
    auth: { getSession: () => { writes.push({ kind: 'auth' }); return Promise.resolve({ data: { session: { user: { id: HOSTILE.profile_id } } } }) } },
  }
  w.eval(read('site/engagement-core.js'))
  w.eval(read('site/engagement-events.js'))
  return { w, writes, logs }
}

export async function runDryRun() {
  const dictionary = JSON.parse(read('shared/engagement/dictionary.json'))
  const checks = []
  const check = (name, ok, detail = '') => checks.push({ name, ok: Boolean(ok), detail })
  const allWrites = []
  const sourceSwitch = /var ENGAGEMENT_MODE = '([a-z_]+)';/.exec(read('site/engagement-events.js'))?.[1]
  check('shipped web kill switch is off', sourceSwitch === 'off', `ENGAGEMENT_MODE = '${sourceSwitch}'`)

  // 1. Kill switch behaviour.
  {
    const off = loadWeb('https://apexaviationtx.com/portal.html')
    const r = await off.w.apexEngagement.track('portal_section_viewed', { section: 'dashboard', entry: 'direct' })
    check('default mode is off and does nothing', off.w.apexEngagement.mode === 'off' && r === 'skipped:off', `mode=${off.w.apexEngagement.mode}, result=${r}`)
    allWrites.push(...off.writes)
    const on = loadWeb('https://apexaviationtx.com/portal.html?apx_engagement=on')
    check('?apx_engagement=on cannot turn sending on', on.w.apexEngagement.mode === 'off', `mode=${on.w.apexEngagement.mode}`)
    allWrites.push(...on.writes)
  }

  // 2. Every web event, dry run.
  const web = loadWeb('https://apexaviationtx.com/portal.html?apx_engagement=dry_run')
  check('?apx_engagement=dry_run selects dry_run', web.w.apexEngagement.mode === 'dry_run', `mode=${web.w.apexEngagement.mode}`)
  const rows = []
  for (const [name, def] of Object.entries(dictionary.events)) {
    if (def.source !== 'client') {
      const r = await web.w.apexEngagement.track(name, {})
      check(`${name}: source '${def.source}', refused by the engagement tracker`, r === 'skipped:not_client_event', r)
      continue
    }
    const payload = examplePayload(def)
    const first = await web.w.apexEngagement.track(name, payload)
    const logged = web.logs.filter((l) => l.message === 'engagement dry_run: ' + name).at(-1)
    const onWeb = def.platforms.includes('web')
    if (!onWeb) {
      check(`${name}: native-only, skipped on web`, first === 'skipped:platform', first)
      continue
    }
    const keys = logged ? Object.keys(logged.data).sort() : []
    const allowed = new Set([...Object.keys(def.properties || {}), ...COMMON])
    const extra = keys.filter((k) => !allowed.has(k))
    const leaked = logged ? leaks(logged.data) : []
    const second = await web.w.apexEngagement.track(name, payload)
    const expectedSecond = def.dedupe.scope === 'none' ? 'dry_run' : 'skipped:duplicate'
    rows.push({ platform: 'web', name, first, second, keys: keys.length, bytes: logged ? JSON.stringify(logged.data).length : 0 })
    check(`web ${name}: logged, not sent`, first === 'dry_run' && logged, first)
    check(`web ${name}: only declared keys`, extra.length === 0, extra.join(',') || 'ok')
    check(`web ${name}: no hostile value survives`, leaked.length === 0, leaked.join(',') || 'ok')
    check(`web ${name}: dedupe (${def.dedupe.scope})`, second === expectedSecond, second)
  }
  allWrites.push(...web.writes)

  // 3. Native events through the same core, platform ios, dry run.
  const core = require(path.join(REPO, 'shared/engagement/core.js')) // UMD, loads as CommonJS
  const nativeWrites = []
  const nativeLogs = []
  const memory = new Map()
  const tracker = core.createTracker({
    dictionary,
    platform: 'ios',
    getMode: () => 'dry_run',
    getProfileId: () => { nativeWrites.push({ kind: 'auth' }); return Promise.resolve(HOSTILE.profile_id) },
    insert: (row) => { nativeWrites.push({ kind: 'insert', row }); return Promise.resolve() },
    storage: { get: (k) => memory.get(k) ?? null, set: (k, v) => memory.set(k, v) },
    log: (message, data) => nativeLogs.push({ message, data }),
    queueEnabled: true,
    appVersion: 'dry-run',
  })
  for (const [name, def] of Object.entries(dictionary.events)) {
    if (def.source !== 'client' || !def.platforms.includes('ios')) continue
    const payload = examplePayload(def)
    const first = await tracker.track(name, payload)
    const logged = nativeLogs.filter((l) => l.message === 'engagement dry_run: ' + name).at(-1)
    const leaked = logged ? leaks(logged.data) : []
    const second = await tracker.track(name, payload)
    const expectedSecond = ['none', 'consecutive'].includes(def.dedupe.scope) ? (def.dedupe.scope === 'none' ? 'dry_run' : 'skipped:duplicate') : 'skipped:duplicate'
    rows.push({ platform: 'ios', name, first, second, keys: logged ? Object.keys(logged.data).length : 0, bytes: logged ? JSON.stringify(logged.data).length : 0 })
    check(`ios ${name}: logged, not sent`, first === 'dry_run' && logged, first)
    check(`ios ${name}: no hostile value survives`, leaked.length === 0, leaked.join(',') || 'ok')
    check(`ios ${name}: dedupe (${def.dedupe.scope})`, second === expectedSecond, second)
  }
  // Daily Drill semantics: a resume of the same drill is not a second start.
  const drill = { drill_id: '0b6f7c1e-4444-4000-8000-000000000004' }
  const startA = await tracker.track('daily_drill_started', drill)
  const startB = await tracker.track('daily_drill_started', drill)
  check('ios daily_drill_started: resume is not a second start', startA === 'dry_run' && startB === 'skipped:duplicate', `${startA}, ${startB}`)
  allWrites.push(...nativeWrites)

  // 4. Rate cap: a runaway loop stops at the dictionary limit.
  const cap = dictionary.limits.max_events_per_session
  const capTracker = core.createTracker({ dictionary, platform: 'web', getMode: () => 'dry_run', getProfileId: () => null, insert: () => { allWrites.push({ kind: 'insert' }); return Promise.resolve() } })
  const results = []
  for (let i = 0; i < cap + 25; i++) results.push(await capTracker.track('next_action_clicked', { rule_id: 'r' + i, action_type: dictionary.events.next_action_clicked.properties.action_type.values[0], surface: dictionary.events.next_action_clicked.properties.surface.values[0] }))
  check(`rate cap holds at ${cap} per session`, results.filter((r) => r === 'dry_run').length === cap && results.at(-1) === 'skipped:rate_cap', `${results.filter((r) => r === 'dry_run').length} logged`)

  // 5. Nothing written anywhere.
  check('no Supabase table call, insert, auth lookup or fetch happened', allWrites.length === 0, allWrites.length ? JSON.stringify(allWrites.slice(0, 3)) : '0 writes')

  return { ok: checks.every((c) => c.ok), checks, rows, writes: allWrites.length, schemaVersion: dictionary.schema_version }
}

function toMarkdown(report) {
  const lines = []
  lines.push(`Result: **${report.ok ? 'PASS' : 'FAIL'}**. ${report.checks.filter((c) => c.ok).length}/${report.checks.length} checks passed; writes attempted: **${report.writes}**. Dictionary schema_version ${report.schemaVersion}.`, '')
  lines.push('| Platform | Event | 1st call | Repeat call | Keys | Bytes |', '|---|---|---|---|---|---|')
  for (const r of report.rows) lines.push(`| ${r.platform} | \`${r.name}\` | ${r.first} | ${r.second} | ${r.keys} | ${r.bytes} |`)
  const failed = report.checks.filter((c) => !c.ok)
  lines.push('', failed.length ? 'Failed checks:' : 'All checks passed, including:')
  for (const c of (failed.length ? failed : report.checks.filter((c) => !/^(web|ios) /.test(c.name)))) lines.push(`- ${c.ok ? 'PASS' : 'FAIL'}: ${c.name} (${c.detail})`)
  return lines.join('\n')
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await runDryRun()
  console.log(toMarkdown(report))
  process.exit(report.ok ? 0 : 1)
}
