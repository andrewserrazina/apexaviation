import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = name => fs.readFileSync(path.join(ROOT, 'site', name), 'utf8')
const html = read('membership.html')

test('membership landing page uses the approved recurring offer and unchanged portal handoff', () => {
  assert.match(html, /<title>Apex Advantage All-Access Membership/)
  assert.match(html, /\$19\.99\/month/)
  assert.match(html, /Monthly recurring billing/i)
  assert.match(html, /Cancel anytime/i)
  assert.match(html, /https:\/\/apexaviationtx\.com\/portal\?source=marketing_membership#membership/)
  const links = [...html.matchAll(/<a\b[^>]*data-membership-handoff[^>]*href="([^"]+)"/g)]
  assert.equal(links.length, 6)
  for (const [, href] of links) {
    const url = new URL(href)
    assert.equal(url.origin, 'https://apexaviationtx.com')
    assert.equal(url.pathname, '/portal')
    assert.equal(url.hash, url.searchParams.get('source') === 'marketing_membership_signin' ? '#account' : '#membership')
  }
  assert.doesNotMatch(html, /"availability"\s*:\s*"https:\/\/schema\.org\/(?:OutOfStock|InStock)"/i)
  assert.doesNotMatch(html, /enrollment is currently paused/i)
  assert.match(html, /Create a free account or sign in/i)
})

test('landing page accurately presents released content, free lab and purchase protections', () => {
  assert.match(html, /286 approved learning items/i)
  assert.match(html, /FAA-S-ACS-6C/)
  assert.match(html, /released,?\s+member-eligible/i)
  assert.match(html, /unreleased Instrument and Commercial resources and inactive Study Packs are not included/i)
  assert.match(html, /Systems Lab is a premium Apex Advantage All-Access capability/i)
  assert.doesNotMatch(html, /Systems Lab[^<]{0,60}\bfree\b|Free for everyone/i)
  assert.match(html, /instructor-led ground instruction/i)
  assert.match(html, /mock oral examinations/i)
  assert.match(html, /existing standalone purchases retain their original access rights/i)
})

test('landing page has accessible navigation, canonical metadata, and responsive styling', () => {
  assert.match(html, /rel="canonical" href="https:\/\/apexaviationtx\.com\/membership"/)
  assert.match(html, /Skip to content/)
  assert.match(html, /aria-label="Primary navigation"/)
  assert.match(html, /<main id="main-content">/)
  assert.match(html, /<details open><summary>/)
  assert.match(read('membership-landing.css'), /prefers-reduced-motion/)
  assert.match(read('membership-landing.css'), /safe-area-inset-bottom/)
  for (const [, src] of html.matchAll(/<img[^>]+src="([^"]+)"/g)) {
    assert.ok(fs.existsSync(path.join(ROOT, 'site', src)), src)
  }
})

test('campaign attribution survives the handoff; click analytics retains its event name', () => {
  const events = []
  let click
  const link = {
    href: 'https://apexaviationtx.com/portal?source=marketing_membership#account',
    dataset: { ctaLabel: 'membership CTA hero' },
    hasAttribute: () => true,
    addEventListener: (type, callback) => { assert.equal(type, 'click'); click = callback }
  }
  const external = { href: 'https://example.com/portal#account' }
  vm.runInNewContext(read('membership-landing.js'), {
    URL, URLSearchParams,
    window: { location: { search: '?utm_source=instagram&utm_medium=paid_social&utm_campaign=checkride&utm_content=story&utm_term=pilot&email=private&source=override' }, apexTrack: (...args) => events.push(args) },
    document: { querySelectorAll: () => [link, external] }
  })
  const result = new URL(link.href)
  assert.equal(result.searchParams.get('source'), 'marketing_membership')
  assert.equal(result.searchParams.get('utm_source'), 'instagram')
  assert.equal(result.searchParams.get('utm_medium'), 'paid_social')
  assert.equal(result.searchParams.get('utm_campaign'), 'checkride')
  assert.equal(result.searchParams.get('utm_content'), 'story')
  assert.equal(result.searchParams.get('utm_term'), 'pilot')
  assert.equal(result.searchParams.has('email'), false)
  assert.equal(result.hash, '#account')
  assert.equal(external.href, 'https://example.com/portal#account')
  click()
  assert.equal(events[0][0], 'membership_cta_clicked')
  assert.equal(events[0][1].location, 'membership CTA hero')
})

test('product marketing mockups are illustrative and use no raw portal screenshots', () => {
  const mockups = [...html.matchAll(/class="[^"]*product-mockup[^"]*" role="img" aria-label="Illustrative /g)]
  assert.equal(mockups.length, 6)
  assert.equal((html.match(/PORTAL PREVIEW/g) || []).length, 6)
  assert.doesNotMatch(html, /images\/(?:QuestionsLibrary|ModelAnswer|ScenarioTraining|ProgressTracking|systems-lab-pitot-static-screenshot)\./)
  assert.match(html, /not an actual student's results/)
  assert.match(html, /images\/pitot-tube-cessna-172\.jpg/)
  assert.match(read('membership-landing.css'), /container-type:inline-size/)
})
