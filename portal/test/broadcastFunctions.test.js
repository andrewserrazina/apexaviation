// APEX-MKT-005: send-broadcast and email-unsubscribe, with a fake database and a fake provider.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { handleBroadcastRequest } from '../supabase/functions/send-broadcast/handler.ts'
import { handleUnsubscribeRequest } from '../supabase/functions/email-unsubscribe/handler.ts'
import { createUnsubscribeToken, verifyUnsubscribeToken } from '../supabase/functions/_shared/unsubscribeToken.ts'
import { renderBroadcastEmail } from '../supabase/functions/_shared/broadcastEmail.ts'

const ADMIN = '00000000-0000-4000-8000-000000000001'
const MEMBER = '00000000-0000-4000-8000-000000000002'
const SECRET = 'test-secret'
const CONFIG = {
  resendApiKey: 'k', from: 'Apex Advantage <noreply@example.com>', replyTo: 'team@example.com',
  mailingAddress: '1 Test Way, Austin, TX 00000', unsubscribeSecret: SECRET, unsubscribeEndpoint: 'https://fn.test/email-unsubscribe',
}

let profiles, claimed, provider, writes
function fakeSupabase() {
  return {
    auth: { getUser: async (t) => (profiles[t] ? { data: { user: { id: t } }, error: null } : { data: { user: null }, error: new Error('bad') }) },
    from: () => ({
      select: () => ({ eq: (_c, id) => ({ maybeSingle: async () => ({ data: profiles[id] ?? null, error: null }) }) }),
      update: (values) => ({ eq: async (_c, id) => { writes.push({ id, values }); Object.assign(profiles[id] ?? {}, values); return { error: null } } }),
    }),
    rpc: async (name, args) => {
      expect(name).toBe('claim_marketing_recipient_slot')
      const free = !claimed.has(args.p_email)
      claimed.add(args.p_email)
      return { data: free, error: null }
    },
  }
}

beforeEach(() => {
  profiles = {
    [ADMIN]: { role: 'admin', email: 'admin@example.com', email_marketing_opt_out: false },
    [MEMBER]: { role: 'student', email: 'member@example.com', email_marketing_opt_out: false },
  }
  claimed = new Set()
  writes = []
  provider = vi.fn(async () => ({ ok: true, status: 200 }))
})

const content = { subject: 'Hello', message: '<p>Hi</p>', isHtml: true }
const call = async (body, { as = ADMIN, config = CONFIG } = {}) => {
  const res = await handleBroadcastRequest(
    new Request('https://fn.test/send-broadcast', { method: 'POST', headers: as ? { Authorization: `Bearer ${as}` } : {}, body: JSON.stringify(body) }),
    { supabase: fakeSupabase(), config, fetch: provider, sleep: async () => {} },
  )
  return { status: res.status, body: await res.json() }
}
const payload = () => JSON.parse(provider.mock.calls[0][1].body)

