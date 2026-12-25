// APEX-MEM-014: membership-only gate, purchase classification, CTA resolution.
import { describe, it, expect } from 'vitest'
import {
  CHECKOUT_PURPOSE_CLASS, classifyCheckoutPurpose, decideStandalonePurchase,
  membershipOnlyCommercialEnabled, resolveProductCta,
} from '../supabase/functions/_shared/commercialModel'
import { resolveAccess } from '../supabase/functions/_shared/entitlements'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ON = { MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'true' }
const DIGITAL = ['unlock-checkride-prep', 'signup-and-unlock-checkride-prep', 'unlock-study-pack']
const SERVICES = ['book-mock-oral-v2', 'signup-and-book-mock-oral-v2', 'book-private-instruction', 'signup-and-book-private-instruction', 'pay-invoice']

describe('release gate (default off, strict, needs both flags)', () => {
  it.each([{}, { MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'true' }, { MEMBERSHIP_ALL_ACCESS_ENABLED: 'true' },
    { ...ON, MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'TRUE' }, { ...ON, MEMBERSHIP_ALL_ACCESS_ENABLED: '1' }])('is off for %j', (env) => {
    expect(membershipOnlyCommercialEnabled(env)).toBe(false)
    for (const p of DIGITAL) expect(decideStandalonePurchase(p, env).allow).toBe(true)
  })
  it('is on only when both are exactly true', () => expect(membershipOnlyCommercialEnabled(ON)).toBe(true))
})

describe('what is blocked when on', () => {
  it.each(DIGITAL)('blocks new digital purchase %s and points at /membership', (p) => {
    expect(decideStandalonePurchase(p, ON)).toEqual({ allow: false, reason: 'membership_only', redirectTo: '/membership' })
  })
  it.each(SERVICES)('never blocks instructor service / invoice %s', (p) => expect(decideStandalonePurchase(p, ON).allow).toBe(true))
  it('never blocks unknown, retired or non-string purposes (existing handling applies)', () => {
    for (const p of ['nope', 'ground-school-registration', 'join-membership', undefined, null, 5, '__proto__', 'constructor']) {
      expect(decideStandalonePurchase(p, ON).allow).toBe(true)
    }
    expect(classifyCheckoutPurpose('toString')).toBe('unknown')
  })
})

describe('classification stays in sync with the checkout function', () => {
  const src = readFileSync(resolve(process.cwd(), 'supabase/functions/create-checkout-session/index.ts'), 'utf8')
  const handled = [...new Set([...src.matchAll(/if \(purpose === '([a-z0-9-]+)'/g)].map((m) => m[1]))]
  it('classifies every purpose the function handles', () => {
    for (const p of handled) expect(Object.keys(CHECKOUT_PURPOSE_CLASS), `unclassified purpose ${p}`).toContain(p)
  })
  it('runs the guard before any purpose branch', () => {
    expect(src.indexOf('decideStandalonePurchase(purpose')).toBeGreaterThan(0)
    expect(src.indexOf('decideStandalonePurchase(purpose')).toBeLessThan(src.indexOf("purpose === 'unlock-checkride-prep'"))
  })
})

describe('CTA resolution never harms a legacy owner', () => {
  it.each([true, false])('owner always sees owned (membershipOnly=%s)', (membershipOnly) => {
    for (const memberHasAccess of [true, false]) expect(resolveProductCta({ ownsStandalone: true, memberHasAccess, membershipOnly })).toBe('owned')
  })
  it('maps the rest', () => {
    expect(resolveProductCta({ ownsStandalone: false, memberHasAccess: true, membershipOnly: true })).toBe('included')
    expect(resolveProductCta({ ownsStandalone: false, memberHasAccess: false, membershipOnly: true })).toBe('join_membership')
    expect(resolveProductCta({ ownsStandalone: false, memberHasAccess: false, membershipOnly: false })).toBe('standalone')
    expect(resolveProductCta({ ownsStandalone: false, memberHasAccess: true, membershipOnly: false })).toBe('standalone')
  })
})

describe('the gate does not touch the entitlement resolver', () => {
  it('commercialModel imports nothing and entitlements does not import it', () => {
    const cm = readFileSync(resolve(process.cwd(), 'supabase/functions/_shared/commercialModel.ts'), 'utf8')
    const ent = readFileSync(resolve(process.cwd(), 'supabase/functions/_shared/entitlements.ts'), 'utf8')
    expect(cm).not.toMatch(/^import /m)
    expect(ent).not.toMatch(/commercialModel/)
    expect(typeof resolveAccess).toBe('function')
  })
})
