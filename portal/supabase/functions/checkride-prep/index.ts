// Certificate-scoped Checkride Prep for web and mobile (V195).
//
// One function for both platforms so scope and entitlement
// rules cannot drift between them.
//
// actions:
//   catalog                                  -> products this caller can open
//   content     { certificateKey }           -> that certificate's content
//   oral_start  { certificateKey }           -> new simulated oral
//   oral_message{ sessionId, message }       -> next examiner turn
//   oral_end    { sessionId }                -> debrief
//   explorer_samples { certificateKey }      -> free ACS Explorer sample (APEX-ACS-002)
//
// The certificate of an oral session is read from the stored session, never
// from the request, and access is re-checked on every turn.
//
// Env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ANTHROPIC_API_KEY

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { loadResolvedAccess, membershipEnabledFromEnv } from '../_shared/entitlementsLoader.ts'
import {
  callClaude,
  toClaudeMessages,
  CONTROL_END_NOTE,
  DpeProviderError,
  dpeProviderErrorResponse,
  type TranscriptTurn,
} from '../_shared/dpeChatCore.ts'
import {
  CERTIFICATES,
  CERTIFICATE_KEYS,
  EXAM_MAX_QUESTIONS,
  buildExaminerPrompt,
  decideAccess,
  isCertificateKey,
  sampleForExam,
  visibleItems,
  type CertificateKey,
  type ContentRow,
} from '../_shared/checkridePrep.ts'
import { decideExplorerAccess, explorerSampleItems } from '../_shared/acsExplorer.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const MAX_MESSAGE_CHARS = 4000
const MAX_TURNS = 40
// Free ACS Explorer release gate (APEX-ACS-002). Unset = unreleased.
const ACS_EXPLORER_PUBLIC = Deno.env.get('ACS_EXPLORER_PUBLIC') === 'true'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

class HttpError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

async function loadCaller(supabase: ReturnType<typeof createClient>, authHeader: string | null) {
  const token = (authHeader || '').replace('Bearer ', '').trim()
  if (!token) throw new HttpError(401, 'unauthenticated', 'Missing Authorization header')
  const { data, error } = await supabase.auth.getUser(token)
  if (error || !data?.user) throw new HttpError(401, 'unauthenticated', 'Invalid or expired session')
  const userId = data.user.id

  const resolvedAccess = await loadResolvedAccess(supabase, userId, {
    membershipEnabled: membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED')),
  })

  const [profile, entitlements, products] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', userId).maybeSingle(),
    supabase.from('checkride_entitlements').select('certificate_key').eq('profile_id', userId).is('revoked_at', null),
    supabase.from('checkride_products').select('certificate_key, is_public'),
  ])
  for (const r of [profile, entitlements, products]) if (r.error) throw r.error

  return {
    userId,
    isAdmin: profile.data?.role === 'admin',
    access(certificateKey: CertificateKey) {
      return decideAccess({
        certificateKey,
        isAdmin: profile.data?.role === 'admin',
        isPublic: !!(products.data || []).find((p) => p.certificate_key === certificateKey)?.is_public,
        privatePilotUnlocked: resolvedAccess.has('private_checkride_pack'),
        activeEntitlements: (entitlements.data || []).map((e) => e.certificate_key as string)
          .concat(resolvedAccess.canAccessResource(`checkride:${certificateKey}`) ? [certificateKey] : []),
      })
    },
  }
}

type Caller = Awaited<ReturnType<typeof loadCaller>>

function requireAccess(caller: Caller, certificateKey: unknown) {
  if (!isCertificateKey(certificateKey)) throw new HttpError(400, 'bad_certificate', 'Unknown certificate')
  const decision = caller.access(certificateKey)
  if (!decision.allowed) {
    // An unreleased product is indistinguishable from a missing one.
    if (decision.reason === 'not_released') throw new HttpError(404, 'not_found', 'Not found')
    throw new HttpError(403, 'not_entitled', 'This product is not unlocked on this account')
  }
  return { certificateKey, preview: decision.preview }
}

async function loadItems(
  supabase: ReturnType<typeof createClient>,
  certificateKey: CertificateKey,
  preview: boolean,
): Promise<ContentRow[]> {
  const rows: ContentRow[] = []
  for (let from = 0; ; from += 1000) {
    let query = supabase
      .from('checkride_content_items')
      .select('certificate_key, collection, item_key, version, status, body')
      .eq('certificate_key', certificateKey)
      .order('id')
      .range(from, from + 999)
    if (!preview) query = query.eq('status', 'approved')
    const { data, error } = await query
    if (error) throw error
    rows.push(...((data || []) as ContentRow[]))
    if (!data || data.length < 1000) break
  }
  return visibleItems(rows, certificateKey, preview)
}

