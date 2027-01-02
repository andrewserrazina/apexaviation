// LAB004 Ignition candidate end-to-end checks in real Chrome (Playwright, emulated devices; NOT physical devices).
//
//   node test/systems-lab/e2e/ignition.e2e.mjs <outDir> <playwright-core dir> [chrome.exe]
//
// Writes PNG screenshots, one continuous recording (interaction.webm) and results.json into <outDir>.
// Exits non-zero if any check fails. No real Supabase project is contacted.
import os from 'node:os';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { packageSite } from '../../../scripts/systems-lab/package-site.mjs';
import { stubClient } from './session-stub.mjs';

const [outDir, pwDir, chromeExe] = process.argv.slice(2);
if (!outDir || !pwDir) { console.error('usage: node ignition.e2e.mjs <outDir> <playwright-core dir> [chrome.exe]'); process.exit(2); }
const { chromium } = await import(pathToFileURL(path.resolve(pwDir, 'index.mjs')).href);
fs.mkdirSync(outDir, { recursive: true });

const SITE_SRC = fileURLToPath(new URL('../../../site/', import.meta.url));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-lab004-e2e-'));
const PREVIEW = path.join(tmp, 'preview');
const PROD = path.join(tmp, 'production');
packageSite({ src: SITE_SRC, out: PREVIEW, channel: 'preview' });
packageSite({ src: SITE_SRC, out: PROD, channel: 'production' });

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
async function serve(root) {
  const server = http.createServer((req, res) => {
    let f = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!f.startsWith(root)) { res.writeHead(403); return res.end(); }
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f) && fs.existsSync(`${f}.html`)) f += '.html';
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server;
}
const preview = await serve(PREVIEW);
const prod = await serve(PROD);
const LOCAL = `http://127.0.0.1:${preview.address().port}`;
const URL_LAB = `${LOCAL}/systems-lab/ignition.html`;

const results = { coverage: 'Chrome with device emulation; no physical devices, no Safari/WebKit, no screen reader', checks: [] };
const check = (device, name, ok, detail) => { results.checks.push({ device, name, pass: !!ok, detail }); if (!ok) console.log('FAIL', device, name, JSON.stringify(detail)); };

const browser = await chromium.launch(chromeExe ? { executablePath: chromeExe, args: ['--host-resolver-rules=MAP lab.apex.test 127.0.0.1'] }
  : { channel: 'chrome', args: ['--host-resolver-rules=MAP lab.apex.test 127.0.0.1'] });

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  iphone_size: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  android_size: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

