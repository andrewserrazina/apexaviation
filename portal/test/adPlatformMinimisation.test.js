// AA-UX-003 (#404), owner decision 2026-12-19: stop forwarding account ids
// and unnecessary event properties to Google (gtag) and Meta (fbq). Loads
// the real site/analytics-events.js in jsdom and captures what each
// platform would receive, next to what the first-party insert receives.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const source = readFileSync(path.join(REPO, 'site/analytics-events.js'), 'utf8')

const PROFILE = '6f1c1b1e-1111-4000-8000-000000000001'
let sent

function load(url) {
  const u = new URL(url)
  vi.stubGlobal('location', { href: u.href, search: u.search, hostname: u.hostname, pathname: u.pathname, hash: u.hash })
  // eslint-disable-next-line no-new-func
  new Function(source)()
  sent = { gtag: [], fbq: [], db: [] }
  window.gtag = (...args) => sent.gtag.push(args)
  window.fbq = (...args) => sent.fbq.push(args)
  window.apexSupabase = { from: () => ({ insert: (row) => { sent.db.push(row); return Promise.resolve({}) } }) }
}

beforeEach(() => {
  localStorage.clear()
  for (const k of ['apexTrack', 'apexTrackStandard', 'gtag', 'fbq', 'apexSupabase']) delete window[k]
})
afterEach(() => vi.unstubAllGlobals())

const HOSTILE = {
  profile_id: PROFILE,
  session_id: 'cs_live_a1b2c3',
  email: 'student@example.com',
  score: 7,
  total: 10,
  readiness_band: 'not_ready',
  weakest_category: 'Airspace',
  topic: 'my notes about my medical',
  module_id: 'm-4',
  question_number: 12,
  landing_page: 'https://apexaviationtx.com/portal.html?gclid=abc',
  source: PROFILE,
  product: 'checkride_prep',
  price: 29,
  tier: 'monthly',
  checkout_step: 'started',
  location: 'pricing_card',
}

describe('apexTrack: what Google and Meta receive', () => {
  it('sends only allow-listed, non-identifying properties to gtag and fbq', () => {
    load('https://apexaviationtx.com/portal.html?utm_source=facebook&utm_medium=paid_social&utm_campaign=CQ01&fbclid=FB.123&gclid=G.456')
    localStorage.setItem('apex_referrer', 'https://www.google.com/search?q=private+pilot')
    window.apexTrack('checkout_started', HOSTILE)

    const [[, gName, gProps]] = sent.gtag
    const [[fMethod, fName, fProps]] = sent.fbq
    expect(gName).toBe('checkout_started')
    expect([fMethod, fName]).toEqual(['trackCustom', 'checkout_started'])
    expect(gProps).toEqual(fProps)
    expect(gProps).toEqual({
      traffic_source: 'facebook', traffic_medium: 'paid_social', campaign: 'CQ01', device_type: expect.any(String),
      product: 'checkride_prep', price: 29, tier: 'monthly', checkout_step: 'started', location: 'pricing_card',
    })
  })

  it('never forwards an account id, browser id, click id, referrer, session id, email or URL, under any key', () => {
    load('https://apexaviationtx.com/portal.html?gclid=G.456&fbclid=FB.123')
    localStorage.setItem('apex_referrer', 'https://www.google.com/')
    window.apexTrack('purchase_completed', HOSTILE)
    window.apexTrack('practice_session_completed', { profile_id: PROFILE, score: 9, source: 'readiness_assessment' })
    const forwarded = JSON.stringify([sent.gtag, sent.fbq])
    for (const needle of [PROFILE, 'cs_live', '@example.com', 'G.456', 'FB.123', 'google.com', 'apex_anon', 'my notes', '"score"', 'profile_id', 'click_ids', 'referrer', 'session_id']) {
      expect(forwarded, needle).not.toContain(needle)
    }
    const anon = window.apexGetAnonId()
    if (anon) expect(forwarded).not.toContain(anon)
    expect(sent.gtag[1][2]).toMatchObject({ source: 'readiness_assessment' }) // a plain label still passes
  })

  it('keeps the first-party analytics_events row complete (attribution is unchanged there)', () => {
    load('https://apexaviationtx.com/portal.html?gclid=G.456')
    window.apexTrack('purchase_completed', { profile_id: PROFILE, session_id: 'cs_live_x', product: 'checkride_prep', price: 29 })
    const [row] = sent.db
    expect(row.profile_id).toBe(PROFILE)
    expect(row.properties).toMatchObject({ profile_id: PROFILE, session_id: 'cs_live_x', product: 'checkride_prep' })
    expect(row.properties.click_ids).toEqual(expect.objectContaining({ gclid: 'G.456' }))
  })
})

