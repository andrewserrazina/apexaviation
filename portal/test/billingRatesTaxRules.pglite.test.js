// PAY01-R2 #4 -- real Postgres tests (pglite) for
// supabase-portal-schema-v184-billing-rates-tax-rules.sql.
import { describe, it, expect, beforeEach, afterAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const V184 = readFileSync(path.join(REPO_ROOT, 'portal/supabase-portal-schema-v184-billing-rates-tax-rules.sql'), 'utf8')

const BOOTSTRAP_SQL = `
  create extension if not exists pgcrypto;
  do $$ begin
    if not exists (select 1 from pg_roles where rolname = 'authenticated') then
      create role authenticated;
    end if;
    if not exists (select 1 from pg_roles where rolname = 'anon') then
      create role anon;
    end if;
  end $$;
  create schema if not exists auth;
  create or replace function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('pay01_test.current_user', true), '')::uuid
  $$;

  create table public.profiles (
    id uuid primary key default gen_random_uuid(),
    role text not null default 'student'
  );

  create or replace function public.is_admin(p_user_id uuid) returns boolean language sql stable as $$
    select exists (select 1 from public.profiles where id = p_user_id and role = 'admin')
  $$;

  grant usage on schema public, auth to authenticated, anon;
  grant execute on function auth.uid(), public.is_admin(uuid) to authenticated, anon;
  grant select on public.profiles to authenticated, anon;
`

let db

async function asUser(userId) {
  await db.query(`select set_config('pay01_test.current_user', $1, false)`, [userId ?? ''])
}
async function asRole(role, userId) {
  await asUser(userId)
  await db.exec(`set role ${role}`)
}
async function resetRole() {
  await db.exec('reset role')
}
async function insertProfile(role) {
  const { rows } = await db.query(`insert into public.profiles (role) values ($1) returning id`, [role])
  return rows[0].id
}

beforeEach(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(BOOTSTRAP_SQL)
  await db.exec(V184)
})

afterAll(async () => {
  if (db) await db.close()
})

describe('billing_rates: at most one open rate per (rate_type, scope_id)', () => {
  it('rejects a second open school-wide (null scope_id) rate of the same type', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await db.query(`insert into public.billing_rates (rate_type, scope_id, amount_cents, created_by) values ('aircraft_rental', null, 10000, $1)`, [admin])
    await expect(
      db.query(`insert into public.billing_rates (rate_type, scope_id, amount_cents, created_by) values ('aircraft_rental', null, 11000, $1)`, [admin])
    ).rejects.toThrow()
  })

  it('allows open rates of different types, or the same type with different scope_id, at once', async () => {
    const admin = await insertProfile('admin')
    const instructorA = await insertProfile('instructor')
    const instructorB = await insertProfile('instructor')
    await asUser(admin)
    await expect(db.query(
      `insert into public.billing_rates (rate_type, scope_id, amount_cents, created_by) values ('flight_instruction', $1, 5000, $2)`,
      [instructorA, admin]
    )).resolves.not.toThrow()
    await expect(db.query(
      `insert into public.billing_rates (rate_type, scope_id, amount_cents, created_by) values ('flight_instruction', $1, 4500, $2)`,
      [instructorB, admin]
    )).resolves.not.toThrow()
  })
})

describe('set_billing_rate(): atomically closes the old open rate and opens a new one', () => {
  it('closes the previous rate and opens a new one for the same scope', async () => {
    const admin = await insertProfile('admin')
    const instructor = await insertProfile('instructor')
    await asUser(admin)
    await db.query(`select set_billing_rate('flight_instruction', $1, 5000)`, [instructor])
    const newId = (await db.query(`select set_billing_rate('flight_instruction', $1, 5500)`, [instructor])).rows[0].set_billing_rate

    const { rows } = await db.query(`select id, amount_cents, effective_to from public.billing_rates where rate_type = 'flight_instruction' and scope_id = $1 order by created_at`, [instructor])
    expect(rows).toHaveLength(2)
    expect(rows[0].amount_cents).toBe(5000)
    expect(rows[0].effective_to).not.toBeNull()
    expect(rows[1].id).toBe(newId)
    expect(rows[1].amount_cents).toBe(5500)
    expect(rows[1].effective_to).toBeNull()
  })

  it('rejects a negative amount', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await expect(db.query(`select set_billing_rate('aircraft_rental', null, -100)`)).rejects.toThrow(/non-negative/)
  })

  it('refuses a non-admin caller', async () => {
    const student = await insertProfile('student')
    await asRole('authenticated', student)
    await expect(db.query(`select set_billing_rate('aircraft_rental', null, 10000)`)).rejects.toThrow(/Not authorized/)
    await resetRole()
  })
})

