// Systems Lab 002 (O-360 four-stroke) end-to-end check in real Chrome (desktop + phone emulation).
// Not part of `node --test`: it needs playwright-core and a Chrome binary, which this repo does not install.
//
//   node test/systems-lab/e2e/o360.e2e.mjs <outDir> <playwright-core dir> <chrome.exe>
//
// Serves site/ on 127.0.0.1 with pretty URLs (like Cloudflare Pages); the page skips the sign-in gate only on
// localhost/127.0.0.1, and the gate itself is checked under another hostname (Chrome host rules).
import os from 'node:os';
import { packageSite } from '../../../scripts/systems-lab/package-site.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [outDir, pwDir, chromeExe] = process.argv.slice(2);
// The lab's premium files live outside site/, so these suites drive the full review-preview tree.
const SITE = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-lab-e2e-'));
packageSite({ src: fileURLToPath(new URL('../../../site/', import.meta.url)), out: SITE, channel: 'preview' });
const { chromium } = await import(pathToFileURL(path.join(pwDir, 'index.mjs')).href);
fs.mkdirSync(outDir, { recursive: true });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.txt': 'text/plain', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  let f = path.join(SITE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(path.resolve(SITE))) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) && fs.existsSync(`${f}.html`)) f += '.html';
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const BASE = `http://127.0.0.1:${port}`;
const results = { base: BASE, devices: {}, checks: [] };
const check = (device, name, ok, detail) => results.checks.push({ device, name, pass: !!ok, detail });

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },
  android_small: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const crankOf = (page) => page.$eval('#crank-out', e => parseInt(e.textContent, 10));

