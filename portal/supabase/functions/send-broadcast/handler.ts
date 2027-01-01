// APEX-MKT-005: admin-only delivery of one marketing email. Composes with the same renderer as the
// preview, re-checks opt-out, claims the shared 24h marketing cooldown, and adds the recipient's own
// unsubscribe link. No Deno or network imports, so vitest can load it.
import { isValidReplyTo, renderBroadcastEmail } from '../_shared/broadcastEmail.ts'
import { createUnsubscribeToken } from '../_shared/unsubscribeToken.ts'

export const MARKETING_RECIPIENT_COOLDOWN_SECONDS = 24 * 3600 // same rule as send-lifecycle-emails
const MAX_ATTEMPTS = 3

export interface BroadcastConfig {
  resendApiKey: string
  from: string
  replyTo: string
  mailingAddress: string
  unsubscribeSecret: string
  unsubscribeEndpoint: string
}

interface Deps {
  // deno-lint-ignore no-explicit-any
  supabase: any
  config: BroadcastConfig
  fetch: typeof fetch
  sleep?: (ms: number) => Promise<unknown>
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

// What the composer needs to preview accurately. Never includes a secret.
export function publicConfig(config: BroadcastConfig) {
  const replyTo = config.replyTo.trim()
  const missing: string[] = []
  if (!config.mailingAddress.trim()) missing.push('MARKETING_MAILING_ADDRESS')
  if (!config.unsubscribeSecret) missing.push('UNSUBSCRIBE_SECRET')
  if (replyTo && !isValidReplyTo(replyTo)) missing.push('BROADCAST_REPLY_TO (not a valid email address)')
  return {
    from: config.from,
    replyTo: replyTo && isValidReplyTo(replyTo) ? replyTo : '',
    mailingAddress: config.mailingAddress.trim(),
    missing,
    ready: missing.length === 0,
  }
}

async function deliver({ config, fetch, sleep }: Deps, payload: Record<string, unknown>): Promise<boolean> {
  const wait = sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)))
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.resendApiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (res.ok) return true
      console.warn('send-broadcast: provider refused', res.status)
      if (res.status !== 429 && res.status < 500) return false
    } catch (err) {
      console.warn('send-broadcast: provider unreachable', err)
    }
    if (attempt < MAX_ATTEMPTS) await wait(1000 * attempt)
  }
  return false
}

export async function handleBroadcastRequest(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' })
  const { supabase, config } = deps
  try {
    const token = (req.headers.get('Authorization') || '').replace(/^Bearer /, '').trim()
    if (!token) return reply(401, { error: 'Sign in required' })
    const { data: auth, error: authError } = await supabase.auth.getUser(token)
    if (authError || !auth?.user) return reply(401, { error: 'Sign in required' })
    const { data: admin } = await supabase.from('profiles').select('role, email').eq('id', auth.user.id).maybeSingle()
    if (admin?.role !== 'admin') return reply(403, { error: 'Administrator access required' })

    const { action, profileId, subject, message, isHtml } = await req.json()
    const settings = publicConfig(config)
    if (action === 'config') return reply(200, settings)
    if (action !== 'test' && action !== 'send') return reply(400, { error: 'Unknown action' })
    if (typeof subject !== 'string' || !subject.trim() || typeof message !== 'string' || !message.trim()) {
      return reply(400, { error: 'Subject and message are required' })
    }
    const isTest = action === 'test'
    // A test may go out before the address exists (it shows the gap); a real send may not.
    if (!isTest && !settings.ready) return reply(409, { error: `Broadcast is not configured: ${settings.missing.join(', ')}` })

    // A test only ever goes to the signed-in admin, whatever the request says.
    const targetId = isTest ? auth.user.id : String(profileId ?? '')
    let to = admin.email
    if (!isTest) {
      const { data: recipient, error } = await supabase.from('profiles')
        .select('email, email_marketing_opt_out').eq('id', targetId).maybeSingle()
      if (error) return reply(503, { error: 'Could not check the recipient' })
      if (!recipient?.email) return reply(200, { status: 'skipped', reason: 'no_email' })
      if (recipient.email_marketing_opt_out !== false) return reply(200, { status: 'skipped', reason: 'opted_out' })
      to = recipient.email
    }
    if (!to) return reply(400, { error: 'No email address on file' })

    if (!isTest) {
      const { data: claimed, error } = await supabase.rpc('claim_marketing_recipient_slot', {
        p_email: to, p_cooldown_seconds: MARKETING_RECIPIENT_COOLDOWN_SECONDS,
      })
      if (error) return reply(503, { error: 'Could not check the marketing cooldown' })
      if (!claimed) return reply(200, { status: 'skipped', reason: 'cooldown' })
    }

    let unsubscribeUrl: string | undefined
    let headers: Record<string, string> | undefined
    if (config.unsubscribeSecret) {
      const unsubToken = await createUnsubscribeToken(targetId, config.unsubscribeSecret)
      unsubscribeUrl = `https://apexaviationtx.com/unsubscribe.html?t=${unsubToken}`
      headers = {
        'List-Unsubscribe': `<${config.unsubscribeEndpoint}?t=${unsubToken}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      }
    }
    const email = renderBroadcastEmail({
      subject, message, isHtml: !!isHtml, test: isTest, mailingAddress: settings.mailingAddress, unsubscribeUrl,
    })
    const ok = await deliver(deps, {
      from: config.from, to: [to], subject: email.subject, html: email.html,
      ...(settings.replyTo ? { reply_to: settings.replyTo } : {}),
      ...(headers ? { headers } : {}),
    })
    return reply(200, { status: ok ? 'sent' : 'failed' })
  } catch (err) {
    console.error('send-broadcast error', err)
    return reply(500, { error: 'Unexpected error' })
  }
}
