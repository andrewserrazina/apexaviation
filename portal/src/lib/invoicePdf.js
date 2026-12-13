// PAY01-R2 #3 -- durable, deterministic Apex invoice/receipt PDFs.
//
// buildInvoiceDocumentHtml() (invoiceDocument.js) is the browser-print
// mechanism Billing.jsx already uses -- it depends on a browser's
// print-to-PDF step actually running, which is not durable: nothing is
// persisted, nobody else can fetch "the PDF" later, and a different
// browser/printer can render it slightly differently. This module
// renders the SAME financial facts directly to real PDF bytes with
// pdf-lib (pure JS, no system dependency, free -- no paid
// document-generation service introduced), so the result can be
// hashed, stored once as an immutable snapshot (see
// supabase-portal-schema-v183-invoice-pdf-snapshots.sql), and served
// back byte-for-byte identically forever after.
//
// This file is the reference implementation, run and tested for real
// under vitest (pdf-lib is pure JS and executes fine under Node). The
// function that actually generates and persists production snapshots
// runs in Deno (supabase/functions/_shared/invoicePdf.ts) because Deno
// Edge Functions in this codebase load npm packages from
// https://esm.sh/..., a specifier Node/vitest cannot resolve -- see
// that file's header for the explicit kept-in-sync contract between
// the two, and pay01InvoicePdfParity.test.js for the drift guard.
//
// Money math is NOT done here, same division of responsibility as
// invoiceDocument.js: amountCents values are already-computed,
// already-persisted integers from billingEngine.js / the invoice
// lifecycle RPCs (v178/v180). This module only formats and lays out.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const NAVY = rgb(0x0b / 255, 0x1f / 255, 0x3a / 255)
const GOLD = rgb(0xf4 / 255, 0xb4 / 255, 0) // Apex gold's blue channel is 0
const DARK_GRAY = rgb(0x2d / 255, 0x37 / 255, 0x48 / 255)
const MID_GRAY = rgb(0x6b / 255, 0x72 / 255, 0x80 / 255)
const LIGHT_BORDER = rgb(0xe5 / 255, 0xe7 / 255, 0xeb / 255)
const CREDIT_GREEN = rgb(0x16 / 255, 0x65 / 255, 0x34 / 255)

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN = 54

export function money(cents) {
  const sign = cents < 0 ? '-' : ''
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`
}

export function formatInvoiceNumber(invoiceNumber) {
  if (invoiceNumber == null) return null
  return `INV-${String(invoiceNumber).padStart(6, '0')}`
}

/**
 * Pure content model for the Apex invoice document -- no rendering, no
 * I/O. `invoice` is the create_draft_invoice()-persisted row shape
 * (camelCase: invoiceNumber, invoiceStatus, status, amountCents,
 * issuedAt), `lineItems` its invoice_line_items rows in sort_order
 * (description, amountCents, kind, quantityTenths, rateCentsPerHour).
 */
export function buildInvoiceDocumentModel({ invoice, lineItems, studentName }) {
  if (!invoice) throw new TypeError('buildInvoiceDocumentModel: invoice is required')
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    throw new TypeError('buildInvoiceDocumentModel: lineItems must be a non-empty array')
  }
  if (invoice.invoiceStatus !== 'finalized') {
    throw new TypeError(`buildInvoiceDocumentModel: invoice must be finalized, got ${invoice.invoiceStatus ?? 'null'}`)
  }

  const displayId = formatInvoiceNumber(invoice.invoiceNumber) ?? `#${String(invoice.id).slice(0, 8).toUpperCase()}`
  const issuedDate = invoice.issuedAt ? new Date(invoice.issuedAt).toLocaleDateString() : null

  const fields = [
    { label: 'Invoice #', value: displayId },
    { label: 'Student', value: studentName ?? '—' },
  ]
  if (issuedDate) fields.push({ label: 'Issued', value: issuedDate })
  fields.push({ label: 'Status', value: invoice.status === 'paid' ? 'Paid' : 'Unpaid' })

  return {
    kind: 'invoice',
    documentLabel: 'INVOICE',
    fields,
    items: lineItems.map((item) => ({
      description: item.description,
      detail: (item.quantityTenths && item.rateCentsPerHour)
        ? `${(item.quantityTenths / 10).toFixed(1)} hrs @ ${money(item.rateCentsPerHour)}/hr`
        : null,
      amountCents: item.amountCents,
      isTax: item.kind === 'tax',
    })),
    totalLabel: 'Total',
    totalCents: invoice.amountCents,
    footerNote: `This is a permanent, unaltered record of invoice ${displayId}, generated when the invoice was finalized. It never changes after that moment.`,
  }
}

/**
 * Pure content model for an Apex payment receipt. `payment` is a
 * payments (v180) row (camelCase: id, amountCents, stripePaymentIntentId,
 * paidAt), `invoice` the invoice it paid (invoiceNumber required --
 * receipts are only ever issued for a finalized invoice's payment).
 */
