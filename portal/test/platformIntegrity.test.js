import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8')
const login = () => read('site/portal-login.html')
const webhook = () => read('portal/supabase/functions/stripe-webhook/index.ts')

function block(source, marker) {
  const start = source.indexOf(marker)
  expect(start, marker).toBeGreaterThan(-1)
  const open = source.indexOf('{', start)
  let depth = 0
  for (let i = open; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1
    if (source[i] === '}') {
      depth -= 1
      if (depth === 0) return source.slice(start, i + 1)
    }
  }
  throw new Error(`Unclosed block: ${marker}`)
}

describe('PLAT-01 paid registration conversion integrity', () => {
  it('keeps registration_completed for free signup intent but never emits it before paid confirmation', () => {
    const source = login()
    expect(source.match(/apexTrack\('registration_completed'/g)).toHaveLength(1)
    expect(block(source, "signupForm.addEventListener('submit', function (e) {")).toContain("apexTrack('registration_completed'")
    expect(block(source, "instantAccessSubmit.addEventListener('click', function () {")).not.toContain("apexTrack('registration_completed'")
    expect(block(source, "groundSchoolPackInstantAccessSubmit.addEventListener('click', function () {")).not.toContain("apexTrack('registration_completed'")
  })

  it('logs the paid signup conversion only after the webhook fulfills the Stripe session', () => {
    const source = webhook()
    expect(source).toContain('logPaidRegistrationConversion')
    expect(source).toContain("completedAttempt?.purpose === 'signup-and-unlock-checkride-prep'")
    expect(source).toContain("conversion_origin: 'stripe_webhook'")
    expect(source).toContain('session_id: session.id')
    expect(source).toContain("client_event_id: 'registration_completed:' + session.id")
    expect(source.lastIndexOf('logPaidRegistrationConversion')).toBeGreaterThan(source.indexOf('fulfillment_status: \'succeeded\''))
  })

  it('deduplicates webhook retries and leaves failed/abandoned checkout paths non-converting', () => {
    const source = webhook()
    expect(source).toContain(".eq('event_name', 'registration_completed')")
    expect(source).toContain(".filter('properties->>session_id', 'eq', session.id)")
    expect(source).toContain("return new Response(JSON.stringify({ received: true, error: String(err), retryable: true }), { status: 500 })")
    const loginSource = login()
    expect(loginSource).toContain("params.get('checkout_cancelled') !== '1'")
    expect(loginSource).not.toContain("apexTrack('registration_completed', { product: 'checkride_prep', checkride_timing: checkrideTiming || null, checkout_step: 'instant_access' })")
  })
})

describe('PLAT-02 v187 migration readiness', () => {
  it('ships a read-only preflight and an explicit owner-gated rollback runbook', () => {
    const preflight = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.preflight.sql')
    const runbook = read('portal/docs/v187-analytics-events-ingestion-hardening.md')
    expect(preflight).toContain('READ ONLY')
    expect(preflight).toContain('duplicate client_event_id exists')
    expect(preflight).toContain('v187 appears to be already applied')
    expect(runbook).toContain('does not apply hosted migrations')
    expect(runbook).toContain('timestamped restorable backup/PITR point')
    expect(runbook).toContain('rollback SQL')
  })

  it('keeps the migration transactional and the verification probe rollback-safe', () => {
    const migration = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.sql')
    const verify = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.verify.sql')
    const rollback = read('portal/supabase-portal-schema-v187-analytics-events-ingestion-hardening.rollback.sql')
    expect(migration).toMatch(/begin;[\s\S]*commit;/)
    expect(verify).toContain('rollback;')
    expect(rollback).toMatch(/begin;[\s\S]*commit;/)
  })
})

describe('PLAT-03 server-authoritative portal access', () => {
  it('defines a session-bound access endpoint with explicit entitlement sources and fail-closed resource handling', () => {
    const fn = read('portal/supabase/functions/get-portal-access/index.ts')
    expect(fn).toContain("auth.getUser(token)")
    expect(fn).toContain('portal_access_purchases')
    expect(fn).toContain('checkride_entitlements')
    expect(fn).toContain('member_has_active_membership')
    expect(fn).toContain("return json({ access })")
    expect(fn).toContain("throw new HttpError(404, 'not_found'")
  })

  it('makes the legacy portal consume the endpoint rather than profile flags for gating', () => {
    const source = read('site/portal-stable.js')
    expect(source).toContain("functions.invoke('get-portal-access'")
    expect(source).toContain('serverAccessKnown')
    expect(source).toContain('member.serverAccess.groundSchool.moduleIds.indexOf(moduleId)')
    expect(source).toContain('return false;')
  })
})
