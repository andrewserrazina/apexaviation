// Read-only logical backup of a PostgreSQL 17 compatible database. See OPERATOR_CHECKLIST.md.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  EXTERNAL_DEPENDENCIES, PG_MAJOR, REPO_ROOT, assertOutsideRepo, checkToolVersions, childEnv, countSql, hashFile,
  parseCounts, redact, requireEnv, runCli, runTool, sha256, timestamp, writeNew,
} from './core.mjs';
import { createTools } from './tools.mjs';

const EXCLUDED_TABLE_DATA = ['vault.secrets'];

const OPTIONS = {
  out: { type: 'string' },
  'external-evidence': { type: 'string' },
  'require-schemas': { type: 'string', default: 'public,auth,storage' },
  'bin-dir': { type: 'string' },
};

function readEvidence(file) {
  if (!file) return { ids: [], hash: null };
  const text = fs.readFileSync(file, 'utf8');
  let entries;
  try {
    entries = Object.entries(JSON.parse(text));
  } catch {
    throw new Error('External evidence file is not valid JSON');
  }
  const ids = entries.filter(([, ref]) => typeof ref === 'string' && ref.trim()).map(([id]) => id);
  return { ids, hash: sha256(text) };
}

function notCovered(ids) {
  return new Error(`Not covered by a logical dump and no evidence supplied: ${ids.join(', ')}. `
    + 'Record where each is backed up in the --external-evidence file (see OPERATOR_CHECKLIST.md).');
}

async function preflight(session, schemas) {
  await session.query('SET idle_in_transaction_session_timeout = 0; SET statement_timeout = 0; SET row_security = off;');
  await session.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;');
  const list = schemas.map((s) => `'${s}'`).join(', ');
  const [serverVersion] = await session.query("select current_setting('server_version_num');");
  if (Math.floor(Number(serverVersion) / 10000) > PG_MAJOR) {
    throw new Error(`Server is newer than PostgreSQL ${PG_MAJOR}; the dump tools cannot cover it`);
  }
  const missing = await session.query(
    `/* missing-schemas */ select s from unnest(array[${list}]) s where to_regnamespace(s) is null;`);
  if (missing.length) throw new Error(`Required schemas are not covered because they do not exist: ${missing.join(', ')}`);
  const [unreadable] = await session.query(`/* unreadable */
    select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname in (${list}) and c.relkind in ('r', 'p', 'm', 'S')
      and not (has_schema_privilege(n.oid, 'USAGE') and has_table_privilege(c.oid, 'SELECT'));`);
  if (Number(unreadable) > 0) {
    throw new Error(`Not covered: this role cannot read ${unreadable} table(s) or sequence(s) in ${schemas.join(', ')}`);
  }
  return Number(serverVersion);
}

async function dumpGlobals(tools, runDir, database, evidence) {
  const result = await tools.run('pg_dumpall', [
    '--globals-only', '--no-role-passwords', '--no-password', `--database=${database}`,
    `--file=${path.join(runDir, 'globals.sql')}`,
  ]);
  if (result.code === 0) return 'dumped';
  if (!/permission denied|must be superuser/i.test(result.stderr)) {
    throw new Error(`pg_dumpall failed (exit ${result.code}): ${result.stderr.trim()}`);
  }
  if (!evidence.ids.includes('database_roles')) throw notCovered(['database_roles']);
  return 'not_permitted';
}

async function dumpDatabase(tools, runDir, database, snapshot) {
  const common = ['--format=custom', '--no-password', `--snapshot=${snapshot}`, `--dbname=${database}`];
  await runTool(tools, 'pg_dump', [...common, '--schema-only', `--file=${path.join(runDir, 'schema.dump')}`]);
  await runTool(tools, 'pg_dump', [
    ...common, '--data-only', ...EXCLUDED_TABLE_DATA.map((t) => `--exclude-table-data=${t}`),
    `--file=${path.join(runDir, 'data.dump')}`,
  ]);
}

export async function runBackup({ argv = process.argv.slice(2), env = process.env, tools, repoRoot = REPO_ROOT } = {}) {
  requireEnv(env);
  let runDir;
  let session;
  try {
    const { values } = parseArgs({ args: argv, options: OPTIONS });
    if (!values.out) throw new Error('--out <directory outside the repository> is required');
    const out = assertOutsideRepo(values.out, repoRoot);
    const schemas = values['require-schemas'].split(',');
    if (!schemas.every((s) => /^[a-z_][a-z0-9_]*$/.test(s))) throw new Error('--require-schemas has an invalid name');
    const pg = tools ?? createTools(childEnv(env), values['bin-dir']);
    const versions = await checkToolVersions(pg);
    const evidence = readEvidence(values['external-evidence']);
    const uncovered = EXTERNAL_DEPENDENCIES.filter((id) => !evidence.ids.includes(id));
    if (uncovered.length) throw notCovered(uncovered);

    session = await pg.openSession(env.PGDATABASE);
    const serverVersionNum = await preflight(session, schemas);

    fs.mkdirSync(out, { recursive: true, mode: 0o700 });
    runDir = fs.mkdtempSync(path.join(out, `apex-recovery-${timestamp()}-`));
    const globals = await dumpGlobals(pg, runDir, env.PGDATABASE, evidence);
    const [snapshot] = await session.query('select pg_export_snapshot();');
    const rowCounts = parseCounts(await session.query(countSql(schemas)));
    await dumpDatabase(pg, runDir, env.PGDATABASE, snapshot);

    const names = ['schema.dump', 'data.dump', ...(globals === 'dumped' ? ['globals.sql'] : [])];
    const files = [];
    for (const name of names) {
      const file = path.join(runDir, name);
      files.push({ name, bytes: fs.statSync(file).size, sha256: await hashFile(file) });
    }
    // Sanitized: no host, user, database name, password or evidence text.
    const manifest = {
      formatVersion: 1,
      status: 'complete',
      createdAt: new Date().toISOString(),
      targetFingerprint: sha256(`${env.PGHOST}:${env.PGPORT}/${env.PGDATABASE}`).slice(0, 16),
      serverVersionNum,
      tools: versions,
      requiredSchemas: schemas,
      coverage: { externallyAttestedNotVerified: evidence.ids.filter((id) => /^[a-z_]+$/.test(id)), evidenceSha256: evidence.hash },
      globals,
      excludedTableData: EXCLUDED_TABLE_DATA,
      files,
      rowCounts,
    };
    const text = `${JSON.stringify(manifest, null, 2)}\n`;
    writeNew(path.join(runDir, 'manifest.json'), text);
    writeNew(path.join(runDir, 'manifest.sha256'), `${sha256(text)}  manifest.json\n`);
    return { runDir, manifest };
  } catch (error) {
    const message = redact(error.message, env);
    if (runDir) writeNew(path.join(runDir, 'FAILED.txt'), `Incomplete backup; do not rely on it.\n${message}\n`);
    throw new Error(message);
  } finally {
    await session?.close();
  }
}

runCli(import.meta.url, async () => {
  const { runDir, manifest } = await runBackup();
  console.log(`Backup complete: ${runDir}`);
  console.log(`Files hashed: ${manifest.files.length}; tables counted: ${Object.keys(manifest.rowCounts).length}; globals: ${manifest.globals}`);
});
