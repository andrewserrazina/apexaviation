// send-email: who may send what.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { handleSendEmail } from '../supabase/functions/send-email/handler.ts'

const jwt = (role) => `h.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.s`
const ANON = jwt('anon')
const SECRET = 'sb_secret_configured'

const users = {
  admin: { role: 'admin', email: 'admin@example.com' },
  instructor: { role: 'instructor', email: 'cfi@example.com' },
  office: { role: 'office_manager', email: 'office@example.com' },
  student: { role: 'student', email: 'student@example.com' },
}
const supabase = {
  auth: { getUser: async (t) => (users[t] ? { data: { user: { id: t, email: users[t].email } }, error: null } : { data: { user: null }, error: new Error('bad') }) },
  from: () => ({ select: () => ({ eq: (_c, id) => ({ maybeSingle: async () => ({ data: users[id] }) }) }) }),
}

let provider, isServerKey
beforeEach(() => {
  provider = vi.fn(async () => ({ status: 200, json: async () => ({ id: 'm1' }) }))
  isServerKey = vi.fn(async (k) => k === 'sb_secret_rotated' || k === jwt('service_role'))
})

const mail = { to: 'someone@example.net', subject: 's', html: '<p>h</p>' }
const send = async (headers, body = mail) => {
  const res = await handleSendEmail(
    new Request('https://fn.test/send-email', { method: 'POST', headers, body: JSON.stringify(body) }),
    { supabase, serverKeys: [SECRET], isServerKey, resendApiKey: 'k', from: 'Apex <n@example.com>', fetch: provider },
  )
  return res.status
}
const bearer = (t) => ({ Authorization: `Bearer ${t}` })

describe('send-email authorisation', () => {
  it.each([
    ['no credentials', {}],
    ['the public anon key', { apikey: ANON, ...bearer(ANON) }],
    ['the publishable key', { apikey: 'sb_publishable_x', ...bearer('sb_publishable_x') }],
    ['a forged token', bearer('forged')],
    ['a forged secret key', { apikey: 'sb_secret_guess' }],
    ['a forged service_role token', bearer(`${jwt('service_role')}x.y`.replace('.s', '.t'))],
  ])('refuses %s', async (_name, headers) => {
    isServerKey.mockResolvedValue(false)
    expect(await send(headers)).toBe(401)
    expect(provider).not.toHaveBeenCalled()
  })

  // The lifecycle job sends only `apikey`, with no Authorization header.
  it.each([
    ['a configured secret on apikey', { apikey: SECRET }],
    ['a configured secret as bearer', bearer(SECRET)],
    ['another valid secret on apikey', { apikey: 'sb_secret_rotated' }],
    ['a legacy service_role token', bearer(jwt('service_role'))],
  ])('lets a server job send with %s', async (_name, headers) => {
    expect(await send(headers, { ...mail, replyTo: 'r@example.com' })).toBe(200)
    expect(JSON.parse(provider.mock.calls[0][1].body)).toMatchObject({ to: ['someone@example.net'], reply_to: 'r@example.com' })
  })

  it.each(['admin', 'instructor', 'office'])('lets %s send to anyone', async (who) => {
    expect(await send(bearer(who))).toBe(200)
  })

  it('limits a student to their own address', async () => {
    const own = { ...mail, to: ' Student@Example.com ' }
    expect(await send(bearer('student'), own)).toBe(200)
    for (const body of [
      mail,
      { ...mail, to: ['student@example.com', 'someone@example.net'] },
      { ...mail, to: 'student@example.com, someone@example.net' },
      { ...mail, to: 'Student <student@example.com>' },
      { ...own, replyTo: 'someone@example.net' },
    ]) expect(await send(bearer('student'), body), JSON.stringify(body)).toBe(403)
    expect(provider).toHaveBeenCalledTimes(1)
    expect(isServerKey).not.toHaveBeenCalled()
  })

  it('keeps platform JWT checking off, so key-only server jobs still reach the function', () => {
    const config = readFileSync('supabase/config.toml', 'utf8')
    expect(config).toMatch(/\[functions\.send-email\]\n(#.*\n)*verify_jwt = false/)
  })
})
