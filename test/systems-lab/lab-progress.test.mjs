// Systems Lab progress (P3): rows, best-effort writes, and no path to ACS evidence. Run: node --test test/systems-lab/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { attemptRow, viewRow, recordLabAttempt, recordLabView, LAB_IDS } from '../../premium/systems-lab/lib/progress.js';

const migration = readFileSync(new URL('../../portal/supabase-portal-schema-v168-systems-lab-attempts.sql', import.meta.url), 'utf8');
const progressSrc = readFileSync(new URL('../../premium/systems-lab/lib/progress.js', import.meta.url), 'utf8');

test('lab ids match the table check constraint', () => {
  assert.deepEqual([...LAB_IDS], ['pitot-static', 'o360-four-stroke']);
  assert.match(migration, /check \(lab_id in \('pitot-static', 'o360-four-stroke'\)\)/);
});

test('attemptRow keeps only per-question correctness, never answers or other fields', () => {
  const row = attemptRow('u1', 'o360-four-stroke', '0.1.1', {
    score: 5, total: 7, passed: false, results: [{ id: 'q1', correct: true, answered: true, extra: 'x' }],
  });
  assert.deepEqual(row, {
    profile_id: 'u1', lab_id: 'o360-four-stroke', lab_version: '0.1.1', attempt_type: 'knowledge_check',
    results: [{ id: 'q1', correct: true, answered: true }], score: 5, total: 7, passed: false,
  });
});

test('attemptRow rejects what the table would reject', () => {
  assert.throws(() => attemptRow(null, 'pitot-static', '1', { score: 1, total: 2, passed: false }));
  assert.throws(() => attemptRow('u', 'carburetor', '1', { score: 1, total: 2, passed: false }));
  assert.throws(() => attemptRow('u', 'pitot-static', '1', { score: 3, total: 2, passed: true }));
  assert.throws(() => attemptRow('u', 'pitot-static', '1', { score: 0, total: 0, passed: false }));
});

test('viewRow marks the lab as viewed under a lab- id outside the ACS lesson list', () => {
  const r = viewRow('u1', 'pitot-static', new Date('2026-12-01T12:00:00Z'));
  assert.deepEqual(r, { profile_id: 'u1', lesson_id: 'lab-pitot-static', last_viewed_at: '2026-12-01T12:00:00.000Z', updated_at: '2026-12-01T12:00:00.000Z' });
});

test('writes are no-ops without a signed-in Supabase client (local testing, signed out)', async () => {
  globalThis.window = {};
  assert.deepEqual(await recordLabAttempt('pitot-static', '0.1.0', { score: 1, total: 1, passed: true }), { saved: false });
  globalThis.window = { apexSupabase: { auth: { getSession: async () => ({ data: { session: null } }) }, from: () => { throw new Error('must not write'); } } };
  assert.deepEqual(await recordLabView('pitot-static'), { saved: false });
});

test('writes go to the right tables and never throw when the table is missing (before v168)', async () => {
  const calls = [];
  const fake = (error) => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'u9' } } } }) },
    from: (table) => ({
      insert: async (row) => { calls.push({ table, op: 'insert', row }); return { error }; },
      upsert: async (row, opts) => { calls.push({ table, op: 'upsert', row, opts }); return { error }; },
    }),
  });
  const warn = console.warn; console.warn = () => {};
  try {
    globalThis.window = { apexSupabase: fake(null) };
    assert.deepEqual(await recordLabAttempt('o360-four-stroke', '0.1.1', { score: 7, total: 7, passed: true, results: [] }), { saved: true });
    assert.deepEqual(await recordLabView('o360-four-stroke'), { saved: true });
    globalThis.window = { apexSupabase: fake({ message: 'relation "systems_lab_attempts" does not exist' }) };
    assert.deepEqual(await recordLabAttempt('o360-four-stroke', '0.1.1', { score: 7, total: 7, passed: true }), { saved: false });
  } finally { console.warn = warn; }
  assert.equal(calls[0].table, 'systems_lab_attempts');
  assert.equal(calls[0].row.profile_id, 'u9');
  assert.equal(calls[1].table, 'portal_lesson_progress');
  assert.equal(calls[1].opts.onConflict, 'profile_id,lesson_id');
});

test('lab progress has no path to ACS evidence or readiness', () => {
  const tables = [...progressSrc.matchAll(/\.from\(['"`]([a-z_]+)['"`]\)/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(tables)].sort(), ['portal_lesson_progress', 'systems_lab_attempts']);
  assert.doesNotMatch(progressSrc, /\.rpc\(/, 'no RPC calls (evidence is written by service-role functions)');
  assert.doesNotMatch(migration, /\btrigger\b/i, 'no trigger may copy lab attempts anywhere');
  assert.doesNotMatch(migration, /insert into public\.task_evidence|record_task_evidence/i);
  assert.doesNotMatch(migration, /for (update|delete|all)\b/i, 'attempts are append-only for members');
});