describe('send-broadcast', () => {
  it.each([[null, 401], ['forged', 401], [MEMBER, 403]])('refuses caller %s', async (as, status) => {
    for (const action of ['config', 'test', 'send']) {
      expect((await call({ action, profileId: MEMBER, ...content }, { as })).status).toBe(status)
    }
    expect(provider).not.toHaveBeenCalled()
    expect(claimed.size).toBe(0)
  })

  it('delivers exactly what the preview renderer produces, with Reply-To and one-click unsubscribe', async () => {
    expect((await call({ action: 'send', profileId: MEMBER, ...content })).body).toEqual({ status: 'sent' })
    const token = await createUnsubscribeToken(MEMBER, SECRET)
    const expected = renderBroadcastEmail({ ...content, mailingAddress: CONFIG.mailingAddress, unsubscribeUrl: `https://apexaviationtx.com/unsubscribe.html?t=${token}` })
    expect(payload()).toMatchObject({ to: ['member@example.com'], from: CONFIG.from, reply_to: 'team@example.com', subject: expected.subject, html: expected.html })
    expect(payload().headers).toEqual({ 'List-Unsubscribe': `<https://fn.test/email-unsubscribe?t=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' })
    expect(payload().html).not.toContain('member@example.com')
  })

  it('skips opted-out recipients and anyone emailed in the last 24 hours', async () => {
    await call({ action: 'send', profileId: MEMBER, ...content })
    expect((await call({ action: 'send', profileId: MEMBER, ...content })).body).toEqual({ status: 'skipped', reason: 'cooldown' })
    profiles[MEMBER].email_marketing_opt_out = true
    claimed.clear()
    expect((await call({ action: 'send', profileId: MEMBER, ...content })).body).toEqual({ status: 'skipped', reason: 'opted_out' })
    expect(provider).toHaveBeenCalledTimes(1)
  })

  it('sends a test only to the admin, without using a cooldown slot', async () => {
    await call({ action: 'test', profileId: MEMBER, to: 'someone@example.com', ...content })
    expect(payload().to).toEqual(['admin@example.com'])
    expect(payload().subject).toBe('[TEST] Hello')
    expect(claimed.size).toBe(0)
  })

  it.each([{ mailingAddress: '' }, { unsubscribeSecret: '' }, { replyTo: 'not-an-address' }])('refuses a real send when misconfigured: %o', async (missing) => {
    const config = { ...CONFIG, ...missing }
    expect((await call({ action: 'send', profileId: MEMBER, ...content }, { config })).status).toBe(409)
    expect(provider).not.toHaveBeenCalled()
    expect(claimed.size).toBe(0)
  })

  it('omits Reply-To when none is configured, and never exposes a secret', async () => {
    await call({ action: 'send', profileId: MEMBER, ...content }, { config: { ...CONFIG, replyTo: '' } })
    expect(payload()).not.toHaveProperty('reply_to')
    const { body } = await call({ action: 'config' })
    expect(body.ready).toBe(true)
    expect(JSON.stringify(body)).not.toContain(SECRET)
    expect(body).not.toHaveProperty('resendApiKey')
  })

  it('retries a rate limit but not a rejection', async () => {
    provider.mockResolvedValueOnce({ ok: false, status: 429 })
    expect((await call({ action: 'send', profileId: MEMBER, ...content })).body.status).toBe('sent')
    expect(provider).toHaveBeenCalledTimes(2)
    claimed.clear()
    provider.mockClear()
    provider.mockResolvedValue({ ok: false, status: 422 })
    expect((await call({ action: 'send', profileId: MEMBER, ...content })).body.status).toBe('failed')
    expect(provider).toHaveBeenCalledTimes(1)
  })
})

describe('email-unsubscribe', () => {
  const hit = (token, method = 'POST') => handleUnsubscribeRequest(
    new Request(`https://fn.test/email-unsubscribe?t=${encodeURIComponent(token)}`, { method }),
    { supabase: fakeSupabase(), secret: SECRET },
  )

  it('opts the recipient out without any session, idempotently, changing nothing else', async () => {
    const token = await createUnsubscribeToken(MEMBER, SECRET)
    for (let i = 0; i < 2; i++) {
      const res = await hit(token)
      expect([res.status, await res.json()]).toEqual([200, { unsubscribed: true }])
    }
    expect(writes).toEqual([{ id: MEMBER, values: { email_marketing_opt_out: true } }, { id: MEMBER, values: { email_marketing_opt_out: true } }])
  })

  it('rejects forged, altered or foreign-secret tokens', async () => {
    const good = await createUnsubscribeToken(MEMBER, SECRET)
    const bad = ['', MEMBER, `${MEMBER}.x`, `${ADMIN}.${good.split('.')[1]}`, `${good}x`, await createUnsubscribeToken(MEMBER, 'other')]
    for (const token of bad) expect((await hit(token)).status, token).toBe(400)
    expect(writes).toEqual([])
    expect(await verifyUnsubscribeToken(good, '')).toBeNull()
  })

  it('never changes anything on GET', async () => {
    const res = await hit(await createUnsubscribeToken(MEMBER, SECRET), 'GET')
    expect(res.status).toBe(303)
    expect(res.headers.get('Location')).toContain('https://apexaviationtx.com/unsubscribe.html?t=')
    expect(writes).toEqual([])
  })

  it('has a public page that needs a click and no sign-in', () => {
    const page = readFileSync('../site/unsubscribe.html', 'utf8')
    expect(page).toContain('/functions/v1/email-unsubscribe')
    expect(page).toContain("button.addEventListener('click'")
    expect(page).not.toMatch(/supabase-js|getSession|gtag|fbq/)
  })
})
