import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const schema = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../supabase-portal-schema-v201-cfi-escalation.sql'), 'utf8')

describe('human CFI escalation contract', () => {
  it('uses the owner-authorized unused v201 reservation and remains default-off', () => {
    expect(schema).toContain('APEX-CFI-ESCALATION v201')
    expect(schema).toContain('create table if not exists public.cfi_escalation_staffing_config')
    expect(schema).toContain('enabled boolean not null default false')
    expect(schema).toContain("jsonb_build_object('delivery','noop'")
    expect(schema).toContain("'no external adapter enabled'")
    expect(schema).toContain('revoke all on public.cfi_escalation_tickets from anon, authenticated')
  })

  it('models configurable staffing and notification behavior without enabling it', () => {
    expect(schema).toContain('max_open_tickets_per_cfi integer')
    expect(schema).toContain("channel in ('none', 'internal_queue')")
    expect(schema).toContain("config_key = 'default'")
    expect(schema).toContain("enabled = false and channel = 'none'")
  })

  it('keeps intake idempotent and redacts stored summaries', () => {
    expect(schema).toContain('p_idempotency_key uuid')
    expect(schema).toContain('unique (ticket_id, event_type, idempotency_key)')
    expect(schema).toContain('public.redact_cfi_escalation_text(p_summary)')
    expect(schema).toContain('delivery_skipped')
  })

  it('covers assignment, reassignment, responses, immutable event history, and queue fields', () => {
    expect(schema).toContain("'reassigned'")
    expect(schema).toContain('assigned_to uuid')
    expect(schema).toContain('assigned_at timestamptz')
    expect(schema).toContain('create table if not exists public.cfi_escalation_responses')
    expect(schema).toContain('create table if not exists public.cfi_escalation_events')
    expect(schema).toContain('cfi_escalation_tickets_queue_idx')
    expect(schema).toContain('cfi_escalation_tickets_assignee_idx')
    expect(schema).toContain('No client policies or grants are supplied')
  })

  it('keeps SLA readiness fail-closed', () => {
    expect(schema).toContain('t.assigned_to is not null')
    expect(schema).toContain('t.acknowledged_at is not null')
    expect(schema).toContain('t.first_response_at is not null')
    expect(schema).toContain('t.first_response_at <= t.response_due_at')
  })
})
