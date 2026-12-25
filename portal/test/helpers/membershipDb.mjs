// Throwaway Postgres (PGlite) with the real v51 table, v197 foundation,
// and v198 reservation migration, plus enough of supabase-js for the store.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const PORTAL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const read = (f) => readFileSync(path.join(PORTAL, f), 'utf8')

export async function membershipDb() {
  const db = new PGlite()
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.user', true), '')::uuid $$;
    create table public.profiles (id uuid primary key default gen_random_uuid(), role text not null default 'student', checkride_prep_unlocked boolean not null default false);
    create table public.portal_access_purchases (id uuid primary key default gen_random_uuid(), profile_id uuid);
    ${read('supabase-portal-schema-v51.sql').match(/create table public\.member_subscriptions \([\s\S]*?\r?\n\);/)[0]}
    create function public.member_has_active_membership(p_profile_id uuid) returns boolean language sql stable as $$ select false $$;
  `)
  await db.exec(read('supabase-portal-schema-v197-all-access-membership-foundation.sql'))
  await db.exec(read('../supabase/migrations/20261225020000_v198_membership_checkout_reservations.sql'))
  return db
}

const plain = (list) => list.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v])))

export function supabaseLike(db) {
  const query = async (sql, params) => (await db.query(sql, params)).rows
  const from = (table) => {
    const where = []
    let order = ''
    let limit = ''
    let columns = '*'
    const run = async () => {
      try {
        const filter = where.length ? ` where ${where.map((w, i) => `${w[0]} ${w[1]} $${i + 1}`).join(' and ')}` : ''
        return { data: plain(await query(`select ${columns} from public.${table}${filter}${order}${limit}`, where.map((w) => w[2]))), error: null }
      } catch (error) { return { data: null, error } }
    }
    const chain = {
      select: (c) => { columns = c; return chain },
      eq: (k, v) => { where.push([k, '=', v]); return chain },
      neq: (k, v) => { where.push([k, '<>', v]); return chain },
      order: (k, o) => { order = ` order by ${k} ${o?.ascending === false ? 'desc' : 'asc'}`; return chain },
      limit: (n) => { limit = ` limit ${n}`; return chain },
      maybeSingle: async () => { const r = await run(); return { ...r, data: r.data?.[0] ?? null } },
      then: (ok, bad) => run().then(ok, bad),
      upsert: async (row) => {
        const keys = Object.keys(row)
        await db.query(`insert into public.${table} (${keys}) values (${keys.map((_, i) => `$${i + 1}`)}) on conflict (stripe_subscription_id) do nothing`, Object.values(row))
        return { data: null, error: null }
      },
    }
    return chain
  }
  return {
    from,
    rpc: async (name, args) => {
      const keys = Object.keys(args)
      try {
        const [r] = await query(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`)}) as out`, Object.values(args))
        return { data: r.out, error: null }
      } catch (error) { return { data: null, error } }
    },
  }
}
