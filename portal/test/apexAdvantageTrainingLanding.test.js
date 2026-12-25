import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import vm from 'node:vm'

// APEX-MKT-003: the Apex Advantage platform landing page (/apex-advantage-training).
const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '../../site')
const read = (f) => readFileSync(resolve(SITE, f), 'utf-8')
const html = read('apex-advantage-training.html')
const css = read('apex-advantage-training.css')
const script = read('apex-advantage-training.js')
const body = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
const jsonLd = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
const text = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

describe('content and structure', () => {
  it('has one h1 with the approved headline', () => {
    const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1]))
    expect(h1).toEqual(['Train Beyond the Checkride.'])
  })

  it('makes the free account the primary action, first and last, and links to the real signup flow', () => {
    const gold = [...body.matchAll(/<a class="aat-btn aat-btn--gold" href="([^"]+)"[^>]*>([^<]+)</g)]
    expect(gold.map((m) => m[2])).toEqual(['Create Your Free Account', 'Create Your Free Account'])
    for (const [, href] of gold) expect(href).toBe('portal-login.html?view=signup')
    expect(existsSync(resolve(SITE, 'portal-login.html'))).toBe(true)
    expect(body.match(/>Explore Training Tools</g)).toHaveLength(2)
    expect(body).toContain('id="tools"')
  })

  it('links only to pages that exist', () => {
    for (const [, href] of body.matchAll(/(?:href|src)="([^"#][^"]*)"/g)) {
      if (/^(https?:|mailto:|tel:)/.test(href)) continue
      const path = href.split(/[?#]/)[0]
      expect(existsSync(resolve(SITE, path)) || existsSync(resolve(SITE, `${path}.html`)), href).toBe(true)
    }
  })

  it('gives every image alt text and dimensions', () => {
    for (const [img] of body.matchAll(/<img [^>]*>/g)) {
      expect(img).toMatch(/alt="[^"]+"/)
      expect(img).toMatch(/width="\d+" height="\d+"/)
    }
  })

  it('advertises no unreleased membership, and no outcome guarantees', () => {
    const t = text(body)
    expect(t).not.toMatch(/all.access|\$19\.99|per month|\/month|monthly/i)
    expect(t).not.toMatch(/guaranteed to pass|pass rate|% of students|testimonial/i)
    expect(html).not.toMatch(/"(aggregateRating|review)"/)
    // "membership" may appear only to say there is none.
    for (const m of t.matchAll(/.{40}membership.{40}/gi)) expect(m[0]).toMatch(/no subscription or membership/i)
  })

  it('labels each offering free, one-time purchase or live, and never says a free account includes paid tools', () => {
    expect(body.match(/aat-badge/g).length).toBeGreaterThanOrEqual(10)
    expect(text(body)).toContain('Nothing paid is included with a free account')
    expect(text(body)).not.toMatch(/everything (is )?(included|free)|all (tools|products) (are )?free/i)
  })

  it('states the prices published on the product pages, and none that are database-managed', () => {
    for (const price of ['$29 one time', '$19 one time', '$55 per hour']) expect(body).toContain(price)
    expect(read('checkride-prep.html')).toContain('$29')
    expect(read('apex-advantage-airspace-mastery.html')).toContain('$19')
    expect(read('apex-advantage-private-instruction.html')).toContain('$55')
    expect(read('terms.html')).toMatch(/Checkride Prep System[\s\S]{0,80}7-day money-back/)
    expect(text(body)).not.toContain('$129')
    expect(text(body)).not.toContain('$179')
  })

  it('does not advertise discontinued or unreleased offerings', () => {
    expect(text(body)).not.toMatch(/ground school (class|registration|course)|group class|O-360|four-stroke|diagnose/i)
  })

  it('uses the brand tokens without redefining gold', () => {
    expect(css).not.toMatch(/(^|[\s{;])--gold\s*:/i)
    expect(css).not.toMatch(/F2C230/i)
  })
})

describe('SEO', () => {
  it('is canonical, indexable, and in the sitemap', () => {
    expect(html).toContain('<link rel="canonical" href="https://apexaviationtx.com/apex-advantage-training" />')
    expect(html).not.toContain('noindex')
    expect(read('sitemap.xml')).toContain('<loc>https://apexaviationtx.com/apex-advantage-training</loc>')
  })

  it('keeps FAQ structured data identical to the visible answers', () => {
    const faq = jsonLd.find((d) => d['@type'] === 'FAQPage')
    const decode = (s) => s.replace(/&amp;/g, '&')
    const visible = [...body.matchAll(/<summary><h3>([\s\S]*?)<\/h3><\/summary><p>([\s\S]*?)<\/p>/g)]
    expect(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(visible.map((m) => [decode(m[1]), decode(m[2])]))
  })

  it('has accurate offers in the item list', () => {
    const list = jsonLd.find((d) => d['@type'] === 'ItemList')
    const prices = Object.fromEntries(list.itemListElement.map((i) => [i.item.name, i.item.offers?.price]))
    expect(prices).toEqual({
      'Checkride Prep System': '29',
      'Airspace Mastery': '19',
      'Private Pilot Mock Oral': undefined,
      'Private Instruction': '55',
    })
  })
})

// Runs the page script against a minimal fake DOM.
function run({ videoSrc = '' } = {}) {
  const events = []
  const link = {
    dataset: { aatCta: 'hero', aatDest: 'free_account' },
    addEventListener: (_, fn) => { link.click = fn },
  }
  const window = {
    location: { search: '?utm_source=meta', href: 'https://apexaviationtx.com/apex-advantage-training?utm_source=meta' },
    apexTrack: (name, props) => events.push({ name, props }),
  }
  const document = {
    querySelectorAll: () => [link],
    getElementById: (id) => (id === 'aatVideo' ? { dataset: { videoSrc } } : null),
  }
  vm.runInNewContext(script, { window, document, Object, Array })
  return { events, link }
}

describe('attribution and analytics', () => {
  it('records a view and clicks, and never a registration or purchase conversion', () => {
    const { events, link } = run()
    link.click()
    expect(events.map((e) => e.name)).toEqual(['landing_page_viewed', 'apex_landing_cta_clicked'])
    expect(events[1].props).toEqual({ landing_page: 'apex_advantage_training', cta_location: 'hero', destination: 'free_account' })
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n')
    expect((script + inline).replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/registration_completed|registration_started|purchase|generate_lead|'Lead'|CompleteRegistration/)
  })

  it('leaves link hrefs alone so site-wide first/last-touch UTM capture is the single source', () => {
    expect(script.replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/setAttribute\('href'|searchParams\.set/)
    expect(body).not.toMatch(/href="[^"]*utm_/)
  })

  it('declares its events in the shared allowlist', () => {
    const allow = read('analytics-events.js')
    for (const name of ['apex_landing_cta_clicked', 'apex_landing_video_played', 'landing_page_viewed', 'product_preview_viewed']) {
      expect(allow).toContain(`'${name}'`)
    }
  })

  it('keeps the commercial section hidden until a video source is configured', () => {
    expect(body).toMatch(/<section[^>]*id="aatWatch"[^>]*\bhidden\b/)
    expect(body).not.toContain('coming soon')
    expect(body).toContain('data-video-src=""')
    expect(body).toContain('images/CheckrideHero.webp')
    expect(body.match(/<video/g)).toHaveLength(1) // only the silent Systems Lab screen recording
    expect(body).toMatch(/<video id="aatReel" controls muted playsinline preload="none" poster=/)
    expect(body).not.toMatch(/<video[^>]*autoplay/)
  })

  it('never autoplays and keeps captions available when a source is set', () => {
    expect(script.replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/autoplay|\.muted\s*=\s*false|\.play\(/)
    expect(script).toContain('video.controls = true')
    expect(script).toContain("captions.kind = 'captions'")
  })
})

describe('accessibility and motion', () => {
  it('has a skip link, labelled landmarks and a reduced-motion rule', () => {
    expect(html).toContain('class="skip-link"')
    expect(body).toMatch(/<main id="main-content" tabindex="-1">/)
    expect((body.match(/aria-labelledby="/g) || []).length).toBeGreaterThanOrEqual(8)
    expect(css).toContain('prefers-reduced-motion:reduce')
    expect(css).toContain('focus-visible')
  })
})
