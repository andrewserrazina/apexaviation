// APEX-MEM-014: classify standalone products and resolve default upgrade CTAs.
import { describe, it, expect } from 'vitest'
import {
  CHECKOUT_PURPOSE_CLASS,
  classifyCheckoutPurpose,
  decideStandalonePurchase,
  membershipOnlyCommercialEnabled,
  resolveProductCta,
} from '../supabase/functions/_shared/commercialModel'
import { resolveAccess } from '../supabase/functions/_shared/entitlements'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const ON = { MEMBERSHIP_ALL_ACCESS_ENABLED: 'true', MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'true' }
const DIGITAL = ['unlock-checkride-prep', 'signup-and-unlock-checkride-prep', 'unlock-study-pack']
const SERVICES = ['book-mock-oral-v2', 'signup-and-book-mock-oral-v2', 'book-private-instruction', 'signup-and-book-private-instruction', 'pay-invoice']

describe('membership-only commercial gate is strict and default-off', () => {
  it.each([{}, { MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'true' }, { MEMBERSHIP_ALL_ACCESS_ENABLED: 'true' },
    { ...ON, MEMBERSHIP_ONLY_COMMERCIAL_ENABLED: 'TRUE' }, { ...ON, MEMBERSHIP_ALL_ACCESS_ENABLED: '1' }])('is off for %j', (env) => {
    expect(membershipOnlyCommercialEnabled(env)).toBe(false)
    for (const purpose of DIGITAL) expect(decideStandalonePurchase(purpose, env).allow).toBe(true)
  })

  it('turns on only when both flags are exactly true', () => {
    expect(membershipOnlyCommercialEnabled(ON)).toBe(true)
  })
})

describe('membership-only gate redirects new digital purchases only', () => {
  it.each(DIGITAL)('blocks %s and points at membership', (purpose) => {
    expect(decideStandalonePurchase(purpose, ON)).toEqual({
      allow: false,
      reason: 'membership_only',
      redirectTo: '/membership',
    })
  })

  it.each(SERVICES)('does not block instructor services or invoices: %s', (purpose) => {
    expect(decideStandalonePurchase(purpose, ON).allow).toBe(true)
  })

  it('does not block unknown, retired, membership, or non-string purposes', () => {
    for (const purpose of ['nope', 'ground-school-registration', 'join-membership', undefined, null, 5, '__proto__', 'constructor']) {
      expect(decideStandalonePurchase(purpose, ON).allow).toBe(true)
    }
    expect(classifyCheckoutPurpose('toString')).toBe('unknown')
  })
})

describe('classification stays synchronized with checkout purpose branches', () => {
  const source = readFileSync(resolve(process.cwd(), 'supabase/functions/create-checkout-session/index.ts'), 'utf8')
  const handled = [...new Set([...source.matchAll(/if \(purpose === '([a-z0-9-]+)'/g)].map((m) => m[1]))]

  it('classifies every purpose handled by create-checkout-session', () => {
    for (const purpose of handled) expect(Object.keys(CHECKOUT_PURPOSE_CLASS), `unclassified purpose ${purpose}`).toContain(purpose)
  })

  it('runs the commercial guard before digital checkout branches', () => {
    expect(source.indexOf('decideStandalonePurchase(purpose')).toBeGreaterThan(0)
    expect(source.indexOf('decideStandalonePurchase(purpose')).toBeLessThan(source.indexOf("purpose === 'unlock-checkride-prep'"))
  })
})

describe('CTA resolution preserves standalone owners', () => {
  it.each([true, false])('an owner always sees owned (membershipOnly=%s)', (membershipOnly) => {
    expect(resolveProductCta({ ownsStandalone: true, memberHasAccess: false, membershipOnly })).toBe('owned')
  })

  it('uses membership for the default upgrade prompt when available', () => {
    expect(resolveProductCta({ ownsStandalone: false, memberHasAccess: false, membershipOnly: true })).toBe('join_membership')
    expect(resolveProductCta({ ownsStandalone: false, memberHasAccess: true, membershipOnly: true })).toBe('included')
    expect(resolveProductCta({ ownsStandalone: false, memberHasAccess: false, membershipOnly: false })).toBe('standalone')
  })
})

describe('the commercial gate never changes entitlement resolution', () => {
  it('does not import commercial policy into authoritative entitlements', () => {
    const commercial = readFileSync(resolve(process.cwd(), 'supabase/functions/_shared/commercialModel.ts'), 'utf8')
    const entitlements = readFileSync(resolve(process.cwd(), 'supabase/functions/_shared/entitlements.ts'), 'utf8')
    expect(commercial).not.toMatch(/^import /m)
    expect(entitlements).not.toMatch(/commercialModel/)
    expect(typeof resolveAccess).toBe('function')
  })
})
