// AA-UX-003 (#404) -- keeps the v187 analytics_events claim rule in step
// with the code that actually writes analytics_events. If a new writer
// appears, or a client starts sending an event v187 treats as server-only,
// one of these fails before the migration silently drops or rejects it.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (rel) => readFileSync(path.join(REPO, rel), 'utf8')
const V187 = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql')

function walk(dir, exts, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.') || name === 'dist' || name === 'test' || name === '__tests__') continue
    const full = path.join(dir, name)
    if (statSync(full).isDirectory()) walk(full, exts, out)
    else if (exts.some((e) => name.endsWith(e))) out.push(full)
  }
  return out
}
const rel = (f) => path.relative(REPO, f).split(path.sep).join('/')

const SERVER_FILES = walk(path.join(REPO, 'portal/supabase/functions'), ['.ts'])
const CLIENT_FILES = [
  ...walk(path.join(REPO, 'site'), ['.js', '.html']),
  ...walk(path.join(REPO, 'portal/src'), ['.js', '.jsx', '.ts', '.tsx']),
  ...walk(path.join(REPO, 'mobile-expo/app'), ['.ts', '.tsx']),
  ...walk(path.join(REPO, 'mobile-expo/lib'), ['.ts', '.tsx']),
  ...walk(path.join(REPO, 'mobile-expo/hooks'), ['.ts', '.tsx']),
  ...walk(path.join(REPO, 'mobile-expo/components'), ['.ts', '.tsx']),
]

const serverOnlyRegex = new RegExp(V187.match(/event_name !~ '([^']+)'/)[1])
const INSERT_CALL = /from\(['"]analytics_events['"]\)\s*\.insert\(\s*\{([\s\S]*?)\}\s*\)/g

function insertsIn(files) {
  const found = []
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(INSERT_CALL)) {
      const body = m[1]
      const name = body.match(/event_name:\s*(['"`])([^'"`]+)\1/)
      const profile = body.match(/profile_id:\s*([^,}\n]+)/)
      found.push({ file: rel(f), event: name ? name[2] : null, profile: profile ? profile[1].trim() : null })
    }
  }
  return found
}

describe('server writers (service_role edge functions)', () => {
  const server = insertsIn(SERVER_FILES)

  it('every edge function that writes analytics_events uses the service-role client', () => {
    const files = [...new Set(server.map((w) => w.file))]
    expect(files.length).toBeGreaterThanOrEqual(4)
    for (const f of files) expect(read(f), f).toMatch(/createClient\(\s*SUPABASE_URL,\s*SERVICE_ROLE_KEY\s*\)/)
  })

  it('every server event that carries a profile is in v187 server-only list (so clients cannot forge it)', () => {
    const named = server.filter((w) => w.profile && !(w.file === 'portal/supabase/functions/stripe-webhook/index.ts' && w.event === 'registration_completed')).map((w) => w.event.replace(/\$\{[^}]+\}/, '1'))
    expect(named.length).toBeGreaterThanOrEqual(6)
    for (const e of named) expect(e, e).toMatch(serverOnlyRegex)
  })
})

describe('client writers (anon key)', () => {
  it('no client sends an event that v187 rejects as server-only', () => {
    const offenders = []
    for (const f of CLIENT_FILES) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/apexTrack\(\s*['"]([a-z0-9_]+)['"]/g)) if (serverOnlyRegex.test(m[1])) offenders.push(`${rel(f)}: ${m[1]}`)
      for (const m of src.matchAll(INSERT_CALL)) {
        const n = m[1].match(/event_name:\s*['"]([^'"]+)['"]/)
        if (n && serverOnlyRegex.test(n[1])) offenders.push(`${rel(f)}: ${n[1]}`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('direct client inserts attach only the signed-in user, or are the staff mock-oral exception', () => {
    const client = insertsIn(CLIENT_FILES)
    expect(client.length).toBeGreaterThanOrEqual(3)
    // site/analytics-events.js is apexTrack itself; its callers are checked below.
    const others = client.filter((w) => w.profile && w.file !== 'site/analytics-events.js' && !/^(user|me|profileId|session\.user\.id)$/.test(w.profile))
    expect(others).toEqual([
      { file: 'portal/src/pages/MockOralAssessment.jsx', event: 'mock_oral_session_started', profile: 'booking.profile_id' },
      { file: 'portal/src/pages/MockOralAssessment.jsx', event: 'mock_oral_session_completed', profile: 'booking.profile_id' },
    ])
    expect(V187).toContain(`p_event_name in ('mock_oral_session_started', 'mock_oral_session_completed')`)
  })

  it('apexTrack profile_id is always the member, the first-login claimant, or the one post-signup registration', () => {
    const odd = []
    for (const f of CLIENT_FILES) {
      const src = readFileSync(f, 'utf8')
      for (const m of src.matchAll(/apexTrack\(\s*['"]([a-z0-9_]+)['"][^;]*?profile_id:\s*([^,})]+)/g)) {
        const v = m[2].trim()
        if (/^(member\.id|member \? member\.id : null|claimingProfileId|currentProfileId \|\| undefined)$/.test(v)) continue
        if (rel(f) === 'site/portal-login.html' && m[1] === 'registration_completed') continue
        odd.push(`${rel(f)}: ${m[1]} -> ${v}`)
      }
    }
    expect(odd).toEqual([])
    expect(V187).toMatch(/p_event_name = 'registration_completed'\s+and auth\.uid\(\) is null/)
  })

  it('readiness-assessment currentProfileId only ever comes from an authenticated session', () => {
    const src = read('site/readiness-assessment.html')
    const assignments = [...src.matchAll(/(?<!var )currentProfileId = ([^;]+);/g)].map((m) => m[1])
    expect(assignments).toEqual(['session.user.id', 'res.data.user.id'])
    expect(src).toMatch(/signInWithPassword\([\s\S]{0,400}currentProfileId = res\.data\.user\.id/)
  })

  it('the Systems Lab native writer verifies the session user before inserting', () => {
    const src = read('mobile-expo/lib/systemsLab/progress.ts')
    expect(src).toMatch(/data\.session\?\.user\.id !== user/)
    expect(src).toMatch(/profile_id: user/)
  })
})
