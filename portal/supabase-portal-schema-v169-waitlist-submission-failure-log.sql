-- Project Takeoff Phase B, B1.3: durable, admin-visible record of a
-- waitlist submission whose authoritative CRM write (capture-waitlist-
-- lead's insert into public.leads) failed even after retry. Formspree
-- may have independently succeeded for the same submission -- that's
-- fine and expected, this table exists purely so a failed CRM write
-- is never silently lost, per the directive's "preserve customer
-- submissions when a downstream integration fails" + "actionable
-- error logging" + "administrative visibility into failures"
-- requirements.
--
-- Deliberately NOT a second leads table: no pipeline_stage, no
-- follow-up workflow, nothing CRM.jsx reads. It is purely a recovery
-- log an admin can review and manually re-key into the CRM (or re-run
-- capture-waitlist-lead's logic for) if something made it here.
-- resolved_at lets staff mark an entry as handled without deleting the
-- audit trail.
--
-- NOT APPLIED to the live project in this pass -- see
-- docs/project-takeoff/RELEASE_AND_ROLLBACK_PLAN.md. Prepared for
-- review; apply via the Supabase dashboard/CLI once approved.

create table if not exists public.waitlist_submission_failures (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  full_name text,
  page_source text,
  payload jsonb not null,
  error_message text not null,
  attempt_count smallint not null default 1,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolved_by uuid references auth.users(id),
  resolution_notes text
);

create index if not exists waitlist_submission_failures_unresolved_idx
  on public.waitlist_submission_failures (created_at)
  where resolved_at is null;

alter table public.waitlist_submission_failures enable row level security;

-- Same is_staff() gate already used by leads/lead_notes -- admin and
-- instructor accounts can read/manage; no anonymous or student access
-- (this table is never written to by an authenticated client at all,
-- only by capture-waitlist-lead running with the service-role key,
-- which bypasses RLS entirely -- the policy below only governs staff
-- reading it back from the CRM UI).
create policy "Staff can view and manage waitlist submission failures"
  on public.waitlist_submission_failures
  for all
  to authenticated
  using (is_staff())
  with check (is_staff());
