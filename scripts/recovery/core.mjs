// Shared guards for the recovery utility: credentials, redaction, path safety, tool versions and hashing.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REQUIRED_ENV = ['PGHOST', 'PGPORT', 'PGUSER', 'PGDATABASE', 'PGPASSWORD'];
export const TOOL_NAMES = ['pg_dump', 'pg_restore', 'pg_dumpall', 'psql'];
export const PG_MAJOR = 17;
export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Things a logical dump never contains. Each needs operator-supplied evidence that it is covered elsewhere. */
export const EXTERNAL_DEPENDENCIES = [
  'auth_provider_config', // providers, SMTP, redirect URLs, JWT signing keys
  'storage_object_files', // file bytes; the dump holds storage metadata only
  'project_config', // platform, API, network and extension settings
  'edge_functions_and_secrets',
  'vault_secrets_and_key',
  'scheduled_jobs', // pg_cron and pg_net
];

const PASSTHROUGH_ENV = ['PGSSLMODE', 'PGSSLROOTCERT', 'PGSSLCERT', 'PGSSLKEY', 'PGCONNECT_TIMEOUT'];

export const isLoopback = (host) => ['127.0.0.1', '::1', 'localhost'].includes(host);

export function requireEnv(env) {
  const missing = REQUIRED_ENV.filter((name) => !env[name]);
  if (missing.length) throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  if (!/^\d+$/.test(env.PGPORT) || Number(env.PGPORT) < 1 || Number(env.PGPORT) > 65535) {
    throw new Error('PGPORT must be a port number');
  }
  if (/[=\s]|:\/\//.test(env.PGDATABASE)) throw new Error('PGDATABASE must be a plain database name, not a connection string');
  if (/[,\s]/.test(env.PGHOST)) throw new Error('PGHOST must be a single host');
}

/** Environment for child tools: no inherited PG* variable may redirect or reconfigure the connection. */
export function childEnv(env) {
  const child = Object.fromEntries(Object.entries(env).filter(([key]) => !/^pg/i.test(key)));
  for (const name of [...REQUIRED_ENV, ...PASSTHROUGH_ENV]) if (env[name]) child[name] = env[name];
  if (!child.PGSSLMODE && !isLoopback(env.PGHOST)) child.PGSSLMODE = 'require';
  child.PGCLIENTENCODING = 'UTF8';
  return child;
}

export function redact(text, env = {}) {
  let clean = String(text)
    // Server DETAIL/CONTEXT blocks can quote row values; drop them up to the next tool or severity line.
    .replace(/^(DETAIL|CONTEXT):.*(\r?\n(?!(pg_|psql|ERROR|FATAL|WARNING)).*)*/gm, '$1: [redacted]')
    .replace(/(invalid input [^:\n]*: )"[^\n]*"/g, '$1"[redacted]"')
    .replace(/:\/\/[^/\s@]+@/g, '://[redacted]@')
    .replace(/password\s*=\s*\S+/gi, 'password=[redacted]');
  const secrets = [env.PGPASSWORD, env.PGPASSWORD && encodeURIComponent(env.PGPASSWORD)];
  for (const value of [env.PGHOST, env.PGUSER]) if (value?.length >= 3) secrets.push(value);
  for (const value of secrets.filter(Boolean)) clean = clean.split(value).join('[redacted]');
  return clean;
}

/**
 * Resolves symlinks and junctions through the nearest existing ancestor, then rejects this repository and any git work
 * tree. The walk stops at the home directory: a dotfiles-style repository there would otherwise reject every path.
 */
export function assertOutsideRepo(target, repoRoot = REPO_ROOT, home = os.homedir()) {
  let existing = path.resolve(target);
  const rest = [];
  while (!fs.existsSync(existing)) {
    rest.unshift(path.basename(existing));
    existing = path.dirname(existing);
  }
  const resolved = path.join(fs.realpathSync.native(existing), ...rest);
  const relative = path.relative(fs.realpathSync.native(repoRoot), resolved);
  if (relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative)) {
    throw new Error('Backup path must be outside the repository');
  }
  const stop = fs.realpathSync.native(home);
  for (let dir = resolved; path.relative(stop, dir) !== ''; dir = path.dirname(dir)) {
    if (fs.existsSync(path.join(dir, '.git'))) throw new Error('Backup path must be outside any git work tree');
    if (dir === path.dirname(dir)) break;
  }
  return resolved;
}

export async function checkToolVersions(tools) {
  const versions = {};
  for (const name of TOOL_NAMES) {
    const { code, stdout } = await tools.run(name, ['--version']);
    const version = code === 0 && stdout.match(/\(PostgreSQL\)\s+(\d+(?:\.\d+)?)/)?.[1];
    if (!version) throw new Error(`${name} is not available; PostgreSQL ${PG_MAJOR} client tools are required`);
    if (Number.parseInt(version, 10) !== PG_MAJOR) {
      throw new Error(`${name} is version ${version}; major version ${PG_MAJOR} is required`);
    }
    versions[name] = version;
  }
  return versions;
}

export async function runTool(tools, name, args) {
  const result = await tools.run(name, args);
  if (result.code !== 0) throw new Error(`${name} failed (exit ${result.code}): ${result.stderr.trim()}`);
  return result;
}

export const sha256 = (data) => createHash('sha256').update(data).digest('hex');

export async function hashFile(file) {
  const hash = createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}

/** Writes a new file and refuses to replace an existing one. */
export const writeNew = (file, text) => fs.writeFileSync(file, text, { flag: 'wx', mode: 0o600 });

export const timestamp = () => new Date().toISOString().replace(/[:.]/g, '-');

/** Exact per-table row counts, one "schema.table|n" line each. Schema names must already be validated. */
export const countSql = (schemas) => `/* counts */
select n.nspname || '.' || c.relname,
       (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from only %I.%I', n.nspname, c.relname), false, true, '')))[1]::text
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind = 'r' and n.nspname in (${schemas.map((s) => `'${s}'`).join(', ')})
order by 1;`;

export const parseCounts = (rows) => Object.fromEntries(rows.map((row) => {
  const at = row.lastIndexOf('|');
  return [row.slice(0, at), Number(row.slice(at + 1))];
}));

/** Runs main() when the module is the entry script, printing only redacted errors. */
export function runCli(moduleUrl, main) {
  if (!process.argv[1] || moduleUrl !== pathToFileURL(fs.realpathSync(process.argv[1])).href) return;
  main().catch((error) => {
    console.error(redact(error.message, process.env));
    process.exitCode = 1;
  });
}
