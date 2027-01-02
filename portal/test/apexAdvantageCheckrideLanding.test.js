import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, resolve } from 'node:path'
import vm from 'node:vm'

// APEX-WEB-001: the Apex Advantage checkride landing page.
const SITE = resolve(dirname(fileURLToPath(import.meta.url)), '../../site')
const read = (f) => readFileSync(resolve(SITE, f), 'utf-8')
const html = read('apex-advantage-checkride.html')
const script = read('apex-advantage-checkride.js')
const body = html.slice(html.indexOf('<main'), html.indexOf('</main>'))
const jsonLd = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]))
const text = (s) => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()

describe('content and structure', () => {
  it('has one h1 with the approved headline', () => {
    const h1 = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1]))
    expect(h1).toEqual(['Your Checkride Starts Long Before Checkride Day.'])
  })

  it('makes the readiness assessment the primary action, first and last', () => {
    const gold = [...body.matchAll(/<a class="aac-btn aac-btn--gold" href="([^"]+)"/g)].map((m) => m[1])
    expect(gold).toHaveLength(2)
    for (const href of gold) expect(href).toBe('readiness-assessment?source=apex_advantage_checkride')
    expect(body).toContain('href="#products"')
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

  it('advertises no unreleased membership', () => {
    expect(text(body)).not.toMatch(/all.access|membership|\$19\.99|per month|\/month/i)
  })

  it('states the prices and guarantee published elsewhere on the site', () => {
    for (const price of ['$29 one time', '$19 one time', '$129, or $179 with recheck', '$55 per hour']) {
      expect(body).toContain(price)
    }
    expect(read('checkride-prep.html')).toContain('$29')
    expect(read('apex-advantage-airspace-mastery.html')).toContain('$19')
    expect(read('apex-advantage-private-instruction.html')).toContain('$55')
    expect(read('terms.html')).toMatch(/Checkride Prep System[\s\S]{0,80}7-day money-back/)
  })
})

describe('SEO', () => {
  it('is canonical, indexable, in the sitemap and linked from /apex-advantage', () => {
    expect(html).toContain('<link rel="canonical" href="https://apexaviationtx.com/apex-advantage-checkride" />')
    expect(html).not.toContain('noindex')
    expect(read('sitemap.xml')).toContain('<loc>https://apexaviationtx.com/apex-advantage-checkride</loc>')
    expect(read('apex-advantage.html')).toContain('href="apex-advantage-checkride"')
  })

  it('keeps FAQ structured data identical to the visible answers', () => {
    const faq = jsonLd.find((d) => d['@type'] === 'FAQPage')
    const visible = [...body.matchAll(/<summary><h3>([\s\S]*?)<\/h3><\/summary><p>([\s\S]*?)<\/p>/g)]
    expect(faq.mainEntity.map((q) => [q.name, q.acceptedAnswer.text])).toEqual(visible.map((m) => [m[1], m[2]]))
  })
})

// Runs the page script against a minimal fake DOM.
function run(search, { videoSrc = '' } = {}) {
  const events = []
  const makeLink = (dest, href) => {
    const attrs = { href }
    const link = {
      dataset: { aacCta: 'hero', aacDest: dest },
      getAttribute: (k) => attrs[k],
      setAttribute: (k, v) => { attrs[k] = v },
      addEventListener: (_, fn) => { link.click = fn },
    }
    return link
  }
  const links = [
    makeLink('readiness_assessment', 'readiness-assessment?source=apex_advantage_checkride'),
    makeLink('checkride_prep', 'checkride-prep'),
  ]
  const window = {
    location: { search, href: `https://apexaviationtx.com/apex-advantage-checkride${search}` },
    apexTrack: (name, props) => events.push({ name, props }),
  }
  const document = {
    querySelectorAll: (sel) => (sel.includes('data-aac-dest') ? [links[0]] : links),
    getElementById: (id) => (id === 'aacVideo' ? { dataset: { videoSrc } } : null),
  }
  vm.runInNewContext(script, { window, document, URL, URLSearchParams, Object, Array })
  return { events, links }
}

describe('attribution and analytics', () => {
  it('carries incoming UTM tags to the assessment only', () => {
    const { links } = run('?utm_source=meta&utm_medium=paid_social&utm_campaign=c1&fbclid=abc')
    expect(links[0].getAttribute('href')).toBe(
      '/readiness-assessment?source=apex_advantage_checkride&utm_source=meta&utm_medium=paid_social&utm_campaign=c1'
    )
    expect(links[1].getAttribute('href')).toBe('checkride-prep')
  })

  it('invents no UTM tags for untagged visits', () => {
    expect(run('').links[0].getAttribute('href')).toBe('readiness-assessment?source=apex_advantage_checkride')
  })

  it('records a view and clicks, and never a conversion', () => {
    const { events, links } = run('')
    links[0].click()
    expect(events.map((e) => e.name)).toEqual(['landing_page_viewed', 'apex_landing_cta_clicked'])
    const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n')
    expect((script + inline).replace(/^\s*\/\/.*$/gm, '')).not.toMatch(/registration_completed|purchase|generate_lead|'Lead'|CompleteRegistration/)
  })

  it('declares its events in the shared allowlist', () => {
    const allow = read('analytics-events.js')
    for (const name of ['apex_landing_cta_clicked', 'apex_landing_video_played', 'landing_page_viewed', 'product_preview_viewed']) {
      expect(allow).toContain(`'${name}'`)
    }
  })

  it('keeps the poster until a video source is configured', () => {
    expect(body).toContain('data-video-src=""')
    expect(body).toContain('images/CheckrideHero.webp')
    expect(body).not.toContain('<video')
  })
})