const browser = await chromium.launch({ executablePath: chromeExe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const [dev, opts] of Object.entries(DEVICES)) {
  const ctx = await browser.newContext(opts);
  // v0.2 lab pages load analytics-events.js: keep test runs out of the production analytics_events table.
  await ctx.route('**/analytics-events.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'window.apexTrack = function () {};' }));
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => { if (!/fonts\.(googleapis|gstatic)|supabase/.test(r.url())) errs.push(`requestfailed: ${r.url()}`); });
  const t0 = Date.now();
  await page.goto(`${BASE}/systems-lab/o360-engine`);
  await page.waitForSelector('#main:not([hidden])', { timeout: 20000 });
  await page.waitForSelector('#viewer-status', { state: 'hidden', timeout: 40000 });
  results.devices[dev] = { ready_ms: Date.now() - t0 };
  const shot = (n, full = false) => page.screenshot({ path: path.join(outDir, `${dev}_${n}.png`), fullPage: full });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(dev, 'no horizontal overflow', overflow <= 1, { overflow });
  const canvasBox = await page.locator('#engine-canvas').boundingBox();
  check(dev, 'canvas has a usable size', canvasBox && canvasBox.width > 250 && canvasBox.height > 200, canvasBox);
  await page.locator('#engine-canvas').scrollIntoViewIfNeeded();
  await shot('01_cutaway');

  // R3: render budget, opening state, approved callouts (localhost counts as a preview host)
  const info0 = await page.evaluate(() => window.APEX_O360.renderInfo());
  check(dev, 'R3: frame within budget (<= 100 draw calls, <= 50k triangles)', info0 && info0.calls <= 100 && info0.triangles <= 50000, info0);
  check(dev, 'R3: "Why it matters" callout shown for the current stroke (preview)', await page.$eval('#phase-why', (e) => !e.hidden && e.textContent.length > 40));
  check(dev, 'R3: timeline callout shown (preview)', await page.$eval('#timeline-why', (e) => !e.hidden));
  check(dev, 'R3: valve rows named IN and EX on the timeline', (await page.$$eval('.o360-tl__row', (els) => els.map((e) => e.textContent))).join() === 'IN,EX');

  // transport (the lab autoplays unless reduced motion is set: pause first so the step is measurable)
  check(dev, 'autoplays on load', (await page.textContent('#btn-play')).trim() === 'Pause');
  await page.click('#btn-play');
  await page.waitForTimeout(500);       // let the tap's scroll/resize settle (each legitimately renders once)
  const f0 = (await page.evaluate(() => window.APEX_O360.renderInfo())).frames;
  await page.waitForTimeout(800);
  const f1 = (await page.evaluate(() => window.APEX_O360.renderInfo())).frames;
  check(dev, 'R3: no frames rendered while paused and idle (render on demand)', f1 === f0, { f0, f1 });
  const c0 = await crankOf(page);
  await page.click('#btn-fwd');
  const c1 = await crankOf(page);
  check(dev, '+5° step advances the crank by 5°', (c1 - c0 + 720) % 720 === 5, { c0, c1 });
  await page.$eval('#crank', e => { e.value = '360'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  check(dev, 'scrubber sets crank to 360°', (await crankOf(page)) === 360, await crankOf(page));
  const phaseA = await page.textContent('#phase-title');
  await page.$eval('#crank', e => { e.value = '540'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  const phaseB = await page.textContent('#phase-title');
  check(dev, 'phase changes across 180° of crank', phaseA !== phaseB, { phaseA, phaseB });
  await page.click('#btn-play');
  const p0 = await crankOf(page);
  await page.waitForTimeout(1500);
  const p1 = await crankOf(page);
  check(dev, 'Play advances the crank', p1 !== p0, { p0, p1, label: await page.textContent('#btn-play') });
  await page.click('#btn-play');
  const s0 = await crankOf(page);
  await page.waitForTimeout(600);
  check(dev, 'Pause holds the crank', (await crankOf(page)) === s0, { s0 });
  await shot('02_after_play');

  // exterior / cutaway, timing modes
  await page.click('[data-view-mode="exterior"]');
  check(dev, 'Exterior toggle pressed', (await page.getAttribute('[data-view-mode="exterior"]', 'aria-pressed')) === 'true');
  await page.waitForTimeout(300);
  await shot('03_exterior');
  await page.click('[data-view-mode="cutaway"]');
  await page.click('[data-timing="valves"]');
  check(dev, 'valve-timing explanation shown', ((await page.textContent('#timing-explain')) || '').length > 20);
  await page.click('[data-timing="simplified"]');

  // tap a part: sweep a grid over the canvas until something is selected
  await page.locator('#engine-canvas').scrollIntoViewIfNeeded();
  const box = await page.locator('#engine-canvas').boundingBox();   // viewport coordinates after scrolling
  const before = await page.textContent('#part-title');
  let picked = null;
  outer: for (const fy of [0.5, 0.4, 0.6, 0.3, 0.7]) for (const fx of [0.5, 0.35, 0.65, 0.25, 0.75]) {
    const x = box.x + box.width * fx, y = box.y + Math.min(box.height, (opts.viewport.height - box.y)) * fy;
    if (opts.hasTouch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
    await page.waitForTimeout(120);
    const t = await page.textContent('#part-title');
    if (t !== before) { picked = { t, fx, fy }; break outer; }
  }
  check(dev, 'tapping the engine selects a part', picked, picked);
  await page.selectOption('#part-select', 'piston');
  check(dev, 'R3: choosing a part from the list names it in the panel', /piston/i.test(await page.textContent('#part-title')));
  await shot('04_part_selected');

  // guided lesson
  await page.click('#t-guided');
  await page.waitForSelector('.guide__title:not(:empty)');
  await page.waitForTimeout(900);       // R2+: choosing a tab smooth-scrolls its workspace into view; let it finish
  if (opts.isMobile) {
    // v0.2: the engine stays pinned under the tabs while the lesson scrolls beneath it.
    // R2: the lesson sits in the rail inside .o360-stage, so the viewer itself is the pinned element.
    check(dev, 'engine viewer is pinned on the guided tab (phones)', await page.$eval('.o360-viewer', (e) => getComputedStyle(e).position === 'sticky'));
    check(dev, 'control column hidden on the guided tab (phones)', await page.$eval('.o360-side', (e) => getComputedStyle(e).display === 'none'));
    await page.$eval('.guide__title', (e) => e.scrollIntoView({ block: 'end', behavior: 'instant' }));
    await page.waitForTimeout(150);
    const geo = await page.evaluate(() => ({ vt: document.querySelector('.o360-viewer').getBoundingClientRect().top, vb: document.querySelector('.o360-viewer').getBoundingClientRect().bottom,
      tt: document.querySelector('.guide__title').getBoundingClientRect().top, tb: document.querySelector('.guide__title').getBoundingClientRect().bottom, h: innerHeight }));
    check(dev, 'engine stays on screen above the lesson step while reading it (phones)', geo.vt >= 0 && geo.vb <= geo.tt + 1 && geo.tb <= geo.h + 1, geo);
  }
  const g0 = await page.getAttribute('.guide__progress', 'aria-valuenow');
  await page.click('.guide__nav .lab-btn--primary');
  const g1 = await page.getAttribute('.guide__progress', 'aria-valuenow');
  check(dev, 'guided lesson advances', g0 !== g1, { g0, g1 });
  await shot('05_guided');

  // knowledge check: answer the first option everywhere, submit, expect a scored result
  await page.click('#t-check');
  if (opts.isMobile) check(dev, 'engine hidden on the knowledge check (phones)', await page.$eval('.o360-stage', (e) => getComputedStyle(e).display === 'none'));
  await page.$$eval('#quiz fieldset', fs => fs.forEach(f => f.querySelector('input[type=radio]')?.click()));
  await page.click('#quiz button[type=submit]');
  const res = await page.textContent('#quiz .quiz__result');
  check(dev, 'knowledge check scores', /You scored \d+ of \d+/.test(res || ''), res);
  await shot('06_quiz', true);

  // sources & limits
  await page.click('#t-about');
  const conf = await page.$$eval('#spec-confirmed li, #spec-confirmed tr', e => e.length);
  const approx = await page.$$eval('#approx-list li', e => e.length);
  check(dev, 'sources tab lists confirmed specs and approximations', conf > 0 && approx > 0, { conf, approx });
  await shot('07_sources', true);

  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 5));
  await ctx.close();
}

// R3: opening state and reduced motion (no autoplay, so the opening angle is what the student sees first).
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await ctx.route('**/analytics-events.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'window.apexTrack = function () {};' }));
  const page = await ctx.newPage();
  await page.goto(`${BASE}/systems-lab/o360-engine`);
  await page.waitForFunction(() => window.APEX_O360?.ready, null, { timeout: 40000 });
  const st = await page.evaluate(() => window.APEX_O360.state().cylinders.find((c) => c.cylinder === 1));
  check('reduced_motion', 'R3: opens mid-intake: intake valve open, exhaust valve closed', st.phase === 'intake' && st.intake_lift > 0.9 && st.exhaust_lift === 0,
    { local: st.local_deg, in: st.intake_lift, ex: st.exhaust_lift });
  check('reduced_motion', 'R3: stroke card says intake open / exhaust closed', (await page.textContent('#valve-in')) === 'open' && (await page.textContent('#valve-ex')) === 'closed');
  check('reduced_motion', 'R3: no autoplay under reduced motion', (await page.textContent('#btn-play')).trim() === 'Play');
  await page.click('[data-camera="top"]');
  await page.waitForTimeout(200);
  const fa = (await page.evaluate(() => window.APEX_O360.renderInfo())).frames;
  await page.waitForTimeout(500);
  check('reduced_motion', 'R3: camera preset jumps (no easing frames after it lands)', (await page.evaluate(() => window.APEX_O360.renderInfo())).frames === fa);
  await ctx.close();
}

// The real gate, under a non-localhost hostname: must redirect to login.
{
  const b2 = await chromium.launch({ executablePath: chromeExe, args: [`--host-resolver-rules=MAP lab.apex.test 127.0.0.1`] });
  const page = await (await b2.newContext()).newPage();
  await page.route('**/portal-supabase.js*', r => r.fulfill({ contentType: 'text/javascript',
    body: 'window.apexSupabase = { auth: { getSession: async () => ({ data: { session: null }, error: null }) } };' }));
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto(`http://lab.apex.test:${port}/systems-lab/o360-engine`).catch(() => {});
  await page.waitForURL(/portal-login/, { timeout: 15000 }).catch(() => {});
  check('gate', 'signed-out visitor is sent to login', /portal-login\.html\?dest=systems-lab-o360-engine/.test(page.url()), page.url());
  await b2.close();
}

await browser.close();
server.close();
const failed = results.checks.filter(c => !c.pass);
results.summary = { total: results.checks.length, passed: results.checks.length - failed.length, failed: failed.length };
fs.writeFileSync(path.join(outDir, 'o360-e2e-results.json'), JSON.stringify(results, null, 2));
for (const c of failed) console.log('FAIL', c.device, c.name, JSON.stringify(c.detail));
console.log(JSON.stringify(results.summary), JSON.stringify(results.devices));
process.exit(failed.length ? 1 : 0);
