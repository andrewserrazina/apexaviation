// SL-001 Engine Diagnose v1 end-to-end checks in real Chrome (Playwright, emulated devices; NOT physical devices).
//
//   node test/systems-lab/e2e/sl001.e2e.mjs <outDir> <playwright-core dir> <chrome.exe>
//
// Covers the three new draft scenarios on the O-360 lab: listing on a preview host, no answer or illustration before
// every step is answered, keyboard-only answering, feedback and debrief with the conceptual illustration and its text
// equivalent, retry, a scenario attempt row through the stubbed session, phone layouts (overflow, tap targets),
// no-WebGL text mode, reduced motion, and production-host gating (no Diagnose tab, new content never fetched).
// The existing four scenarios stay covered by v02.e2e.mjs. No real Supabase project is contacted.
import os from 'node:os';
import { packageSite } from '../../../scripts/systems-lab/package-site.mjs';
import { stubClient } from './session-stub.mjs';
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
  '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.txt': 'text/plain', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const server = http.createServer((req, res) => {
  let f = path.join(SITE, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!f.startsWith(path.resolve(SITE))) { res.writeHead(403); return res.end(); }
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f) && fs.existsSync(`${f}.html`)) f += '.html';
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const LOCAL = `http://127.0.0.1:${port}`;
const PROD_LIKE = `http://lab.apex.test:${port}`;     // not a preview host: production gating applies
const results = { coverage: 'Chrome with device emulation; no physical devices, no Safari/WebKit engine, no screen reader', checks: [] };
const check = (dev, name, ok, detail) => { results.checks.push({ device: dev, name, pass: !!ok, detail }); if (!ok) console.log('FAIL', dev, name, JSON.stringify(detail)); };

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  iphone_se: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_IPHONE },
  android_small: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  zoom_200: { viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 },
};

