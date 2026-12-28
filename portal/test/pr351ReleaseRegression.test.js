// PR #351 release regression: the owner-approved claims, checkout paths and
// geographic consolidation this PR changed. Static source-text checks, same
// convention as the rest of this suite (plain HTML / Deno source, not modules).
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SITE_DIR = path.join(REPO_ROOT, 'site')
const CRLF = new RegExp(String.fromCharCode(13, 10), 'g')
const read = (rel) => readFileSync(path.join(SITE_DIR, rel), 'utf8').replace(CRLF, '\n')
const readRepo = (rel) => readFileSync(path.join(REPO_ROOT, rel), 'utf8').replace(CRLF, '\n')
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const jsonLd = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))

describe('Checkride Prep claims match the live catalog (Private Pilot only; Commercial in development)', () => {
  const pages = ['index.html', 'apex-advantage.html']

  for (const page of pages) {
    it(`${page}: no visible text or structured data claims Checkride Prep serves Commercial candidates`, () => {
      const html = read(page)
      expect(html).not.toMatch(/Private, Instrument, and Commercial candidates/)
      expect(html).not.toMatch(/checkride prep system are open to student pilots through commercial candidates/i)
      const ld = JSON.stringify(jsonLd(html))
      expect(ld).not.toMatch(/Checkride Prep[^"]*Commercial candidates/)
    })
  }

  it('homepage FAQ visible answers and FAQPage schema stay identical after the correction', () => {
    const html = read('index.html')
    const faq = jsonLd(html).find((b) => b['@type'] === 'FAQPage')
    const visible = text(html)
    const corrected = faq.mainEntity.filter((q) => /All-Access/.test(q.acceptedAnswer.text))
    expect(corrected.length).toBeGreaterThanOrEqual(2)
    for (const q of corrected) {
      expect(q.acceptedAnswer.text).toContain('$19.99/month')
      expect(q.acceptedAnswer.text).toContain('Instrument and Commercial content is not included')
      // The membership claim in the schema must appear verbatim in the visible page.
      const key = q.acceptedAnswer.text.match(/All-Access.*?content is not included/)[0]
      expect(visible).toContain(key)
    }
  })

  it('the Checkride Prep product page still describes the same scope', () => {
    expect(text(read('checkride-prep.html'))).toMatch(/built and live for the Private Pilot certificate today\. Instrument Rating and Commercial Pilot content is in development/)
  })
})

describe('Mock Oral checkout: the legacy $99 path is retired; the $129 and $179 v2 products are intact', () => {
  const fn = readRepo('portal/supabase/functions/create-checkout-session/index.ts')

  it("'book-mock-oral' returns 410 and creates no Stripe session", () => {
    const start = fn.indexOf("if (purpose === 'book-mock-oral') {")
    expect(start).toBeGreaterThan(-1)
    const block = fn.slice(start, fn.indexOf('\n    }\n', start))
    expect(block).toMatch(/jsonError\([^)]*, 410\)/)
    expect(block).not.toContain('stripe.checkout.sessions.create')
  })

  it('no $99 price constant or line item remains', () => {
    expect(fn).not.toMatch(/MOCK_ORAL_PRICE_CENTS/)
    expect(fn).not.toMatch(/\b9900\b/)
    expect(fn).not.toContain('60-Minute Mock Oral')
  })

  it("v2 purposes still price from the mock_oral_products row (never a client or hardcoded amount)", () => {
    for (const purpose of ['book-mock-oral-v2', 'signup-and-book-mock-oral-v2']) {
      const start = fn.indexOf(`if (purpose === '${purpose}')`)
      expect(start, purpose).toBeGreaterThan(-1)
      const block = fn.slice(start, start + 9000)
      expect(block).toContain(".from('mock_oral_products')")
      expect(block).toContain('unit_amount: product.price_cents')
    }
  })

  it('stripe-webhook keeps its legacy handler and the v2 booking handler', () => {
    const wh = readRepo('portal/supabase/functions/stripe-webhook/index.ts')
    expect(wh).toContain("purpose === 'book-mock-oral'")
    expect(wh).toMatch(/handleMockOralBookingV2/)
  })

  it('the public Mock Oral page reads prices from mock_oral_products, so $129/$179 come from the catalog', () => {
    const html = read('apex-advantage-mock-oral.html')
    expect(html).toContain(".from('mock_oral_products').select('*').eq('active', true)")
    expect(html).not.toMatch(/\$99\b/)
  })
})

describe('Austin airports article: T74 distance distinguishes straight-line from road distance', () => {
  for (const file of ['blog-general-aviation-airports-austin-texas.html', 'posts/general-aviation-airports-austin-texas.md']) {
    it(file, () => {
      const src = read(file)
      expect(src).toContain('about 28 miles northeast of downtown Austin in a straight line (roughly 35 miles by road)')
      expect(src).not.toMatch(/Taylor, 35 miles northeast of Austin/)
    })
  }

  it('the Austin landing page uses the same distances in its FAQ and FAQPage schema', () => {
    const html = read('flight-training-austin.html')
    const answer = jsonLd(html).flatMap((b) => b['@graph'] || [b]).find((g) => g['@type'] === 'FAQPage')
      .mainEntity.find((q) => /How far is Taylor Municipal/.test(q.name)).acceptedAnswer.text
    expect(answer).toMatch(/About 28 miles northeast of downtown Austin in a straight line \(24 nautical miles\)\. By road it's roughly 35 miles/)
    expect(text(html)).toContain(answer)
    expect(html).not.toMatch(/35 miles northeast/)
  })
})

describe('Austin flagship page: status, metadata and structured data', () => {
  const html = read('flight-training-austin.html')

  it('canonical, title and a single H1', () => {
    expect(html).toContain('<link rel="canonical" href="https://apexaviationtx.com/flight-training-austin" />')
    expect(html).toContain('<title>Flight Training in Austin, TX | Apex Aviation</title>')
    expect((html.match(/<h1[\s>]/g) || []).length).toBe(1)
  })

  it('states the planned-T74 status and makes no operating-facility claim', () => {
    const t = text(html)
    expect(t).toContain('subject to airport authorization and operational readiness')
    expect(t).toContain('No flight lessons are available yet')
    expect(t).not.toMatch(/now enrolling|our Austin facility|book a flight lesson|Apex Aviation (provides|offers|operates)/i)
  })

  it('structured data: WebPage, BreadcrumbList, a not-yet-available Service, FAQPage; no LocalBusiness', () => {
    const graph = jsonLd(html).flatMap((b) => b['@graph'] || [b])
    expect(graph.map((g) => g['@type'])).toEqual(['WebPage', 'BreadcrumbList', 'Service', 'FAQPage'])
    expect(graph.find((g) => g['@type'] === 'Service').description).toMatch(/Not yet available/)
    expect(JSON.stringify(graph)).not.toMatch(/LocalBusiness|PostalAddress/)
  })

  it('catalog claims match the live products', () => {
    const t = text(html)
    expect(t).toContain('300+ DPE-style questions, included with All-Access at $19.99/month, cancel anytime')
    expect(t).toMatch(/\$55\/hour/)
    expect(t).toMatch(/\$129/)
    expect(t).not.toMatch(/every ACS area/)
  })
})

describe('Geographic consolidation: seven markets plus the Central Texas launch page, 22 retired pages 301 to /service-areas', () => {
  const KEPT = ['austin', 'taylor', 'hutto', 'round-rock', 'georgetown', 'pflugerville', 'elgin']
  const redirects = read('_redirects')
  const retired = [...redirects.matchAll(/^\/flight-training-([a-z-]+)\s+\/service-areas\s+301$/gm)].map((m) => m[1])

  it('the training prefix contains exactly seven priority markets and the calculator', () => {
    const files = readdirSync(SITE_DIR).filter((f) => /^flight-training-.*\.html$/.test(f)).map((f) => f.slice(16, -5)).sort()
    expect(files).toEqual([...KEPT, 'central-texas', 'cost-calculator'].sort())
  })

  it('22 retired slugs redirect (clean and .html) and none still exists as a file', () => {
    expect(retired.length).toBe(22)
    for (const slug of retired) {
      expect(KEPT).not.toContain(slug)
      expect(redirects).toMatch(new RegExp(`^/flight-training-${slug}\\.html\\s+/service-areas\\s+301$`, 'm'))
      expect(existsSync(path.join(SITE_DIR, `flight-training-${slug}.html`))).toBe(false)
    }
  })

  it('redirect rules sit above the 404 catch-all', () => {
    expect(redirects.indexOf('/flight-training-wimberley.html')).toBeLessThan(redirects.indexOf('/*  /404.html  404'))
  })

  it('no site page or sitemap entry links to a retired city page', () => {
    const offenders = []
    for (const f of readdirSync(SITE_DIR).filter((x) => x.endsWith('.html') || x === 'sitemap.xml')) {
      const src = read(f)
      for (const slug of retired) if (new RegExp(`flight-training-${slug}(?![a-z-])`).test(src)) offenders.push(`${f} -> ${slug}`)
    }
    expect(offenders).toEqual([])
  })
})

describe('Gold CTAs carry navy text in every state', () => {
  const css = read('styles.css')
  it('primary and nav buttons, hover/active/disabled and the nav override use navy', () => {
    expect(css).toMatch(/\.btn--primary \{\s*background: var\(--blue\);\s*color: var\(--navy\);/)
    expect(css).toMatch(/\.btn--nav \{\s*background: var\(--blue\);\s*color: var\(--navy\);/)
    expect(css).toMatch(/\.nav__links a\.btn--nav,\s*\.nav__links a\.btn--nav:hover \{ color: var\(--navy\); \}/)
    expect(css).toMatch(/\.btn--primary:active,\s*\.btn--nav:active \{[^}]*color: var\(--navy\)/)
    expect(css).toMatch(/\.btn:focus-visible \{[^}]*outline: 3px solid/)
    expect(css).toMatch(/\.btn--primary:disabled,\s*\.btn--primary\[aria-disabled="true"\] \{ color: var\(--navy\); \}/)
  })
})
