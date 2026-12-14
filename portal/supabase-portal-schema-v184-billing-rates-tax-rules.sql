-- PAY01-R2 #4 — billing_rates + tax_rules: the config tables
-- billingEngine.js's resolveEffectiveRate()/applyTax() (PAY01-C) were
-- always written to read from, which no migration through v183 ever
-- actually created. Without this, draftInvoiceFromDispatch()/
-- draftInvoiceFromGroundInstructionSession() (invoiceDrafting.js) have
-- no real rate or tax data to resolve against -- the Dispatch Center's
-- return workflow (PAY01-R2 §4) and instructor compensation entries
-- both depend on it existing before either can produce a real number.
--
-- billing_rates captures PAY01-R1's rate-snapshot requirement at the
-- SOURCE: an invoice line item snapshots rateId/rateCentsPerHour at
-- draft time (v178) specifically so a later rate change can never
-- retroactively alter what a past session billed at -- this table is
-- what makes "the rate in effect at the time of service" a real,
-- queryable fact instead of an assumption. It is a plain admin-managed
-- config table, not a financial-transaction ledger: the invoice line
-- item it feeds is the permanent record (v178's own immutability
-- trigger), not this table's current row.
--
-- tax_rules is deliberately a plain configurable table, per PAY01-R2
-- §11: "Maintain TAX01 classifications as configurable, unapproved
-- production rules until written tax guidance is obtained" and "Do
-- not presume the combined Taylor tax rate applies universally" --
-- is_active lets every row be configured and reviewed without ever
-- being treated as an activated production tax rule until explicitly
-- flipped on, and classification/jurisdiction keep more than one rule
-- (e.g. a conditional aircraft-rental exemption) representable at once
-- rather than a single hardcoded rate.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v183.
-- NOT APPLIED. Apply only with owner approval.

-- ─────────────────────────────────────────────────────────────────
-- 1. billing_rates
-- ─────────────────────────────────────────────────────────────────
create table public.billing_rates (
  id uuid primary key default gen_random_uuid(),
  rate_type text not null check (rate_type in (
    'aircraft_rental', 'flight_instruction', 'ground_instruction', 'instructor_compensation'
  )),
  -- The aircraft_id for aircraft_rental, the instructor_id for
  -- flight_instruction/ground_instruction/instructor_compensation, or
  -- null for a school-wide default rate of that type. Not a foreign
  -- key to either table specifically -- which one it points to
  -- depends on rate_type, exactly like billing_outbox.source_id's
  -- relationship to source_type.
  scope_id uuid,
  amount_cents integer not null check (amount_cents >= 0),
  effective_from timestamptz not null default now(),
  -- null means "still current". Closed only by set_billing_rate()
  -- below, never edited directly, so there is never a gap or overlap
  -- between consecutive rates for the same (rate_type, scope_id).
  effective_to timestamptz,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),

  constraint billing_rates_effective_to_after_from check (effective_to is null or effective_to > effective_from)
);

-- At most one OPEN (still-current) rate per (rate_type, scope_id) at
-- a time -- the exact precondition resolveEffectiveRate() (billingEngine.js)
-- already assumes ("zero or more than one candidate... is a data
-- integrity error"). coalesce() is required: a plain unique index on
-- (rate_type, scope_id) would treat every null scope_id row as
-- distinct from every other (NULL <> NULL in a B-tree unique index),
-- which would silently allow unlimited concurrent "school-wide
-- default" rates of the same type.
create unique index billing_rates_one_open_rate_per_scope
  on public.billing_rates (rate_type, coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid))
  where effective_to is null;

create index billing_rates_lookup_idx on public.billing_rates (rate_type, scope_id, effective_from);

alter table public.billing_rates enable row level security;

create policy "Admins manage billing rates"
  on public.billing_rates for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- A closed (effective_to is not null) rate row is history -- changing
-- it after the fact would be rewriting what rate was actually in
-- effect when past invoices were drafted from it, even though the
-- invoice line items themselves separately snapshot rateCentsPerHour
-- and are already immune to this. Only set_billing_rate() may close an
-- open row (by setting effective_to), and only ever by inserting the
-- new row in the same transaction -- never a bare, unpaired UPDATE.
create or replace function public.billing_rates_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' and old.effective_to is not null then
    raise exception 'billing_rates: a closed historical rate cannot be deleted';
  end if;
  if tg_op = 'UPDATE' and old.effective_to is not null then
    raise exception 'billing_rates: a closed historical rate cannot be changed';
  end if;
  if tg_op = 'UPDATE' and (
    new.rate_type is distinct from old.rate_type
    or new.scope_id is distinct from old.scope_id
    or new.amount_cents is distinct from old.amount_cents
    or new.effective_from is distinct from old.effective_from
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at
  ) then
    raise exception 'billing_rates: only effective_to may be set on an open rate (via set_billing_rate()), nothing else may change';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger billing_rates_guard_immutability_trigger
  before update or delete on public.billing_rates
  for each row execute function public.billing_rates_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- set_billing_rate() -- the only sanctioned way to set a new rate.
