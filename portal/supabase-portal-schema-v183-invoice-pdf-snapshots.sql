-- PAY01-R2 #3 — durable, immutable invoice/receipt PDF snapshots (v183)
--
-- Replaces reliance on browser print-to-PDF (invoiceDocument.js /
-- Billing.jsx's printInvoice()) as the only "PDF" Apex has for a
-- finalized invoice or a successful payment: a real PDF is generated
-- once, server-side (supabase/functions/_shared/invoicePdf.ts), and
-- stored here permanently. Once a row exists it can never be changed
-- or deleted by anyone, including service_role -- see the trigger
-- below. "Durable" means this table, not a bucket that could be
-- re-uploaded to, and not a lazily-regenerated PDF that could silently
-- drift if the renderer changes later.
--
-- IMPORTANT, confirmed against this project directly (2026-12-12),
-- extending the same finding v180's header documents for functions:
-- this project's default privileges ALSO grant full table privileges
-- (arwdDxtm -- select/insert/update/delete/...) on every newly created
-- public-schema table to anon, authenticated AND service_role
-- automatically (`select defaclacl from pg_default_acl where
-- defaclobjtype = 'r'` shows an explicit anon=.../authenticated=...
-- entry for role postgres in schema public, which is the role Supabase
-- migrations run as). Enabling row level security neutralizes this
-- for authenticated/anon -- RLS still requires a matching policy per
-- command even though the underlying grant exists -- which is why
-- every PAY01 table (v176-v182) enables it immediately on creation
-- and why this one does too. service_role bypasses RLS by design (as
-- it should -- it's how the Edge Functions below write these rows),
-- but the immutability trigger below applies to every role, service_role
-- included, since triggers are not subject to row-level security at
-- all. This is flagged explicitly here for PAY01-R2 #10's independent
-- security review to re-verify, not assumed silently correct twice.
--
-- Run this in the Supabase SQL editor, after supabase-portal-schema-v182.
-- NOT APPLIED. Apply only with owner approval.

create table public.invoice_pdf_snapshots (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id),
  kind text not null check (kind in ('invoice', 'receipt')),
  payment_id uuid references public.payments(id),
  pdf_bytes bytea not null,
  byte_length integer not null check (byte_length > 0),
  sha256 text not null,
  generated_at timestamptz not null default now(),
  generated_by uuid references public.profiles(id),
  constraint invoice_pdf_snapshots_receipt_needs_payment check (kind <> 'receipt' or payment_id is not null),
  constraint invoice_pdf_snapshots_invoice_has_no_payment check (kind <> 'invoice' or payment_id is null)
);

-- At most one invoice-kind snapshot per invoice, ever, and at most one
-- receipt-kind snapshot per payment, ever -- a second finalize or a
-- second successful-payment event (which should not happen, but this
-- is the backstop) must not silently create a second, possibly
-- different, "the" PDF for the same financial event.
create unique index invoice_pdf_snapshots_one_invoice_snapshot_uidx
  on public.invoice_pdf_snapshots (invoice_id) where kind = 'invoice';
create unique index invoice_pdf_snapshots_one_receipt_per_payment_uidx
  on public.invoice_pdf_snapshots (payment_id) where kind = 'receipt';

create index invoice_pdf_snapshots_invoice_idx on public.invoice_pdf_snapshots (invoice_id);

alter table public.invoice_pdf_snapshots enable row level security;

-- ─────────────────────────────────────────────────────────────────
-- Write-time guard: an invoice snapshot may only be created for an
-- invoice that is ALREADY finalized (never a draft -- there is
-- nothing durable to snapshot before that point) and already has its
-- invoice_number; a receipt snapshot may only be created for a
-- payment that has ALREADY succeeded, and that payment must actually
-- belong to the invoice_id given. This is the real integrity boundary
-- for the only two legitimate writers (the finalize-invoice and
-- pay01-stripe-webhook Edge Functions, both using the service-role
-- client, which bypasses RLS but not triggers).
-- ─────────────────────────────────────────────────────────────────
create or replace function public.invoice_pdf_snapshots_guard_source_state()
returns trigger
language plpgsql
as $$
declare
  v_invoice_status text;
  v_invoice_number bigint;
  v_payment_status text;
  v_payment_invoice_id uuid;
begin
  select invoice_status, invoice_number into v_invoice_status, v_invoice_number
    from public.invoices where id = new.invoice_id;
  if v_invoice_status is null then
    raise exception 'invoice_pdf_snapshots: invoice % not found', new.invoice_id;
  end if;

  if new.kind = 'invoice' then
    if v_invoice_status is distinct from 'finalized' or v_invoice_number is null then
      raise exception 'invoice_pdf_snapshots: invoice % is not finalized -- cannot snapshot it', new.invoice_id;
    end if;
  elsif new.kind = 'receipt' then
    select status, invoice_id into v_payment_status, v_payment_invoice_id
      from public.payments where id = new.payment_id;
    if v_payment_status is null then
      raise exception 'invoice_pdf_snapshots: payment % not found', new.payment_id;
    end if;
    if v_payment_status is distinct from 'succeeded' then
      raise exception 'invoice_pdf_snapshots: payment % has not succeeded (status %) -- cannot issue a receipt', new.payment_id, v_payment_status;
    end if;
    if v_payment_invoice_id is distinct from new.invoice_id then
      raise exception 'invoice_pdf_snapshots: payment % does not belong to invoice %', new.payment_id, new.invoice_id;
    end if;
  end if;

  return new;
end;
$$;

create trigger invoice_pdf_snapshots_guard_source_state_trigger
  before insert on public.invoice_pdf_snapshots
  for each row execute function public.invoice_pdf_snapshots_guard_source_state();

-- Permanent record -- no update, no delete, for any role, ever. A
-- regenerated or corrected PDF is a contradiction in terms for an
-- immutable snapshot; if the renderer had a bug, the fix produces a
-- NEW invoice/payment event's snapshot, never a rewrite of this one.
create or replace function public.invoice_pdf_snapshots_guard_immutability()
returns trigger
language plpgsql
as $$
begin
  raise exception 'invoice_pdf_snapshots rows are a permanent record and cannot be changed or deleted';
end;
$$;

create trigger invoice_pdf_snapshots_guard_immutability_trigger
  before update or delete on public.invoice_pdf_snapshots
  for each row execute function public.invoice_pdf_snapshots_guard_immutability();

-- ─────────────────────────────────────────────────────────────────
-- Authorized retrieval: an admin may read every snapshot; a student
-- may read a snapshot only for their OWN invoice, and only once that
-- invoice is finalized (matching the same visibility rule v178
-- already applies to the invoice row and its line items). No insert/
-- update/delete policy exists for authenticated or anon at all --
-- combined with RLS being enabled, that denies every write from
-- those roles outright regardless of the default table grant
-- described above; only the service-role Edge Functions below ever
-- write a row.
-- ─────────────────────────────────────────────────────────────────
create policy "Admins can read all invoice PDF snapshots"
  on public.invoice_pdf_snapshots for select
  using (public.is_admin(auth.uid()));

create policy "Students can read snapshots of their own finalized invoices"
  on public.invoice_pdf_snapshots for select
  using (
    exists (
      select 1 from public.invoices i
      where i.id = invoice_pdf_snapshots.invoice_id
        and i.student_id = auth.uid()
        and i.invoice_status = 'finalized'
    )
  );
