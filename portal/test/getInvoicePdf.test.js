// PAY01-R2 #3 -- source-assertion tests for get-invoice-pdf/index.ts.
// The real authorization boundary here is invoice_pdf_snapshots' own
// RLS (v183) -- this endpoint deliberately has no application-level
// "is this your invoice" check of its own, so what matters is that it
// actually queries through the caller's forwarded JWT (so RLS applies
// as that real user) rather than through the bare service-role client
// (which would bypass RLS and leak every snapshot to every caller).
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const source = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../supabase/functions/get-invoice-pdf/index.ts'),
  'utf8'
)

describe('get-invoice-pdf/index.ts', () => {
  it('requires an Authorization header', () => {
    expect(source).toMatch(/if \(!authHeader\.replace\('Bearer ', ''\)\.trim\(\)\) return jsonError\('Missing Authorization header', 401\)/)
  })

  it('queries invoice_pdf_snapshots through the caller-JWT-forwarding client, relying on its RLS -- never the bare service-role client', () => {
    expect(source).toMatch(/const authedClient = createClient\(SUPABASE_URL, SERVICE_ROLE_KEY, \{\s*global: \{ headers: \{ Authorization: authHeader \} \},\s*\}\)/)
    expect(source).toMatch(/authedClient\s*\n\s*\.from\('invoice_pdf_snapshots'\)/)
    expect(source).not.toMatch(/createClient\(SUPABASE_URL, SERVICE_ROLE_KEY\)\s*\n/) // no bare service-role client declared at all
  })

  it('validates kind is either invoice or receipt', () => {
    expect(source).toMatch(/if \(kind !== 'invoice' && kind !== 'receipt'\)/)
  })

  it('returns the same 404 whether the invoice does not exist, is not finalized, or belongs to someone else', () => {
    expect(source).toMatch(/if \(!snapshot\) return jsonError\('PDF not found', 404\)/)
  })

  it('decodes the Postgres bytea hex-escape format before responding, rather than forwarding the hex string as the body', () => {
    expect(source).toMatch(/function hexByteaToBytes/)
    expect(source).toMatch(/const bytes = hexByteaToBytes\(snapshot\.pdf_bytes as string\)/)
  })

  it('responds with application/pdf, not JSON', () => {
    expect(source).toMatch(/'Content-Type': 'application\/pdf'/)
  })
})
