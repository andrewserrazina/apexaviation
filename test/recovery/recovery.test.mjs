// Deterministic tests for scripts/recovery. No PostgreSQL server or client tools are needed: tool execution is faked.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { EXTERNAL_DEPENDENCIES, assertOutsideRepo, childEnv, redact } from '../../scripts/recovery/core.mjs';
import { runBackup } from '../../scripts/recovery/backup.mjs';
import { runRehearsal } from '../../scripts/recovery/rehearse.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SECRET = 's3cret-Pa55/word';
const ENV = { PGHOST: 'db.prod.example', PGPORT: '5432', PGUSER: 'operator_user', PGDATABASE: 'postgres', PGPASSWORD: SECRET };
const LOCAL = { ...ENV, PGHOST: '127.0.0.1' };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'apex-rec-'));

function evidenceFile(ids = EXTERNAL_DEPENDENCIES) {
  const file = path.join(tmp(), 'evidence.json');
  fs.writeFileSync(file, JSON.stringify(Object.fromEntries(ids.map((id) => [id, `ticket for ${id}`]))));
  return file;
}

/** Fake PostgreSQL toolchain. `calls` records every invocation; dumps write their --file target. */
function fakeTools({ versions = {}, fail = {}, counts = ['public.profiles|3', 'auth.users|3'], missing = [], unreadable = '0', userTables = '0', hookRows = ['profiles|3'] } = {}) {
  const calls = [];
  const sql = [];
  const run = async (tool, args) => {
    calls.push({ tool, args });
    if (args[0] === '--version') return { code: 0, stdout: `${tool} (PostgreSQL) ${versions[tool] ?? '17.6'}\n`, stderr: '' };
    if (fail[tool]) return { code: 1, stdout: '', stderr: fail[tool] };
    const out = args.find((a) => a.startsWith('--file=') && tool !== 'psql');
    if (out) fs.writeFileSync(out.slice('--file='.length), `${tool} ${args.join(' ')}`);
    return { code: 0, stdout: tool === 'psql' && args.some((a) => a.endsWith('.hook.sql')) ? `${hookRows.join('\n')}\n` : '', stderr: '' };
  };
  const openSession = async (database) => ({
    async query(q) {
      sql.push({ database, q });
      if (q.includes('pg_export_snapshot')) return ['00000003-0000001B-1'];
      if (q.includes('server_version_num')) return ['170006'];
      if (q.includes('/* missing-schemas */')) return missing;
      if (q.includes('/* unreadable */')) return [unreadable];
      if (q.includes('/* user-tables */')) return [userTables];
      if (q.includes('/* counts */')) return counts;
      return [];
    },
    async close() {},
  });
  return { calls, sql, run, openSession };
}

const dumps = (tools) => tools.calls.filter((c) => /pg_dump/.test(c.tool) && c.args[0] !== '--version');
const backup = (tools, { env = ENV, out = tmp(), evidence = evidenceFile(), extra = [] } = {}) =>
  runBackup({ argv: ['--out', out, ...(evidence ? ['--external-evidence', evidence] : []), ...extra], env, tools, repoRoot: ROOT });

test('missing credentials are named and no tool is run', async () => {
  for (const name of Object.keys(ENV)) {
    const tools = fakeTools();
    await assert.rejects(backup(tools, { env: { ...ENV, [name]: '' } }), new RegExp(`Missing required environment variables: ${name}`));
    assert.equal(tools.calls.length, 0);
  }
});

test('the CLI reports missing credentials without printing the password', () => {
  for (const script of ['backup.mjs', 'rehearse.mjs']) {
    const env = { ...process.env, ...ENV, PGUSER: '' };
    const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/recovery', script), '--out', tmp()], { env, encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /PGUSER/);
    assert.ok(!(r.stdout + r.stderr).includes(SECRET));
  }
});

test('connection strings in PGDATABASE are rejected', async () => {
  await assert.rejects(backup(fakeTools(), { env: { ...ENV, PGDATABASE: `host=evil password=${SECRET}` } }),
    (e) => /PGDATABASE/.test(e.message) && !e.message.includes(SECRET));
});

test('a tool that is not major 17 stops the run before anything is dumped', async () => {
  for (const tool of ['pg_dump', 'pg_restore', 'pg_dumpall', 'psql']) {
    const tools = fakeTools({ versions: { [tool]: '16.4' } });
    await assert.rejects(backup(tools), new RegExp(`${tool}.*16\\.4.*17`));
    assert.equal(dumps(tools).length, 0);
  }
});

