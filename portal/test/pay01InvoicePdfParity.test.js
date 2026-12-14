// invoicePdf.js (tested with real pdf-lib execution under vitest) and
// supabase/functions/_shared/invoicePdf.ts (the actual Deno production
// renderer, which Node cannot execute because it imports pdf-lib from
// https://esm.sh/...) are a deliberate hand-maintained twin, per both
// files' own header comments. Nothing stops them drifting apart except
// discipline -- this test is the enforcement: it extracts the literal
// strings and colors that drive the rendered content from BOTH files
// and fails loudly the moment a labeled field, a document title, a
// footer sentence, or a brand color is edited in one file but not the
// other.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const DIR = path.dirname(fileURLToPath(import.meta.url))
const jsSource = readFileSync(path.join(DIR, '../src/lib/invoicePdf.js'), 'utf8')
const tsSource = readFileSync(path.join(DIR, '../supabase/functions/_shared/invoicePdf.ts'), 'utf8')

function extractAll(source, regex) {
  return [...source.matchAll(regex)].map((m) => m[1])
}

describe('invoicePdf.js / invoicePdf.ts stay in sync', () => {
  it('define the same brand colors', () => {
    const colorRegex = /const (?:NAVY|GOLD|DARK_GRAY|MID_GRAY|LIGHT_BORDER|CREDIT_GREEN) = rgb\(([^)]+)\)/g
    expect(extractAll(tsSource, colorRegex)).toEqual(extractAll(jsSource, colorRegex))
  })

  it('use the same field labels', () => {
    const labelRegex = /label: '([^']+)'/g
    expect(extractAll(tsSource, labelRegex)).toEqual(extractAll(jsSource, labelRegex))
  })

  it('use the same document titles', () => {
    const titleRegex = /documentLabel: '([^']+)'/g
    expect(extractAll(tsSource, titleRegex)).toEqual(extractAll(jsSource, titleRegex))
  })

  it('use the same total labels', () => {
    const totalLabelRegex = /totalLabel: '([^']+)'/g
    expect(extractAll(tsSource, totalLabelRegex)).toEqual(extractAll(jsSource, totalLabelRegex))
  })

  it('use the same footer wording', () => {
    const footerRegex = /footerNote: `([^`]+)`/g
    expect(extractAll(tsSource, footerRegex)).toEqual(extractAll(jsSource, footerRegex))
  })

  it('use the same page geometry and font sizes', () => {
    const geometryRegex = /(PAGE_WIDTH|PAGE_HEIGHT|MARGIN) = (\d+)/g
    expect(extractAll(tsSource, geometryRegex)).toEqual(extractAll(jsSource, geometryRegex))
    const sizeRegex = /size: (\d+),/g
    expect(extractAll(tsSource, sizeRegex)).toEqual(extractAll(jsSource, sizeRegex))
  })

  it('both reject a non-finalized invoice and an unsuccessful payment with the same wording', () => {
    const invoiceGuardRegex = /throw new TypeError\(`buildInvoiceDocumentModel: invoice must be finalized, got \$\{[^}]+\}`\)/
    const paymentGuardRegex = /throw new TypeError\(`buildReceiptDocumentModel: payment must have succeeded, got \$\{[^}]+\}`\)/
    expect(jsSource).toMatch(invoiceGuardRegex)
    expect(tsSource).toMatch(invoiceGuardRegex)
    expect(jsSource).toMatch(paymentGuardRegex)
    expect(tsSource).toMatch(paymentGuardRegex)
  })
})
