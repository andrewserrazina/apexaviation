// PAY01-R4 financial isolation review -- create-checkout-session's
// pay-invoice branch and PAY01's invoices (v178's invoice_status/
// finalized_at/etc. columns) share the exact same `invoices` table.
// Before this fix, the branch looked up any row by id with no check
// on invoice_status at all: a student calling this LEGACY, live-
// Stripe endpoint with a PAY01 invoice's id -- their own, finalized,
// unpaid -- would pass every existing check (ownership, not already
// paid, has a balance) and get a real live Stripe Checkout Session for
// it, completely outside PAY01_PAYMENTS_ENABLED, outside PAY01's own
// payment collection path, and outside the isolated pay01-stripe-
// webhook. This was undetectable by testing today only because no
// PAY01 invoice can exist until v176-v185 are applied to production
// (not yet applied) -- it is a real, live-money gap from the moment
// they are, not a hypothetical one.
//
// Round 2 (production execution, Final Predeployment Review): this
// function is deployed BEFORE the v176-v185 migrations land, so
// invoice_status does not exist in production yet at first deploy.
// Confirmed directly against production (read-only): selecting a
// column PostgREST doesn't know about fails the WHOLE query with
// Postgres code 42703 ("undefined column"), not a null/omitted field.
// Since the original fix's select listed invoice_status unconditionally,
// deploying it as originally written would have made every legacy
// invoice look up as "not found" and taken down all of today's
// Checkout payment collection. This file now also covers the
// backward-compatible fallback that fixes that: the fallback must
// trigger ONLY on the specific 42703 error (never a broad catch-all
// that could paper over a real, unrelated outage), and it must never
// be reachable in a way that could let a real PAY01 invoice (non-null
// invoice_status) slip through as if it were legacy.
//
// Deno/Stripe/Supabase edge functions aren't executed under vitest in
// this repo; this asserts against the real source text/structure, the
// same established pattern as payInvoiceDuplicatePaymentGuard.test.js.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const source = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/create-checkout-session/index.ts'), 'utf8')

function payInvoiceBranch() {
  const start = source.indexOf("if (purpose === 'pay-invoice')")
  expect(start, 'pay-invoice branch not found').toBeGreaterThan(-1)
  const end = source.indexOf('return jsonError(`Unknown purpose', start)
  expect(end, 'end of pay-invoice branch not found').toBeGreaterThan(start)
  return source.slice(start, end)
}

describe('create-checkout-session pay-invoice: refuses a PAY01-lifecycle invoice', () => {
  const branch = payInvoiceBranch()

  it('selects invoice_status (alongside the long-established base columns) so a PAY01 invoice can be distinguished from a legacy one', () => {
    expect(branch).toMatch(/baseInvoiceColumns = ['"]id, student_id, description, amount_cents, status, stripe_session_id['"]/)
    expect(branch).toMatch(/\.select\(`\$\{baseInvoiceColumns\}, invoice_status`\)/)
  })

  it('rejects any invoice with a non-null invoice_status before any other check runs', () => {
    const notFoundIdx = branch.indexOf("if (!invoice) return jsonError('Invoice not found', 404)")
    const isolationIdx = branch.indexOf('invoiceStatus !== null')
    const ownershipIdx = branch.indexOf('invoice.student_id !== userData.user.id')
    expect(notFoundIdx).toBeGreaterThan(-1)
    expect(isolationIdx).toBeGreaterThan(-1)
    expect(ownershipIdx).toBeGreaterThan(-1)
    // Order matters: the isolation check must run before ownership/
    // balance checks, not after -- a PAY01 invoice must be refused the
    // same way regardless of whose it is or what it's worth, not only
    // once it's already been confirmed to otherwise look payable.
    expect(notFoundIdx).toBeLessThan(isolationIdx)
    expect(isolationIdx).toBeLessThan(ownershipIdx)
  })

  it('refuses with 404, the same response as an invoice that does not exist at all -- never a distinguishing error', () => {
    const isolationIdx = branch.indexOf('invoiceStatus !== null')
    const line = branch.slice(isolationIdx, isolationIdx + 120)
    expect(line).toContain('jsonError(')
    expect(line).toMatch(/,\s*404\)/)
  })
})

describe('create-checkout-session pay-invoice: backward-compatible with the pre-v178 schema', () => {
  const branch = payInvoiceBranch()

  it('falls back to the base column list (no invoice_status) ONLY on Postgres error code 42703, undefined column', () => {
    expect(branch).toContain("error.code === '42703'")
    // The fallback re-select must use the exact same base column list as
    // the main query -- no drift, no extra/fewer columns between the two.
    const fallbackIdx = branch.indexOf("error.code === '42703'")
    const nextBranchIdx = branch.indexOf('} else {', fallbackIdx)
    const afterFallback = branch.slice(fallbackIdx, nextBranchIdx)
    expect(afterFallback).toMatch(/\.select\(baseInvoiceColumns\)/)
  })

  it('treats the pre-v178 fallback as invoiceStatus = null -- every invoice in a world with no invoice_status column is necessarily legacy', () => {
    const fallbackIdx = branch.indexOf("error.code === '42703'")
    const nextBranchIdx = branch.indexOf('} else {', fallbackIdx)
    const afterFallback = branch.slice(fallbackIdx, nextBranchIdx)
    expect(afterFallback).toMatch(/invoiceStatus\s*=\s*null/)
  })

  it('fails closed (500, no fallback) on any OTHER database error -- never silently treated as the safe pre-migration case', () => {
    // There must be an `else` branch alongside the 42703 special-case
    // that returns an error rather than falling through to the
    // fallback query or to invoiceStatus = null.
    const errorIdx = branch.indexOf('if (error) {')
    expect(errorIdx).toBeGreaterThan(-1)
    const errorBlock = branch.slice(errorIdx, branch.indexOf('if (!invoice)', errorIdx))
    expect(errorBlock).toMatch(/error\.code === '42703'/)
    expect(errorBlock).toMatch(/\}\s*else\s*\{[\s\S]*?jsonError\('Unable to look up invoice', 500\)/)
    // The fallback query's own failure must ALSO fail closed, not fall
    // through with a null/undefined invoice treated as found.
    expect(errorBlock).toMatch(/fallback\.error.*?jsonError\('Unable to look up invoice', 500\)/)
  })

  it('cannot let a real PAY01 invoice slip through the fallback: the 42703 branch is only reachable when the main select -- which always asks for invoice_status -- itself failed', () => {
    // Structural guarantee: invoiceStatus is only ever set to null by
    // the 42703 branch (pre-migration, no such column exists at all) or
    // by a genuinely null invoice_status from a successful post-
    // migration query (data.invoice_status, a real legacy invoice).
    // There is no code path that sets invoiceStatus = null after
    // successfully reading a non-null invoice_status.
    const assignments = [...branch.matchAll(/^\s*invoiceStatus\s*=\s*([^\n;]+)/gm)].map(m => m[1].trim())
    expect(assignments).toEqual(['null', 'data ? data.invoice_status : null'])
  })
})
