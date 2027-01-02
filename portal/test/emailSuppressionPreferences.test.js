// Email audit follow-up: the redesign shipped a footer link to
// email-preferences.html that never existed anywhere in the repo, with
// no consent/suppression state behind it. These tests guard the fix:
// the migration adding the column, the page itself, the login redirect
// that gets a member back to it, and the marketing/transactional split
// applied in both the server cron and the client-triggered sender.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const lifecycleSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase/functions/send-lifecycle-emails/index.ts'), 'utf8')
const portalStableSource = readFileSync(path.join(REPO_ROOT, 'site/portal-stable.js'), 'utf8')
const portalLoginSource = readFileSync(path.join(REPO_ROOT, 'site/portal-login.html'), 'utf8')
const preferencesPageSource = readFileSync(path.join(REPO_ROOT, 'site/email-preferences.html'), 'utf8')
const migrationSource = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v141-email-marketing-preferences.sql'), 'utf8')

describe('migration: profiles.email_marketing_opt_out', () => {
  it('adds the column as a non-null boolean defaulting to false', () => {
    expect(migrationSource).toMatch(/add column if not exists email_marketing_opt_out boolean not null default false/)
  })

  it('targets public.profiles', () => {
    expect(migrationSource).toContain('alter table public.profiles')
  })
})

