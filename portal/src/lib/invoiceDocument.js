// PAY01 vertical slice -- "Apex PDF" deliverable.
//
// No new rendering dependency: this produces the same print-ready HTML
// document Billing.jsx's existing printInvoice() already opens in a new
// tab and calls window.print() on (browser print-to-PDF is, today,
// Apex's actual PDF mechanism for the legacy simple invoice -- see that
// function in portal/src/pages/Billing.jsx). This module is the same
// idea, extended for the new invoice_number/line-item-kind/tax model
// (v178), and pulled out as a pure, framework-free, testable function --
// buildInvoiceDocumentHtml() takes plain data and returns an HTML
// string; it never touches window/document itself, so a caller (a
// page component, or a future server-rendered endpoint) decides how
// to present it.
//
// amountCents here are always already-computed values from
// billingEngine.js / create_draft_invoice()'s persisted rows -- this
// module does no financial math, only formatting.

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function money(cents) {
  const sign = cents < 0 ? '-' : ''
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`
}

function formatInvoiceNumber(invoiceNumber) {
  if (invoiceNumber == null) return null
  return `INV-${String(invoiceNumber).padStart(6, '0')}`
}

const STATUS_LABEL = { draft: 'Draft', finalized: 'Finalized', void: 'Void' }

function lineItemRow(item) {
  const amountClass = item.amountCents < 0 ? 'item-amount item-amount--credit' : 'item-amount'
  const detail = (item.quantityTenths && item.rateCentsPerHour)
    ? `<div class="item-detail">${(item.quantityTenths / 10).toFixed(1)} hrs @ ${money(item.rateCentsPerHour)}/hr</div>`
    : ''
  return `
    <div class="item${item.kind === 'tax' ? ' item--tax' : ''}">
      <div>
        <span>${escapeHtml(item.description)}</span>
        ${detail}
      </div>
      <strong class="${amountClass}">${money(item.amountCents)}</strong>
    </div>`
}

/**
 * Builds the complete, self-contained, printable HTML document for one
 * invoice. `invoice` is the create_draft_invoice()-persisted row shape
 * (invoiceNumber, invoiceStatus, status, amountCents, issuedAt,
 * finalizedAt), `lineItems` is its invoice_line_items rows in
 * sort_order (camelCase: description, amountCents, kind,
 * quantityTenths, rateCentsPerHour). `studentName` is passed in rather
 * than looked up, same as the existing printInvoice(studentName) call.
 */
export function buildInvoiceDocumentHtml({ invoice, lineItems, studentName }) {
  if (!invoice) throw new TypeError('buildInvoiceDocumentHtml: invoice is required')
  if (!Array.isArray(lineItems) || lineItems.length === 0) throw new TypeError('buildInvoiceDocumentHtml: lineItems must be a non-empty array')

  const invoiceNumberLabel = formatInvoiceNumber(invoice.invoiceNumber)
  const displayId = invoiceNumberLabel ?? `#${String(invoice.id).slice(0, 8).toUpperCase()}`
  const lifecycleStatus = invoice.invoiceStatus ? STATUS_LABEL[invoice.invoiceStatus] ?? invoice.invoiceStatus : null
  const paid = invoice.status === 'paid'
  const issuedDate = invoice.issuedAt ? new Date(invoice.issuedAt).toLocaleDateString() : ''

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Invoice ${escapeHtml(displayId)}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; padding: 40px; max-width: 600px; margin: 0 auto; color: #111; }
    .header { border-bottom: 2px solid #F4B400; padding-bottom: 16px; margin-bottom: 24px; display: flex; justify-content: space-between; align-items: baseline; }
    .title { font-size: 24px; font-weight: 700; letter-spacing: 2px; }
    .subtitle { color: #666; font-size: 13px; }
    .badges { display: flex; gap: 6px; }
    .badge { display: inline-block; padding: 4px 12px; border-radius: 4px; font-size: 12px; font-weight: 700; text-transform: uppercase; }
    .badge--lifecycle { background: #e5e7eb; color: #374151; }
    .badge--paid { background: #bbf7d0; color: #166534; }
    .badge--unpaid { background: #fee2e2; color: #991b1b; }
    .row { display: flex; justify-content: space-between; margin: 8px 0; }
    .label { color: #666; font-size: 13px; }
    .items { margin: 16px 0; border: 1px solid #e5e7eb; border-radius: 6px; overflow: hidden; }
    .item { display: flex; justify-content: space-between; align-items: baseline; padding: 10px 16px; border-bottom: 1px solid #e5e7eb; gap: 16px; }
    .item:last-child { border-bottom: none; }
    .item--tax { color: #4b5563; font-size: 13px; }
    .item-detail { color: #9ca3af; font-size: 11px; margin-top: 2px; }
    .item-amount--credit { color: #166534; }
    .amount { font-size: 28px; font-weight: 700; margin: 24px 0; text-align: right; }
    @media print { body { padding: 20px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="title">APEX <em>Advantage</em></div>
      <div class="subtitle">Apex Aviation &middot; Austin, TX</div>
    </div>
    <div class="badges">
      ${lifecycleStatus ? `<span class="badge badge--lifecycle">${escapeHtml(lifecycleStatus)}</span>` : ''}
      <span class="badge ${paid ? 'badge--paid' : 'badge--unpaid'}">${escapeHtml(invoice.status)}</span>
    </div>
  </div>
  <div class="row"><span class="label">Invoice #</span><strong>${escapeHtml(displayId)}</strong></div>
  <div class="row"><span class="label">Student</span><strong>${escapeHtml(studentName ?? '—')}</strong></div>
  ${issuedDate ? `<div class="row"><span class="label">Issued</span><strong>${escapeHtml(issuedDate)}</strong></div>` : ''}
  <div class="items">
    ${lineItems.map(lineItemRow).join('')}
  </div>
  <div class="amount">Total: ${money(invoice.amountCents)}</div>
  <script>window.onload = () => { window.print(); }</script>
</body>
</html>`
}
