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

  it('selects invoice_status so a PAY01 invoice can be distinguished from a legacy one', () => {
    expect(branch).toMatch(/\.select\(['"]id, student_id, description, amount_cents, status, stripe_session_id, invoice_status['"]\)/)
  })

  it('rejects any invoice with a non-null invoice_status before any other check runs', () => {
    const notFoundIdx = branch.indexOf("if (!invoice) return jsonError('Invoice not found', 404)")
    const isolationIdx = branch.indexOf('invoice.invoice_status !== null')
    const ownershipIdx = branch.indexOf("invoice.student_id !== userData.user.id")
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
    const isolationIdx = branch.indexOf('invoice.invoice_status !== null')
    const line = branch.slice(isolationIdx, isolationIdx + 120)
    expect(line).toContain('jsonError(')
    expect(line).toMatch(/,\s*404\)/)
  })
})
