// Restores a backup into a new database on a disposable local PostgreSQL 17 server and reads back aggregates.
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { parseArgs } from 'node:util';
import {
  REPO_ROOT, assertOutsideRepo, checkToolVersions, childEnv, countSql, hashFile, isLoopback, parseCounts, redact,
  requireEnv, runCli, runTool, sha256, timestamp, writeNew,
} from './core.mjs';
import { createTools } from './tools.mjs';

const OPTIONS = {
  backup: { type: 'string' },
  'confirm-disposable': { type: 'boolean' },
  'apply-globals': { type: 'boolean' },
  hook: { type: 'string', multiple: true, default: [] },
  'bin-dir': { type: 'string' },
};
const ARTIFACTS = ['schema.dump', 'data.dump', 'globals.sql'];

async function verifyBackup(dir) {
  const text = fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8');
  const recorded = fs.readFileSync(path.join(dir, 'manifest.sha256'), 'utf8').split(/\s/)[0];
  if (sha256(text) !== recorded) throw new Error('manifest.json does not match its SHA-256');
  const manifest = JSON.parse(text);
  if (manifest.status !== 'complete') throw new Error('Backup is not complete');
  for (const file of manifest.files) {
    if (!ARTIFACTS.includes(file.name)) throw new Error('Manifest lists an unexpected file');
    if (await hashFile(path.join(dir, file.name)) !== file.sha256) throw new Error(`${file.name} does not match its SHA-256`);
  }
  if (!manifest.requiredSchemas.every((s) => /^[a-z_][a-z0-9_]*$/.test(s))) throw new Error('Manifest schema list is invalid');
  return { manifest, manifestSha256: recorded };
}

async function createEmptyTarget(pg, database) {
  const session = await pg.openSession(database);
  try {
    const [tables] = await session.query(`/* user-tables */
      select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind in ('r', 'p') and n.nspname not in ('pg_catalog', 'information_schema');`);
    if (Number(tables) !== 0) throw new Error('Refusing to rehearse: the target server database is not empty');
    const name = `apex_rehearsal_${randomBytes(4).toString('hex')}`;
    await session.query(`create database ${name} template template0;`);
    return name;
  } finally {
    await session.close();
  }
}

async function applyGlobals(pg, dir, database) {
  const { stderr } = await runTool(pg, 'psql', ['-X', '-q', '-w', `--dbname=${database}`, `--file=${path.join(dir, 'globals.sql')}`]);
  const errors = stderr.split(/\r?\n/).filter((line) => line.includes('ERROR:') && !line.includes('already exists'));
  if (errors.length) throw new Error(`Restoring globals failed: ${errors.join('\n')}`);
}

/** pre-data, data, post-data: constraints and triggers are created only after the rows are loaded. */
async function restore(pg, dir, database) {
  for (const [section, file] of [['pre-data', 'schema.dump'], ['data', 'data.dump'], ['post-data', 'schema.dump']]) {
    await runTool(pg, 'pg_restore', [
      '--no-password', '--exit-on-error', `--section=${section}`, `--dbname=${database}`, path.join(dir, file),
    ]);
  }
}

/** A hook is operator SQL whose every output row is "name|integer"; nothing else is accepted or printed. */
async function runHook(pg, database, hook) {
  const { stdout } = await runTool(pg, 'psql', [
    '-X', '-qAt', '-w', '--set=ON_ERROR_STOP=1', `--dbname=${database}`,
    '--command=set default_transaction_read_only = on', `--file=${path.resolve(hook)}`,
  ]);
  const rows = stdout.split(/\r?\n/).filter(Boolean).map((line) => line.match(/^([\w .:-]{1,100})\|(\d+)$/));
  if (rows.some((row) => !row)) {
    throw new Error(`Hook ${path.basename(hook)} must return only aggregate "name|integer" rows; output discarded`);
  }
  return Object.fromEntries(rows.map(([, name, count]) => [name, Number(count)]));
}

async function readCounts(pg, database, schemas) {
  const session = await pg.openSession(database);
  try {
    await session.query('set row_security = off;');
    return parseCounts(await session.query(countSql(schemas)));
  } finally {
    await session.close();
  }
}

function compareCounts(expected, actual) {
  const tables = [...new Set([...Object.keys(expected), ...Object.keys(actual)])].sort();
  return tables.filter((t) => expected[t] !== actual[t])
    .map((t) => `${t}: expected ${expected[t] ?? 'absent'}, restored ${actual[t] ?? 'absent'}`);
}

export async function runRehearsal({ argv = process.argv.slice(2), env = process.env, tools, repoRoot = REPO_ROOT } = {}) {
  requireEnv(env);
  let database;
  try {
    const { values } = parseArgs({ args: argv, options: OPTIONS });
    if (!values.backup) throw new Error('--backup <backup run directory> is required');
    if (!isLoopback(env.PGHOST)) throw new Error('Rehearsal requires a loopback PGHOST (127.0.0.1, ::1 or localhost)');
    if (!values['confirm-disposable']) throw new Error('Pass --confirm-disposable to confirm the server can be destroyed');
    const dir = assertOutsideRepo(values.backup, repoRoot);
    const pg = tools ?? createTools(childEnv(env), values['bin-dir']);
    await checkToolVersions(pg);
    const { manifest, manifestSha256 } = await verifyBackup(dir);
    if (values['apply-globals'] && manifest.globals !== 'dumped') throw new Error('This backup has no globals.sql');

    database = await createEmptyTarget(pg, env.PGDATABASE);
    if (values['apply-globals']) await applyGlobals(pg, dir, database);
    await restore(pg, dir, database);
    const rowCounts = await readCounts(pg, database, manifest.requiredSchemas);
    const mismatches = compareCounts(manifest.rowCounts, rowCounts);
    const hooks = {};
    for (const hook of values.hook) hooks[path.basename(hook)] = await runHook(pg, database, hook);

    const report = {
      status: mismatches.length ? 'failed' : 'passed',
      createdAt: new Date().toISOString(),
      manifestSha256,
      database,
      rowCounts,
      mismatches,
      hooks,
    };
    const reportFile = path.join(dir, `rehearsal-report-${timestamp()}-${database.slice(-8)}.json`);
    writeNew(reportFile, `${JSON.stringify(report, null, 2)}\n`);
    if (mismatches.length) throw new Error(`Row count mismatch:\n${mismatches.join('\n')}`);
    return { report, reportFile };
  } catch (error) {
    const left = database ? ` (rehearsal database ${database} was left in place)` : '';
    throw new Error(`${redact(error.message, env)}${left}`);
  }
}

runCli(import.meta.url, async () => {
  const { report, reportFile } = await runRehearsal();
  console.log(`Rehearsal ${report.status}: ${Object.keys(report.rowCounts).length} tables matched. Report: ${reportFile}`);
});