async function newPage(browser, opts, { stub = false, noWebGL = false, reducedMotion = false } = {}) {
  const ctx = await browser.newContext({ ...opts, reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  await ctx.route('**/portal-supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stubClient(stub) }));
  await ctx.route('**/supabase-js@2/**', (r) => r.fulfill({ contentType: 'text/javascript', body: '/* offline in tests */' }));
  if (noWebGL) await ctx.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : orig.call(this, type, ...a); };
  });
  const page = await ctx.newPage();
  const errs = [], requests = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  page.on('request', (r) => requests.push(r.url()));
  page.on('requestfailed', (r) => { if (!/fonts\.(googleapis|gstatic)/.test(r.url()) && !/ERR_ABORTED/.test(r.failure()?.errorText || '')) errs.push(`requestfailed: ${r.url()}`); });
  return { ctx, page, errs, requests };
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const smallTargets = (page) => page.evaluate(() => [...document.querySelectorAll('button:not([hidden]), .quiz__choice span, .dx-open')]
  .filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden').map((e) => ({ t: (e.textContent || '').trim().slice(0, 24), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 36));

const file = JSON.parse(fs.readFileSync(path.join(SITE, 'systems-lab/content/o360-engine-diagnose.json'), 'utf8'));
const scenario = (id) => file.scenarios.find((s) => s.id === id);
const bestOf = (st) => st.choices.find((c) => c.verdict === 'best').id;

async function openScenario(page, id) {
  await page.click('#t-diagnose');
  await page.waitForSelector('.dx-open');
  await page.click(`.dx-open[aria-describedby="dx-obj-${id}"]`);
  await page.waitForSelector('.dx-form');
}

const browser = await chromium.launch({ executablePath: chromeExe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--host-resolver-rules=MAP lab.apex.test 127.0.0.1'] });

// ------------------------------------------------------------------------------------------- 1. scenarios on each device
for (const [dev, opts] of Object.entries(DEVICES)) {
  const { ctx, page, errs } = await newPage(browser, opts, { stub: true });
  await page.goto(`${LOCAL}/systems-lab/o360-engine`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
  await page.click('#t-diagnose');
  await page.waitForSelector('.dx-open');
  const ids = await page.$$eval('.dx-open', (b) => b.map((x) => x.getAttribute('aria-describedby').replace('dx-obj-', '')));
  check(dev, 'lists all seven scenarios in order (four existing first)', JSON.stringify(ids) === JSON.stringify(file.scenarios.map((s) => s.id)), ids);
  check(dev, 'review chip matches release status', (file.status === 'released' ? /Reviewed/ : /Draft/).test(await page.textContent('.dx-review')));

  for (const id of ['o3-dx-05', 'o3-dx-06', 'o3-dx-07']) {
    const s = scenario(id);
    await page.click('.dx-run .lab-btn--ghost').catch(() => {});     // back to the list if a scenario is open
    await openScenario(page, id);
    const run = await page.innerText('.dx-run');
    check(dev, `${id}: described-scenario note shown`, /Described scenario: the lab model shows normal operation/.test(run));
    check(dev, `${id}: no feedback, debrief or illustration before answering`,
      (await page.$$eval('.dx-feedback:not([hidden])', (e) => e.length)) === 0 && (await page.$('.dx-illus')) === null && !/Debrief|Best answer/.test(run));
    const st = await page.evaluate(() => APEX_O360.state());
    check(dev, `${id}: engine set to the reference crank angle`, Math.round(st.crank_deg) === s.setup.find((a) => 'crank' in a).crank, st.crank_deg);
    // Submitting with an unanswered step reveals nothing.
    await page.click(`input[name="${id}-${s.steps[0].id}"][value="${bestOf(s.steps[0])}"] + span`);
    await page.click('.dx-form button[type=submit]');
    check(dev, `${id}: incomplete submission reveals no answer`, /Answer every question first/.test(await page.textContent('.dx-result'))
      && (await page.$$eval('.dx-feedback:not([hidden])', (e) => e.length)) === 0 && (await page.$('.dx-illus')) === null);
    // Remaining steps by keyboard only: focus the group, arrow to the best choice.
    for (const step of s.steps.slice(1)) {
      const want = bestOf(step);
      await page.focus(`input[name="${id}-${step.id}"]`);
      await page.keyboard.press('Space');
      for (let i = 0; i < step.choices.length && !(await page.$eval(`input[name="${id}-${step.id}"][value="${want}"]`, (e) => e.checked)); i++) await page.keyboard.press('ArrowDown');
    }
    const allChecked = await page.evaluate(({ id, steps }) => steps.every((st) => document.querySelector(`input[name="${id}-${st.id}"][value="${st.best}"]`).checked),
      { id, steps: s.steps.map((st) => ({ id: st.id, best: bestOf(st) })) });
    check(dev, `${id}: answers can be chosen with the keyboard`, allChecked);
    await page.focus('.dx-form button[type=submit]');
    await page.keyboard.press('Enter');
    await page.waitForSelector('.dx-illus');
    const res = await page.innerText('.dx-result');
    check(dev, `${id}: all best -> pass, debrief, sources, limits`, /best answers/.test(res) && /Debrief/i.test(res) && /Sources:/.test(res) && /Model limits:/.test(res) && /described, not simulated/.test(res), res.slice(0, 120));
    const ill = await page.$eval('.dx-illus', (f) => ({ cap: f.querySelector('figcaption').textContent, alt: f.querySelector('.dx-illus__alt')?.textContent || '',
      hiddenVisual: [...f.querySelectorAll('.dx-strip')].every((v) => v.getAttribute('aria-hidden') === 'true'), legend: f.querySelectorAll('.dx-strip__legend li, tbody tr').length,
      animated: [...f.querySelectorAll('*')].some((e) => getComputedStyle(e).animationName !== 'none' || parseFloat(getComputedStyle(e).transitionDuration) > 0) }));
    check(dev, `${id}: illustration labelled Conceptual / not simulated, with text equivalent`, /Conceptual/.test(ill.cap) && /not physically simulated/.test(ill.cap) && ill.alt.length > 60 && ill.hiddenVisual && ill.legend >= 3, ill);
    check(dev, `${id}: illustration is static (no animation or transition)`, !ill.animated);
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.dx-illus')).borderTopStyle === 'dashed', null, { timeout: 5000 }).catch(() => {});
    const styled = await page.evaluate(() => ({ dashed: getComputedStyle(document.querySelector('.dx-illus')).borderTopStyle === 'dashed',
      links: [...document.querySelectorAll('link[data-dx-illus]')].map((l) => l.getAttribute('href')) }));
    check(dev, `${id}: illustration stylesheet loaded once, versioned (systems-lab.css untouched)`, styled.dashed && styled.links.length === 1 && /diagnose-illustration\.css\?v=/.test(styled.links[0]), styled);
    check(dev, `${id}: focus moves to the result`, await page.evaluate(() => document.activeElement?.classList.contains('dx-result')));
    check(dev, `${id}: no stray "null"/"undefined" text`, !/(null|undefined)/.test(await page.innerText('.dx-run')));
    check(dev, `${id}: no horizontal overflow after feedback`, (await overflow(page)) <= 1, await overflow(page));
    if (dev === 'desktop' || dev === 'iphone_se') await page.screenshot({ path: path.join(outDir, `sl001_${id}_debrief_${dev}.png`), fullPage: true });
    const w = await page.evaluate((sid) => window.__writes.filter((x) => x.table === 'systems_lab_attempts' && x.row.item_id === sid).pop(), id);
    check(dev, `${id}: attempt row is a self-check with an idempotency key`, w && w.row.attempt_type === 'diagnostic_scenario' && w.row.lab_version === file.version && w.row.passed === true
      && /^[0-9a-f-]{36}$/.test(w.row.client_attempt_id) && !Object.keys(w.row).some((k) => /readiness|evidence/.test(k)), w?.row);
    // Retry gives a fresh, unanswered form with nothing revealed.
    await page.click('.dx-form .quiz__actions .lab-btn--ghost');
    await page.waitForSelector('.dx-form');
    check(dev, `${id}: retry starts clean`, (await page.$('.dx-illus')) === null && (await page.$$eval('.dx-form input:checked', (e) => e.length)) === 0);
  }
  check(dev, 'tap targets at least 36 px', (await smallTargets(page)).length === 0, await smallTargets(page));
  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 2. no WebGL + reduced motion
{
  const dev = 'iphone_se_nowebgl_reduced';
  const { ctx, page, errs } = await newPage(browser, DEVICES.iphone_se, { noWebGL: true, reducedMotion: true });
  await page.goto(`${LOCAL}/systems-lab/o360-engine`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
  check(dev, 'text mode without WebGL', (await page.getAttribute('body', 'data-webgl')) === 'unavailable');
  const s = scenario('o3-dx-07');
  await openScenario(page, s.id);
  for (const st of s.steps) await page.click(`input[name="${s.id}-${st.id}"][value="${bestOf(st)}"] + span`);
  await page.click('.dx-form button[type=submit]');
  await page.waitForSelector('.dx-illus table');
  check(dev, 'fouling scenario and its table work without WebGL', (await page.$$eval('.dx-illus tbody tr', (r) => r.length)) === 3);
  check(dev, 'engine not playing under reduced motion', await page.evaluate(() => { const a = APEX_O360.state().crank_deg; return new Promise((r) => setTimeout(() => r(APEX_O360.state().crank_deg === a), 400)); }));
  await page.screenshot({ path: path.join(outDir, 'sl001_o3-dx-07_nowebgl_iphone_se.png'), fullPage: true });
  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 2b. offline, then reconnect
{
  const dev = 'android_small_offline';
  const { ctx, page, errs } = await newPage(browser, DEVICES.android_small, { stub: true });
  await page.goto(`${LOCAL}/systems-lab/o360-engine`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
  // Network failure for attempt inserts only, as a dropped connection would give.
  await page.evaluate(() => {
    window.__offline = true;
    const from = window.apexSupabase.from;
    window.apexSupabase.from = (t) => { const b = from(t); const ins = b.insert;
      b.insert = (row) => (window.__offline && t === 'systems_lab_attempts' ? Promise.resolve({ data: null, error: { message: 'TypeError: Failed to fetch' } }) : ins(row)); return b; };
  });
  const s = scenario('o3-dx-06');
  await openScenario(page, s.id);
  for (const st of s.steps) await page.click(`input[name="${s.id}-${st.id}"][value="${bestOf(st)}"] + span`);
  await page.click('.dx-form button[type=submit]');
  await page.waitForSelector('.dx-illus');
  const qKey = 'apex.systemsLab.scenarioQueue.v1.profile.11111111-1111-4111-8111-111111111111';
  await page.waitForFunction((k) => localStorage.getItem(k), qKey, { timeout: 10000 }).catch(() => {});
  const queued = await page.evaluate((k) => JSON.parse(localStorage.getItem(k) || '[]'), qKey);
  check(dev, 'offline: feedback still shown and the attempt is queued on this device under the member', queued.length === 1 && queued[0].row.item_id === 'o3-dx-06'
    && queued[0].row.profile_id === '11111111-1111-4111-8111-111111111111' && (await page.evaluate(() => window.__writes.filter((w) => w.table === 'systems_lab_attempts').length)) === 0, queued);
  await page.evaluate(() => { window.__offline = false; window.dispatchEvent(new Event('online')); });
  await page.waitForFunction(() => window.__writes.some((w) => w.table === 'systems_lab_attempts'), null, { timeout: 10000 }).catch(() => {});
  const sent = await page.evaluate(() => window.__writes.filter((w) => w.table === 'systems_lab_attempts').map((w) => w.row.client_attempt_id));
  check(dev, 'reconnect: queued attempt sent once with its original idempotency key; queue cleared', sent.length === 1 && sent[0] === queued[0]?.row.client_attempt_id
    && (await page.evaluate((k) => localStorage.getItem(k), qKey)) === null, sent);
  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 3. production host gating
{
  const dev = 'desktop_prod_host';
  const { ctx, page, errs, requests } = await newPage(browser, DEVICES.desktop, { stub: true });
  await page.goto(`${PROD_LIKE}/systems-lab/o360-engine#diagnose`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
  check(dev, 'production host: released Diagnose tab visible', !(await page.$eval('#t-diagnose', (e) => e.hidden)));
  check(dev, 'production host: only the released Diagnose file is fetched', requests.some((u) => /o360-engine-diagnose\.json/.test(u)) && !requests.some((u) => /o360-four-stroke-diagnose\.json|pitot-static-diagnose\.json/.test(u)), requests.filter((u) => /diagnose/.test(u)));
  await page.click('#t-diagnose');
  await page.waitForSelector('.dx-open', { timeout: 10000 }).catch(() => {});
  check(dev, 'production host: Diagnose lists all 7 scenarios', (await page.$$eval('.dx-open', (e) => e.length)) === 7);
  check(dev, 'production host: Explore, Learn and Check still available', !(await page.$eval('#t-engine', (e) => e.hidden)) && !(await page.$eval('#t-guided', (e) => e.hidden)) && !(await page.$eval('#t-check', (e) => e.hidden)));
  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

await browser.close();
server.close();
const failed = results.checks.filter((c) => !c.pass);
fs.writeFileSync(path.join(outDir, 'sl001-e2e-results.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify({ total: results.checks.length, passed: results.checks.length - failed.length, failed: failed.length }));
process.exit(failed.length ? 1 : 0);