async function open(opts, { signedIn = true, entitled = true, url = URL_LAB, init } = {}) {
  const ctx = await browser.newContext(opts);
  let stub = stubClient(signedIn);
  if (!entitled) stub = stub.replace('rpc: async () => ({ data: true', 'rpc: async () => ({ data: false');
  await ctx.route('**/portal-supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stub }));
  await ctx.route('**/supabase-js@2/**', (r) => r.fulfill({ contentType: 'text/javascript', body: '/* offline in tests */' }));
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [], requests = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('request', (r) => requests.push(r.url()));
  await page.goto(url);
  return { ctx, page, errors, requests };
}
const ready = (page) => page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const model = (page) => page.evaluate(() => window.APEX_IGNITION.view());
const sw = (page, p) => page.click(`[data-switch="${p}"]`);
const fault = async (page, label) => { await page.selectOption('#fault-select', { label }); await page.click('#btn-fault'); };
const smallTargets = (page) => page.$$eval('main button, main select, main .quiz__choice span', (els) => els
  .filter((e) => e.offsetParent).map((e) => ({ t: (e.textContent || '').trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 40));

const dx = JSON.parse(fs.readFileSync(path.join(PREVIEW, 'systems-lab/content/ignition-diagnose.json'), 'utf8'));
const lesson = JSON.parse(fs.readFileSync(path.join(PREVIEW, 'systems-lab/content/ignition-lesson.json'), 'utf8'));

// --------------------------------------------------------------------------------------- 1. every mode on each size
for (const [device, opts] of Object.entries(DEVICES)) {
  const { ctx, page, errors } = await open(opts);
  await ready(page);
  const shot = async (name) => { await page.screenshot({ path: path.join(outDir, `${device}-${name}.png`), fullPage: true }); check(device, `${name}: no horizontal scroll`, (await overflow(page)) <= 0, await overflow(page)); };

  check(device, 'loads on reference', (await model(page)).indication === 'reference');
  check(device, 'tap targets at least 40px', (await smallTargets(page)).length === 0, await smallTargets(page));
  await shot('explore-system');
  await sw(page, 'R');
  check(device, 'R gives a drop', (await model(page)).indication === 'drop');
  await fault(page, 'Left P-lead open');
  await sw(page, 'OFF');
  check(device, 'hot magneto warning shown', await page.isVisible('#hazard'));
  await shot('explore-hot-magneto');
  await page.click('#btn-reset');
  check(device, 'reset restores reference and hides warning', (await model(page)).indication === 'reference' && !(await page.isVisible('#hazard')));

  await page.click('[data-view="cutaway"]');
  for (let i = 0; i < lesson.events.length; i++) await page.click('#btn-event');
  check(device, 'event sequence reaches spark', /Distribution and spark/.test(await page.textContent('#event-text')));
  await shot('explore-cutaway');
  await page.selectOption('#part-select', 'condenser');
  check(device, 'component details shown', /Limitation:/.test(await page.textContent('#part-info')));
  await page.click('[data-view="exterior"]');
  await shot('explore-exterior');

  await page.click('#t-learn');
  for (let i = 1; i < lesson.guided.steps.length; i++) await page.click('#guide .guide__nav .lab-btn--primary');
  check(device, 'Learn reaches the tenth step with the model in that state', (await model(page)).hotMagneto === true);
  await shot('learn-hot-magneto');

  await page.click('#t-check');
  check(device, 'schematic hidden during Check', !(await page.isVisible('#stage')));
  for (const q of lesson.quiz.questions) await page.click(`input[name="${q.id}"][value="${q.answer}"] + span`);
  await page.click('.quiz button[type="submit"]');
  check(device, 'Check scores 14 of 14', /14 of 14/.test(await page.textContent('.quiz__result')));
  await shot('check-result');

  await page.click('#t-diagnose');
  for (const s of dx.scenarios) {
    await page.click(`.dx-open[aria-describedby="dx-obj-${s.id}"]`);
    await page.waitForSelector('.dx-form');
    check(device, `${s.id}: no feedback before answering`, (await page.$$('.dx-feedback:not([hidden])')).length === 0);
    const v = await model(page);
    check(device, `${s.id}: page model matches observations`, s.observations.every((o) => o.check.metric.split('.').reduce((a, k) => a?.[k], v) === o.check.eq), v.indication);
    const best = s.steps[0].choices.find((c) => c.verdict === 'best').id;
    await page.click(`input[name="${s.id}-s1"][value="${best}"] + span`);
    await page.click('.dx-form button[type="submit"]');
    check(device, `${s.id}: debrief shown`, /1 of 1 best answers/.test(await page.textContent('.dx-result')));
    if (s.id === 'ig-dx-05') await shot('diagnose-debrief');
    await page.click('.dx-head button');
  }
  check(device, 'no console errors', errors.length === 0, errors);
  await ctx.close();
}

// --------------------------------------------------------------------------------------- 2. accessibility paths
{
  const { ctx, page, errors } = await open({ ...DEVICES.desktop, reducedMotion: 'reduce' }, {
    // No canvas or WebGL is used; prove the lab does not depend on it.
    init: () => { HTMLCanvasElement.prototype.getContext = () => null; },
  });
  await ready(page);
  await page.focus('#t-explore');
  await page.keyboard.press('ArrowRight');
  check('keyboard', 'arrow key moves to Learn', (await page.getAttribute('#t-learn', 'aria-selected')) === 'true');
  await page.keyboard.press('Home');
  await page.focus('[data-switch="R"]');
  await page.keyboard.press('Enter');
  check('keyboard', 'Enter operates the switch', (await model(page)).switch === 'R');
  await page.focus('#diagram [data-part="magL"]');
  await page.keyboard.press('Enter');
  check('keyboard', 'Enter selects a schematic part', /Left magneto/.test(await page.textContent('#part-info')));
  const outline = await page.$eval('#diagram [data-part="magL"] rect', (e) => ({ width: getComputedStyle(e).strokeWidth, focused: e.closest('[data-part]')?.matches(':focus, :focus-visible') }));
  check('keyboard', 'focused part has a visible outline', parseFloat(outline.width) >= 1.5 && outline.focused, outline);
  await page.click('[data-view="cutaway"]');
  const animation = await page.$eval('.ig-spin', (e) => getComputedStyle(e).animationName);
  check('reduced-motion', 'no rotor animation', animation === 'none', animation);
  await page.click('#state-details summary');
  check('no-webgl', 'text state table lists every cylinder', (await page.$$eval('#state-rows tr', (r) => r.length)) === 9);
  await page.click('[data-view="system"]');
  await page.addStyleTag({ content: 'html { filter: grayscale(1); }' });
  await page.screenshot({ path: path.join(outDir, 'desktop-grayscale.png'), fullPage: true });
  check('grayscale', 'switch and grounding are stated in words', /GROUNDED/.test(await page.textContent('#diagram')));
  check('keyboard', 'no console errors', errors.length === 0, errors);
  await ctx.close();
}

// --------------------------------------------------------------------------------------- 3. access and release gates
{
  let s = await open(DEVICES.desktop, { signedIn: false });
  await s.page.waitForURL(/portal-login/, { timeout: 15000 }).catch(() => {});
  check('gate', 'signed out is sent to sign-in', /portal-login\.html\?dest=systems-lab/.test(s.page.url()), s.page.url());
  await s.ctx.close();

  s = await open(DEVICES.desktop, { entitled: false });
  await s.page.waitForSelector('.lab-gate--locked', { timeout: 15000 }).catch(() => {});
  check('gate', 'member without entitlement stays locked', !(await s.page.isVisible('#main')) && !!(await s.page.$('.lab-gate--locked')));
  check('gate', 'no content fetched without entitlement', !s.requests.some((u) => /ignition-(lesson|diagnose|claims)\.json/.test(u)));
  await s.ctx.close();

  s = await open(DEVICES.desktop, { url: `http://lab.apex.test:${preview.address().port}/systems-lab/ignition.html` });
  await s.page.waitForFunction(() => /not been released/.test(document.querySelector('#lab-gate').textContent), null, { timeout: 15000 }).catch(() => {});
  check('gate', 'non-preview host fails closed', !(await s.page.isVisible('#main')) && !s.requests.some((u) => /ignition-(lesson|diagnose|claims)\.json/.test(u)));
  await s.ctx.close();

  for (const f of ['ignition.html', 'ignition-app.js', 'content/ignition-lesson.json', 'lib/ignition-sim.js']) {
    const status = (await fetch(`http://127.0.0.1:${prod.address().port}/systems-lab/${f}`)).status;
    check('gate', `production package does not serve ${f}`, status === 404, status);
  }
}

// --------------------------------------------------------------------------------------- 4. one continuous recording
{
  const size = { width: 390, height: 760 };
  const { ctx, page, errors } = await open({ viewport: size, isMobile: true, hasTouch: true, recordVideo: { dir: tmp, size } });
  await ready(page);
  const pause = () => page.waitForTimeout(900);
  const show = async (sel) => { await page.locator(sel).first().scrollIntoViewIfNeeded(); await pause(); };
  await show('#diagram');
  for (const p of ['R', 'L', 'BOTH']) { await sw(page, p); await show('#diagram'); }
  await fault(page, 'Left P-lead open'); await sw(page, 'OFF'); await show('#diagram');
  await page.click('#btn-reset'); await page.click('[data-view="cutaway"]');
  for (let i = 0; i < lesson.events.length; i++) { await page.click('#btn-event'); await show('#diagram'); }
  await page.click('#t-learn');
  for (let i = 0; i < 6; i++) { await show('#guide'); await page.click('#guide .guide__nav .lab-btn--primary'); }
  await page.click('#t-diagnose');
  await page.click('.dx-open[aria-describedby="dx-obj-ig-dx-04"]'); await show('.dx-form');
  await page.click('input[name="ig-dx-04-s1"][value="a"] + span'); await page.click('.dx-form button[type="submit"]'); await show('.dx-result');
  check('recording', 'no console errors', errors.length === 0, errors);
  const video = page.video();
  await ctx.close();
  await video.saveAs(path.join(outDir, 'interaction.webm'));
  check('recording', 'recording written', fs.statSync(path.join(outDir, 'interaction.webm')).size > 10000);
}

await browser.close();
preview.close();
prod.close();
fs.rmSync(tmp, { recursive: true, force: true });
results.passed = results.checks.filter((c) => c.pass).length;
results.failed = results.checks.length - results.passed;
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log(`LAB004 E2E: ${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed ? 1 : 0);
