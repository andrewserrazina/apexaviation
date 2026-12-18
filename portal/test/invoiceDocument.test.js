// PAY01 operational vertical slice -- "Apex PDF" deliverable.
// buildInvoiceDocumentHtml() produces the printable HTML document a
// browser's print-to-PDF turns into the actual PDF, the same mechanism
// Billing.jsx's existing printInvoice() already uses for the legacy
// simple invoice. Tested as a pure string-producing function: real
// print rendering and the browser's print-to-PDF step itself are not
// re-tested here (out of scope -- that's the browser's job, not this
// module's).
import { describe, it, expect } from 'vitest'
import { buildInvoiceDocumentHtml } from '../src/lib/invoiceDocument.js'

const acceptanceCaseLineItems = [
  { description: 'Aircraft rental (hobbs)', amountCents: 26850, kind: 'aircraft_rental', quantityTenths: 15, rateCentsPerHour: 17900 },
  { description: 'Flight instruction', amountCents: 9750, kind: 'flight_instruction', quantityTenths: 15, rateCentsPerHour: 6500 },
  { description: 'Ground instruction', amountCents: 3250, kind: 'ground_instruction', quantityTenths: 5, rateCentsPerHour: 6500 },
]

function baseInvoice(overrides = {}) {
  return { id: 'abcdef12-3456-7890-abcd-ef1234567890', invoiceNumber: 1000, invoiceStatus: 'finalized', status: 'unpaid', amountCents: 39850, issuedAt: '2026-06-01T00:00:00Z', ...overrides }
}

describe('buildInvoiceDocumentHtml: Apex PDF document', () => {
  it('renders the invoice number as INV-000001, not the raw UUID, when one is assigned', () => {
    const html = buildInvoiceDocumentHtml({ invoice: baseInvoice(), lineItems: acceptanceCaseLineItems, studentName: 'Jordan Pilot' })
    expect(html).toContain('INV-001000')
  })

  it('falls back to the short id when no invoice_number has been assigned yet (a draft)', () => {
    const html = buildInvoiceDocumentHtml({ invoice: baseInvoice({ invoiceNumber: null, invoiceStatus: 'draft' }), lineItems: acceptanceCaseLineItems, studentName: 'Jordan Pilot' })
    expect(html).toContain('#ABCDEF12')
    expect(html).not.toContain('INV-')
  })

  it('shows the exact $398.50 total for the PAY01 acceptance case', () => {
    const html = buildInvoiceDocumentHtml({ invoice: baseInvoice(), lineItems: acceptanceCaseLineItems, studentName: 'Jordan Pilot' })
    expect(html).toContain('Total: $398.50')
  })

  it('shows each line item\'s quantity and rate detail when both are present', () => {
    const html = buildInvoiceDocumentHtml({ invoice: baseInvoice(), lineItems: acceptanceCaseLineItems, studentName: 'Jordan Pilot' })
    expect(html).toContain('1.5 hrs @ $179.00/hr')
    expect(html).toContain('0.5 hrs @ $65.00/hr')
  })

  it('shows a discount line as a negative, distinctly styled amount', () => {
    const html = buildInvoiceDocumentHtml({
      invoice: baseInvoice({ amountCents: 37850 }),
      lineItems: [...acceptanceCaseLineItems, { description: 'New-student credit', amountCents: -2000, kind: 'discount' }],
      studentName: 'Jordan Pilot',
    })
    expect(html).toContain('item-amount--credit')
    expect(html).toContain('-$20.00')
  })

  it('escapes a student name that contains HTML-significant characters', () => {
    const html = buildInvoiceDocumentHtml({ invoice: baseInvoice(), lineItems: acceptanceCaseLineItems, studentName: '<script>alert(1)</script>' })
    expect(html).not.toContain('<script>alert(1)</script>')
    expect(html).toContain('&lt;script&gt;')
  })

  it('escapes a line-item description containing HTML-significant characters', () => {
    const html = buildInvoiceDocumentHtml({
      invoice: baseInvoice(),
      lineItems: [{ description: '<img src=x onerror=alert(1)>', amountCents: 100, kind: 'fixed_fee' }],
      studentName: 'Jordan Pilot',
    })
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img')
  })

  it('shows the lifecycle status and the payment status as two separate badges', () => {
    const html = buildInvoiceDocumentHtml({ invoice: baseInvoice({ invoiceStatus: 'finalized', status: 'unpaid' }), lineItems: acceptanceCaseLineItems, studentName: 'Jordan Pilot' })
    expect(html).toContain('Finalized')
    expect(html).toContain('unpaid')
  })

  it('triggers window.print() on load -- this is the actual "PDF" step, via the browser', () => {
    const html = buildInvoiceDocumentHtml({ invoice: baseInvoice(), lineItems: acceptanceCaseLineItems, studentName: 'Jordan Pilot' })
    expect(html).toContain('window.print()')
  })

  it('requires at least one line item', () => {
    expect(() => buildInvoiceDocumentHtml({ invoice: baseInvoice(), lineItems: [], studentName: 'x' })).toThrow(TypeError)
  })

  it('requires an invoice', () => {
    expect(() => buildInvoiceDocumentHtml({ invoice: null, lineItems: acceptanceCaseLineItems, studentName: 'x' })).toThrow(TypeError)
  })
})
