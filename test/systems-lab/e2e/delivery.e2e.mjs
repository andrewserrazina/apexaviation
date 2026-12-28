// MEM-036 delivery boundary in a real browser: raw site/ served as Cloudflare would, the real function handler and
// bundle served from a second local origin, Supabase stubbed. Nothing deployed, no Supabase project contacted.
// Needs a Node version that imports .ts directly (22.18+).
//
//   node test/systems-lab/e2e/delivery.e2e.mjs <playwright-core dir> <chrome.exe>
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { premiumBundle } from '../../../scripts/systems-lab/package-site.mjs';
import { handleAssetRequest } from '../../../portal/supabase/functions/systems-lab-assets/handler.ts';
import { stubClient } from './session-stub.mjs';

const [pwDir, chromeExe] = process.argv.slice(2);
const SITE = fileURLToPath(new URL('../../../site/', import.meta.url));
const { chromium } = (await import(pathToFileURL(path.join(pwDir, 'index.js')).href)).default;
const REAL_FN = 'https://wqzfhcjsfzwrimvsudxy.supabase.co/functions/v1/systems-lab-assets/';
const assets = premiumBundle({ src: SITE });

const catalog = [{ resource_key: 'systems_lab', released_at: '2026-01-01T00:00:00Z', member_eligible: true }];
const supabase = (token) => ({
  auth: { getUser: async () => ({ data: { user: ['member', 'free'].includes(token) ? { id: token } : null }, error: null }) },
  from: (table) => {
    const data = { profiles: { role: 'student' }, capability_catalog: catalog,
      systems_lab_grants: token === 'member' ? [{ revoked_at: null }] : [] }[table] ?? [];
    const result = () => Promise.resolve({ data, error: null });
    const q = { select: () => q, eq: () => q, limit: () => q, maybeSingle: result, then: (a, b) => result().then(a, b) };
    return q;
  },
});

const listen = async (handler) => {
  const server = http.createServer(handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, origin: `http://127.0.0.1:${server.address().port}` };
};

const served = [];
const fn = await listen(async (req, res) => {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const out = await handleAssetRequest(new Request(`${fn.origin}${req.url}`, { method: req.method, headers: req.headers }),
    { supabase: supabase(token), assets, membershipEnabled: false });
  if (req.method === 'GET') served.push(`${out.status} ${req.url.split('/systems-lab-assets/')[1]}`);
  res.writeHead(out.status, Object.fromEntries(out.headers));
  res.end(Buffer.from(await out.arrayBuffer()));
});

const STUB = `${stubClient(true)}
window.apexSupabase.auth.getSession = async () => { const t = localStorage.getItem('token');
  return { data: { session: t ? { access_token: t, user: { id: '11111111-1111-4111-8111-111111111111' } } : null } }; };
window.apexSupabase.auth.onAuthStateChange = (fn) => { window.__authListeners = (window.__authListeners || []).concat(fn); };`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' };

const site = await listen((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  const send = (status, type, body) => { res.writeHead(status, { 'content-type': type }); res.end(body); };
  if (p === '/portal-supabase.js') return send(200, 'text/javascript', STUB);
  if (p === '/portal-login.html') return send(200, 'text/html', '<p id="login">login</p>');
  const file = [p, `${p}.html`, `${p}index.html`].map((c) => path.join(SITE, c)).find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!file) return send(404, 'text/plain', 'not found');
  let body = fs.readFileSync(file);
  if (/systems-lab-(sw|gate)\.js$/.test(file)) body = body.toString().replace(REAL_FN, `${fn.origin}/functions/v1/systems-lab-assets/`);
  send(200, MIME[path.extname(file)] || 'application/octet-stream', body);
});

const browser = await chromium.launch({ executablePath: chromeExe, args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const context = await browser.newContext();
await context.route(/^https:\/\//, (route) => route.abort());
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const url = (p) => site.origin + p;
const rawStatus = (p) => page.evaluate((u) => fetch(u, { cache: 'no-store' }).then((r) => r.status), url(p));
const step = (name) => console.log('ok', name);

try {
  await page.goto(url('/systems-lab/pitot-static'));
  await page.waitForSelector('#login');
  assert.match(page.url(), /dest=systems-lab-pitot-static/);
  for (const p of ['/systems-lab/app.js', '/systems-lab/content/pitot-static-lesson.json']) assert.equal(await rawStatus(p), 404, p);
  step('signed out: redirected to login, raw asset URLs are 404');

  await page.evaluate(() => localStorage.setItem('token', 'free'));
  await page.goto(url('/systems-lab/pitot-static'));
  await page.waitForSelector('.lab-gate--locked');
  assert.equal(await rawStatus('/systems-lab/app.js'), 404);
  assert.equal(await page.locator('.lab-tab').count(), 0);
  step('free account: locked, nothing premium delivered');

  await page.evaluate(() => localStorage.setItem('token', 'member'));
  await page.goto(url('/systems-lab/pitot-static'));
  await page.waitForFunction(() => window.APEX_LAB && document.querySelector('.lab-tab'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  for (const key of ['pitot-static.html', 'app.js', 'lib/shell.js', 'content/labs.json', 'lib/viewer3d.js', 'packages/pitot-static/0.1.0/model/pa28-140.glb']) {
    assert.ok(served.includes(`200 ${key}`), `${key} not delivered: ${served.join(', ')}`);
  }
  step('member: Pitot-Static boots, relative and dynamic imports and the model load through the function');

  await page.goto(url('/systems-lab/o360-engine'));
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 60000 });
  await page.goto(url('/systems-lab/'));
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
  step('member: engine lab and hub open');

  await page.evaluate(() => { localStorage.removeItem('token'); window.__authListeners.forEach((fn) => fn('SIGNED_OUT', null)); });
  await page.waitForSelector('#login', { timeout: 15000 });
  assert.equal(await rawStatus('/systems-lab/app.js'), 404);
  step('sign-out: worker drops the token, assets are no longer obtainable');

  assert.deepEqual(errors, []);
  console.log('PASS');
} catch (e) {
  console.log(served.join('\n'), errors);
  throw e;
} finally {
  await browser.close();
  fn.server.close();
  site.server.close();
}
