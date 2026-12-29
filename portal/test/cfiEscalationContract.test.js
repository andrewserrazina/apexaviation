import { describe, expect, it } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const schema = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../supabase-portal-schema-v198-cfi-escalation.sql'), 'utf8')

describe('human CFI escalation contract', () => {
  it('is additive, default-off, and has no external delivery path', () => {
    expect(schema).toContain('create table if not exists public.cfi_escalation_tickets')
    expect(schema).toContain("jsonb_build_object('delivery','noop'")
    expect(schema).toContain("'no external adapter enabled'")
    expect(schema).toContain('revoke all on public.cfi_escalation_tickets from anon, authenticated')
  })

  it('requires idempotency and redacts stored summaries', () => {
    expect(schema).toContain('p_idempotency_key uuid')
    expect(schema).toContain('unique (ticket_id, event_type, idempotency_key)')
    expect(schema).toContain('public.redact_cfi_escalation_text(p_summary)')
  })

  it('keeps SLA readiness fail-closed', () => {
    expect(schema).toContain('t.assigned_to is not null')
    expect(schema).toContain('t.acknowledged_at is not null')
    expect(schema).toContain('t.first_response_at is not null')
    expect(schema).toContain('t.first_response_at <= t.response_due_at')
  })
})
