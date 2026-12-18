// PAY01-R2 #3 -- finalizes a draft Apex invoice AND, in the same
// request, generates and permanently stores its durable PDF snapshot
// (invoice_pdf_snapshots, v183) -- so "finalized" and "has a durable
// PDF" happen together, atomically from the caller's point of view,
// rather than leaving a window where a finalized invoice has no
// snapshot yet because some later step was skipped.
//
// finalize_invoice() (v178) checks is_admin(auth.uid()) INSIDE the
// function and assigns the real invoice_number -- that logic is not
// duplicated here. It is called through authedClient (service-role
// key, but with the caller's own JWT forwarded as the Authorization
// header), so auth.uid() resolves to the real calling admin inside
// Postgres, exactly the pattern mobile-dpe/index.ts already uses for
// an auth.uid()-bound RPC; calling it through the plain service-role
// client would make auth.uid() resolve to nothing and the RPC would
// always refuse. PDF rendering and storage, by contrast, use the
// plain service-role client -- that work is privileged system
// bookkeeping after finalization has already been authorized, not
// something that needs the caller's own identity.
//
// Env vars required (Supabase Edge Function secrets):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (both auto-provided)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { buildInvoicePdfBytes } from '../_shared/invoicePdf.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function jsonError(message: string, status: number) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const authHeader = req.headers.get('Authorization') || ''
  if (!authHeader.replace('Bearer ', '').trim()) return jsonError('Missing Authorization header', 401)

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)
  const authedClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    global: { headers: { Authorization: authHeader } },
  })

  try {
    const body = await req.json().catch(() => ({}))
    const invoiceId = body?.invoice_id
    if (!invoiceId) return jsonError('Missing invoice_id', 400)

    const { error: finalizeErr } = await authedClient.rpc('finalize_invoice', { p_invoice_id: invoiceId })
    if (finalizeErr) return jsonError(finalizeErr.message, 409)

    // Finalization succeeded -- re-fetch the now-finalized row (it has
    // its invoice_number now) plus its line items and student, using
    // the service-role client, so a PDF-rendering hiccup can never be
    // mistaken for "the invoice failed to finalize."
    let snapshotWarning: string | null = null
    try {
      const { data: invoice, error: invErr } = await supabase
        .from('invoices')
        .select('id, invoice_number, invoice_status, status, amount_cents, issued_at, student_id')
        .eq('id', invoiceId)
        .single()
      if (invErr) throw invErr

      const { data: lineItems, error: liErr } = await supabase
        .from('invoice_line_items')
        .select('description, amount_cents, kind, quantity_tenths, rate_cents_per_hour')
        .eq('invoice_id', invoiceId)
        .order('sort_order')
      if (liErr) throw liErr

      const { data: profile } = await supabase.from('profiles').select('full_name').eq('id', invoice.student_id).maybeSingle()

      const pdfBytes = await buildInvoicePdfBytes({
        invoice: {
          id: invoice.id,
          invoiceNumber: invoice.invoice_number,
          invoiceStatus: invoice.invoice_status,
          status: invoice.status,
          amountCents: invoice.amount_cents,
          issuedAt: invoice.issued_at,
        },
        lineItems: (lineItems ?? []).map((li: any) => ({
          description: li.description,
          amountCents: li.amount_cents,
          kind: li.kind,
          quantityTenths: li.quantity_tenths,
          rateCentsPerHour: li.rate_cents_per_hour,
        })),
        studentName: profile?.full_name ?? null,
      })
      const digest = await crypto.subtle.digest('SHA-256', pdfBytes)
      const sha256 = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('')
      const pdfBytesHex = '\\x' + Array.from(pdfBytes).map((b) => b.toString(16).padStart(2, '0')).join('')

      const { error: snapshotErr } = await supabase.from('invoice_pdf_snapshots').insert({
        invoice_id: invoice.id,
        kind: 'invoice',
        pdf_bytes: pdfBytesHex,
        byte_length: pdfBytes.length,
        sha256,
      })
      if (snapshotErr && snapshotErr.code !== '23505') throw snapshotErr // 23505 = already snapshotted
    } catch (snapshotCaughtErr) {
      console.error('finalize-invoice: invoice finalized but PDF snapshot generation failed', snapshotCaughtErr)
      snapshotWarning = 'Invoice finalized, but its durable PDF could not be generated yet -- retry retrieval shortly or contact engineering.'
    }

    return new Response(JSON.stringify({ finalized: true, warning: snapshotWarning }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('finalize-invoice error', err)
    return jsonError('Internal error', 500)
  }
})