test('an output path inside this repository or any git work tree is refused', async () => {
  const otherRepo = tmp();
  fs.mkdirSync(path.join(otherRepo, '.git'));
  for (const out of [ROOT, path.join(ROOT, 'backups', 'new'), path.join(otherRepo, 'dumps')]) {
    const tools = fakeTools();
    await assert.rejects(backup(tools, { out }), /outside (the repository|any git work tree)/);
    assert.equal(tools.calls.length, 0);
  }
});

test('a git repository at the home directory does not block every path, but clones below it do', () => {
  const home = tmp();
  fs.mkdirSync(path.join(home, '.git'));
  fs.mkdirSync(path.join(home, 'clone', '.git'), { recursive: true });
  assert.ok(assertOutsideRepo(path.join(home, 'recovery'), ROOT, home));
  assert.throws(() => assertOutsideRepo(path.join(home, 'clone', 'dumps'), ROOT, home), /git work tree/);
});

test('redaction removes the password, connection identity and row detail', () => {
  const noisy = `connection to "db.prod.example" as operator_user failed: password=${SECRET} postgres://u:${encodeURIComponent(SECRET)}@h/db\n`
    + 'DETAIL:  Key (email)=(student@example.com) already exists.\nCONTEXT:  COPY users, line 1: "row data"';
  const clean = redact(noisy, ENV);
  for (const leak of [SECRET, encodeURIComponent(SECRET), 'db.prod.example', 'operator_user', 'student@example.com', 'row data']) {
    assert.ok(!clean.includes(leak), `leaked ${leak}`);
  }
});

test('a failing tool cannot leak the password into the error or the failure marker', async () => {
  const out = tmp();
  const tools = fakeTools({ fail: { pg_dump: `FATAL: bad password ${SECRET}` } });
  await assert.rejects(backup(tools, { out }), (e) => /pg_dump/.test(e.message) && !e.message.includes(SECRET));
  const [runDir] = fs.readdirSync(out);
  const marker = fs.readFileSync(path.join(out, runDir, 'FAILED.txt'), 'utf8');
  assert.ok(!marker.includes(SECRET));
  assert.ok(!fs.existsSync(path.join(out, runDir, 'manifest.json')));
});

test('the child environment drops redirecting PG variables and requires TLS for remote hosts', () => {
  const env = childEnv({ ...ENV, PGHOSTADDR: '10.0.0.9', PGSERVICE: 'other', PGOPTIONS: '-c x=1', PATH: 'p' });
  assert.equal(env.PGHOSTADDR, undefined);
  assert.equal(env.PGSERVICE, undefined);
  assert.equal(env.PGOPTIONS, undefined);
  assert.equal(env.PGSSLMODE, 'require');
  assert.equal(env.PATH, 'p');
  assert.equal(childEnv(LOCAL).PGSSLMODE, undefined);
});

test('uncovered external dependencies fail clearly before any data is exported', async () => {
  const tools = fakeTools();
  await assert.rejects(backup(tools, { evidence: null }), /Not covered.*auth_provider_config.*storage_object_files/s);
  assert.equal(dumps(tools).length, 0);
});

test('missing or unreadable auth and storage schemas fail before any data is exported', async () => {
  for (const [opts, message] of [[{ missing: ['storage'] }, /storage/], [{ unreadable: '2' }, /cannot read 2 table/]]) {
    const tools = fakeTools(opts);
    await assert.rejects(backup(tools), message);
    assert.equal(dumps(tools).length, 0);
  }
});

test('refused globals need their own coverage evidence', async () => {
  const fail = { pg_dumpall: 'pg_dumpall: error: permission denied for table pg_authid' };
  const tools = fakeTools({ fail });
  await assert.rejects(backup(tools), /Not covered.*database_roles/s);
  assert.equal(dumps(tools).filter((c) => c.tool === 'pg_dump').length, 0);
  const { manifest } = await backup(fakeTools({ fail }), { evidence: evidenceFile([...EXTERNAL_DEPENDENCIES, 'database_roles']) });
  assert.equal(manifest.globals, 'not_permitted');
});

