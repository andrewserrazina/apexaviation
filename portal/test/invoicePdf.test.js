// Real execution tests for invoicePdf.js -- pdf-lib is pure JS, so
// unlike the Deno Edge Function source, this can genuinely run and be
// inspected, not just asserted on as source text. decodePdfText()
// below inflates the actual FlateDecode content stream pdf-lib
// produces and hex-decodes its Tj operators back to the literal
// characters that were drawn, so these tests check the real rendered
// text, not just "did pdf-lib not throw."
import { describe, it, expect } from 'vitest'
import zlib from 'node:zlib'
import { PDFDocument } from 'pdf-lib'
import {
  money,
  formatInvoiceNumber,
  buildInvoiceDocumentModel,
  buildReceiptDocumentModel,
  buildInvoicePdfBytes,
  buildReceiptPdfBytes,
} from '../src/lib/invoicePdf.js'

async function decodePdfText(bytes) {
  const doc = await PDFDocument.load(bytes)
  let text = ''
  for (let p = 0; p < doc.getPageCount(); p++) {
    const page = doc.getPage(p)
    const contents = page.node.Contents()
    const refs = contents?.array ? contents.array : [contents]
    for (const ref of refs) {
      const stream = doc.context.lookup(ref)
      const raw = stream.getContents()
      const decoded = zlib.inflateSync(Buffer.from(raw)).toString('latin1')
      text += decoded
      for (const match of decoded.matchAll(/<([0-9A-Fa-f]+)>\s*Tj/g)) {
        text += Buffer.from(match[1], 'hex').toString('latin1')
      }
    }
  }
  return text
}

const invoice = {
  id: '11111111-2222-3333-4444-555555555555',
  invoiceNumber: 42,
  invoiceStatus: 'finalized',
  status: 'unpaid',
  amountCents: 23925,
  issuedAt: '2026-11-01T00:00:00Z',
}
const lineItems = [
  { description: 'Aircraft rental', amountCents: 20000, kind: 'aircraft_rental', quantityTenths: 20, rateCentsPerHour: 10000 },
  { description: 'Flight instruction', amountCents: 2000, kind: 'flight_instruction' },
  { description: 'Texas sales tax (8.25%)', amountCents: 1925, kind: 'tax' },
]

describe('money / formatInvoiceNumber', () => {
  it('formats cents as dollars', () => {
    expect(money(23925)).toBe('$239.25')
    expect(money(-500)).toBe('-$5.00')
  })
  it('pads the invoice number to 6 digits with an INV- prefix', () => {
    expect(formatInvoiceNumber(42)).toBe('INV-000042')
    expect(formatInvoiceNumber(null)).toBeNull()
  })
})

describe('buildInvoiceDocumentModel', () => {
  it('rejects a non-finalized invoice -- there is no legitimate reason to snapshot a draft', () => {
    expect(() => buildInvoiceDocumentModel({ invoice: { ...invoice, invoiceStatus: 'draft' }, lineItems, studentName: 'Jane' }))
      .toThrow(/must be finalized/)
  })
  it('rejects an empty line-item list', () => {
    expect(() => buildInvoiceDocumentModel({ invoice, lineItems: [], studentName: 'Jane' })).toThrow(/non-empty/)
  })
  it('carries the formatted invoice number and total through unchanged', () => {
    const model = buildInvoiceDocumentModel({ invoice, lineItems, studentName: 'Jane Pilot' })
    expect(model.fields.find((f) => f.label === 'Invoice #').value).toBe('INV-000042')
    expect(model.totalCents).toBe(23925)
    expect(model.items).toHaveLength(3)
  })
})

describe('buildReceiptDocumentModel', () => {
  const payment = {
    id: '99999999-aaaa-bbbb-cccc-dddddddddddd',
    amountCents: 23925,
    status: 'succeeded',
    stripePaymentIntentId: 'pi_test_abc123',
    paidAt: '2026-11-02T00:00:00Z',
  }
  it('rejects a payment that has not succeeded -- no receipt for a failed or pending charge', () => {
    expect(() => buildReceiptDocumentModel({ invoice, payment: { ...payment, status: 'failed' }, studentName: 'Jane' }))
      .toThrow(/must have succeeded/)
  })
  it('references the paid invoice and carries the payment amount', () => {
    const model = buildReceiptDocumentModel({ invoice, payment, studentName: 'Jane Pilot' })
    expect(model.fields.find((f) => f.label === 'For Invoice #').value).toBe('INV-000042')
    expect(model.fields.find((f) => f.label === 'Payment Reference').value).toBe('pi_test_abc123')
    expect(model.totalCents).toBe(23925)
    expect(model.totalLabel).toBe('Amount Paid')
  })
})

describe('buildInvoicePdfBytes: real rendering, real content', () => {
  it('produces a well-formed, single-page PDF', async () => {
    const bytes = await buildInvoicePdfBytes({ invoice, lineItems, studentName: 'Jane Pilot' })
    expect(Buffer.from(bytes.slice(0, 5)).toString('latin1')).toBe('%PDF-')
    const loaded = await PDFDocument.load(bytes)
    expect(loaded.getPageCount()).toBe(1)
    expect(loaded.getPage(0).getSize()).toEqual({ width: 612, height: 792 })
  })

  it('actually renders the invoice number, student name, line items and total as text -- not just valid PDF structure', async () => {
    const bytes = await buildInvoicePdfBytes({ invoice, lineItems, studentName: 'Jane Pilot' })
    const text = await decodePdfText(bytes)
    expect(text).toContain('APEX ADVANTAGE')
    expect(text).toContain('INVOICE')
    expect(text).toContain('INV-000042')
    expect(text).toContain('Jane Pilot')
    expect(text).toContain('Aircraft rental')
    expect(text).toContain('Flight instruction')
    expect(text).toContain('Texas sales tax (8.25%)')
    expect(text).toContain('Total: $239.25')
  })

  it('is deterministic -- the same invoice data renders byte-for-byte identical text content every time', async () => {
    const bytesA = await buildInvoicePdfBytes({ invoice, lineItems, studentName: 'Jane Pilot' })
    const bytesB = await buildInvoicePdfBytes({ invoice, lineItems, studentName: 'Jane Pilot' })
    const textA = await decodePdfText(bytesA)
    const textB = await decodePdfText(bytesB)
    expect(textA).toBe(textB)
  })
})

describe('buildReceiptPdfBytes: real rendering, real content', () => {
  const payment = {
    id: '99999999-aaaa-bbbb-cccc-dddddddddddd',
    amountCents: 23925,
    status: 'succeeded',
    stripePaymentIntentId: 'pi_test_abc123',
    paidAt: '2026-11-02T00:00:00Z',
  }
  it('renders the receipt number, invoice reference, amount paid and payment reference as text', async () => {
    const bytes = await buildReceiptPdfBytes({ invoice, payment, studentName: 'Jane Pilot' })
    const text = await decodePdfText(bytes)
    expect(text).toContain('PAYMENT RECEIPT')
    expect(text).toContain('RCPT-99999999')
    expect(text).toContain('INV-000042')
    expect(text).toContain('pi_test_abc123')
    expect(text).toContain('Amount Paid: $239.25')
  })
})
