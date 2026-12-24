// Student study page logic, the ACS outline, and All-Access membership rules.
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import { CERTIFICATE_KEYS, computeReadiness, decideAccess } from '../supabase/functions/_shared/checkridePrep'
import { ACS_OUTLINE } from '../supabase/functions/_shared/acsOutline'
import { renderOutline, OUTLINE_PATH } from '../../scripts/checkride/generate_acs_outline.mjs'
import { loadCertificate } from '../../scripts/checkride/validate.mjs'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (f) => readFileSync(path.join(REPO, f), 'utf8')
await import('../../site/checkride-study-core.js')
const { acsTree, areaReadiness } = globalThis.ApexCheckrideStudy

const questionsFor = (key) => loadCertificate(key).filter((e) => e.collection === 'questions')
  .map((e) => ({ key: e.item.id, body: e.item }))

describe('ACS outline', () => {
  it('is in step with the ACS files', () => {
    expect(readFileSync(OUTLINE_PATH, 'utf8')).toBe(renderOutline())
  })

  it('names every area and task the content cites, and places every question', () => {
    for (const key of CERTIFICATE_KEYS) {
      const questions = questionsFor(key)
      const tree = acsTree(questions, ACS_OUTLINE[key])
      expect(tree.every((a) => a.title && a.tasks.every((t) => t.title)), key).toBe(true)
      const placed = new Set(tree.flatMap((a) => a.tasks.flatMap((t) => t.questions.map((q) => q.key))))
      expect(placed.size, key).toBe(questions.length)
    }
  })

  it('still navigates when the server sends no outline', () => {
    const tree = acsTree([{ key: 'IRA-Q-1', body: { acs: ['IR.II.A.K1'] } }], undefined)
    expect(tree).toEqual([{ area: 'II', title: '', tasks: [{ task: 'A', title: '', questions: [expect.anything()] }] }])
  })
})

describe('study page readiness', () => {
  it('matches the server rule for every certificate', () => {
    const ratings = ['confident', 'partial', 'needs_work']
    for (const key of CERTIFICATE_KEYS) {
      const questions = questionsFor(key)
      for (const step of [1, 2, 7]) {
        const progress = questions.filter((_, i) => i % step === 0)
          .map((q, i) => ({ item_key: q.key, self_rating: ratings[(i * step) % 3 === 2 && step === 7 ? 2 : 0] }))
        expect(areaReadiness(questions, progress))
          .toEqual(computeReadiness(questions.map((q) => ({ item_key: q.key, acs: q.body.acs })), progress))
      }
    }
  })
})

describe('study page safety', () => {
  it('never writes content as markup and never starts a paid oral', () => {
    const source = read('site/checkride-study.js')
    expect(source).not.toMatch(/innerHTML|insertAdjacentHTML|document\.write/)
    expect(source).not.toMatch(/oral_start|oral_message/)
    expect(read('site/checkride-study.html')).toMatch(/noindex/)
  })
})

describe('All-Access membership', () => {
  const base = { isAdmin: false, privatePilotUnlocked: false, activeEntitlements: [], hasMembership: true }

  it('covers every released product and no unreleased one', () => {
    for (const certificateKey of CERTIFICATE_KEYS) {
      expect(decideAccess({ ...base, certificateKey, isPublic: true })).toEqual({ allowed: true, preview: false })
      expect(decideAccess({ ...base, certificateKey, isPublic: false })).toEqual({ allowed: false, reason: 'not_released' })
    }
  })

  describe('database proposal', () => {
    let db
    const member = '00000000-0000-0000-0000-000000000001'
    const other = '00000000-0000-0000-0000-000000000002'
    const check = async (user, cert) => {
      await db.exec('reset role')
      await db.query(`select set_config('test.user', $1, false)`, [user])
      await db.exec('set role authenticated')
      return (await db.query(`select public.can_use_checkride_prep($1) u`, [cert])).rows[0].u
    }

    beforeAll(async () => {
      db = new PGlite()
      await db.exec(`
        create role anon; create role authenticated;
        create schema auth;
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user', true), '')::uuid $$;
        grant usage on schema auth, public to anon, authenticated;
        alter default privileges in schema public grant execute on functions to anon, authenticated;
        create table public.profiles (id uuid primary key, role text default 'student', checkride_prep_unlocked boolean default false);
        create table public.portal_access_purchases (profile_id uuid);
        create table public.checkride_products (certificate_key text primary key, is_public boolean not null default false);
        create table public.checkride_entitlements (profile_id uuid, certificate_key text, revoked_at timestamptz);
        create table public.member_subscriptions (profile_id uuid, status text);
        create function public.is_admin(p uuid) returns boolean language sql stable security definer as $$ select false $$;
        create function public.member_has_active_membership(p uuid) returns boolean language sql stable as $$
          select exists (select 1 from public.member_subscriptions where profile_id = p and status in ('active','trialing','past_due')) $$;
        insert into public.profiles (id) values ('${member}'), ('${other}');
        insert into public.checkride_products values ('private_airplane', true), ('instrument_airplane', true), ('commercial_asel', false);
        insert into public.member_subscriptions values ('${member}', 'active');
        create function public.can_use_checkride_prep(p_certificate_key text) returns boolean language plpgsql stable security definer as $$
        begin return auth.uid() is not null and coalesce((select is_public from public.checkride_products where certificate_key = p_certificate_key), false)
          and public.has_checkride_prep_access(p_certificate_key); end $$;
      `)
      await db.exec(read('portal/proposals/checkride-membership-access.sql'))
    })
    afterAll(async () => { await db?.close() })

    it('opens released products to members only, and closes on cancellation', async () => {
      expect(await check(member, 'private_airplane')).toBe(true)
      expect(await check(member, 'instrument_airplane')).toBe(true)
      expect(await check(member, 'commercial_asel')).toBe(false)
      expect(await check(other, 'instrument_airplane')).toBe(false)
      await db.exec(`reset role; update public.member_subscriptions set status = 'canceled'`)
      expect(await check(member, 'instrument_airplane')).toBe(false)
    })
  })
})
