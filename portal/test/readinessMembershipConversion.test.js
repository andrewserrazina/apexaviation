import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const readiness = () => readFileSync(path.join(ROOT, 'site/readiness-assessment.html'), 'utf8').replace(/\r\n/g, '\n')
const events = () => readFileSync(path.join(ROOT, 'site/analytics-events.js'), 'utf8').replace(/\r\n/g, '\n')

describe('readiness assessment membership conversion bridge', () => {
  it('links straight to membership enrollment at the approved $19.99 monthly price', () => {
    const source = readiness()
    expect(source).toContain('https://apexaviationtx.com/portal?source=readiness_membership#membership')
    expect(source).not.toContain('#account')
    expect(source).not.toContain('data-membership-handoff')
    expect(source).toContain('$19.99/month')
    expect(source).toContain('price_cents: 1999')
    expect(source).toContain("product: 'apex_all_access'")
  })

  it('keeps the readiness membership CTA on the enrollment route, not Account Management', () => {
    const source = readiness()
    const start = source.indexOf('id="raMembershipCta"')
    const cta = source.slice(start - 180, start + 80)
    expect(cta).toContain('href="https://apexaviationtx.com/portal?source=readiness_membership#membership"')
    expect(cta).not.toContain('/portal#account')
  })

  it('keeps the standalone and returning-member paths distinct', () => {
    const source = readiness()
    expect(source).toContain('Prefer a one-time purchase?')
    expect(source).toContain('Continue to Standalone Checkride Prep')
    expect(source).toContain('You Already Have Full Access.')
    expect(source).toContain('portal-login.html?dest=checkride-prep')
  })

  it('derives recommendations from weakest assessment categories without changing scoring', () => {
    const source = readiness()
    expect(source).toContain('results.weakest.filter(Boolean)')
    expect(source).toContain('REVIEW_RECOMMENDATIONS[w.cat]')
    expect(source).toContain('var overallScore = totalPossible > 0')
  })

  it('declares canonical CTA and checkout-start event contracts', () => {
    const source = readiness()
    const dictionary = events()
    expect(source).toContain('data-readiness-membership-cta')
    expect(source).toContain('membership_cta_clicked')
    expect(source).not.toContain('readiness_membership_cta_clicked')
    expect(source).not.toContain('readiness_membership_checkout_started')
    expect(source).toContain("'membership_cta_clicked'")
    expect(dictionary).toContain("'checkout_started'")
  })

  it('preserves first-touch UTM values through the membership handoff when the current URL is untagged', () => {
    const source = readiness()
    const handler = source.slice(source.indexOf("membershipCta.addEventListener('click'"), source.indexOf("var practiceCtaBtn"))
    expect(handler).toContain('apexGetFirstTouchUtm')
    expect(handler).toContain('apexGetFirstTouchLanding')
    expect(handler).toContain("handoffUrl.searchParams.set(key, value)")
    expect(handler).toContain("handoffUrl.searchParams.set('first_touch_landing', firstTouchLanding)")
  })

  it('uses the released membership landing handoff for current and first-touch attribution', () => {
    const source = readFileSync(path.join(ROOT, 'site/membership-landing.js'), 'utf8')
    expect(source).toContain('data-membership-handoff')
    expect(source).toContain('apexGetFirstTouchUtm')
    expect(source).toContain('apexGetFirstTouchLanding')
    expect(source).toContain("destination.searchParams.set(key, value.slice(0, 250))")
    expect(source).toContain("destination.searchParams.set('first_touch_landing', landing.slice(0, 1000))")
  })

  it('keeps checkout_started at the portal-owned successful checkout boundary', () => {
    const source = readiness()
    expect(source).not.toContain("apexTrack('checkout_started'")
    const portal = readFileSync(path.join(ROOT, 'site/portal-stable.js'), 'utf8')
    expect(portal).toContain("apexTrack('checkout_started'")
    expect(portal).toContain("functions.invoke('membership'")
  })
})
