// APEX-MKT-005: unsubscribe without signing in. POST only changes anything, so a mail scanner that
// opens links cannot unsubscribe anyone. Sets email_marketing_opt_out and nothing else.
import { verifyUnsubscribeToken } from '../_shared/unsubscribeToken.ts'

interface Deps {
  // deno-lint-ignore no-explicit-any
  supabase: any
  secret: string
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
}
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

export async function handleUnsubscribeRequest(req: Request, { supabase, secret }: Deps): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  const token = new URL(req.url).searchParams.get('t') ?? ''
  // A mail client without one-click support may open the header URL: send them to the confirm page.
  if (req.method === 'GET') {
    return new Response(null, { status: 303, headers: { Location: `https://apexaviationtx.com/unsubscribe.html?t=${encodeURIComponent(token)}` } })
  }
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' })
  if (!secret) return reply(503, { error: 'Unsubscribe is temporarily unavailable' })
  const profileId = await verifyUnsubscribeToken(token, secret)
  if (!profileId) return reply(400, { error: 'This unsubscribe link is not valid' })
  const { error } = await supabase.from('profiles').update({ email_marketing_opt_out: true }).eq('id', profileId)
  if (error) {
    console.error('email-unsubscribe: update failed', error.message)
    return reply(500, { error: 'Could not save your choice' })
  }
  return reply(200, { unsubscribed: true })
}
