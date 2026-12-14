// PAY01-R2 #3 -- source-assertion tests for the receipt-snapshot
// addition to pay01-stripe-webhook/index.ts's handlePaymentIntentSucceeded.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const source = readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '../supabase/functions/pay01-stripe-webhook/index.ts'),
  'utf8'
)

describe('pay01-stripe-webhook/index.ts: receipt PDF snapshot', () => {
  it('generates the receipt only after record_invoice_payment succeeds', () => {
    const paymentIdx = source.indexOf(`await supabase.rpc('record_invoice_payment'`)
    const receiptIdx = source.indexOf('await generateAndStoreReceiptSnapshot(')
    expect(paymentIdx).toBeGreaterThan(-1)
    expect(receiptIdx).toBeGreaterThan(paymentIdx)
  })

  it('a receipt-generation failure is caught locally and never rethrown -- it must not block or retry an already-successful payment', () => {
    const fnMatch = source.match(/async function generateAndStoreReceiptSnapshot[\s\S]*?\n\}/)
    expect(fnMatch).toBeTruthy()
    expect(fnMatch[0]).toMatch(/catch \(err\) \{\s*console\.error\(/)
    expect(fnMatch[0]).not.toMatch(/throw err/)
  })

  it('refuses to snapshot a receipt for an invoice that is not a finalized PAY01 invoice', () => {
    expect(source).toMatch(/invoice\.invoice_status !== 'finalized'/)
  })

  it('tolerates an already-existing receipt snapshot (unique_violation, 23505) as a no-op', () => {
    expect(source).toMatch(/insertErr\.code !== '23505'/)
  })

  it('stores pdf_bytes as a Postgres hex-escape string', () => {
    expect(source).toMatch(/const pdfBytesHex = '\\\\x' \+ Array\.from\(pdfBytes\)\.map/)
  })

  it('imports the shared production PDF renderer, not an inline reimplementation', () => {
    expect(source).toMatch(/import \{ buildReceiptPdfBytes \} from '\.\.\/_shared\/invoicePdf\.ts'/)
  })
})
