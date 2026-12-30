// Local-only test of v172 in PGlite (WASM Postgres 17) on a database built in production migration order:
// v168 -> Project Takeoff v169, v170, v171 -> v172. Never touches a Supabase project.
// (v172 was first prepared as v169; renumbered 2026-12-06 after Project Takeoff applied v169-v171.)
//   npm i --prefix <scratch dir> @electric-sql/pglite@0.3   (not a repo dependency)
//   node test/systems-lab/db/v172.pglite.mjs <repo root> <results.json>   (run with NODE_PATH or from <scratch dir>)
// Simulates Supabase's auth.uid() and the
// `authenticated` role; mirrors the production RLS policies read from pg_policies on 2026-12-05.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
const [repo] = process.argv.slice(2);
const P = await import(pathToFileURL(`${repo}/premium/systems-lab/lib/progress.js`).href);
const db = new PGlite();
const results = []; const ok = (name, pass, detail) => { results.push({ name, pass: !!pass, detail }); if (!pass) console.log('FAIL', name, detail ?? ''); };
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222', ADMIN = '33333333-3333-4333-8333-333333333333';
await db.exec(`
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin;
  grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
  create table auth.users (id uuid primary key);
  insert into auth.users values ('${A}'),('${B}'),('${ADMIN}');
  create table public.profiles (id uuid primary key, role text not null default 'student');
  -- Stubs for objects the Project Takeoff migrations reference (exist in production; shapes read from
  -- information_schema on 2026-12-06). Only what v169-v171 need to apply.
  create function public.is_staff() returns boolean language sql stable as $$ select exists (select 1 from public.profiles where id = auth.uid() and role in ('admin','instructor')) $$;
  create function public.is_admin(uid uuid) returns boolean language sql stable as $$ select exists (select 1 from public.profiles where id = uid and role = 'admin') $$;
  create table public.analytics_events (id bigserial primary key, anon_id text, profile_id uuid, event_name text not null, properties jsonb not null default '{}', created_at timestamptz not null default now());
  create function public.resolve_analytics_identity(a text, p uuid) returns text language sql immutable as $$ select coalesce(p::text, a) $$;
  create table public.leads (id uuid primary key default gen_random_uuid(), email text, pipeline_stage text not null default 'new', location_segment text, created_at timestamptz default now());
  insert into public.leads (email) values ('lead@example.test');
  insert into public.profiles values ('${A}','student'),('${B}','student'),('${ADMIN}','admin');
  create table public.portal_lesson_progress (
    profile_id uuid not null references public.profiles(id) on delete cascade, lesson_id text not null,
    completed boolean not null default false, last_viewed_at timestamptz, updated_at timestamptz not null default now(),
    primary key (profile_id, lesson_id));
  alter table public.portal_lesson_progress enable row level security;
  create policy "Users manage their own lesson progress" on public.portal_lesson_progress for all using (auth.uid() = profile_id) with check (auth.uid() = profile_id);
  create policy "Admins can view all lesson progress" on public.portal_lesson_progress for select using (exists (select 1 from profiles where profiles.id = auth.uid() and profiles.role = 'admin'));
  grant select on public.profiles to authenticated;
  -- a pre-existing ordinary lesson row and a v168 knowledge-check row must survive v172 unchanged
  insert into public.portal_lesson_progress (profile_id, lesson_id, completed) values ('${A}', 'weather-1', true);
`);
const read = (f) => fs.readFileSync(`${repo}/portal/${f}`, 'utf8');
await db.exec(read('supabase-portal-schema-v168-systems-lab-attempts.sql'));
await db.exec(`insert into public.systems_lab_attempts (profile_id, lab_id, lab_version, score, total, passed) values ('${A}','pitot-static','0.1.0',5,6,true)`);
// Project Takeoff Stage 1, already applied in production
for (const f of ['supabase-portal-schema-v169-waitlist-submission-failure-log.sql', 'supabase-portal-schema-v170-flight-training-funnel-stats.sql', 'supabase-portal-schema-v171-geographic-qualification.sql']) await db.exec(read(f));
const fnBefore = Number((await db.query(`select count(*) c from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`)).rows[0].c);
const polBefore = (await db.query(`select tablename, policyname from pg_policies where schemaname = 'public' and tablename not in ('systems_lab_attempts','portal_lesson_progress') order by 1, 2`)).rows;
// --v186 tests the forward migration directly on the pre-v172 schema.
const r2 = process.argv.includes('--v186');
const v172 = r2 ? fs.readFileSync(repo + '/supabase/migrations/20261214191000_v186_systems_lab_guided_progress.sql', 'utf8')
  : read('supabase-portal-schema-v172-systems-lab-progress.sql');
