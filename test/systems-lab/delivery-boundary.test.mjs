// MEM-036: premium Systems Lab files are not static assets. site/ (which Cloudflare may publish as-is) holds only
// loader pages and public styling/vendor files; the premium sources live in premium/ and are served by the
// systems-lab-assets Edge Function through a service worker.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { packageSite, resolveChannel, premiumBundle } from '../../scripts/systems-lab/package-site.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = path.join(ROOT, 'site');
const PREMIUM = path.join(ROOT, 'premium/systems-lab');
const PUBLIC = /^(index\.html|pitot-static\.html|o360-engine\.html|systems-lab\.css|o360\.css|vendor\/.+)$/;
const PAGES = ['index.html', 'pitot-static.html', 'o360-engine.html'];
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-boundary-'));

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
});
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');

test('the raw static site holds no premium file, so publishing site/ as-is exposes nothing premium', () => {
  for (const f of walk(path.join(SITE, 'systems-lab'))) assert.match(f, PUBLIC, `site/systems-lab/${f} is publicly fetchable`);
  for (const page of PAGES) {
    const html = read(SITE, 'systems-lab', page);
    assert.match(html, /data-lab-loader/, `${page} must be the loader`);
    assert.doesNotMatch(html, /type="module"|lab-tab|importmap/, `${page} must carry no lab markup or code`);
  }
});

test('production artifact contains no premium source file under any name', () => {
  const out = path.join(tmp, 'prod');
  packageSite({ src: SITE, out, channel: 'production' });
  const published = new Set(walk(out).map((f) => fs.readFileSync(path.join(out, f)).toString('base64')));
  for (const f of walk(PREMIUM)) assert.ok(!published.has(fs.readFileSync(path.join(PREMIUM, f)).toString('base64')), `${f} was published`);
});

test('production packaging fails closed when a premium file is put back under site/', () => {
  const fixture = path.join(tmp, 'leak');
  fs.cpSync(SITE, path.join(fixture, 'site'), { recursive: true });
  fs.cpSync(PREMIUM, path.join(fixture, 'premium/systems-lab'), { recursive: true });
  fs.writeFileSync(path.join(fixture, 'site/systems-lab/app.js'), '// leaked');
  assert.throws(() => packageSite({ src: path.join(fixture, 'site'), out: path.join(tmp, 'leak-out'), channel: 'production' }), /app\.js.*public/);
});

test('the function bundle is exactly the released allowlist: no drafts, no public files', () => {
  const bundle = premiumBundle({ src: SITE });
  const keys = Object.keys(bundle);
  for (const k of [...PAGES, 'app.js', 'o360-app.js', 'hub.js', 'lib/shell.js', 'content/pitot-static-lesson.json',
    'packages/pitot-static/0.1.0/model/pa28-140.glb']) assert.ok(keys.includes(k), `${k} missing`);
  for (const k of ['content/pitot-static-diagnose.json', 'content/o360-four-stroke-diagnose.json',
    'packages/o360-engine/0.1.1/manifest.json', 'systems-lab.css', 'vendor/three/three.module.min.js']) {
    assert.ok(!keys.includes(k), `${k} must not be bundled`);
  }
  assert.equal(JSON.parse(Buffer.from(bundle['content/labs.json'], 'base64')).channel, 'production');
  assert.match(Buffer.from(bundle['pitot-static.html'], 'base64').toString(), /systems-lab-gate\.js/);
});

test('review build: only an opted-in non-main Cloudflare branch gets the full static tree', () => {
  const opt = { SYSTEMS_LAB_REVIEW_BUILD: '1' };
  assert.equal(resolveChannel({ arg: 'production', env: { ...opt, CF_PAGES_BRANCH: 'feature/x' } }), 'preview');
  assert.equal(resolveChannel({ arg: 'production', env: { ...opt, CF_PAGES_BRANCH: 'main' } }), 'production');
  assert.equal(resolveChannel({ arg: 'production', env: opt }), 'production');
  assert.equal(resolveChannel({ arg: 'production', env: { CF_PAGES_BRANCH: 'feature/x' } }), 'production');
  const out = path.join(tmp, 'preview');
  packageSite({ src: SITE, out, channel: 'preview' });
  for (const f of walk(PREMIUM)) assert.ok(fs.readFileSync(path.join(out, 'systems-lab', f)).equals(fs.readFileSync(path.join(PREMIUM, f))), f);
});

