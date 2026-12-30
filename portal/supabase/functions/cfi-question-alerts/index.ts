// Emails the instructor about open student questions. Run every 10 minutes by
// pg_cron (schedule.sql). No signed-in caller, so verify_jwt is false and the
// X-Cfi-Cron-Secret header is the only credential (fails closed if unset).
//
// Secrets: CFI_CRON_SECRET, RESEND_API_KEY. Optional: CFI_QUESTION_EMAIL, FROM_EMAIL.

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { AlertStage, STAGE_COLUMN, OpenQuestion, buildEmail, dueStage } from '../_shared/cfiQuestionAlerts.ts'

const CRON_SECRET = Deno.env.get('CFI_CRON_SECRET')
const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
const TO = Deno.env.get('CFI_QUESTION_EMAIL') ?? 'aserrazina@apexaviationtx.com'
const FROM = Deno.env.get('FROM_EMAIL') ?? 'Apex Advantage <noreply@apexaviationtx.com>'

serve(async (req) => {
  if (!CRON_SECRET || req.headers.get('X-Cfi-Cron-Secret') !== CRON_SECRET) {
    return new Response('Unauthorized', { status: 401 })
  }
  const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const { data, error } = await supabase
    .from('portal_question_discussions')
    .select('id, message, created_at, owner_notified_at, owner_reminded_at, owner_overdue_at')
    .eq('status', 'open')
    .is('owner_overdue_at', null)
    .order('created_at')
    .limit(100)
  if (error) {
    console.error('cfi-question-alerts query failed', error)
    return new Response('Query failed', { status: 500 })
  }

  const now = new Date()
  const sent: Record<string, number> = {}
  let failed = false
  for (const stage of ['new', 'reminder', 'overdue'] as AlertStage[]) {
    const batch = (data as OpenQuestion[]).filter((q) => dueStage(q, now) === stage)
    if (!batch.length) continue
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [TO], ...buildEmail(stage, batch) }),
    })
    // Mark only after Resend accepts, so a failed send is retried next run.
    if (!res.ok) {
      console.error('cfi-question-alerts send failed', stage, res.status, await res.text())
      failed = true
      continue
    }
    const { error: markErr } = await supabase
      .from('portal_question_discussions')
      .update({ [STAGE_COLUMN[stage]]: now.toISOString() })
      .in('id', batch.map((q) => q.id))
    if (markErr) {
      console.error('cfi-question-alerts mark failed', stage, markErr)
      failed = true
      continue
    }
    sent[stage] = batch.length
  }
  return new Response(JSON.stringify({ sent }), {
    status: failed ? 502 : 200,
    headers: { 'Content-Type': 'application/json' },
  })
})
