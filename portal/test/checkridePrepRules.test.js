// Shared access, visibility, readiness and examiner-scope rules, plus
// source-level guards that the existing Private Pilot paths are not widened.
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {
  CERTIFICATE_KEYS, CERTIFICATES, buildExaminerPrompt, computeReadiness, decideAccess, sampleForExam, visibleItems,
} from '../supabase/functions/_shared/checkridePrep'
import { CERTIFICATES as CONTENT_CERTIFICATES } from '../../scripts/checkride/validate.mjs'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (f) => readFileSync(path.join(REPO, f), 'utf8')

const row = (cert, key, extra = {}) => ({
  certificate_key: cert, collection: 'questions', item_key: key, version: 1, status: 'approved',
  body: { question: `Question ${key}`, model_answer: `Answer ${key}`, acs: ['IR.I.A.K1'] }, ...extra,
})

describe('decideAccess', () => {
  const base = { isAdmin: false, isPublic: true, privatePilotUnlocked: false, activeEntitlements: [] }

  it('does not let a Private Pilot purchase open the new products', () => {
    for (const certificateKey of ['instrument_airplane', 'commercial_asel']) {
      expect(decideAccess({ ...base, certificateKey, privatePilotUnlocked: true }))
        .toEqual({ allowed: false, reason: 'not_entitled' })
    }
  })

  it('hides unreleased products from non-admins even when entitled', () => {
    expect(decideAccess({ ...base, certificateKey: 'instrument_airplane', isPublic: false, activeEntitlements: ['instrument_airplane'] }))
      .toEqual({ allowed: false, reason: 'not_released' })
    expect(decideAccess({ ...base, certificateKey: 'instrument_airplane', isPublic: false, isAdmin: true }))
      .toEqual({ allowed: true, preview: true })
  })
})

describe('visibleItems', () => {
  const rows = [
    row('instrument_airplane', 'IRA-Q-1'),
    row('instrument_airplane', 'IRA-Q-1', { version: 2, status: 'draft' }),
    row('instrument_airplane', 'IRA-Q-2', { status: 'in_review' }),
    row('commercial_asel', 'CAS-Q-1'),
    row('instrument_airplane', 'CAS-Q-2'),
  ]

  it('gives students the approved version only, from their certificate only', () => {
    expect(visibleItems(rows, 'instrument_airplane', false).map((r) => [r.item_key, r.version])).toEqual([['IRA-Q-1', 1]])
  })

  it('gives an admin preview the newest unretired version', () => {
    expect(visibleItems(rows, 'instrument_airplane', true).map((r) => [r.item_key, r.version]))
      .toEqual([['IRA-Q-1', 2], ['IRA-Q-2', 1]])
  })
})

describe('computeReadiness', () => {
  const questions = [1, 2, 3, 4, 5].map((n) => ({ item_key: `IRA-Q-${n}`, acs: ['IR.VI.A.K1'] }))

  it('reports coverage per ACS area without calling silence readiness', () => {
    expect(computeReadiness(questions, [])[0]).toMatchObject({ area: 'VI', total: 5, status: 'not_started' })
    const one = [{ item_key: 'IRA-Q-1', self_rating: 'confident' }]
    expect(computeReadiness(questions, one)[0].status).toBe('building')
    const all = questions.map((q) => ({ item_key: q.item_key, self_rating: 'confident' }))
    expect(computeReadiness(questions, all)[0].status).toBe('on_track')
  })

  it('ignores ratings for items outside the certificate question set', () => {
    expect(computeReadiness(questions, [{ item_key: 'CAS-Q-1', self_rating: 'confident' }])[0].practiced).toBe(0)
  })
})