// ------------------------------------------------------------------------------------------------ service worker
function loadWorker(responder) {
  const handlers = {};
  const store = new Map();
  const calls = [];
  const self = {
    location: new URL('https://apexaviationtx.com/systems-lab-sw.js'),
    addEventListener: (type, fn) => { handlers[type] = fn; },
    skipWaiting: () => {},
    clients: { claim: async () => {} },
  };
  const caches = { open: async () => ({
    match: async (k) => store.get(String(k))?.clone(),
    put: async (k, v) => { store.set(String(k), v); },
    delete: async (k) => store.delete(String(k)),
  }) };
  const fetch = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    calls.push({ url, authorization: init.headers?.Authorization || null });
    return responder(url);
  };
  vm.runInNewContext(read(SITE, 'systems-lab-sw.js'), { self, caches, fetch, Response, URL, Headers });
  const message = async (data) => {
    let done;
    handlers.message({ data, ports: [{ postMessage() {} }], waitUntil: (p) => { done = p; } });
    await done;
  };
  const request = async (pathname, { mode = 'cors', method = 'GET', origin = 'https://apexaviationtx.com' } = {}) => {
    let response = null;
    handlers.fetch({ request: { url: origin + pathname, method, mode }, respondWith: (p) => { response = p; } });
    return response && await response;
  };
  return { message, request, calls };
}

const FN = 'https://wqzfhcjsfzwrimvsudxy.supabase.co/functions/v1/systems-lab-assets/';
const ok = (url) => (url.startsWith(FN) ? new Response('premium', { status: 200, headers: { 'content-type': 'text/plain' } }) : new Response('static', { status: 200 }));

test('worker fetches premium URLs from the function with the session token and the right content type', async () => {
  const w = loadWorker(ok);
  await w.message({ type: 'apex-lab-session', token: 't1' });
  for (const [url, key, type] of [
    ['/systems-lab/app.js?v=0.2.0', 'app.js', 'text/javascript'],
    ['/systems-lab/lib/shell.js', 'lib/shell.js', 'text/javascript'],
    ['/systems-lab/content/labs.json', 'content/labs.json', 'application/json'],
    ['/systems-lab/pitot-static?utm_source=a', 'pitot-static.html', 'text/html'],
    ['/systems-lab/', 'index.html', 'text/html'],
  ]) {
    const res = await w.request(url);
    assert.equal(await res.text(), 'premium', url);
    assert.ok(res.headers.get('content-type').startsWith(type), url);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual(w.calls.at(-1), { url: FN + key, authorization: 'Bearer t1' });
  }
});

test('worker leaves public files, other paths, other origins and writes alone', async () => {
  const w = loadWorker(ok);
  await w.message({ type: 'apex-lab-session', token: 't1' });
  for (const u of ['/systems-lab/vendor/three/three.module.min.js', '/systems-lab/systems-lab.css', '/portal.css']) assert.equal(await w.request(u), null, u);
  assert.equal(await w.request('/systems-lab/app.js', { origin: 'https://cdn.example' }), null);
  assert.equal(await w.request('/systems-lab/app.js', { method: 'POST' }), null);
});

test('worker has no raw fallback: signed out or refused, a premium asset is never served', async () => {
  const signedOut = loadWorker(ok);
  await signedOut.message({ type: 'apex-lab-session', token: 't1' });
  await signedOut.message({ type: 'apex-lab-session', token: null });
  assert.equal((await signedOut.request('/systems-lab/app.js')).status, 401);
  assert.equal(signedOut.calls.length, 0);
  assert.equal(await (await signedOut.request('/systems-lab/pitot-static', { mode: 'navigate' })).text(), 'static', 'navigation falls back to the public loader');

  const refused = loadWorker((u) => (u.startsWith(FN) ? new Response('no', { status: 403 }) : new Response('static')));
  await refused.message({ type: 'apex-lab-session', token: 't1' });
  assert.equal((await refused.request('/systems-lab/app.js')).status, 403);
  assert.ok(refused.calls.every((c) => c.url.startsWith(FN)));
});

test('worker, loader and site client agree on the Supabase project', () => {
  const project = read(SITE, 'portal-supabase.js').match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0];
  for (const f of ['systems-lab-sw.js', 'systems-lab-gate.js']) assert.ok(read(SITE, f).includes(`${project}/functions/v1/systems-lab-assets/`), f);
});
