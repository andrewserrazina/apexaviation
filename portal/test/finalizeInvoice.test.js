// PAY01-R2 #3 -- source-assertion tests for finalize-invoice/index.ts.
// Deno/Supabase cannot execute under vitest (same constraint every
// other Edge Function test in this repo works around), so this
// asserts on the file's actual structure: the auth.uid()-bound RPC
// call goes through the caller's forwarded JWT, never the bare
// service-role client (which would make finalize_invoice()'s internal
// is_admin(auth.uid()) check always fail), and a PDF-generation
// failure is caught separately from -- and never allowed to overturn
// -- a successful finalize.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const source = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../supabase/functions/finalize-invoice/index.ts'),
  'utf8'
)

describe('finalize-invoice/index.ts', () => {
  it('requires an Authorization header before doing anything else', () => {
    expect(source).toMatch(/if \(!authHeader\.replace\('Bearer ', ''\)\.trim\(\)\) return jsonError\('Missing Authorization header', 401\)/)
  })

  it('calls finalize_invoice through the caller-JWT-forwarding client, not the bare service-role client', () => {
    const authedClientDecl = source.match(/const authedClient = createClient\(SUPABASE_URL, SERVICE_ROLE_KEY, \{\s*global: \{ headers: \{ Authorization: authHeader \} \},\s*\}\)/)
    expect(authedClientDecl).toBeTruthy()
    expect(source).toMatch(/authedClient\.rpc\('finalize_invoice', \{ p_invoice_id: invoiceId \}\)/)
  })

  it('re-fetches the invoice via the service-role client only after finalize_invoice succeeds', () => {
    const finalizeIdx = source.indexOf(`authedClient.rpc('finalize_invoice'`)
    const refetchIdx = source.indexOf(`.from('invoices')`)
    expect(finalizeIdx).toBeGreaterThan(-1)
    expect(refetchIdx).toBeGreaterThan(finalizeIdx)
  })

  it('builds the PDF from buildInvoicePdfBytes (the shared production renderer), not an ad hoc inline implementation', () => {
    expect(source).toMatch(/import \{ buildInvoicePdfBytes \} from '\.\.\/_shared\/invoicePdf\.ts'/)
    expect(source).toMatch(/await buildInvoicePdfBytes\(/)
  })

  it('stores pdf_bytes as a Postgres hex-escape string, not a raw byte array PostgREST cannot coerce', () => {
    expect(source).toMatch(/const pdfBytesHex = '\\\\x' \+ Array\.from\(pdfBytes\)\.map/)
    expect(source).toMatch(/pdf_bytes: pdfBytesHex/)
  })

  it('tolerates an already-existing snapshot (unique_violation, 23505) as a no-op, not an error', () => {
    expect(source).toMatch(/snapshotErr\.code !== '23505'/)
  })

  it('catches PDF-snapshot failures separately from the finalize call, and still reports finalized: true', () => {
    const tryBlockMatch = source.match(/try \{\s*const \{ data: invoice[\s\S]*?\} catch \(snapshotCaughtErr\) \{/)
    expect(tryBlockMatch).toBeTruthy()
    expect(source).toMatch(/finalized: true, warning: snapshotWarning/)
  })
})
