// MEM-036: the authenticated delivery boundary for premium Systems Lab assets.
import { describe, it, expect } from 'vitest'
import { handleAssetRequest } from '../supabase/functions/systems-lab-assets/handler'

const BASE = 'https://x.supabase.co/functions/v1/systems-lab-assets/'
const b64 = (s) => Buffer.from(s).toString('base64')
const assets = { 'app.js': b64('export const premium = 1'), 'lib/shell.js': b64('shell'), 'pitot-static.html': b64('<main>lab</main>') }
const catalog = [{ resource_key: 'systems_lab', released_at: '2026-12-01T00:00:00Z', member_eligible: true, standalone_capability: null }]
const activeSub = { stripe_subscription_id: 's1', status: 'active', current_period_end: '2099-01-01T00:00:00Z' }

function fakeSupabase({ user = { id: 'u1' }, role = 'student', grants = [], subs = [], catalogRows = catalog } = {}) {
  const tables = {
    profiles: { role, checkride_prep_unlocked: false },
    portal_access_purchases: [],
    capability_catalog: catalogRows,
    systems_lab_grants: grants,
    member_subscriptions: subs,
  }
  return {
    auth: { getUser: async (token) => (token === 'good' && user ? { data: { user }, error: null } : { data: { user: null }, error: {} }) },
    from: (table) => {
      const result = () => Promise.resolve({ data: tables[table], error: null })
      const q = { select: () => q, eq: () => q, limit: () => q, maybeSingle: result, then: (a, b) => result().then(a, b) }
      return q
    },
  }
}

const call = (path, { token = 'good', method = 'GET', membershipEnabled = true, ...facts } = {}) =>
  handleAssetRequest(
    new Request(BASE + path, { method, headers: token ? { Authorization: `Bearer ${token}` } : {} }),
    { supabase: fakeSupabase(facts), assets, membershipEnabled },
  )

describe('systems-lab-assets', () => {
  it.each([['no token', null], ['a forged token', 'forged']])('returns 401 and no content with %s', async (_n, token) => {
    const res = await call('app.js', { token, subs: [activeSub] })
    expect(res.status).toBe(401)
    expect(await res.text()).not.toContain('premium')
  })

  it('returns 403 to a signed-in account without access, without revealing whether the file exists', async () => {
    expect((await call('app.js')).status).toBe(403)
    expect((await call('nope.js')).status).toBe(403)
    expect(await (await call('app.js')).text()).not.toContain('premium')
  })

  it('serves an active member, uncacheable, with the right content type', async () => {
    const res = await call('app.js', { subs: [activeSub] })
    expect(res.status).toBe(200)
    expect(await res.text()).toBe('export const premium = 1')
    expect(res.headers.get('content-type')).toMatch(/^text\/javascript/)
    expect(res.headers.get('cache-control')).toBe('private, no-store')
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
  })

  it('serves nested paths', async () => {
    expect((await call('lib/shell.js', { subs: [activeSub] })).status).toBe(200)
  })

  it('honours an explicit historical grant while membership is disabled, but not a revoked one', async () => {
    expect((await call('app.js', { membershipEnabled: false, grants: [{ profile_id: 'u1', revoked_at: null }] })).status).toBe(200)
    expect((await call('app.js', { membershipEnabled: false, grants: [{ profile_id: 'u1', revoked_at: '2026-12-01' }] })).status).toBe(403)
    expect((await call('app.js', { membershipEnabled: false, subs: [activeSub] })).status).toBe(403)
  })

  it('lets an admin preview without a commercial membership', async () => {
    expect((await call('app.js', { role: 'admin', membershipEnabled: false })).status).toBe(200)
  })

  it('fails closed when the catalog has no Systems Lab row (v200 not applied)', async () => {
    expect((await call('app.js', { subs: [activeSub], catalogRows: [] })).status).toBe(403)
  })

  it.each(['missing.js', 'constructor', '__proto__', '..%2Fapp.js', ''])('serves only allowlisted keys, not %j', async (path) => {
    expect((await call(path, { subs: [activeSub] })).status).toBe(404)
  })

  it('answers CORS preflight and rejects writes', async () => {
    const pre = await call('app.js', { method: 'OPTIONS', token: null })
    expect(pre.status).toBe(204)
    expect(pre.headers.get('access-control-allow-headers')).toContain('authorization')
    expect((await call('app.js', { method: 'POST', subs: [activeSub] })).status).toBe(405)
  })

  it('returns a generic 500 when authorization cannot be evaluated', async () => {
    const res = await handleAssetRequest(new Request(BASE + 'app.js', { headers: { Authorization: 'Bearer good' } }), {
      supabase: { auth: { getUser: async () => { throw new Error('secret detail') } } }, assets, membershipEnabled: true,
    })
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret detail')
  })
})