describe('apexTrack: marketing funnel parameters that reports rely on still reach GA4', () => {
  it('keeps CTA destination/program (cost guides), experiment/variant and booking view fields', () => {
    load('https://apexaviationtx.com/blog-instrument-rating-cost-austin.html')
    window.apexTrack('instrument_cost_article_cta_click', { destination: 'calculator', program: 'instrument' })
    window.apexTrack('readiness_checkride_prep_offer_viewed', { experiment: 'cp_pitch', variant: 'b', readiness_band: 'not_ready', weakest_category: 'Airspace' })
    window.apexTrack('mock_oral_availability_viewed', { has_availability: true, slots_count: 3, view_mode: 'week', certificate_type: 'private_pilot' })
    expect(sent.gtag[0][2]).toMatchObject({ destination: 'calculator', program: 'instrument' })
    expect(sent.gtag[1][2]).toMatchObject({ experiment: 'cp_pitch', variant: 'b' })
    expect(sent.gtag[1][2]).not.toHaveProperty('readiness_band')
    expect(sent.gtag[1][2]).not.toHaveProperty('weakest_category')
    expect(sent.gtag[2][2]).toMatchObject({ has_availability: true, slots_count: 3, view_mode: 'week', certificate_type: 'private_pilot' })
  })
})

describe('apexTrackStandard: Meta standard events', () => {
  it('passes content_name, value and currency only', () => {
    load('https://apexaviationtx.com/checkride-prep.html')
    window.apexTrackStandard('InitiateCheckout', { content_name: 'Ground School — Weather / Airspace', value: 25, currency: 'USD', profile_id: PROFILE, email: 'a@b.co' })
    window.apexTrackStandard('Lead', { content_name: 'student@example.com' })
    expect(sent.fbq).toEqual([
      ['track', 'InitiateCheckout', { content_name: 'Ground School — Weather / Airspace', value: 25, currency: 'USD' }],
      ['track', 'Lead', {}],
    ])
  })
})

describe('no other direct gtag/fbq call forwards identifiers', () => {
  it('direct calls in site/ and portal/src never pass profile, session, email, click-id or referrer values', async () => {
    const { readdirSync, statSync } = await import('node:fs')
    const files = []
    const walk = (dir) => {
      for (const f of readdirSync(dir)) {
        const p = path.join(dir, f)
        if (f === 'node_modules' || f === 'vendor' || f === 'test' || f === 'dist') continue
        if (statSync(p).isDirectory()) walk(p)
        else if (/\.(html|js|jsx)$/.test(f)) files.push(p)
      }
    }
    walk(path.join(REPO, 'site'))
    walk(path.join(REPO, 'portal/src'))
    const offenders = []
    for (const f of files) {
      const text = readFileSync(f, 'utf8')
      const calls = text.match(/\b(?:gtag|fbq)\(\s*['"](?:event|track|trackCustom)['"][^;]*/g) || []
      for (const c of calls) {
        if (/profile_id|user_id|member\.id|session\.user|\bemail\s*:|\.email\b|click_ids|gclid|fbclid|referrer|anon_id/i.test(c)) offenders.push(`${path.relative(REPO, f)}: ${c.slice(0, 120)}`)
      }
    }
    expect(offenders).toEqual([])
  })
})

// AA-UX-003 (#404), Clarity verification 2026-12-19: the project's public
// tag config is {"content":true} with no mask list, which is Clarity's
// "Balanced" mode. Inputs are masked, but visible text (names, AI chat
// turns, notes, readiness answers) is recorded unless it contains a digit
// or "@". So pages that show account or learning data mask their whole
// body explicitly, whatever the dashboard setting is later changed to.
describe('Microsoft Clarity masking on account pages', () => {
  const ACCOUNT_PAGES = ['site/portal.html', 'site/portal-login.html', 'site/portal-reset-password.html', 'site/readiness-assessment.html', 'site/email-preferences.html']

  it.each(ACCOUNT_PAGES)('%s masks its whole body for Clarity', (page) => {
    const html = readFileSync(path.join(REPO, page), 'utf8')
    expect(html).toContain('clarity.ms') // the page does load Clarity
    expect(html.match(/<body\b[^>]*>/)[0]).toMatch(/\sdata-clarity-mask="true"/)
  })

  it('the staff portal app does not load Clarity at all', () => {
    expect(readFileSync(path.join(REPO, 'portal/index.html'), 'utf8')).not.toContain('clarity.ms')
  })
})
