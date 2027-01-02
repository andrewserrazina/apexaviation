// Who may send what through send-email:
//   server jobs (a secret/service key)  any message
//   staff (signed in)                   any message
//   any other signed-in user            only to their own address, no reply-to
//   everyone else                       nothing
// The check lives here, not in the platform's JWT setting: a public anon key is a valid JWT, and
// server jobs authenticate with a secret key that is not a JWT. No Deno or network imports, so vitest
// can load it.
const STAFF_ROLES = ['admin', 'instructor', 'office_manager']

interface Deps {
  // deno-lint-ignore no-explicit-any
  supabase: any // service-role client
  serverKeys: string[]
  isServerKey: (key: string) => Promise<boolean> // asks the platform, for keys not in serverKeys
  resendApiKey: string
  from: string
  fetch: typeof fetch
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

// Only keys shaped like a privileged key are worth asking the platform about.
function looksPrivileged(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true
  try {
    const payload = key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(payload)).role === 'service_role'
  } catch {
    return false
  }
}

const normalise = (v: unknown) => (typeof v === 'string' ? v.trim().toLowerCase() : '')

// 'any' for server jobs and staff, otherwise the addresses the caller may write to, or null.
async function authorise(req: Request, deps: Deps): Promise<'any' | Set<string> | null> {
  const bearer = (req.headers.get('Authorization') || '').replace(/^Bearer /i, '').trim()
  const keys = [req.headers.get('apikey')?.trim() ?? '', bearer].filter(Boolean)
  if (keys.some((k) => deps.serverKeys.includes(k))) return 'any'

  if (bearer) {
    const { data, error } = await deps.supabase.auth.getUser(bearer)
    if (!error && data?.user) {
      const { data: profile } = await deps.supabase.from('profiles').select('role, email').eq('id', data.user.id).maybeSingle()
      if (STAFF_ROLES.includes(profile?.role)) return 'any'
      // Members cannot edit profiles.email (lock_profile_privileged_columns).
      return new Set([data.user.email, profile?.email].map(normalise).filter(Boolean))
    }
  }

  for (const key of keys) {
    if (looksPrivileged(key) && await deps.isServerKey(key)) return 'any'
  }
  return null
}

export async function handleSendEmail(req: Request, deps: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' })

  try {
    const allowed = await authorise(req, deps)
    if (!allowed) return reply(401, { error: 'Sign in required' })

    const { to, subject, html, replyTo } = await req.json()
    if (!to || !subject || !html) return reply(400, { error: 'Missing required fields: to, subject, html' })
    const recipients = Array.isArray(to) ? to : [to]

    if (allowed !== 'any' && (recipients.length !== 1 || !allowed.has(normalise(recipients[0])) || replyTo)) {
      return reply(403, { error: 'You can only send email to your own address' })
    }

    const res = await deps.fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${deps.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: deps.from,
        to: recipients,
        subject,
        html,
        // Only passed for email that wants replies read by a person; otherwise Resend replies to the
        // sender, an unmonitored noreply@ mailbox.
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
    })
    return reply(res.status, await res.json())
  } catch (err) {
    console.error('send-email error', err)
    return reply(500, { error: 'Unexpected error' })
  }
}