test('a successful backup writes consistent dumps and a sanitized, verifiable manifest', async () => {
  const tools = fakeTools();
  const { runDir, manifest } = await backup(tools);
  assert.deepEqual(manifest.files.map((f) => f.name).sort(), ['data.dump', 'globals.sql', 'schema.dump']);
  for (const f of manifest.files) {
    assert.equal(f.sha256, createHash('sha256').update(fs.readFileSync(path.join(runDir, f.name))).digest('hex'));
  }
  for (const c of dumps(tools).filter((c) => c.tool === 'pg_dump')) {
    assert.ok(c.args.includes('--format=custom'));
    assert.ok(c.args.includes('--snapshot=00000003-0000001B-1'));
  }
  assert.ok(dumps(tools).find((c) => c.tool === 'pg_dumpall').args.includes('--no-role-passwords'));
  assert.ok(!JSON.stringify(tools.calls).includes(SECRET), 'password reached argv');
  const text = fs.readFileSync(path.join(runDir, 'manifest.json'), 'utf8');
  for (const leak of [SECRET, 'db.prod.example', 'operator_user', 'ticket for']) assert.ok(!text.includes(leak), `leaked ${leak}`);
  assert.deepEqual(manifest.rowCounts, { 'public.profiles': 3, 'auth.users': 3 });
});

test('a second run never overwrites an earlier backup, and no script can delete one', async () => {
  const out = tmp();
  await backup(fakeTools(), { out });
  await backup(fakeTools(), { out });
  assert.equal(fs.readdirSync(out).length, 2);
  for (const name of fs.readdirSync(path.join(ROOT, 'scripts/recovery')).filter((n) => n.endsWith('.mjs'))) {
    const source = fs.readFileSync(path.join(ROOT, 'scripts/recovery', name), 'utf8');
    assert.doesNotMatch(source, /\b(rm|rmSync|unlink|unlinkSync|rmdir|rmdirSync|truncateSync)\s*\(|DROP\s+DATABASE|['"]--clean['"]/i, name);
  }
});

const rehearse = (runDir, tools, { env = LOCAL, extra = [] } = {}) =>
  runRehearsal({ argv: ['--backup', runDir, '--confirm-disposable', ...extra], env, tools, repoRoot: ROOT });

test('rehearsal only targets an empty loopback server with explicit confirmation', async () => {
  const { runDir } = await backup(fakeTools());
  await assert.rejects(rehearse(runDir, fakeTools(), { env: ENV }), /loopback/);
  await assert.rejects(runRehearsal({ argv: ['--backup', runDir], env: LOCAL, tools: fakeTools(), repoRoot: ROOT }), /--confirm-disposable/);
  await assert.rejects(rehearse(runDir, fakeTools({ userTables: '4' })), /not empty/);
});

test('rehearsal rejects a modified artifact before restoring', async () => {
  const { runDir } = await backup(fakeTools());
  fs.appendFileSync(path.join(runDir, 'data.dump'), 'x');
  const tools = fakeTools();
  await assert.rejects(rehearse(runDir, tools), /data\.dump.*SHA-256/);
  assert.equal(tools.calls.filter((c) => c.tool === 'pg_restore' && c.args[0] !== '--version').length, 0);
});

test('rehearsal restores pre-data, data, post-data into a new database and compares counts', async () => {
  const { runDir } = await backup(fakeTools());
  const tools = fakeTools();
  const hook = path.join(tmp(), 'profiles.hook.sql');
  fs.writeFileSync(hook, "select 'profiles', count(*) from public.profiles;");
  const { report } = await rehearse(runDir, tools, { extra: ['--hook', hook] });
  const restores = tools.calls.filter((c) => c.tool === 'pg_restore' && c.args[0] !== '--version');
  assert.deepEqual(restores.map((c) => c.args.find((a) => a.startsWith('--section='))), ['--section=pre-data', '--section=data', '--section=post-data']);
  assert.ok(restores.every((c) => c.args.includes(`--dbname=${report.database}`) && c.args.includes('--exit-on-error')));
  assert.match(report.database, /^apex_rehearsal_/);
  assert.equal(report.status, 'passed');
  assert.deepEqual(report.hooks, { 'profiles.hook.sql': { profiles: 3 } });
});

test('rehearsal fails on a count mismatch', async () => {
  const { runDir } = await backup(fakeTools());
  await assert.rejects(rehearse(runDir, fakeTools({ counts: ['public.profiles|2', 'auth.users|3'] })), /public\.profiles.*expected 3.*restored 2/s);
});

test('a hook returning anything but name|integer is rejected without echoing its rows', async () => {
  const { runDir } = await backup(fakeTools());
  const hook = path.join(tmp(), 'leaky.hook.sql');
  fs.writeFileSync(hook, 'select email, id from auth.users;');
  await assert.rejects(rehearse(runDir, fakeTools({ hookRows: ['student@example.com|abc'] }), { extra: ['--hook', hook] }),
    (e) => /aggregate/.test(e.message) && !e.message.includes('student@example.com'));
});
