// Real PostgreSQL tool execution. Credentials travel only in the child environment, never in argv.
import path from 'node:path';
import { spawn } from 'node:child_process';

export function createTools(env, binDir) {
  const start = (name, args) => spawn(binDir ? path.join(binDir, name) : name, args, { env, shell: false, windowsHide: true });

  const run = (name, args) => new Promise((resolve) => {
    const child = start(name, args);
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
    child.on('error', (error) => resolve({ code: 127, stdout, stderr: `${name}: ${error.code}` }));
    child.on('close', (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });

  /** A long-lived psql session, so an exported snapshot stays valid while pg_dump reads it. */
  const openSession = async (database) => {
    const child = start('psql', ['-X', '-qAt', '-w', '--set=ON_ERROR_STOP=1', `--dbname=${database}`]);
    let stdout = '';
    let stderr = '';
    let failure = null;
    let wake = () => {};
    child.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; wake(); });
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
    child.stdin.on('error', () => {});
    const closed = new Promise((resolve) => {
      const end = (reason) => { failure ??= reason; wake(); resolve(); };
      child.on('error', (error) => end(`psql: ${error.code}`));
      child.on('close', (code) => end(`psql exited (${code}): ${stderr.trim()}`));
    });
    let sequence = 0;
    return {
      async query(sql) {
        const sentinel = `__apex_end_${++sequence}__`;
        child.stdin.write(`${sql}\n\\echo ${sentinel}\n`);
        for (;;) {
          const lines = stdout.split(/\r?\n/);
          const at = lines.indexOf(sentinel);
          if (at >= 0) {
            stdout = lines.slice(at + 1).join('\n');
            return lines.slice(0, at).filter(Boolean);
          }
          if (failure) throw new Error(failure);
          await new Promise((resolve) => { wake = resolve; });
        }
      },
      async close() {
        child.stdin.end();
        await closed;
      },
    };
  };

  return { run, openSession };
}
