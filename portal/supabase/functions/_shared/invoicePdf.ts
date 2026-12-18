// PAY01-R2 #3 -- durable, deterministic Apex invoice/receipt PDFs.
//
// This is the PRODUCTION PDF renderer: the only place a finalized
// invoice's or a successful payment's PDF snapshot is actually built
// before being written, once, to invoice_pdf_snapshots
// (supabase-portal-schema-v183-invoice-pdf-snapshots.sql).
//
// It is a deliberate line-for-line twin of
// portal/src/lib/invoicePdf.js, not an import of it: Deno Edge
// Functions in this codebase load npm packages from
// https://esm.sh/... (see every other function's header), a
// specifier Node/vitest cannot resolve, and Supabase's deploy bundler
// only ships files under supabase/functions/ -- there is no working
// way to share one file across that boundary today. The .js file is
// where this logic is actually exercised under vitest with real
// pdf-lib execution (byte-for-byte content assertions); this file is
// exercised only via source-text assertions (the Deno/Stripe/Supabase
// pattern every other Edge Function test in this repo already uses).
// portal/test/pay01InvoicePdfParity.test.js reads both files and
// fails if their shared literal strings (labels, colors, footer
// wording) drift apart -- keep any content change in both places.
import { PDFDocument, StandardFonts, rgb } from 'https://esm.sh/pdf-lib@1.17.1'

const NAVY = rgb(0x0b / 255, 0x1f / 255, 0x3a / 255)
const GOLD = rgb(0xf4 / 255, 0xb4 / 255, 0) // Apex gold's blue channel is 0
const DARK_GRAY = rgb(0x2d / 255, 0x37 / 255, 0x48 / 255)
const MID_GRAY = rgb(0x6b / 255, 0x72 / 255, 0x80 / 255)
const LIGHT_BORDER = rgb(0xe5 / 255, 0xe7 / 255, 0xeb / 255)
const CREDIT_GREEN = rgb(0x16 / 255, 0x65 / 255, 0x34 / 255)

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792
const MARGIN = 54

export function money(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`
}

export function formatInvoiceNumber(invoiceNumber: number | null | undefined): string | null {
  if (invoiceNumber == null) return null
  return `INV-${String(invoiceNumber).padStart(6, '0')}`
}

interface DocumentField { label: string; value: string }
interface DocumentItem { description: string; detail: string | null; amountCents: number; isTax: boolean }
interface DocumentModel {
  kind: 'invoice' | 'receipt'
  documentLabel: string
  fields: DocumentField[]
  items: DocumentItem[]
  totalLabel: string
  totalCents: number
  footerNote: string
}

export function buildInvoiceDocumentModel({ invoice, lineItems, studentName }: {
  invoice: { id: string; invoiceNumber: number | null; invoiceStatus: string | null; status: string; amountCents: number; issuedAt: string | null }
  lineItems: Array<{ description: string; amountCents: number; kind: string | null; quantityTenths: number | null; rateCentsPerHour: number | null }>
  studentName: string | null
}): DocumentModel {
  if (!invoice) throw new TypeError('buildInvoiceDocumentModel: invoice is required')
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    throw new TypeError('buildInvoiceDocumentModel: lineItems must be a non-empty array')
  }
  if (invoice.invoiceStatus !== 'finalized') {
    throw new TypeError(`buildInvoiceDocumentModel: invoice must be finalized, got ${invoice.invoiceStatus ?? 'null'}`)
  }

  const displayId = formatInvoiceNumber(invoice.invoiceNumber) ?? `#${String(invoice.id).slice(0, 8).toUpperCase()}`
  const issuedDate = invoice.issuedAt ? new Date(invoice.issuedAt).toLocaleDateString() : null

  const fields: DocumentField[] = [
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

export function buildReceiptDocumentModel({ invoice, payment, studentName }: {
  invoice: { id: string; invoiceNumber: number | null }
  payment: { id: string; amountCents: number; status: string; stripePaymentIntentId: string; paidAt: string | null }
  studentName: string | null
}): DocumentModel {
  if (!invoice) throw new TypeError('buildReceiptDocumentModel: invoice is required')
  if (!payment) throw new TypeError('buildReceiptDocumentModel: payment is required')
  if (payment.status !== 'succeeded') {
    throw new TypeError(`buildReceiptDocumentModel: payment must have succeeded, got ${payment.status}`)
  }

  const invoiceDisplayId = formatInvoiceNumber(invoice.invoiceNumber) ?? `#${String(invoice.id).slice(0, 8).toUpperCase()}`
  const receiptDisplayId = `RCPT-${String(payment.id).slice(0, 8).toUpperCase()}`
  const paidDate = payment.paidAt ? new Date(payment.paidAt).toLocaleDateString() : null

  const fields: DocumentField[] = [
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

function wrapToWidth(text: string, font: any, size: number, maxWidth: number): string[] {
  const words = text.split(' ')
  const lines: string[] = []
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

export async function renderPdfFromDocumentModel(model: DocumentModel): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const contentWidth = PAGE_WIDTH - MARGIN * 2

  const rightAlign = (text: string, f: any, size: number, rightX: number) => rightX - f.widthOfTextAtSize(text, size)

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
      const descColor = item.isTax ? MID_GRAY : DARK_GRAY
      page.drawText(item.description, { x: MARGIN + 10, y, size: descSize, font, color: descColor })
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

export async function buildInvoicePdfBytes(args: Parameters<typeof buildInvoiceDocumentModel>[0]): Promise<Uint8Array> {
  return renderPdfFromDocumentModel(buildInvoiceDocumentModel(args))
}

export async function buildReceiptPdfBytes(args: Parameters<typeof buildReceiptDocumentModel>[0]): Promise<Uint8Array> {
  return renderPdfFromDocumentModel(buildReceiptDocumentModel(args))
}
