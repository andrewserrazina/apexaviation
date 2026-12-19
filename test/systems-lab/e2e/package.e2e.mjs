// Production release package: direct-URL and in-browser checks against the PACKAGED artifact, served locally with
// Cloudflare Pages static rules (clean URLs, .html -> 308, _redirects, custom 404). Isolated: nothing deployed, no
// Supabase project contacted (client stubbed). Emulated Chrome only; not physical devices, not Safari.
//
//   node test/systems-lab/e2e/package.e2e.mjs <outDir> <playwright-core dir> <chrome.exe>
import { stubClient } from './session-stub.mjs';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { packageSite } from '../../../scripts/systems-lab/package-site.mjs';

const [outDir, pwDir, chromeExe] = process.argv.slice(2);
const SITE = fileURLToPath(new URL('../../../site/', import.meta.url));
fs.mkdirSync(outDir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-pkg-e2e-'));
const ART = { production: path.join(tmp, 'production'), preview: path.join(tmp, 'preview') };
for (const ch of Object.keys(ART)) packageSite({ src: SITE, out: ART[ch], channel: ch });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.txt': 'text/plain', '.jpg': 'image/jpeg', '.webp': 'image/webp' };

function redirectRules(root) {
  const f = path.join(root, '_redirects');
  if (!fs.existsSync(f)) return [];
  return fs.readFileSync(f, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
    .map((l) => l.split(/\s+/)).map(([from, to, status]) => ({ from, to, status: Number(status || 302) }));
}

// Cloudflare Pages: an existing asset is served (production shows /systems-lab/pitot-static 200 despite "/* /404.html 404");
// otherwise the first matching _redirects rule applies; otherwise 404.html with status 404.
// `redirectsFirst` also checks the stricter ordering, in case redirects were applied ahead of assets.
function cfServer(root, { redirectsFirst = false } = {}) {
  const rules = redirectRules(root);
  const asset = (p) => {
    const f = path.join(root, p);
    if (!path.resolve(f).startsWith(path.resolve(root))) return null;
    if (p.endsWith('/')) return fs.existsSync(path.join(f, 'index.html')) ? { file: path.join(f, 'index.html') } : null;
    if (p.endsWith('.html') && fs.existsSync(f)) return { redirect: p.replace(/(index)?\.html$/, '') };
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return { file: f };
    if (fs.existsSync(`${f}.html`)) return { file: `${f}.html` };
    if (fs.existsSync(path.join(f, 'index.html'))) return { redirect: `${p}/` };
    return null;
  };
  const rule = (p) => rules.find((r) => (r.from.endsWith('/*') ? p.startsWith(r.from.slice(0, -1)) : p === r.from));
  return http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const send = (status, file) => { res.writeHead(status, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' }); fs.createReadStream(file).pipe(res); };
    const r = rule(p);
    const a = asset(p);
    const applyRule = () => (r.status === 404 ? send(404, path.join(root, r.to)) : (res.writeHead(r.status, { location: r.to }), res.end()));
    if (redirectsFirst && r && r.status !== 404) return applyRule();
    if (a?.file) return send(200, a.file);
    if (a?.redirect) { res.writeHead(308, { location: a.redirect }); return res.end(); }
    if (r) return applyRule();
    return send(404, path.join(root, '404.html'));
  });
}
const listen = async (srv) => { await new Promise((r) => srv.listen(0, '127.0.0.1', r)); return `http://127.0.0.1:${srv.address().port}`; };

const results = { coverage: 'Packaged artifact served with emulated Cloudflare Pages rules; Chrome (Chromium) with device emulation; no physical devices, no Safari/WebKit', checks: [] };
const check = (scope, name, ok, detail) => { results.checks.push({ scope, name, pass: !!ok, detail }); if (!ok) console.log('FAIL', scope, name, JSON.stringify(detail)); };

// ---------------------------------------------------------------------------------------- 1. direct URLs (no browser)
const EXCLUDED_URLS = [
  '/systems-lab/content/pitot-static-diagnose.json',
  '/systems-lab/content/o360-four-stroke-diagnose.json',
  '/systems-lab/packages/o360-engine/0.1.1/manifest.json', '/systems-lab/packages/o360-engine/0.1.1/', '/systems-lab/packages/o360-engine/',
  '/systems-lab/content/', '/systems-lab/content/pitot-static-diagnose', '/systems-lab/content/PITOT-STATIC-DIAGNOSE.json',
  '/systems-lab//content/pitot-static-diagnose.json', '/systems-lab/content/./pitot-static-diagnose.json', '/systems-lab/content/pitot-static-diagnose.json%00',
];
const ENGINE_PAGE_URLS = ['/systems-lab/o360-engine', '/systems-lab/o360-engine.html', '/systems-lab/o360-engine/'];
const KEPT_URLS = ['/systems-lab/content/o360-four-stroke-lesson.json',
  '/systems-lab/o360-app.js', '/systems-lab/o360-app.js?v=0.2.3', '/systems-lab/o360.css?v=0.2.2', '/systems-lab/lib/o360-cycle.js', '/systems-lab/lib/engine3d.js',
  '/systems-lab/content/o360-four-stroke-callouts.json', '/systems-lab/packages/o360-engine/0.1.2/manifest.json',
  '/systems-lab/', '/systems-lab/pitot-static', '/systems-lab/content/labs.json', '/systems-lab/content/pitot-static-lesson.json',
  '/systems-lab/packages/pitot-static/0.1.0/manifest.json', '/systems-lab/packages/pitot-static/0.1.0/scenarios.json', '/systems-lab/app.js?v=0.2.0'];

async function probe(base, url) {
  const r = await fetch(base + url, { redirect: 'manual' });
  const body = Buffer.from(await r.arrayBuffer()).toString('utf8');
  return { status: r.status, location: r.headers.get('location'), body };
}
const draftMarkers = ['ps-dx-0', 'o3-dx-0', 'ENG-COMP'];

for (const redirectsFirst of [false, true]) {
  const scope = `production artifact (${redirectsFirst ? 'redirects before assets' : 'assets before redirects'})`;
  const srv = cfServer(ART.production, { redirectsFirst });
  const base = await listen(srv);
  for (const u of EXCLUDED_URLS) {
    const r = await probe(base, u);
    const leaked = draftMarkers.filter((m) => r.body.includes(m));
    check(scope, `${u} not served`, r.status === 404 && leaked.length === 0, { status: r.status, location: r.location, leaked });
  }
  for (const u of ENGINE_PAGE_URLS) {
    let r = await probe(base, u);
    const hops = [r.status];
    for (let i = 0; i < 3 && r.status >= 300 && r.status < 400; i++) { r = await probe(base, new URL(r.location, base).pathname); hops.push(r.status); }
    check(scope, `${u} serves the engine (trailing slash may 404)`, (r.status === 200 && /o360-app.js/.test(r.body)) || (u.endsWith("/") && r.status === 404), { hops });
    check(scope, `${u} response has no draft content`, !draftMarkers.some((m) => r.body.includes(m)));
  }
  for (const u of KEPT_URLS) check(scope, `${u} served`, (await probe(base, u)).status === 200);
  srv.close();
}
{
  const scope = 'preview artifact';
  const srv = cfServer(ART.preview);
  const base = await listen(srv);
  for (const u of ['/systems-lab/o360-engine', '/systems-lab/content/pitot-static-diagnose.json', '/systems-lab/content/o360-four-stroke-components.json'])
    check(scope, `${u} served on preview`, (await probe(base, u)).status === 200);
  srv.close();
}

// SL-001 promotion: the released Diagnose content, its component text and illustration stylesheet are served.
{
  const scope = 'production artifact (SL-001 released files)';
  const srv = cfServer(ART.production);
  const base = await listen(srv);
  for (const u of ['/systems-lab/content/o360-engine-diagnose.json', '/systems-lab/content/o360-four-stroke-components.json', '/systems-lab/lib/diagnose-illustration.css'])
    check(scope, `${u} served`, (await probe(base, u)).status === 200);
  srv.close();
}

// ---------------------------------------------------------------------------------------- 2. browser, production artifact
const { chromium } = await import(pathToFileURL(path.join(pwDir, 'index.mjs')).href);
const srv = cfServer(ART.production);
const base = await listen(srv);
const PROD_LIKE = base.replace('127.0.0.1', 'lab.apex.test');
const browser = await chromium.launch({ executablePath: chromeExe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP lab.apex.test 127.0.0.1'] });
// 127.0.0.1 counts as a preview host for lib/release.js, so these runs show that even preview-host gating cannot surface
// anything the artifact does not contain; lab.apex.test is a production-like host.
for (const [scope, origin, opts] of [
  ['desktop, preview-gated host', base, { viewport: { width: 1440, height: 900 } }],
  ['iPhone 15 emulation, production-like host', PROD_LIKE, { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
]) {
  const ctx = await browser.newContext(opts);
  await ctx.route('**/portal-supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stubClient(origin === PROD_LIKE) }));
  await ctx.route('**/supabase-js@2/**', (r) => r.fulfill({ contentType: 'text/javascript', body: '/* offline */' }));
  const page = await ctx.newPage();
  const errs = [], bad = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('response', (r) => { if (r.status() >= 400 && r.url().includes('/systems-lab/')) bad.push(`${r.status()} ${r.url()}`); });
  // Only released Diagnose files may be requested (SL-001): never the Pitot draft or the superseded 0.2.0 file.
  page.on('request', (r) => { if (!r.isNavigationRequest() && /(pitot-static-diagnose|o360-four-stroke-diagnose)\.json/.test(r.url())) bad.push(`requested ${r.url()}`); });

  await page.goto(`${origin}/systems-lab/`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  const links = await page.$$eval('.hub-lab__title a', (a) => a.map((x) => x.getAttribute('href')));
  check(scope, 'hub links both labs', JSON.stringify(links) === '["/systems-lab/pitot-static","/systems-lab/o360-engine"]', links);
  const dxLinks = await page.$$eval('a.hub-mode', (a) => a.map((x) => x.getAttribute('href')).filter((h) => h.includes('#diagnose')));
  check(scope, 'hub: only the released O-360 Diagnose is linked; Pitot Diagnose stays hidden', !(await page.$eval('#challenges', (e) => e.hidden)) && dxLinks.length > 0 && dxLinks.every((h) => h.startsWith('/systems-lab/o360-engine')), dxLinks);
  await page.screenshot({ path: path.join(outDir, `package_hub_${scope.split(',')[0].replace(/\W+/g, '_')}.png`), fullPage: true });

  await page.goto(`${origin}/systems-lab/pitot-static#diagnose`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  const tabs = await page.$$eval('.lab-tab[data-mode]', (t) => t.filter((x) => !x.hidden).map((x) => x.dataset.mode));
  check(scope, 'pitot page: Explore, Learn and Check only', JSON.stringify(tabs) === '["explore","learn","check"]', tabs);
  await page.click('#t-guided');
  check(scope, 'pitot Learn: guided lesson renders', (await page.$$eval('#guide *', (e) => e.length)) > 5);
  await page.click('#t-check');
  check(scope, 'pitot Check: 6-question knowledge check renders', (await page.$$eval('#quiz fieldset', (f) => f.length)) === 6);
  await page.screenshot({ path: path.join(outDir, `package_pitot_${scope.split(',')[0].replace(/\W+/g, '_')}.png`) });

  await page.goto(`${origin}/systems-lab/o360-engine#diagnose`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true');
  check(scope, 'engine shows the released Diagnose', await page.isVisible('#t-diagnose'));
  await page.click('#t-engine');
  check(scope, 'engine Explore available', await page.getAttribute('#t-engine', 'aria-selected') === 'true');
  check(scope, 'approved callouts', await page.isVisible('#phase-why') && await page.isVisible('#timeline-why'));
  await page.screenshot({ path: path.join(outDir, origin === base ? 'engine-desktop.png' : 'engine-phone.png'), fullPage: true });
  await page.click('#t-about');
  check(scope, 'representative models and qualifier', /Float-type carburetor.*MA-4-5.*LVC-5-5BPA.*approved engine installation/.test(await page.textContent('#spec-confirmed')));
  await page.click('#t-guided');
  await page.waitForSelector('.guide__title:not(:empty)');
  await page.click('.guide__nav .lab-btn--primary');
  check(scope, 'engine advances to step two', await page.getAttribute('.guide__progress', 'aria-valuenow') === '2');
  if (origin === PROD_LIKE) {
    await page.waitForFunction(() => window.__writes.some(w => w.row.lesson_id === 'lab-o360-four-stroke/guided' && w.row.step_index === 1));
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => document.body.dataset.ready === 'true');
    await page.click('#t-guided');
    await page.waitForSelector('#guide-resume:not([hidden])');
    check(scope, 'signed-in engine resumes via server', await page.getAttribute('.guide__progress', 'aria-valuenow') === '2');
  }
  await page.click('#t-check');
  check(scope, 'engine check', await page.locator('fieldset').count() === 7);
  check(scope, 'no console errors', errs.length === 0, errs.slice(0, 3));
  check(scope, 'no failed or draft requests under /systems-lab/', bad.length === 0, bad.slice(0, 5));
  await ctx.close();
}
await browser.close();
srv.close();
fs.rmSync(tmp, { recursive: true, force: true });

const failed = results.checks.filter((c) => !c.pass);
results.summary = { total: results.checks.length, passed: results.checks.length - failed.length, failed: failed.length };
fs.writeFileSync(path.join(outDir, 'package-results.json'), JSON.stringify(results, null, 2));
console.log(`package e2e: ${results.summary.passed}/${results.summary.total} passed`);
process.exit(failed.length ? 1 : 0);
