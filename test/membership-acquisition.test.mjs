// MEM-036: membership-first public acquisition pages.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const read = name => fs.readFileSync(new URL(`../site/${name}`, import.meta.url), 'utf8')

const PRIORITY = {
  'index.html': 'https://apexaviationtx.com/',
  'apex-advantage.html': 'https://apexaviationtx.com/apex-advantage',
  'checkride-prep.html': 'https://apexaviationtx.com/checkride-prep',
  'pricing.html': 'https://apexaviationtx.com/pricing',
  'programs.html': 'https://apexaviationtx.com/programs'
}
const SECONDARY = [
  'apex-advantage-checkride-binder.html',
  'checkride-guide-download.html',
  'dpe-questions.html',
  'flight-training-austin.html',
  'radio-calls.html',
  'spin-awareness.html',
  'weight-balance.html'
]
const jsonLd = html => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]))
const offers = node => {
  if (Array.isArray(node)) return node.flatMap(offers)
  if (!node || typeof node !== 'object') return []
  return [...(node['@type'] === 'Offer' && node.price ? [node] : []), ...Object.values(node).flatMap(offers)]
}
const anchors = html => [...html.matchAll(/<a\b[^>]*>/g)].map(([tag]) => ({ tag, href: tag.match(/\shref="([^"]*)"/)?.[1] }))

test('priority and secondary pages show the recurring price and no legacy $29 offer', () => {
  for (const page of [...Object.keys(PRIORITY), ...SECONDARY]) {
    const html = read(page)
    assert.match(html, /\$19\.99/, page)
    assert.doesNotMatch(html, /\$29\b|data-cp-price|get_checkride_prep_pricing|Launch Price|Launch pricing/i, page)
    assert.doesNotMatch(html, /"price"\s*:\s*"29(\.00)?"/, page)
  }
})

test('priority pages disclose monthly recurrence and cancellation', () => {
  for (const page of Object.keys(PRIORITY)) {
    const html = read(page)
    assert.match(html, /\/month|per month|monthly/i, page)
    assert.match(html, /renews|renewing|recurr/i, page)
    assert.match(html, /cancel/i, page)
  }
})

test('one-time and lifetime wording survives only where it names a historical purchase', () => {
  for (const page of [...Object.keys(PRIORITY), ...SECONDARY]) {
    for (const line of read(page).split(/\r?\n/)) {
      for (const sentence of line.split(/(?<=[.?])\s/)) {
        if (/lifetime/i.test(sentence)) assert.fail(`${page}: ${sentence.trim()}`)
        if (/one[- ]time/i.test(sentence)) assert.match(sentence, /earlier one-time|already bought/i, `${page}: ${sentence.trim()}`)
      }
    }
    assert.doesNotMatch(read(page), /money-back/i, page)
  }
})

test('join CTAs hand off to the existing portal or membership page, never standalone checkout', () => {
  for (const page of [...Object.keys(PRIORITY), ...SECONDARY]) {
    const html = read(page)
    assert.doesNotMatch(html, /dest=checkride-prep|upgrade=checkride-prep/, page)
    if (page !== 'flight-training-austin.html') {
      const ctas = anchors(html).filter(a => a.tag.includes('data-membership-cta'))
      assert.ok(ctas.length, `${page} has no membership CTA`)
      for (const { tag, href } of ctas) {
        assert.ok(tag.includes('data-membership-handoff'), `${page}: ${tag}`)
        assert.match(href, /^(membership|https:\/\/apexaviationtx\.com\/portal\?source=marketing_[a-z_]+#account)$/, page)
      }
      assert.equal(html.split('<script src="membership-landing.js"></script>').length, 2, `${page} helper loaded once`)
    }
  }
  for (const page of Object.keys(PRIORITY)) {
    assert.ok(anchors(read(page)).some(a => /portal\?source=marketing_[a-z_]+#account$/.test(a.href ?? '')), page)
  }
})

test('canonical URLs are unchanged', () => {
  for (const [page, url] of Object.entries(PRIORITY)) {
    assert.ok(read(page).includes(`<link rel="canonical" href="${url}" />`), page)
  }
})

test('structured data parses, matches the offer and keeps separate service offers', () => {
  for (const page of [...Object.keys(PRIORITY), ...SECONDARY]) jsonLd(read(page))
  for (const page of ['apex-advantage.html', 'checkride-prep.html', 'pricing.html']) {
    const membership = offers(jsonLd(read(page))).filter(o => o.price === '19.99')
    assert.equal(membership.length, 1, page)
    assert.equal(membership[0].url, 'https://apexaviationtx.com/membership', page)
    assert.equal(membership[0].priceCurrency, 'USD', page)
  }
  assert.deepEqual(offers(jsonLd(read('pricing.html'))).map(o => o.price).sort(), ['129', '19.99', '55'])
  assert.deepEqual(offers(jsonLd(read('apex-advantage.html'))).map(o => o.price).sort(), ['19.99', '55'])
})

test('unreleased products are excluded and Systems Lab is an All-Access benefit', () => {
  for (const page of ['apex-advantage.html', 'checkride-prep.html', 'pricing.html', 'apex-advantage-checkride-binder.html']) {
    const html = read(page)
    assert.match(html, /released, member-eligible|not included/i, page)
    assert.match(html, /Instrument, Commercial/, page)
    assert.match(html, /inactive Study Packs/, page)
  }
  for (const page of ['apex-advantage.html', 'checkride-prep.html', 'pricing.html']) {
    assert.match(read(page), /Systems Lab is included with All-Access|Systems Lab is included with Apex Advantage/i, page)
  }
})

test('separate instruction prices and planned flight-school language are preserved', () => {
  assert.match(read('index.html'), /\$55/)
  assert.match(read('index.html'), /\$129/)
  assert.match(read('index.html'), /planned[^.]*March 2027/i)
  assert.match(read('pricing.html'), /\$55 per hour/)
  assert.match(read('pricing.html'), /\$129/)
  assert.match(read('pricing.html'), /targeting March 2027/i)
  assert.match(read('programs.html'), /\$55/)
  assert.match(read('programs.html'), /\$129 per session/)
  assert.match(read('programs.html'), /targeting March 2027/i)
  assert.match(read('checkride-prep.html'), /Book a Mock Oral &mdash; \$129/)
})

test('acquisition pages never emit Purchase events; CTA events keep their names', () => {
  for (const page of [...Object.keys(PRIORITY), ...SECONDARY]) {
    assert.doesNotMatch(read(page), /['"](Purchase|purchase_completed|checkout_started|InitiateCheckout)['"]/, page)
  }
  assert.match(read('checkride-prep.html'), /'checkride_prep_cta_click'/)
  assert.match(read('index.html'), /'home_cta_click'/)
  assert.match(read('apex-advantage.html'), /'registration_started'/)
  assert.match(read('apex-advantage-checkride-binder.html'), /'checkride_binder_landing_cta_click'/)
})

test('the handoff helper carries UTMs to the portal and membership page only', () => {
  const events = []
  const clicks = []
  const make = href => ({
    href,
    dataset: { ctaLabel: 'x' },
    hasAttribute: () => true,
    addEventListener: (_, cb) => clicks.push(cb)
  })
  const portal = make('https://apexaviationtx.com/portal?source=marketing_home#account')
  const details = make('https://preview.example/membership')
  const external = make('https://example.com/membership')
  const other = make('https://apexaviationtx.com/checkride-prep')
  vm.runInNewContext(read('membership-landing.js'), {
    URL, URLSearchParams,
    window: { location: { origin: 'https://preview.example', search: '?utm_source=ig&email=private' }, apexTrack: (...a) => events.push(a) },
    document: { querySelectorAll: () => [portal, details, external, other] }
  })
  assert.equal(portal.href, 'https://apexaviationtx.com/portal?source=marketing_home&utm_source=ig#account')
  assert.equal(details.href, 'https://preview.example/membership?utm_source=ig')
  assert.equal(external.href, 'https://example.com/membership')
  assert.equal(other.href, 'https://apexaviationtx.com/checkride-prep')
  clicks.forEach(click => click())
  assert.deepEqual(events.map(e => e[0]), ['membership_cta_clicked', 'membership_cta_clicked'])
})

test('portal surfaces label the retained standalone checkout as separate from membership', () => {
  const login = read('portal-login.html')
  assert.match(login, /id="checkridePrepInstantBox" hidden/)
  assert.match(login, /id="checkridePrepDivider" hidden/)
  assert.match(login, /\.instant-access-box\[hidden\] \{ display: none; \}/)
  assert.match(login, /Standalone one-time purchase, separate from All-Access/)
  assert.match(login, /cpInstantBox\.hidden = false/)
  assert.match(login, /purpose: 'signup-and-unlock-checkride-prep'/)
  assert.match(read('portal.html'), /standalone one-time purchase\. Or get it with All-Access membership, \$19\.99\/month/)
})
