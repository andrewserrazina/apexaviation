// PAY01-R1 Fix 7 -- "Legacy Checkout versus PAY01 duplicate-payment
// protections": create-checkout-session/index.ts's pay-invoice branch
// used to let a second Stripe Checkout Session be created for an
// invoice while a first one was still open (double-click, two tabs),
// which could charge the same invoice twice on two separate sessions.
// handlePayInvoice() in stripe-webhook/index.ts was already race-safe
// (an atomic UPDATE ... WHERE status <> 'paid'), but that only protects
// against two completed sessions being double-counted in the invoices
// table after the fact -- it does nothing to stop Stripe from actually
// charging the customer's card twice in the first place.
//
// Deno/Stripe/Supabase edge functions aren't executed under vitest in
// this repo (see checkoutObservability.test.js's own header comment);
// this asserts against the real source text/structure, the same
// established pattern, rather than trying to execute it.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const source = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/create-checkout-session/index.ts'), 'utf8')
const webhookSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/stripe-webhook/index.ts'), 'utf8')

function payInvoiceBranch() {
  const start = source.indexOf("if (purpose === 'pay-invoice')")
  expect(start, 'pay-invoice branch not found').toBeGreaterThan(-1)
  // The branch ends at the next top-level "return jsonError(`Unknown purpose" line.
  const end = source.indexOf('return jsonError(`Unknown purpose', start)
  expect(end, 'end of pay-invoice branch not found').toBeGreaterThan(start)
  return source.slice(start, end)
}

describe('create-checkout-session pay-invoice: resumes an open session instead of creating a second one', () => {
  const branch = payInvoiceBranch()

  it('selects stripe_session_id on the invoice so a prior attempt can be checked', () => {
    expect(branch).toMatch(/\.select\(`\$\{baseInvoiceColumns\}, invoice_status`\)/)
    expect(branch).toMatch(/baseInvoiceColumns = ['"]id, student_id, description, amount_cents, status, stripe_session_id['"]/)
  })

  it('retrieves the existing Stripe session when one is already on record for this invoice', () => {
    expect(branch).toContain('if (invoice.stripe_session_id)')
    expect(branch).toContain('stripe.checkout.sessions.retrieve(invoice.stripe_session_id)')
  })

  it('blocks creating a new session (409) while the existing one is still open, and returns the existing session to resume', () => {
    const retrieveIdx = branch.indexOf('stripe.checkout.sessions.retrieve')
    const afterRetrieve = branch.slice(retrieveIdx)
    expect(afterRetrieve).toMatch(/existing\.status === ['"]open['"]/)
    const openCheckIdx = afterRetrieve.indexOf("existing.status === 'open'")
    const responseAfterOpenCheck = afterRetrieve.slice(openCheckIdx, openCheckIdx + 400)
    expect(responseAfterOpenCheck).toContain('status: 409')
    expect(responseAfterOpenCheck).toContain('existing.url')
  })

  it('does not block on a completed or expired prior session -- only "open" blocks', () => {
    // Falls through to create a fresh session for any status other than 'open'
    // (and on a retrieval error), not just silently never creating one again.
    expect(branch).toMatch(/\/\/ Unknown\/deleted session on Stripe's side/)
  })

  it('creates the Stripe session before touching the invoice row (an unclaimed session is harmless; a claimed row for a session that never got created would not be)', () => {
    const sessionCreateIdx = branch.indexOf('stripe.checkout.sessions.create(')
    const claimIdx = branch.indexOf(".update({ stripe_session_id: session.id })")
    expect(sessionCreateIdx).toBeGreaterThan(-1)
    expect(claimIdx).toBeGreaterThan(-1)
    expect(sessionCreateIdx).toBeLessThan(claimIdx)
  })

  it('claims the invoice for the new session with the same race-safe "WHERE status <> paid" pattern handlePayInvoice() uses', () => {
    expect(branch).toContain(".from('invoices').update({ stripe_session_id: session.id }).eq('id', invoiceId).neq('status', 'paid')")
  })
})

describe('stripe-webhook handlePayInvoice: still the single source of truth for marking an invoice paid', () => {
  it('still uses an atomic conditional UPDATE, not a read-then-write, to claim the invoice for payment', () => {
    const start = webhookSource.indexOf('async function handlePayInvoice')
    expect(start).toBeGreaterThan(-1)
    const fn = webhookSource.slice(start, start + 800)
    expect(fn).toContain(".update({ status: 'paid'")
    expect(fn).toContain(".neq('status', 'paid')")
    // No read-the-status-then-decide-whether-to-write step in between --
    // the UPDATE's own WHERE clause is the entire guard, so two
    // concurrent calls for two different sessions on the same invoice
    // can never both succeed.
    expect(fn.indexOf(".update(")).toBeLessThan(fn.indexOf(".neq('status', 'paid')"))
  })
})