describe('site/email-preferences.html exists and actually persists a change', () => {
  it('checks for a real session before showing preferences', () => {
    expect(preferencesPageSource).toContain('apexSupabase.auth.getSession()')
  })

  it('prompts sign-in when signed out, rather than silently failing or exposing the form', () => {
    expect(preferencesPageSource).toContain('signedOutState');
    expect(preferencesPageSource).toContain('portal-login.html?dest=email-preferences')
  })

  it('reads and writes the real profiles column, scoped to the signed-in member', () => {
    expect(preferencesPageSource).toMatch(/\.from\('profiles'\)\s*\.select\('email,email_marketing_opt_out'\)/)
    expect(preferencesPageSource).toMatch(/\.from\('profiles'\)\s*\.update\(\{\s*email_marketing_opt_out:/)
    expect(preferencesPageSource).toContain(".eq('id', session.user.id)")
  })

  it('sets expectations that transactional email cannot be turned off here', () => {
    expect(preferencesPageSource.toLowerCase()).toContain('receipts')
  })
})

describe('portal-login.html redirects back to the preferences page after sign-in', () => {
  it('special-cases dest=email-preferences instead of treating it as a portal.html#section', () => {
    // The whole function (brace-matched), not a fixed-length slice: a fixed slice broke as soon as other
    // destinations (e.g. the Systems Labs) were added above this one.
    const start = portalLoginSource.indexOf('function portalDestUrl')
    let depth = 0, end = -1
    for (let i = portalLoginSource.indexOf('{', start); i < portalLoginSource.length; i++) {
      if (portalLoginSource[i] === '{') depth++
      else if (portalLoginSource[i] === '}' && --depth === 0) { end = i + 1; break }
    }
    const fnSource = portalLoginSource.slice(start, end)
    expect(fnSource).toContain("safeDest === 'email-preferences'")
    expect(fnSource).toContain("'email-preferences.html'")
  })
})

describe('email suppression: server-side cron respects email_marketing_opt_out', () => {
  it('the main profiles query loads the opt-out flag', () => {
    expect(lifecycleSource).toContain('email_marketing_opt_out')
  })

  it('computes a single marketingSuppressed flag from it', () => {
    expect(lifecycleSource).toContain('const marketingSuppressed = !!profile.email_marketing_opt_out')
  })

  // Engagement/promotional sequences -- must be gated.
  const suppressedCalls = [
    'await processInactivity(supabase, member, profile, results)',
    'await processReactivationInactive(supabase, member, profile, results)',
    'await processWeeklyProgress(supabase, member, profile, allQuestions, categoryIds, results)',
    'await processWeakArea(supabase, member, profile, allQuestions, categoryIds, results)',
  ]
  it.each(suppressedCalls)('%s is only reached when marketingSuppressed is false', (callText) => {
    const idx = lifecycleSource.indexOf(callText)
    expect(idx, `call site not found: ${callText}`).toBeGreaterThan(-1)
    // The nearest preceding `if (` on the marketingSuppressed flag must
    // be closer than the nearest preceding closing of that same if-block
    // (a plain "}" at the matching indent) -- i.e. the call is still
    // lexically inside it. Cheap proxy: require the guard text to appear
    // within 400 chars before the call with no intervening function
    // boundary ("async function ").
    const window = lifecycleSource.slice(Math.max(0, idx - 400), idx)
    expect(window, `no marketingSuppressed guard found before: ${callText}`).toMatch(/marketingSuppressed\)/)
    expect(window.includes('async function')).toBe(false)
  })

  // processCheckrideUpsell(supabase, member, profile, results) has TWO call sites
  // as of the OPS01-R3 lifecycle-email source reconciliation (ported from
  // the function's own live deployed source -- see
  // docs/lifecycle-email-reconciliation/): the urgent-upsell reservation
  // loop near the top of the handler, and the main per-profile loop
  // below it (the original, pre-reconciliation call site, still gated by
  // the shared marketingSuppressed flag exactly as before). Each site
  // enforces the opt-out through a different, but equally real,
  // mechanism, so they're checked separately rather than by the generic
  // marketingSuppressed-proxy loop above (which assumes exactly one call
  // site per marker and would silently check the wrong one now that
  // there are two).
  it('the urgent-upsell reservation loop\'s call to processCheckrideUpsell is gated by an inline opt-out check', () => {
    const marker = 'for (const profile of rotatedProfiles) {'
    const loopStart = lifecycleSource.indexOf(marker)
    expect(loopStart, 'urgent-upsell rotation loop not found').toBeGreaterThan(-1)
    const callIdx = lifecycleSource.indexOf('await processCheckrideUpsell(supabase, member, profile, results)', loopStart)
    expect(callIdx, 'processCheckrideUpsell call not found inside the urgent-upsell loop').toBeGreaterThan(-1)
    expect(callIdx - loopStart, 'processCheckrideUpsell call site is not the first one, something moved').toBeLessThan(2000)
    const window = lifecycleSource.slice(loopStart, callIdx)
    expect(window, 'urgent-upsell loop is missing its opt-out continue-guard').toMatch(/profile\.email_marketing_opt_out[^\n]*\)\s*continue/)
  })

  it('the main loop\'s call to processCheckrideUpsell is still gated by marketingSuppressed', () => {
    const marker = 'for (const profile of rotatedProfiles) {'
    const firstLoopIdx = lifecycleSource.indexOf(marker)
    const mainLoopIdx = lifecycleSource.indexOf(marker, firstLoopIdx + 1)
    expect(mainLoopIdx, 'main per-profile loop (second rotatedProfiles loop) not found').toBeGreaterThan(-1)
    const callIdx = lifecycleSource.indexOf('await processCheckrideUpsell(supabase, member, profile, results)', mainLoopIdx)
    expect(callIdx, 'processCheckrideUpsell call not found inside the main loop').toBeGreaterThan(-1)
    const window = lifecycleSource.slice(Math.max(mainLoopIdx, callIdx - 400), callIdx)
    expect(window, 'no marketingSuppressed guard found before the main loop\'s processCheckrideUpsell call').toMatch(/marketingSuppressed\)/)
  })

  // Relationship/milestone sequences -- must NOT be gated by the opt-out.
  it('processFirstQuestionMilestone runs unconditionally (no marketingSuppressed guard immediately before it)', () => {
    const marker = 'await processFirstQuestionMilestone(supabase, member, profile, results)'
    const idx = lifecycleSource.indexOf(marker)
    expect(idx).toBeGreaterThan(-1)
    const window = lifecycleSource.slice(Math.max(0, idx - 150), idx)
    expect(window).not.toMatch(/marketingSuppressed\)\s*\{?\s*$/)
  })

  it('processMilestones and processCountdown run without a marketingSuppressed guard', () => {
    for (const marker of ['await processMilestones(supabase, member, profile, allQuestions, categoryIds, results)', 'await processCountdown(supabase, member, profile, results)']) {
      const idx = lifecycleSource.indexOf(marker)
      expect(idx, marker).toBeGreaterThan(-1)
      const window = lifecycleSource.slice(Math.max(0, idx - 150), idx)
      expect(window, marker).not.toMatch(/marketingSuppressed\)\s*\{?\s*$/)
    }
  })

  it('processGroundSchoolFollowUps and abandoned-checkout recovery check the linked profile\'s opt-out', () => {
    const groundBlock = lifecycleSource.slice(lifecycleSource.indexOf('async function processGroundSchoolFollowUps'), lifecycleSource.indexOf('async function processGroundSchoolFollowUps') + 1200)
    expect(groundBlock).toContain('email_marketing_opt_out')

    const abandonedBlock = lifecycleSource.slice(lifecycleSource.indexOf('async function processAbandonedCheckouts'), lifecycleSource.indexOf('async function processAbandonedCheckouts') + 1500)
    expect(abandonedBlock).toContain('email_marketing_opt_out')
  })

  it('time-sensitive service notices (mock oral reminder, recovery sortie) are documented as intentionally exempt, not silently missed', () => {
    const mockOralBlock = lifecycleSource.slice(Math.max(0, lifecycleSource.indexOf('async function processMockOralReminders') - 300), lifecycleSource.indexOf('async function processMockOralReminders'))
    expect(mockOralBlock).toContain('Not gated by email_marketing_opt_out')

    const sortieBlock = lifecycleSource.slice(Math.max(0, lifecycleSource.indexOf('async function processRecoverySortieNotifications') - 400), lifecycleSource.indexOf('async function processRecoverySortieNotifications'))
    expect(sortieBlock).toContain('Not gated by email_marketing_opt_out')
  })
})

describe('email suppression: client-triggered weak-area send respects the same flag', () => {
  it('member object carries emailMarketingOptOut from the real profiles row', () => {
    expect(portalStableSource).toContain('emailMarketingOptOut: !!(profile && profile.email_marketing_opt_out)')
  })

  it('checkWeakAreaEmail() bails out when the member opted out', () => {
    const fnStart = portalStableSource.indexOf('function checkWeakAreaEmail()')
    const fnBody = portalStableSource.slice(fnStart, fnStart + 300)
    expect(fnBody).toContain('member.emailMarketingOptOut')
  })
})
