// Local-only test of v168 + v169 in PGlite (WASM Postgres 17). Never touches a Supabase project.
//   npm i --prefix <scratch dir> @electric-sql/pglite@0.3   (not a repo dependency)
//   node test/systems-lab/db/v169.pglite.mjs <repo root> <results.json>   (run with NODE_PATH or from <scratch dir>)
// Simulates Supabase's auth.uid() and the
// `authenticated` role; mirrors the production RLS policies read from pg_policies on 2026-12-05.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const [repo] = process.argv.slice(2);
const P = await import(pathToFileURL(`${repo}/site/systems-lab/lib/progress.js`).href);
const db = new PGlite();
const results = []; const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail }); if (!pass) console.log('FAIL', name, detail ?? ''); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', ADMIN = '33333333-3333-4333-8333-333333333333';
await db.exec(`
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin;
  grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
  create table public.profiles (id uuid primary key, role text not null default 'student');
  insert into public.profiles values ('${A}','student'),('${B}','student'),('${ADMIN}','admin');
  create table public.portal_lesson_progress (
    profile_id uuid not null references public.profiles(id) on delete cascade, lesson_id text not null,
    completed boolean not null default false, last_viewed_at timestamptz, updated_at timestamptz not null default now(),
    primary key (profile_id, lesson_id));
  alter table public.portal_lesson_progress enable row level security;
  create policy "Users manage their own lesson progress" on public.portal_lesson_progress for all using (auth.uid() = profile_id) with check (auth.uid() = profile_id);
  create policy "Admins can view all lesson progress" on public.portal_lesson_progress for select using (exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'admin'));
  grant select on public.profiles to authenticated;
  -- a pre-existing ordinary lesson row and a v168 knowledge-check row must survive v169 unchanged
  insert into public.portal_lesson_progress (profile_id, lesson_id, completed) values ('${A}', 'weather-1', true);
`);
const read = (f) => fs.readFileSync(`${repo}/portal/${f}`, 'utf8');
await db.exec(read('supabase-portal-schema-v168-systems-lab-attempts.sql'));
await db.exec(`insert into public.systems_lab_attempts (profile_id, lab_id, lab_version, score, total, passed) values ('${A}','pitot-static','0.1.0',5,6,true)`);
const v169 = read('supabase-portal-schema-v169-systems-lab-progress.sql');
await db.exec(v169);
let again = true; try { await db.exec(v169); } catch (e) { again = e.message; }
ok('v169 applies cleanly and is re-runnable', again === true, again);
await db.exec(`grant select, insert, update, delete on public.portal_lesson_progress, public.systems_lab_attempts to authenticated;`);
const old = await db.query(`select (select count(*) from portal_lesson_progress where lesson_id='weather-1' and step_index is null and completed) l, (select count(*) from systems_lab_attempts where attempt_type='knowledge_check' and item_id is null) a`);
ok('existing lesson and attempt rows unchanged', Number(old.rows[0].l) === 1 && Number(old.rows[0].a) === 1);

async function as(uid, fn) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${uid}', false);`);
  try { return await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}
const insert = async (table, row, extra = '') => {
  const cols = Object.keys(row); const vals = cols.map((c) => (typeof row[c] === 'object' && row[c] !== null ? JSON.stringify(row[c]) : row[c]));
  return db.query(`insert into public.${table} (${cols.join(',')}) values (${cols.map((_, i) => `$${i + 1}`).join(',')}) ${extra}`, vals);
};
const err = async (p) => { try { await p; return null; } catch (e) { return e; } };

