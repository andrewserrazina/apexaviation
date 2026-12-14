// PAY01-R2 #3 -- authorized retrieval of a durable invoice/receipt PDF
// snapshot (invoice_pdf_snapshots, v183).
//
// Deliberately does NOT duplicate an authorization check in
// application code: it queries invoice_pdf_snapshots through
// authedClient (service-role key, caller's own JWT forwarded as the
// Authorization header -- same pattern as finalize-invoice/index.ts
// and mobile-dpe/index.ts), so the table's own RLS policies (an
// admin may read any row; a student may read a snapshot only for
// their own, already-finalized invoice) are the actual, single
// source of truth for who may fetch which PDF. A row that doesn't
// come back could mean "no such invoice," "not yours," or "not
// finalized yet" -- this endpoint returns the same 404 for all three,
// on purpose, rather than letting the response distinguish them.
//
// Env vars required (Supabase Edge Function secrets):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (both auto-provided)

import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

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

function hexByteaToBytes(hex: string): Uint8Array {
  const clean = hex.startsWith('\\x') ? hex.slice(2) : hex
  const bytes = new Uint8Array(clean.length / 2)
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(clean.substr(i * 2, 2), 16)
  return bytes
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const authHeader = req.headers.get('Authorization') || ''
  if (!authHeader.replace('Bearer ', '').trim()) return jsonError('Missing Authorization header', 401)

  const authedClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    global: { headers: { Authorization: authHeader } },
  })

  try {
    const url = new URL(req.url)
    const invoiceId = url.searchParams.get('invoice_id')
    const kind = url.searchParams.get('kind') ?? 'invoice'
    if (!invoiceId) return jsonError('Missing invoice_id', 400)
    if (kind !== 'invoice' && kind !== 'receipt') return jsonError('kind must be "invoice" or "receipt"', 400)

    const { data: snapshot, error } = await authedClient
      .from('invoice_pdf_snapshots')
      .select('pdf_bytes, byte_length, sha256, generated_at')
      .eq('invoice_id', invoiceId)
      .eq('kind', kind)
      .maybeSingle()
    if (error) throw error
    if (!snapshot) return jsonError('PDF not found', 404)

    const bytes = hexByteaToBytes(snapshot.pdf_bytes as string)
    return new Response(bytes, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="apex-${kind}-${invoiceId}.pdf"`,
        'X-Apex-Pdf-Sha256': snapshot.sha256 as string,
        'X-Apex-Pdf-Generated-At': snapshot.generated_at as string,
      },
    })
  } catch (err) {
    console.error('get-invoice-pdf error', err)
    return jsonError('Internal error', 500)
  }
})