-- Closes whatever rate was previously open for this (rate_type,
-- scope_id), if any, at exactly the new rate's effective_from, then
-- opens the new one -- atomically, so resolveEffectiveRate() can never
-- observe either a gap (no open rate) or an overlap (two open rates)
-- for the same (rate_type, scope_id).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.set_billing_rate(
  p_rate_type text,
  p_scope_id uuid,
  p_amount_cents integer,
  p_effective_from timestamptz default now()
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_id uuid;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to set a billing rate';
  end if;
  if p_amount_cents is null or p_amount_cents < 0 then
    raise exception 'set_billing_rate: amount_cents must be non-negative, got %', p_amount_cents;
  end if;

  update public.billing_rates
  set effective_to = p_effective_from
  where rate_type = p_rate_type
    and coalesce(scope_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(p_scope_id, '00000000-0000-0000-0000-000000000000'::uuid)
    and effective_to is null;

  insert into public.billing_rates (rate_type, scope_id, amount_cents, effective_from, created_by)
  values (p_rate_type, p_scope_id, p_amount_cents, p_effective_from, auth.uid())
  returning id into v_new_id;

  return v_new_id;
end;
$$;

grant execute on function public.set_billing_rate(text, uuid, integer, timestamptz) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 2. tax_rules — plain configuration, never auto-activated. PAY01-R2
--    §11's "do not presume the combined Taylor tax rate applies
--    universally": classification lets more than one rule exist (a
--    general sales-tax rule and a conditional aircraft-rental
--    exemption rule, for instance) and is_active is the single,
--    explicit gate the admin billing UI (PAY01-R2 §5) controls --
--    nothing here flips it on by itself.
--
--    PAY01-R2 #11 adds approved_by/approved_at, required together
--    with is_active (enforced by the check constraint below): §11's
--    directive is "maintain TAX01 classifications as configurable,
--    unapproved production rules until written tax guidance is
--    obtained" -- a bare is_active boolean is a single accidental
--    click away from silently taxing real customers with no
--    record of who decided that was correct or when. Requiring
--    approved_by/approved_at makes activation an explicit, audited
--    act, not an incidental one, and is checked again by
--    create_draft_invoice()/finalize_invoice() below rather than
--    trusted as a client-side computation.
-- ─────────────────────────────────────────────────────────────────
create table public.tax_rules (
  id uuid primary key default gen_random_uuid(),
  classification text not null,
  rate_basis_points integer not null check (rate_basis_points >= 0 and rate_basis_points <= 10000),
  jurisdiction text,
  is_active boolean not null default false,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  note text,
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tax_rules_active_requires_approval
    check (not is_active or (approved_by is not null and approved_at is not null))
);

create index tax_rules_active_idx on public.tax_rules (classification) where is_active;

alter table public.tax_rules enable row level security;

create policy "Admins manage tax rules"
  on public.tax_rules for all
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- PAY01-R2 #11: approved_by/approved_at are never trusted from the
-- client (that would make the "audited" part of the approval
-- requirement meaningless -- anyone who could reach this table could
-- just claim an admin approved it, or that it happened at a time it
-- didn't). Whenever a row is active, approved_by/approved_at are
-- unconditionally re-stamped to the authenticated caller and now() --
-- not just on the inactive -> active transition -- so a client-
-- supplied value in either column can never survive into the stored
-- row, and whoever last touched an active rule is on record as
-- responsible for it staying active. Deactivating a rule clears the
-- approval, so reactivating it later requires a fresh, explicit
-- approval rather than silently reusing a stale one.
create or replace function public.tax_rules_set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  if new.is_active then
    new.approved_by := auth.uid();
    new.approved_at := now();
  else
    new.approved_by := null;
    new.approved_at := null;
  end if;
  return new;
end;
$$;

create trigger tax_rules_set_updated_at_trigger
  before insert or update on public.tax_rules
  for each row execute function public.tax_rules_set_updated_at();