if (r2) ok('tracked migration matches portal mirror', v172 === read('supabase-portal-schema-v186-systems-lab-guided-progress.sql'));
await db.exec(v172);
let again = true; try { await db.exec(v172); } catch (e) { again = e.message; }
ok('migration applies cleanly and is re-runnable', again === true, again);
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
ok('only expected lab trigger', Number(objs.rows[0].c) === Number(r2));
const fns = await db.query(`select count(*) c from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
ok('only expected public functions', Number(fns.rows[0].c) === fnBefore + Number(r2), `${fns.rows[0].c} vs ${fnBefore}`);

// --- more attempts, devices and versions
const dx2 = P.scenarioAttemptRow(A, 'pitot-static', '0.2.0-draft', 'ps-dx-02', { score: 2, total: 2, passed: true, results: [] }, crypto.randomUUID());
ok('a second attempt at the same scenario is a new row (multiple attempts kept)', !(await as(A, () => err(insert('systems_lab_attempts', dx2)))));
const lv = P.learningLevels({ labId: 'pitot-static', lessonId: 'guided', scenarioIds: ['ps-dx-01', 'ps-dx-02'] }, {
  lessonRows: (await as(A, () => db.query(`select * from portal_lesson_progress`))).rows,
  attempts: (await as(A, () => db.query(`select * from systems_lab_attempts`))).rows });
ok('levels from stored rows: 2 attempts at ps-dx-02 count once, interpreted after the pass', lv.application.attempted === 1 && lv.application.interpreted === 1 && lv.knowledge.attempts === 2 && lv.completion === true, lv);
// cross-device: device 2 has no local copy; it reads the server row the first device wrote
const server = (await as(A, () => db.query(`select * from portal_lesson_progress where lesson_id = 'lab-pitot-static/guided'`))).rows[0];
const d2 = P.resumePoint(P.newerOf(null, server), { stepCount: 8, contentVersion: '0.2.0' });
ok('cross-device resume: second device resumes from the server row', d2.stepIndex === 2 && d2.resumed && d2.completed, d2);
const staleLocal = { ...server, step_index: 6, updated_at: new Date(Date.parse(server.updated_at) - 60000).toISOString() };
ok('newer server row wins over an older local copy', P.newerOf(staleLocal, server) === server);
const vNext = P.resumePoint(server, { stepCount: 8, contentVersion: '0.3.0' });
ok('saved position from another content version restarts at step 0 but keeps completion', vNext.stepIndex === 0 && vNext.completed === true, vNext);

// --- Project Takeoff objects unaffected by v172
const polAfter = (await db.query(`select tablename, policyname from pg_policies where schemaname = 'public' and tablename not in ('systems_lab_attempts','portal_lesson_progress') order by 1, 2`)).rows;
ok('policies on non-lab tables identical before and after v172', JSON.stringify(polAfter) === JSON.stringify(polBefore) && polAfter.some((r) => r.tablename === 'waitlist_submission_failures'), polAfter);
const gq = await db.query(`select geographic_qualification g from public.leads`);
ok('leads.geographic_qualification (v171) intact', gq.rows[0]?.g === 'unclassified');
const stats = await as(ADMIN, () => db.query(`select public.get_flight_training_funnel_stats() s`));
ok('get_flight_training_funnel_stats (v170) still runs for an admin', stats.rows[0].s.total_leads_all_time === 1, stats.rows[0].s);
const denied = await as(A, () => err(db.query(`select public.get_flight_training_funnel_stats()`)));
ok('...and still refuses a student', /Admin access required/.test(denied?.message || ''), denied?.message);

if (r2) {
  const key = "lesson_id = 'lab-pitot-static/guided'";
  const current = async () => (await db.query(`select *, updated_at::text as revision from portal_lesson_progress where ${key}`)).rows[0];
  const revision = (await current()).revision;
  // Two clients read one snapshot. Commit native first and then stale web.
  const cas = (step) => as(A, () => db.query(`update portal_lesson_progress set step_index=$1,
    completed=false, updated_at='2099-01-01' where ${key} and updated_at=$2`, [step, revision]));
  ok('first concurrent position update accepted', (await cas(5)).affectedRows === 1);
  ok('stale second update rejected', (await cas(1)).affectedRows === 0 && (await current()).step_index === 5);
  ok('server stamps revision despite fast clock', Date.parse((await current()).revision) < Date.now() + 60000);
  await as(A, () => upsert(P.lessonRow(A, 'pitot-static', 'guided',
    { ...st, step_index: 1, completed: false }, new Date('1999-01-01'))));
  ok('legacy stale browser upsert cannot revoke completion', (await current()).completed);
  ok('slow client cannot backdate revision', Date.parse((await current()).revision) > Date.now() - 60000);
  await as(A, () => db.exec(`update portal_lesson_progress set content_version='0.10.0', step_index=0, completed=false where ${key}`));
  const reset = await current();
  ok('new content can restart while retaining completion', reset.content_version === '0.10.0' && reset.step_index === 0 && reset.completed);
  await as(A, () => upsert(P.lessonRow(A, 'pitot-static', 'guided', { ...st, completed: false })));
  const after = await current();
  ok('older content cannot restore obsolete steps', after.content_version === '0.10.0' && after.step_index === 0 && after.completed);
  await db.exec("update portal_lesson_progress set completed=false, updated_at='2001-01-01' where lesson_id='weather-1'");
  ok('ordinary portal lesson can still clear completion and choose timestamp',
    (await db.query("select * from portal_lesson_progress where lesson_id='weather-1' and not completed and updated_at='2001-01-01'")).rows.length === 1);
  await db.exec("update portal_lesson_progress set updated_at='2001-01-01' where lesson_id='lab-pitot-static'");
  ok('exposure markers unaffected', (await db.query("select * from portal_lesson_progress where lesson_id='lab-pitot-static' and updated_at='2001-01-01'")).rows.length === 1);
}

const failed = results.filter((r) => !r.pass);
fs.writeFileSync(process.argv[3] || 'v172-results.json', JSON.stringify({ engine: 'PGlite 0.3 (PostgreSQL 17, WASM), local only', results }, null, 2));
console.log(JSON.stringify({ total: results.length, passed: results.length - failed.length, failed: failed.length }));
process.exit(failed.length ? 1 : 0);