// --- rows exactly as the lab builds them
const kc = P.attemptRow(A, 'pitot-static', '0.2.0', { score: 4, total: 6, passed: false, results: [{ id: 'q1', correct: true, answered: true }] });
ok('member inserts a v168-shape knowledge check', !(await as(A, () => err(insert('systems_lab_attempts', kc)))));
const cid = crypto.randomUUID();
const dx = P.scenarioAttemptRow(A, 'pitot-static', '0.2.0-draft', 'ps-dx-02', { score: 1, total: 2, passed: false, results: [{ id: 's1', correct: false, answered: true, verdict: 'plausible' }, { id: 's2', correct: true, answered: true, verdict: 'best' }] }, cid);
ok('member inserts a diagnostic scenario attempt', !(await as(A, () => err(insert('systems_lab_attempts', dx)))));
const dup = await as(A, () => err(insert('systems_lab_attempts', dx)));
ok('retried insert with the same client_attempt_id is rejected as 23505 (lab treats as saved)', dup?.code === '23505' && P.isDuplicate(dup), dup?.code);
const n = await db.query(`select count(*) c from systems_lab_attempts where client_attempt_id = $1`, [cid]);
ok('exactly one row for that attempt', Number(n.rows[0].c) === 1);
ok('same client_attempt_id from another member is independent', !(await as(B, () => err(insert('systems_lab_attempts', { ...dx, profile_id: B })))));
ok('member cannot insert an attempt for someone else', (await as(A, () => err(insert('systems_lab_attempts', { ...dx, profile_id: B, client_attempt_id: crypto.randomUUID() }))))?.message?.match(/row-level security/));
ok('diagnostic row without item_id rejected', (await as(A, () => err(insert('systems_lab_attempts', { ...dx, item_id: null, client_attempt_id: crypto.randomUUID() }))))?.code === '23514');
ok('knowledge check with item_id rejected', (await as(A, () => err(insert('systems_lab_attempts', { ...kc, item_id: 'ps-dx-01' }))))?.code === '23514');
ok('unknown attempt_type still rejected', (await as(A, () => err(insert('systems_lab_attempts', { ...kc, attempt_type: 'acs_evidence' }))))?.code === '23514');
ok('member cannot update or delete attempts (append-only)', (await as(A, async () => {
  const u = await db.query(`update systems_lab_attempts set score = 2 where profile_id = $1`, [A]);
  const d = await db.query(`delete from systems_lab_attempts where profile_id = $1`, [A]);
  return u.affectedRows === 0 && d.affectedRows === 0;
})));
const seenB = await as(B, () => db.query(`select profile_id from systems_lab_attempts`));
ok('member reads only their own attempts', seenB.rows.every((r) => r.profile_id === B) && seenB.rows.length === 1, seenB.rows.length);
const seenAdmin = await as(ADMIN, () => db.query(`select count(*) c from systems_lab_attempts`));
ok('admin can read all attempts', Number(seenAdmin.rows[0].c) === 4, seenAdmin.rows[0].c);

// --- lesson position: upsert as the lab does (on conflict profile_id,lesson_id)
const upsert = (row) => insert('portal_lesson_progress', row, `on conflict (profile_id, lesson_id) do update set completed = excluded.completed, step_index = excluded.step_index, content_version = excluded.content_version, last_viewed_at = excluded.last_viewed_at, updated_at = excluded.updated_at`);
let st = P.nextLessonState(null, { stepIndex: 3, stepCount: 8, contentVersion: '0.2.0' });
ok('member saves lesson position', !(await as(A, () => err(upsert(P.lessonRow(A, 'pitot-static', 'guided', st))))));
st = P.nextLessonState(st, { stepIndex: 7, stepCount: 8, contentVersion: '0.2.0' });
await as(A, () => upsert(P.lessonRow(A, 'pitot-static', 'guided', st)));
st = P.nextLessonState(st, { stepIndex: 2, stepCount: 8, contentVersion: '0.2.0' });
await as(A, () => upsert(P.lessonRow(A, 'pitot-static', 'guided', st)));
const row = (await as(A, () => db.query(`select * from portal_lesson_progress where lesson_id = 'lab-pitot-static/guided'`))).rows;
ok('one row per member and lesson; completion sticky after going back', row.length === 1 && row[0].completed === true && row[0].step_index === 2, row[0]);
const rp = P.resumePoint({ ...row[0], updated_at: row[0].updated_at.toISOString?.() ?? row[0].updated_at }, { stepCount: 8, contentVersion: '0.2.0' });
ok('resume point read back from the stored row', rp && rp.stepIndex === 2, rp);
ok('member cannot write another member\'s lesson position', (await as(A, () => err(upsert(P.lessonRow(B, 'pitot-static', 'guided', st)))))?.message?.match(/row-level security/));
ok('negative step_index rejected', (await as(A, () => err(upsert({ ...P.lessonRow(A, 'o360-four-stroke', 'guided', st), step_index: -1 }))))?.code === '23514');
ok('over-long content_version rejected', (await as(A, () => err(db.query(`update portal_lesson_progress set content_version = repeat('x', 33) where lesson_id = 'lab-pitot-static/guided'`))))?.code === '23514');
ok('view marker upsert still works (no step columns)', !(await as(A, () => err(insert('portal_lesson_progress', P.viewRow(A, 'pitot-static'), `on conflict (profile_id, lesson_id) do update set last_viewed_at = excluded.last_viewed_at`)))));

// --- nothing beyond the declared changes
const objs = await db.query(`select count(*) c from pg_trigger t join pg_class c on c.oid = t.tgrelid where c.relname in ('systems_lab_attempts','portal_lesson_progress') and not t.tgisinternal`);
ok('no triggers on lab tables', Number(objs.rows[0].c) === 0);
const fns = await db.query(`select count(*) c from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
ok('no functions created in public', Number(fns.rows[0].c) === 0);

const failed = results.filter((r) => !r.pass);
fs.writeFileSync(process.argv[3] || 'v169-results.json', JSON.stringify({ engine: 'PGlite 0.3 (PostgreSQL 17, WASM), local only', results }, null, 2));
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length }));
process.exit(failed.length ? 1 : 0);
