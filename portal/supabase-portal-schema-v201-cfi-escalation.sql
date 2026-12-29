-- APEX-CFI-ESCALATION v201 -- internal, default-off CFI escalation primitives.
-- Readiness-only additive schema. Do not apply, migrate, deploy, or enable.
-- v198 is occupied by checkout reservations, v199 by AO-OPS-004, and v200 by
-- Systems Lab. v201 is the provisional owner-authorized reservation.
--
-- No student-facing controls, production writes, notifications, or external
-- delivery are enabled by this file. Any future activation requires an
-- independently approved adapter, CFI roster, staffing policy, and SLA owner.

create table if not exists public.cfi_escalation_staffing_config (
  id uuid primary key default gen_random_uuid(),
  config_key text not null unique check (config_key = 'default'),
  enabled boolean not null default false,
  max_open_tickets_per_cfi integer not null default 0 check (max_open_tickets_per_cfi >= 0),
  response_window interval not null default interval '24 hours' check (response_window > interval '0'),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.cfi_escalation_notification_config (
  id uuid primary key default gen_random_uuid(),
  config_key text not null unique check (config_key = 'default'),
  enabled boolean not null default false,
  channel text not null default 'none' check (channel in ('none', 'internal_queue')),
  destination text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((enabled = false and channel = 'none') or (enabled = true and channel = 'internal_queue' and destination is not null))
);

create table if not exists public.cfi_escalation_tickets (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  source text not null check (source in ('ask_andrew', 'manual_internal')),
  source_message_id uuid references public.ai_cfi_messages(id) on delete set null,
  subject text not null,
  redacted_summary text not null,
  safety_level text not null check (safety_level in ('routine', 'safety_critical')),
  status text not null default 'open' check (status in ('open', 'assigned', 'responded', 'closed')),
  assigned_to uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz,
  acknowledged_at timestamptz,
  first_response_at timestamptz,
  response_due_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status = 'open' or assigned_to is not null),
  check (assigned_to is null or assigned_at is not null),
  check (status in ('open', 'assigned') or first_response_at is not null)
);

create table if not exists public.cfi_escalation_responses (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.cfi_escalation_tickets(id) on delete restrict,
  responder_id uuid not null references public.profiles(id) on delete restrict,
  redacted_body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.cfi_escalation_events (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references public.cfi_escalation_tickets(id) on delete restrict,
  event_type text not null check (event_type in ('created', 'assigned', 'reassigned', 'acknowledged', 'responded', 'closed', 'sla_breached', 'delivery_skipped')),
  actor_id uuid references public.profiles(id) on delete set null,
  idempotency_key uuid not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (ticket_id, event_type, idempotency_key)
);

create index if not exists cfi_escalation_tickets_queue_idx
  on public.cfi_escalation_tickets (status, response_due_at, created_at);
create index if not exists cfi_escalation_tickets_assignee_idx
  on public.cfi_escalation_tickets (assigned_to, status, response_due_at);
create index if not exists cfi_escalation_tickets_profile_idx
  on public.cfi_escalation_tickets (profile_id, created_at desc);
create index if not exists cfi_escalation_events_ticket_idx
  on public.cfi_escalation_events (ticket_id, created_at);

alter table public.cfi_escalation_staffing_config enable row level security;
alter table public.cfi_escalation_notification_config enable row level security;
alter table public.cfi_escalation_tickets enable row level security;
alter table public.cfi_escalation_responses enable row level security;
alter table public.cfi_escalation_events enable row level security;

-- Default-off, internal-only. No client policies or grants are supplied.
revoke all on public.cfi_escalation_staffing_config from anon, authenticated;
revoke all on public.cfi_escalation_notification_config from anon, authenticated;
revoke all on public.cfi_escalation_tickets from anon, authenticated;
revoke all on public.cfi_escalation_responses from anon, authenticated;
revoke all on public.cfi_escalation_events from anon, authenticated;

create or replace function public.redact_cfi_escalation_text(p_text text)
returns text language plpgsql immutable set search_path = public as $$
declare v text;
begin
  v := regexp_replace(coalesce(p_text, ''), '(?i)(password|passcode|token|secret|api[_ -]?key|authorization)\s*[:=]\s*[^\s,;]+', '\1=[REDACTED]', 'g');
  v := regexp_replace(v, '(?i)\b\d{13,19}\b', '[REDACTED_NUMBER]', 'g');
  v := regexp_replace(v, '(?i)card[:=]\\\\s*[0-9]{13,19}', 'card=[REDACTED_NUMBER]', 'g');
  return left(v, 4000);
end;
$$;
revoke all on function public.redact_cfi_escalation_text(text) from public, anon, authenticated;

do $$ begin
  create type public.cfi_escalation_intake_result as (ticket_id uuid, was_replay boolean, response_due_at timestamptz);
exception when duplicate_object then null;
end $$;

create or replace function public.create_cfi_escalation(
  p_profile_id uuid,
  p_source text,
  p_source_message_id uuid,
  p_subject text,
  p_summary text,
  p_safety_level text,
  p_idempotency_key uuid
) returns public.cfi_escalation_intake_result
language plpgsql security definer set search_path = public as $$
declare v_ticket public.cfi_escalation_tickets%rowtype; v_window interval;
begin
  if p_profile_id is null or p_idempotency_key is null or p_source not in ('ask_andrew','manual_internal') or p_safety_level not in ('routine','safety_critical') then raise exception 'invalid escalation input'; end if;
  select coalesce(response_window, interval '24 hours') into v_window from public.cfi_escalation_staffing_config where config_key = 'default' and enabled;
  v_window := coalesce(v_window, interval '24 hours');
  select t.* into v_ticket from public.cfi_escalation_tickets t join public.cfi_escalation_events e on e.ticket_id=t.id
    where e.idempotency_key=p_idempotency_key and e.event_type='created' limit 1;
  if found then return (v_ticket.id, true, v_ticket.response_due_at); end if;
  insert into public.cfi_escalation_tickets(profile_id,source,source_message_id,subject,redacted_summary,safety_level,response_due_at)
    values (p_profile_id,p_source,p_source_message_id,left(public.redact_cfi_escalation_text(p_subject),200),public.redact_cfi_escalation_text(p_summary),p_safety_level,now()+v_window) returning * into v_ticket;
  insert into public.cfi_escalation_events(ticket_id,event_type,idempotency_key,payload)
    values(v_ticket.id,'created',p_idempotency_key,jsonb_build_object('delivery','noop','safety_level',p_safety_level));
  insert into public.cfi_escalation_events(ticket_id,event_type,idempotency_key,payload)
    values(v_ticket.id,'delivery_skipped',gen_random_uuid(),jsonb_build_object('reason','no external adapter enabled'));
  return (v_ticket.id,false,v_ticket.response_due_at);
end;
$$;
revoke all on function public.create_cfi_escalation(uuid,text,uuid,text,text,text,uuid) from public, anon, authenticated;

create or replace function public.cfi_escalation_sla_ready(p_ticket_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.cfi_escalation_tickets t
    where t.id=p_ticket_id and t.assigned_to is not null and t.acknowledged_at is not null
      and t.first_response_at is not null and t.first_response_at <= t.response_due_at);
$$;
revoke all on function public.cfi_escalation_sla_ready(uuid) from public, anon, authenticated;

-- Assignment, reassignment, responses, and closure must be implemented by a
-- separately approved internal adapter that writes one immutable event per
-- state transition. This schema intentionally supplies no client write path.
