-- PAY01-C — custom Apex-owned invoice lifecycle (v178)
--
-- Extends the EXISTING invoices/invoice_line_items tables (PAY01-A
-- discovery's explicit decision: extend, never duplicate) with a real
-- draft -> finalized -> void lifecycle, additive and backward
-- compatible: every new column defaults to NULL, so a legacy invoice
-- created the existing way in Billing.jsx is untouched and the
-- existing /billing UI and pay-invoice Stripe Checkout flow keep
-- working unmodified for it (invoice_status is null on every such
-- row, and every policy/trigger below treats null as "not part of
-- this lifecycle, leave it alone").
--
-- Money math itself is NOT recomputed here. buildFlightSessionLineItems/
-- buildStandaloneGroundInstructionLineItem/applyTax etc. (portal/src/
-- lib/billingEngine.js) are the one place line-item amounts are
-- computed, per that module's own header comment; create_draft_invoice()
-- below only persists what was already computed, re-validating
-- structure and the stated total as defense in depth -- the same
-- division of responsibility as the rest of PAY01 (RPCs enforce and
-- persist; the pure JS engine computes).
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v177.
-- NOT APPLIED. Apply only with owner approval.

-- ─────────────────────────────────────────────────────────────────
-- 1. invoices: lifecycle columns
-- ─────────────────────────────────────────────────────────────────
create sequence if not exists public.invoice_number_seq;
-- A real Postgres sequence's nextval() is concurrency-safe by
-- construction (that is the entire reason sequences exist) -- no
-- separate counter table or application-level locking is needed to
-- avoid two invoices racing to the same number.

alter table public.invoices
  add column if not exists invoice_number bigint,
  add column if not exists invoice_status text
    check (invoice_status is null or invoice_status in ('draft', 'finalized', 'void')),
  add column if not exists source_flight_dispatch_id uuid references public.flight_dispatches(id),
  add column if not exists source_ground_instruction_id uuid references public.ground_instruction_sessions(id),
  add column if not exists finalized_at timestamptz,
  add column if not exists finalized_by uuid references public.profiles(id),
  add column if not exists voided_at timestamptz,
  add column if not exists voided_by uuid references public.profiles(id),
  add column if not exists void_reason text;

alter table public.invoices
  drop constraint if exists invoices_one_source_link;
alter table public.invoices
  add constraint invoices_one_source_link check (
    source_flight_dispatch_id is null or source_ground_instruction_id is null
  );

alter table public.invoices
  drop constraint if exists invoices_finalized_fields_present;
alter table public.invoices
  add constraint invoices_finalized_fields_present check (
    invoice_status is distinct from 'finalized' or (finalized_at is not null and finalized_by is not null and invoice_number is not null)
  );

alter table public.invoices
  drop constraint if exists invoices_void_fields_present;
alter table public.invoices
  add constraint invoices_void_fields_present check (
    invoice_status is distinct from 'void' or (voided_at is not null and voided_by is not null and void_reason is not null)
  );

create unique index if not exists invoices_invoice_number_uidx on public.invoices (invoice_number) where invoice_number is not null;

comment on column public.invoices.invoice_status is
  'NULL for every legacy invoice created the existing way in Billing.jsx -- the new draft/finalized/void lifecycle applies only to invoices created through create_draft_invoice() below. Never set this on an existing row.';

-- ─────────────────────────────────────────────────────────────────
-- 2. invoice_line_items: provenance columns (mirrors billingEngine.js's
--    LineItem shape, so a drafted invoice's line items carry the same
--    kind/quantity/rate information the engine computed, not just a
--    flattened description + amount).
-- ─────────────────────────────────────────────────────────────────
alter table public.invoice_line_items
  add column if not exists kind text,
  add column if not exists quantity_tenths integer,
  add column if not exists rate_cents_per_hour integer,
  add column if not exists rate_id uuid;

-- ─────────────────────────────────────────────────────────────────
-- 3. Immutability: a finalized or void invoice, and its line items,
--    are frozen. A draft invoice (or a legacy invoice, invoice_status
--    is null) is NOT frozen by this trigger -- Billing.jsx's existing
--    admin edit flow for a legacy/draft invoice keeps working exactly
--    as it does today. The freeze is checked against OLD.invoice_
--    status, so the one-time draft -> finalized transition itself
--    (performed by finalize_invoice() below) is never blocked by its
--    own effect -- only a row that was ALREADY finalized/void when the
--    update started is protected.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.invoices_guard_finalized_immutability()
returns trigger
language plpgsql
as $$
begin
  -- PAY01-R2 #10 (independent security review): every other audit/
  -- ledger table added alongside this one (invoice_line_items,
  -- payments, instructor_compensation_entries, aircraft_meter_
  -- replacements, billing_rates, maintenance_events,
  -- invoice_pdf_snapshots) guards both UPDATE and DELETE. This trigger
  -- only covered UPDATE, so a finalized or void invoice -- its own
  -- line items already fully protected -- could still be deleted
  -- outright by an admin or service_role direct call, with nothing
  -- short of an incidental foreign-key constraint (which only holds
  -- while line items still exist) standing in the way. A draft
  -- invoice (no lifecycle commitment yet) is unaffected.
  if tg_op = 'DELETE' then
    if old.invoice_status = 'void' then
      raise exception 'Invoice % is void and cannot be deleted', old.id;
    end if;
    if old.invoice_status = 'finalized' then
      raise exception 'Invoice % is finalized and cannot be deleted', old.id;
    end if;
    return old;
  end if;

  if old.invoice_status = 'void' then
    raise exception 'Invoice % is void and cannot be changed', old.id;
  end if;
  if old.invoice_status = 'finalized' then
    -- Two legitimate things can still happen to a finalized invoice,
    -- and nothing else: (a) the existing, unmodified legacy webhook
    -- (handlePayInvoice() in stripe-webhook/index.ts) marks it paid --
    -- status and stripe_session_id change, invoice_status stays
    -- 'finalized' -- which is the entire point of finalizing an
    -- invoice in the first place; (b) void_invoice()'s finalized ->
    -- void transition. Anything financial or identifying (amount,
    -- description, who it's billed to, its number, who/when it was
    -- finalized, its source) is frozen either way.
    if new.amount_cents is distinct from old.amount_cents
       or new.description is distinct from old.description
       or new.student_id is distinct from old.student_id
       or new.invoice_number is distinct from old.invoice_number
       or new.finalized_at is distinct from old.finalized_at
       or new.finalized_by is distinct from old.finalized_by
       or new.source_flight_dispatch_id is distinct from old.source_flight_dispatch_id
       or new.source_ground_instruction_id is distinct from old.source_ground_instruction_id then
      raise exception 'Invoice % is finalized and cannot be changed', old.id;
    end if;
    if new.invoice_status is distinct from 'finalized' and new.invoice_status is distinct from 'void' then
      raise exception 'Invoice % is finalized and cannot move to invoice_status %', old.id, new.invoice_status;
    end if;
  end if;
  return new;
end;
$$;

create trigger invoices_guard_finalized_immutability_trigger
  before update or delete on public.invoices
  for each row execute function public.invoices_guard_finalized_immutability();

create or replace function public.invoice_line_items_guard_finalized_immutability()
returns trigger
language plpgsql
as $$
declare
  v_status text;
begin
  select invoice_status into v_status from public.invoices where id = coalesce(new.invoice_id, old.invoice_id);
  if v_status in ('finalized', 'void') then
    raise exception 'Invoice % is % -- its line items cannot be changed', coalesce(new.invoice_id, old.invoice_id), v_status;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger invoice_line_items_guard_finalized_immutability_trigger
  before insert or update or delete on public.invoice_line_items
  for each row execute function public.invoice_line_items_guard_finalized_immutability();

-- ─────────────────────────────────────────────────────────────────
-- 4. RLS: a student must never see their own invoice while it is
--    still a draft (unreviewed, possibly wrong) or after it has been
--    voided (its amount must not count toward what Billing.jsx's
--    existing "amount owed" total shows -- that JS treats anything
--    other than status = 'paid' as still owed, and does not know
--    about invoice_status, so a draft/void row must simply not reach
--    it). A legacy invoice (invoice_status is null) is completely
--    unaffected -- this only narrows what the student's OWN-invoice
--    half of the policy shows; staff/admin visibility (the other
--    existing policies) is untouched.
-- ─────────────────────────────────────────────────────────────────
drop policy if exists "Students see own invoices; admins see all" on public.invoices;
create policy "Students see own invoices; admins see all"
  on public.invoices for select
  using (
    (auth.uid() = student_id and (invoice_status is null or invoice_status = 'finalized'))
    or (exists (select 1 from public.profiles where profiles.id = auth.uid() and profiles.role = 'admin'))
  );

drop policy if exists "Students can view own invoice line items" on public.invoice_line_items;
create policy "Students can view own invoice line items"
  on public.invoice_line_items for select
  using (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_line_items.invoice_id
        and i.student_id = auth.uid()
        and (i.invoice_status is null or i.invoice_status = 'finalized')
    )
  );

-- ─────────────────────────────────────────────────────────────────
-- 5. create_draft_invoice() -- persists line items already computed
--    by billingEngine.js. Admin-only: a draft is a staff-reviewed
--    artifact before it ever becomes payable, matching how a legacy
--    invoice is already staff-created in Billing.jsx today.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.create_draft_invoice(
  p_student_id uuid,
  p_line_items jsonb,
  p_description text default null,
  p_source_flight_dispatch_id uuid default null,
  p_source_ground_instruction_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice_id uuid;
  v_item jsonb;
  v_sort integer := 0;
  v_total bigint := 0;
  v_amount bigint;
  v_submitted_tax bigint := 0;
  v_expected_tax bigint := 0;
  v_classification_subtotal bigint;
  v_rule record;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to create an invoice';
  end if;
  if p_source_flight_dispatch_id is not null and p_source_ground_instruction_id is not null then
    raise exception 'An invoice may reference at most one of source_flight_dispatch_id or source_ground_instruction_id, not both';
  end if;
  if p_line_items is null or jsonb_typeof(p_line_items) <> 'array' or jsonb_array_length(p_line_items) = 0 then
    raise exception 'p_line_items must be a non-empty JSON array';
  end if;

  -- Structural validation, not re-derivation: every amount must be the
  -- integer cents billingEngine.js already computed. No rate/hours
  -- arithmetic happens in this function.
  -- Keys are camelCase (amountCents, quantityTenths, ...), matching
  -- billingEngine.js's own LineItem shape exactly -- a real caller
  -- passes those objects through as-is, with no snake_case mapping
  -- step in between to get wrong.
  --
  -- The one exception is tax (PAY01-R2 #11): billingEngine.js's
  -- applyTax() computes it client-side from whatever tax_rules rows
  -- the browser happened to fetch, which is never trusted as the
  -- source of truth for a tax amount actually charged to a real
  -- customer. Every submitted 'tax' kind line item's total is
  -- compared against what this function independently computes here,
  -- server-side, from the currently active (and, per tax_rules'
  -- own check constraint, currently approved) tax_rules rows applied
  -- to the submitted non-tax line items' own kinds -- not from
  -- anything the client asserts.
  for v_item in select * from jsonb_array_elements(p_line_items) loop
    if not (v_item ? 'description') or not (v_item ? 'amountCents') then
      raise exception 'Each line item requires description and amountCents, got %', v_item;
    end if;
    v_amount := (v_item->>'amountCents')::bigint;
    if v_amount != floor(v_amount) then
      raise exception 'amountCents must be an integer, got %', v_item->>'amountCents';
    end if;
    v_total := v_total + v_amount;
    if v_item->>'kind' = 'tax' then
      v_submitted_tax := v_submitted_tax + v_amount;
    end if;
  end loop;

  for v_rule in select * from public.tax_rules where is_active loop
    v_classification_subtotal := coalesce((
      select sum((item->>'amountCents')::bigint)
      from jsonb_array_elements(p_line_items) item
      where item->>'kind' = v_rule.classification
    ), 0);
    v_expected_tax := v_expected_tax + round((v_classification_subtotal * v_rule.rate_basis_points) / 10000.0);
  end loop;

  if v_submitted_tax <> 0 and v_expected_tax = 0 then
    raise exception 'create_draft_invoice: a tax line item totaling % cents was submitted but no active, approved tax rule accounts for it -- refusing to create an invoice with an unexplained tax charge', v_submitted_tax;
  end if;
  -- A few cents' tolerance covers independent per-classification
  -- rounding accumulating differently client- vs server-side when
  -- more than one tax rule applies to the same invoice; anything
  -- beyond that is a real mismatch, not rounding noise.
  if abs(v_submitted_tax - v_expected_tax) > 5 then
    raise exception 'create_draft_invoice: submitted tax (% cents) does not match the server-computed tax (% cents) from currently active, approved tax rules -- refusing to trust a client-computed tax amount', v_submitted_tax, v_expected_tax;
  end if;

  if v_total <= 0 then
    raise exception 'The line items'' total (%) must be greater than zero', v_total;
  end if;

  insert into public.invoices (student_id, description, amount_cents, status, invoice_status, source_flight_dispatch_id, source_ground_instruction_id)
  values (p_student_id, p_description, v_total, 'unpaid', 'draft', p_source_flight_dispatch_id, p_source_ground_instruction_id)
  returning id into v_invoice_id;

  for v_item in select * from jsonb_array_elements(p_line_items) loop
    insert into public.invoice_line_items (invoice_id, description, amount_cents, sort_order, kind, quantity_tenths, rate_cents_per_hour, rate_id)
    values (
      v_invoice_id,
      v_item->>'description',
      (v_item->>'amountCents')::bigint,
      v_sort,
      v_item->>'kind',
      (v_item->>'quantityTenths')::integer,
      (v_item->>'rateCentsPerHour')::integer,
      (v_item->>'rateId')::uuid
    );
    v_sort := v_sort + 1;
  end loop;

  -- Link the source back to this invoice and mark its billing_outbox
  -- row completed -- a source can only ever produce one invoice, and
  -- this is the one place that connection is made (defense in depth:
  -- the billing_outbox unique (source_type, source_id) already
  -- guarantees at most one outbox row per source; this just closes
  -- that row out once it's actually been invoiced).
  if p_source_flight_dispatch_id is not null then
    update public.billing_outbox set status = 'completed', invoice_id = v_invoice_id, processed_at = now()
      where source_type = 'flight_dispatch' and source_id = p_source_flight_dispatch_id;
  elsif p_source_ground_instruction_id is not null then
    update public.billing_outbox set status = 'completed', invoice_id = v_invoice_id, processed_at = now()
      where source_type = 'ground_instruction_session' and source_id = p_source_ground_instruction_id;
  end if;

  return v_invoice_id;
end;
$$;

grant execute on function public.create_draft_invoice(uuid, jsonb, text, uuid, uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 6. finalize_invoice() -- the one-way draft -> finalized transition.
--    Assigns the invoice number here, not at draft creation, so a
--    draft that's discarded (voided before ever being sent) never
--    burns a number out of sequence.
-- ─────────────────────────────────────────────────────────────────
create or replace function public.finalize_invoice(p_invoice_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice record;
  v_line_total bigint;
  v_stored_tax bigint;
  v_expected_tax bigint := 0;
  v_classification_subtotal bigint;
  v_rule record;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to finalize an invoice';
  end if;

  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if v_invoice is null then
    raise exception 'Invoice not found';
  end if;
  if v_invoice.invoice_status is distinct from 'draft' then
    raise exception 'Only a draft invoice can be finalized -- this one is %', coalesce(v_invoice.invoice_status, 'a legacy invoice with no lifecycle status');
  end if;

  select coalesce(sum(amount_cents), 0) into v_line_total from public.invoice_line_items where invoice_id = p_invoice_id;
  if v_line_total != v_invoice.amount_cents then
    raise exception 'Invoice %''s line items (total %) no longer match its stated amount (%) -- cannot finalize', p_invoice_id, v_line_total, v_invoice.amount_cents;
  end if;

  -- PAY01-R2 #11: re-verify tax at the point of no return, not just at
  -- draft time -- a tax_rules row can be deactivated (or its rate
  -- changed) in the time between create_draft_invoice() computing this
  -- draft and an admin finalizing it, and a finalized invoice must
  -- never carry a tax charge that no currently active, approved rule
  -- actually backs, since create_draft_invoice()'s own check only ever
  -- ran once, against whatever was active at draft time.
  select coalesce(sum(amount_cents), 0) into v_stored_tax
    from public.invoice_line_items where invoice_id = p_invoice_id and kind = 'tax';
  for v_rule in select * from public.tax_rules where is_active loop
    select coalesce(sum(amount_cents), 0) into v_classification_subtotal
      from public.invoice_line_items where invoice_id = p_invoice_id and kind = v_rule.classification;
    v_expected_tax := v_expected_tax + round((v_classification_subtotal * v_rule.rate_basis_points) / 10000.0);
  end loop;
  if abs(v_stored_tax - v_expected_tax) > 5 then
    raise exception 'Invoice %''s tax (% cents) no longer matches what currently active, approved tax rules compute (% cents) -- the tax configuration changed since this draft was created; void it and re-draft from the current session data before finalizing', p_invoice_id, v_stored_tax, v_expected_tax;
  end if;

  update public.invoices set
    invoice_status = 'finalized',
    invoice_number = nextval('public.invoice_number_seq'),
    finalized_at = now(),
    finalized_by = auth.uid()
  where id = p_invoice_id;
end;
$$;

grant execute on function public.finalize_invoice(uuid) to authenticated;

-- ─────────────────────────────────────────────────────────────────
-- 7. void_invoice() -- for a draft that should never be sent, or a
--    finalized invoice that must be withdrawn before payment (a
--    finalized, PAID invoice is a refund/credit situation, PAY01-E
--    territory, not this function -- it refuses a paid invoice).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.void_invoice(p_invoice_id uuid, p_void_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_invoice record;
begin
  if not public.is_admin(auth.uid()) then
    raise exception 'Not authorized to void an invoice';
  end if;
  if p_void_reason is null or btrim(p_void_reason) = '' then
    raise exception 'A void reason is required';
  end if;

  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if v_invoice is null then
    raise exception 'Invoice not found';
  end if;
  if v_invoice.invoice_status = 'void' then
    raise exception 'This invoice is already void';
  end if;
  if v_invoice.status = 'paid' then
    raise exception 'A paid invoice cannot be voided -- issue a refund/credit instead';
  end if;

  update public.invoices set
    invoice_status = 'void',
    voided_at = now(),
    voided_by = auth.uid(),
    void_reason = p_void_reason
  where id = p_invoice_id;

  -- Free the source to be invoiced again (a void invoice produced
  -- nothing payable), the same reopening pattern used elsewhere in
  -- this codebase (e.g. the private-instruction reschedule RPCs
  -- reopening the old slot on cancellation).
  if v_invoice.source_flight_dispatch_id is not null then
    update public.billing_outbox set status = 'pending', invoice_id = null, processed_at = null
      where source_type = 'flight_dispatch' and source_id = v_invoice.source_flight_dispatch_id;
  elsif v_invoice.source_ground_instruction_id is not null then
    update public.billing_outbox set status = 'pending', invoice_id = null, processed_at = null
      where source_type = 'ground_instruction_session' and source_id = v_invoice.source_ground_instruction_id;
  end if;
end;
$$;

grant execute on function public.void_invoice(uuid, text) to authenticated;