describe('simulated oral scope', () => {
  const items = [row('instrument_airplane', 'IRA-Q-1'), row('commercial_asel', 'CAS-Q-1', { body: { question: 'lazy eights', model_answer: 'x', acs: ['CA.V.C.K1'] } })]

  it('includes only the requested certificate material', () => {
    const prompt = buildExaminerPrompt('instrument_airplane', items)
    expect(prompt).toContain('Question IRA-Q-1')
    expect(prompt).not.toContain('lazy eights')
    expect(prompt).toContain('FAA-S-ACS-8C')
    expect(prompt).not.toMatch(/you are (an? )?(FAA )?Designated Pilot Examiner/i)
  })

  it('refuses to run without examinable content', () => {
    expect(() => buildExaminerPrompt('private_airplane', items)).toThrow(/No examinable content/)
  })

  it('samples across ACS areas within the limit', () => {
    const many = Array.from({ length: 50 }, (_, n) => row('instrument_airplane', `IRA-Q-${n}`, {
      body: { question: 'q', acs: [`IR.${n < 40 ? 'I' : 'VI'}.A.K1`] },
    }))
    const picked = sampleForExam(many, 10, () => 0.5)
    expect(picked).toHaveLength(10)
    expect(picked.filter((p) => p.body.acs[0].startsWith('IR.VI.')).length).toBe(5)
  })
})

describe('contract consistency', () => {
  it('server registry, content validator and migration agree', () => {
    const sql = read('portal/supabase-portal-schema-v195-checkride-prep-products.sql')
    for (const key of CERTIFICATE_KEYS) {
      expect(CONTENT_CERTIFICATES[key].prefix).toBe(CERTIFICATES[key].prefix)
      expect(CONTENT_CERTIFICATES[key].document).toBe(CERTIFICATES[key].acsDocument)
      expect(sql).toContain(`('${key}', '${CERTIFICATES[key].title}', '${CERTIFICATES[key].acsDocument}', '${CERTIFICATES[key].prefix}')`)
    }
  })
})

describe('existing paths are not widened', () => {
  const functions = 'portal/supabase/functions'
  const newOnes = ['checkride-prep', '_shared', 'get-portal-access']

  it('no unrelated Edge Function reads the new content or entitlement tables', () => {
    const others = readdirSync(path.join(REPO, functions)).filter((f) => !newOnes.includes(f))
    for (const fn of others) {
      expect(read(`${functions}/${fn}/index.ts`), fn).not.toMatch(/checkride_(content_items|entitlements|products)/)
    }
  })

  it('the authorized portal-access endpoint uses the server-authoritative resolver', () => {
    const src = read(`${functions}/get-portal-access/index.ts`)
    expect(src).toContain("auth.getUser(token)")
    expect(src).toContain("loadResolvedAccess(supabase, userId")
    expect(src).toContain("membershipEnabledFromEnv(Deno.env.get('MEMBERSHIP_ALL_ACCESS_ENABLED'))")
    expect(src).toContain("throw new HttpError(404, 'not_found'")
    expect(src).not.toMatch(/body\??\.profile_id|body\[['"]profile_id['"]\]/)
  })

  it('the new function never writes purchase records or the Private Pilot flag', () => {
    const src = read(`${functions}/checkride-prep/index.ts`)
    expect(src).not.toMatch(/from\('(profiles|portal_access_purchases|checkride_entitlements)'\)\s*\.(insert|update|upsert|delete)/)
  })

  it('existing Private Pilot content functions still hard-code private_pilot', () => {
    for (const fn of ['get-premium-content', 'mobile-dpe-library', 'mobile-dpe', 'dpe-chat', 'mobile-practice']) {
      const src = read(`${functions}/${fn}/index.ts`).replace(/^\s*\/\/.*$/gm, '')
      expect(src, fn).toContain("'private_pilot'")
      expect(src, fn).not.toContain("'instrument'")
    }
  })

  it('public site pages do not link the new products', () => {
    for (const file of readdirSync(path.join(REPO, 'site')).filter((f) => /\.(html|js)$/.test(f))) {
      expect(read(`site/${file}`), file).not.toMatch(/checkride-prep['"]?\s*,\s*\{\s*body:\s*\{\s*action|instrument_airplane|commercial_asel/)
    }
  })
})
