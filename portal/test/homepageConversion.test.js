// Homepage conversion: All-Access showcase card and flight-instructor consultation CTA.
// Static source-text checks, same convention as the rest of this suite.
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../site')
const html = readFileSync(path.join(SITE_DIR, 'index.html'), 'utf8').replace(/\r\n/g, '\n')
const between = (from, to) => {
  const start = html.indexOf(from)
  const end = html.indexOf(to, start)
  expect(start, from).toBeGreaterThan(-1)
  expect(end, to).toBeGreaterThan(start)
  return html.slice(start, end)
}
const anchors = (source) => [...source.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)]
  .map(([, attrs, label]) => ({ attrs, label: label.trim(), href: attrs.match(/href="([^"]*)"/)?.[1] }))

const showcase = () => between('id="apex-advantage-live"', 'id="about"')
const card = () => between('id="all-access-card"', '<!-- Free Portal & DPE Guide -->')
const training = () => between('id="flight-training-cta"', 'id="apex-advantage-live"')

describe('homepage All-Access showcase card', () => {
  it('leads the product showcase at $19.99/month across the full grid width', () => {
    expect(showcase()).toContain('id="all-access-card"')
    expect(card()).toContain('grid-column:1/-1')
    expect(card()).toContain('<h3>Apex Advantage All-Access</h3>')
    expect(card()).toMatch(/\$19\.99<\/strong>\/month/)
  })

  it('discloses recurring billing, separate purchases and standalone purchase rights', () => {
    expect(card()).toContain('Monthly recurring billing in USD, renewed automatically until canceled. Cancel anytime.')
    expect(card()).toContain('Private Instruction and live mock orals are paid for separately.')
    expect(card()).toContain('Existing standalone purchases retain their original access rights.')
  })

  it('links to the existing membership page with click tracking', () => {
    const [link] = anchors(card())
    expect(link.href).toBe('membership')
    expect(link.attrs).toContain('data-home-cta="showcase_all_access"')
    expect(existsSync(path.join(SITE_DIR, 'membership.html'))).toBe(true)
  })

  it('keeps the standalone product routes', () => {
    const hrefs = anchors(showcase()).map((a) => a.href)
    for (const href of [
      'portal-login.html?view=signup&dest=dpe-questions',
      'checkride-prep',
      'apex-advantage-mock-oral',
      'apex-advantage-private-instruction#book',
    ]) expect(hrefs).toContain(href)
  })
})

describe('homepage flight-training consultation CTA', () => {
  it('is the primary action, worded exactly, and goes to the existing waitlist form', () => {
    const cta = anchors(training()).find((a) => a.label === 'Talk With a Flight Instructor')
    expect(cta?.href).toBe('#waitlist')
    expect(cta.attrs).toContain('btn--primary')
    expect(cta.attrs).toContain('data-home-cta="flight_consultation"')
    expect(html).toContain('id="waitlistForm"')
  })

  it('keeps the complimentary offer, March 2027 qualification and training page route', () => {
    expect(training()).toContain('Complimentary 20-minute consultation.')
    expect(training()).toContain('our proposed operating base — targeting March 2027.')
    expect(anchors(training()).map((a) => a.href)).toContain('flight-training-taylor')
  })
})