async function examinerPrompt(
  supabase: ReturnType<typeof createClient>,
  certificateKey: CertificateKey,
  preview: boolean,
  seed: string,
) {
  const items = await loadItems(supabase, certificateKey, preview)
  if (!items.some((i) => i.collection === 'questions')) {
    throw new HttpError(409, 'no_content', 'No approved content is available for this oral yet')
  }
  // Seeded by session id so every turn sees the same question material.
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const random = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    return ((h ^= h >>> 16) >>> 0) / 4294967296
  }
  return buildExaminerPrompt(certificateKey, sampleForExam(items, 30, random))
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

  try {
    const caller = await loadCaller(supabase, req.headers.get('Authorization'))
    const body = await req.json().catch(() => ({}))
    const action = body?.action

    if (action === 'catalog') {
      const products = CERTIFICATE_KEYS.map((key) => ({ key, decision: caller.access(key) }))
        .filter((p) => p.decision.allowed || p.decision.reason !== 'not_released')
        .map((p) => ({
          certificateKey: p.key,
          title: CERTIFICATES[p.key].title,
          acsDocument: CERTIFICATES[p.key].acsDocument,
          unlocked: p.decision.allowed,
          preview: p.decision.allowed && p.decision.preview,
        }))
      return json({ products })
    }

    if (action === 'content') {
      const { certificateKey, preview } = requireAccess(caller, body.certificateKey)
      const items = await loadItems(supabase, certificateKey, preview)
      return json({
        certificateKey,
        preview,
        items: items.map((i) => ({
          collection: i.collection,
          key: i.item_key,
          version: i.version,
          status: preview ? i.status : undefined,
          body: i.body,
        })),
      })
    }

    if (action === 'explorer_samples') {
      if (!isCertificateKey(body.certificateKey)) throw new HttpError(400, 'bad_certificate', 'Unknown certificate')
      const decision = decideExplorerAccess({ isAdmin: caller.isAdmin, explorerPublic: ACS_EXPLORER_PUBLIC })
      if (!decision.allowed) throw new HttpError(404, 'not_found', 'Not found')
      // Approved rows only, even for an admin: the preview shows exactly what a free user would get.
      const items = await loadItems(supabase, body.certificateKey, false)
      return json({ certificateKey: body.certificateKey, preview: decision.preview, sample: true, items: explorerSampleItems(items) })
    }

    if (action === 'oral_start') {
      const { certificateKey, preview } = requireAccess(caller, body.certificateKey)
      const sessionId = crypto.randomUUID()
      const prompt = await examinerPrompt(supabase, certificateKey, preview, sessionId)
      const turn = await callClaude(prompt, [{ role: 'user', content: 'Begin the oral now with your opening question.' }])
      const transcript: TranscriptTurn[] = [{ role: 'dpe', content: JSON.stringify(turn), at: new Date().toISOString() }]
      const { error } = await supabase.from('checkride_oral_sessions').insert({
        id: sessionId,
        profile_id: caller.userId,
        certificate_key: certificateKey,
        transcript,
        questions_asked: turn.phase === 'question' ? 1 : 0,
      })
      if (error) throw error
      return json({ sessionId, certificateKey, phase: turn.phase, message: turn.message, debrief: turn.debrief })
    }

    if (action === 'oral_message' || action === 'oral_end') {
      if (typeof body.sessionId !== 'string') throw new HttpError(400, 'bad_request', 'sessionId is required')
      const { data: session, error } = await supabase
        .from('checkride_oral_sessions')
        .select('*')
        .eq('id', body.sessionId)
        .maybeSingle()
      if (error) throw error
      // Same answer for "missing" and "someone else's".
      if (!session || session.profile_id !== caller.userId) throw new HttpError(404, 'not_found', 'Session not found')
      const { certificateKey, preview } = requireAccess(caller, session.certificate_key)
      if (session.status !== 'in_progress') throw new HttpError(409, 'session_ended', 'Session already ended')

      const transcript: TranscriptTurn[] = session.transcript || []
      const history = toClaudeMessages(transcript)
      // The opening user turn is not stored; the API requires one first.
      history.unshift({ role: 'user', content: 'Begin the oral now with your opening question.' })

      const ending = action === 'oral_end' || transcript.length >= MAX_TURNS
      if (ending) {
        history.push({ role: 'user', content: CONTROL_END_NOTE })
      } else {
        const message = String(body.message ?? '').trim()
        if (!message) throw new HttpError(400, 'bad_request', 'message is required')
        if (message.length > MAX_MESSAGE_CHARS) throw new HttpError(400, 'too_long', 'Answer is too long')
        // Only the app may speak as [SYSTEM: ...].
        const safe = message.replace(/\[\s*SYSTEM\s*:/gi, '[applicant wrote SYSTEM:')
        history.push({ role: 'user', content: safe })
        transcript.push({ role: 'student', content: safe, at: new Date().toISOString() })
      }

      const turn = await callClaude(await examinerPrompt(supabase, certificateKey, preview, session.id), history)
      transcript.push({ role: 'dpe', content: JSON.stringify(turn), at: new Date().toISOString() })
      const questionsAsked = Math.min(session.questions_asked + (turn.phase === 'question' ? 1 : 0), EXAM_MAX_QUESTIONS)
      const done = turn.phase === 'debrief'
      const { error: updateError } = await supabase
        .from('checkride_oral_sessions')
        .update({
          transcript,
          questions_asked: questionsAsked,
          status: done ? 'completed' : 'in_progress',
          debrief: turn.debrief,
          ended_at: done ? new Date().toISOString() : null,
        })
        .eq('id', session.id)
      if (updateError) throw updateError
      return json({ sessionId: session.id, certificateKey, phase: turn.phase, message: turn.message, debrief: turn.debrief })
    }

    throw new HttpError(400, 'unknown_action', 'Unknown action')
  } catch (err) {
    if (err instanceof HttpError) return json({ error: err.message, code: err.code }, err.status)
    if (err instanceof DpeProviderError) {
      console.error('checkride-prep provider error', err.kind, err.message)
      const { status, code, message } = dpeProviderErrorResponse(err)
      return json({ error: message, code }, status)
    }
    console.error('checkride-prep error', err)
    return json({ error: 'Internal error' }, 500)
  }
})
