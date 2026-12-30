import { describe, it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import fs from 'node:fs'
import path from 'node:path'
import { dueStage, buildEmail } from '../supabase/functions/_shared/cfiQuestionAlerts.ts'

const now = new Date('2026-12-30T12:00:00Z')
const q = (hoursOld, extra = {}) => ({
  id: '1', message: 'why <img src=x onerror=alert(1)>?',
  created_at: new Date(now - hoursOld * 3600000).toISOString(),
  owner_notified_at: null, owner_reminded_at: null, owner_overdue_at: null, ...extra,
})

describe('instructor alert timing', () => {
  it('sends new, then a reminder at 18h, then overdue at 24h, once each', () => {
    expect(dueStage(q(0), now)).toBe('new')
    expect(dueStage(q(1, { owner_notified_at: 'x' }), now)).toBeNull()
    expect(dueStage(q(19, { owner_notified_at: 'x' }), now)).toBe('reminder')
    expect(dueStage(q(20, { owner_notified_at: 'x', owner_reminded_at: 'x' }), now)).toBeNull()
    expect(dueStage(q(25, { owner_notified_at: 'x', owner_reminded_at: 'x' }), now)).toBe('overdue')
    expect(dueStage(q(30, { owner_overdue_at: 'x' }), now)).toBeNull()
  })
  it('escapes student text in the email', () => {
    expect(buildEmail('new', [q(0)]).html).not.toContain('<img')
  })
})

describe('v203 database lock', () => {
  it('stops a student inserting an answered row or suppressing alerts', { timeout: 60000 }, async () => {
    const db = new PGlite()
    await db.exec(`
      create role authenticated;
      create schema auth;
      create function auth.uid() returns uuid language sql as
        $f$ select nullif(current_setting('test.uid', true), '')::uuid $f$;
      create table public.profiles (id uuid primary key, role text);
      create table public.portal_question_discussions (
        id serial primary key, profile_id uuid, question_id text, message text,
        status text default 'open', answer text, answered_at timestamptz,
        created_at timestamptz default now());
      insert into public.profiles values ('00000000-0000-0000-0000-000000000001','student');
      insert into public.portal_question_discussions (message) values ('old');
    `)
    await db.exec(fs.readFileSync(path.resolve(__dirname, '../supabase-portal-schema-v203-cfi-question-alerts.sql'), 'utf8'))
    await db.exec(`select set_config('test.uid','00000000-0000-0000-0000-000000000001',false);
      insert into public.portal_question_discussions (message, status, answer, owner_overdue_at)
      values ('new', 'answered', 'fake', now());`)
    const { rows } = await db.query('select * from public.portal_question_discussions order by id')
    expect(rows[0].owner_notified_at).not.toBeNull()
    expect(rows[1]).toMatchObject({ status: 'open', answer: null, owner_overdue_at: null })
  })
})
