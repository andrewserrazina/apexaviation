import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const readiness = () => readFileSync(path.join(ROOT, 'site/readiness-assessment.html'), 'utf8').replace(/\r\n/g, '\n')
const events = () => readFileSync(path.join(ROOT, 'site/analytics-events.js'), 'utf8').replace(/\r\n/g, '\n')

describe('readiness assessment membership conversion bridge', () => {
  it('uses the released membership landing entry and approved $19.99 monthly price', () => {
    const source = readiness()
    expect(source).toContain('https://apexaviationtx.com/membership')
    expect(source).not.toContain('https://apexaviationtx.com/portal#account')
    expect(source).not.toContain('data-membership-handoff')
    expect(source).toContain('$19.99/month')
    expect(source).toContain('price_cents: 1999')
    expect(source).toContain("product: 'apex_all_access'")
  })

  it('keeps the readiness membership CTA on the canonical landing route with no legacy portal hash', () => {
    const source = readiness()
    const start = source.indexOf('id="raMembershipCta"')
    const cta = source.slice(start - 180, start + 80)
    expect(cta).toContain('href="https://apexaviationtx.com/membership"')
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
})