export function buildReceiptDocumentModel({ invoice, payment, studentName }) {
  if (!invoice) throw new TypeError('buildReceiptDocumentModel: invoice is required')
  if (!payment) throw new TypeError('buildReceiptDocumentModel: payment is required')
  if (payment.status !== 'succeeded') {
    throw new TypeError(`buildReceiptDocumentModel: payment must have succeeded, got ${payment.status}`)
  }

  const invoiceDisplayId = formatInvoiceNumber(invoice.invoiceNumber) ?? `#${String(invoice.id).slice(0, 8).toUpperCase()}`
  const receiptDisplayId = `RCPT-${String(payment.id).slice(0, 8).toUpperCase()}`
  const paidDate = payment.paidAt ? new Date(payment.paidAt).toLocaleDateString() : null

  const fields = [
    { label: 'Receipt #', value: receiptDisplayId },
    { label: 'For Invoice #', value: invoiceDisplayId },
    { label: 'Student', value: studentName ?? '—' },
  ]
  if (paidDate) fields.push({ label: 'Date Paid', value: paidDate })
  fields.push({ label: 'Payment Reference', value: payment.stripePaymentIntentId })

  return {
    kind: 'receipt',
    documentLabel: 'PAYMENT RECEIPT',
    fields,
    items: [],
    totalLabel: 'Amount Paid',
    totalCents: payment.amountCents,
    footerNote: `This receipt confirms a successful payment against invoice ${invoiceDisplayId}. It never changes after the payment that produced it.`,
  }
}

function wrapToWidth(text, font, size, maxWidth) {
  const words = text.split(' ')
  const lines = []
  let current = ''
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (font.widthOfTextAtSize(candidate, size) > maxWidth && current) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines
}

/**
 * Renders a content model (see above) to real PDF bytes. This is the
 * only function in this file that touches pdf-lib's drawing API --
 * everything above it is plain data, independently testable without
 * ever producing a byte of PDF.
 */
export async function renderPdfFromDocumentModel(model) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const contentWidth = PAGE_WIDTH - MARGIN * 2

  const rightAlign = (text, f, size, rightX) => rightX - f.widthOfTextAtSize(text, size)

  let y = PAGE_HEIGHT - MARGIN

  page.drawText('APEX ADVANTAGE', { x: MARGIN, y, size: 18, font: bold, color: NAVY })
  const labelSize = 12
  const labelX = rightAlign(model.documentLabel, bold, labelSize, PAGE_WIDTH - MARGIN)
  page.drawText(model.documentLabel, { x: labelX, y: y + 2, size: labelSize, font: bold, color: GOLD })

  y -= 16
  page.drawText('Apex Aviation · Austin, TX', { x: MARGIN, y, size: 10, font, color: MID_GRAY })

  y -= 14
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 2, color: GOLD })

  y -= 28
  for (const field of model.fields) {
    page.drawText(field.label, { x: MARGIN, y, size: 10, font, color: MID_GRAY })
    const valueText = String(field.value)
    page.drawText(valueText, {
      x: rightAlign(valueText, bold, 11, PAGE_WIDTH - MARGIN),
      y,
      size: 11,
      font: bold,
      color: DARK_GRAY,
    })
    y -= 18
  }

  if (model.items.length > 0) {
    y -= 10
    const tableTop = y
    for (const item of model.items) {
      y -= 8
      const descSize = item.isTax ? 10 : 11
      const descFont = item.isTax ? font : font
      const descColor = item.isTax ? MID_GRAY : DARK_GRAY
      page.drawText(item.description, { x: MARGIN + 10, y, size: descSize, font: descFont, color: descColor })
      const amountText = money(item.amountCents)
      const amountColor = item.amountCents < 0 ? CREDIT_GREEN : DARK_GRAY
      page.drawText(amountText, {
        x: rightAlign(amountText, bold, 11, PAGE_WIDTH - MARGIN - 10),
        y,
        size: 11,
        font: bold,
        color: amountColor,
      })
      if (item.detail) {
        y -= 12
        page.drawText(item.detail, { x: MARGIN + 10, y, size: 8, font, color: MID_GRAY })
      }
      y -= 10
      page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 0.5, color: LIGHT_BORDER })
    }
    page.drawRectangle({
      x: MARGIN,
      y,
      width: contentWidth,
      height: tableTop - y,
      borderColor: LIGHT_BORDER,
      borderWidth: 1,
    })
    y -= 28
  } else {
    y -= 18
  }

  const totalText = `${model.totalLabel}: ${money(model.totalCents)}`
  page.drawText(totalText, {
    x: rightAlign(totalText, bold, 18, PAGE_WIDTH - MARGIN),
    y,
    size: 18,
    font: bold,
    color: NAVY,
  })

  const footerLines = wrapToWidth(model.footerNote, font, 8, contentWidth)
  let footerY = MARGIN + (footerLines.length - 1) * 10
  for (const line of footerLines) {
    page.drawText(line, { x: MARGIN, y: footerY, size: 8, font, color: MID_GRAY })
    footerY -= 10
  }

  return doc.save()
}

export async function buildInvoicePdfBytes(args) {
  return renderPdfFromDocumentModel(buildInvoiceDocumentModel(args))
}

export async function buildReceiptPdfBytes(args) {
  return renderPdfFromDocumentModel(buildReceiptDocumentModel(args))
}