describe('billing_rates: historical (closed) rows are immutable', () => {
  it('cannot change a closed rate', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await db.query(`select set_billing_rate('aircraft_rental', null, 10000)`)
    await db.query(`select set_billing_rate('aircraft_rental', null, 11000)`)
    const { rows } = await db.query(`select id from public.billing_rates where effective_to is not null`)
    await expect(db.query(`update public.billing_rates set amount_cents = 1 where id = $1`, [rows[0].id])).rejects.toThrow(/cannot be changed/)
  })

  it('cannot delete a closed rate', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await db.query(`select set_billing_rate('aircraft_rental', null, 10000)`)
    await db.query(`select set_billing_rate('aircraft_rental', null, 11000)`)
    const { rows } = await db.query(`select id from public.billing_rates where effective_to is not null`)
    await expect(db.query(`delete from public.billing_rates where id = $1`, [rows[0].id])).rejects.toThrow(/cannot be deleted/)
  })
})

describe('tax_rules', () => {
  it('defaults is_active to false -- never auto-activated', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    const { rows } = await db.query(
      `insert into public.tax_rules (classification, rate_basis_points, jurisdiction, created_by) values ('texas_sales_tax', 825, 'Taylor, TX', $1) returning is_active`,
      [admin]
    )
    expect(rows[0].is_active).toBe(false)
  })

  it('rejects an out-of-range rate_basis_points', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await expect(db.query(
      `insert into public.tax_rules (classification, rate_basis_points, created_by) values ('x', 10001, $1)`,
      [admin]
    )).rejects.toThrow()
  })

  it('bumps updated_at on activation', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    const { rows } = await db.query(
      `insert into public.tax_rules (classification, rate_basis_points, created_by) values ('texas_sales_tax', 825, $1) returning id, updated_at`,
      [admin]
    )
    await new Promise((r) => setTimeout(r, 10))
    const { rows: updated } = await db.query(`update public.tax_rules set is_active = true where id = $1 returning updated_at`, [rows[0].id])
    expect(new Date(updated[0].updated_at).getTime()).toBeGreaterThan(new Date(rows[0].updated_at).getTime())
  })

  describe('PAY01-R2 #11: activation requires a recorded, authenticated approval', () => {
    it('cannot be inserted active without going through approval stamping failing the check constraint', async () => {
      // A direct insert that tries to set is_active=true while also
      // explicitly supplying approved_by/approved_at is still only
      // ever trusted for auth.uid() -- the trigger overwrites both to
      // the real caller regardless of what was submitted, so this
      // just confirms activation succeeds with the REAL admin as
      // approver, not the one passed in.
      const admin = await insertProfile('admin')
      const otherAdmin = await insertProfile('admin')
      await asUser(admin)
      const { rows } = await db.query(
        `insert into public.tax_rules (classification, rate_basis_points, created_by, is_active, approved_by, approved_at)
         values ('texas_sales_tax', 825, $1, true, $2, now() - interval '30 days') returning approved_by, approved_at`,
        [admin, otherAdmin]
      )
      expect(rows[0].approved_by).toBe(admin) // never the spoofed otherAdmin
      expect(new Date(rows[0].approved_at).getTime()).toBeGreaterThan(Date.now() - 5000) // not backdated
    })

    it('clears approval when deactivated, so reactivating later requires a fresh approval', async () => {
      const admin = await insertProfile('admin')
      await asUser(admin)
      const { rows } = await db.query(
        `insert into public.tax_rules (classification, rate_basis_points, created_by, is_active) values ('texas_sales_tax', 825, $1, true) returning id`,
        [admin]
      )
      await db.query(`update public.tax_rules set is_active = false where id = $1`, [rows[0].id])
      const { rows: after } = await db.query(`select approved_by, approved_at from public.tax_rules where id = $1`, [rows[0].id])
      expect(after[0].approved_by).toBeNull()
      expect(after[0].approved_at).toBeNull()
    })

    it('the check constraint itself blocks an active row with no approval, as a backstop independent of the trigger', async () => {
      const admin = await insertProfile('admin')
      await asUser(admin)
      await db.query(`alter table public.tax_rules disable trigger tax_rules_set_updated_at_trigger`)
      await expect(db.query(
        `insert into public.tax_rules (classification, rate_basis_points, created_by, is_active) values ('texas_sales_tax', 825, $1, true)`,
        [admin]
      )).rejects.toThrow(/tax_rules_active_requires_approval/)
      await db.query(`alter table public.tax_rules enable trigger tax_rules_set_updated_at_trigger`)
    })
  })
})

describe('billing_rates / tax_rules RLS, enforced for real via SET ROLE', () => {
  it('a student cannot read billing_rates', async () => {
    const admin = await insertProfile('admin')
    const student = await insertProfile('student')
    await asUser(admin)
    await db.query(`select set_billing_rate('aircraft_rental', null, 10000)`)
    await db.query(`grant select on public.billing_rates to authenticated`)

    await asRole('authenticated', student)
    const { rows } = await db.query(`select * from public.billing_rates`)
    expect(rows).toHaveLength(0)
    await resetRole()
  })

  it('an admin can read billing_rates', async () => {
    const admin = await insertProfile('admin')
    await asUser(admin)
    await db.query(`select set_billing_rate('aircraft_rental', null, 10000)`)
    await db.query(`grant select on public.billing_rates to authenticated`)

    await asRole('authenticated', admin)
    const { rows } = await db.query(`select * from public.billing_rates`)
    expect(rows).toHaveLength(1)
    await resetRole()
  })
})
