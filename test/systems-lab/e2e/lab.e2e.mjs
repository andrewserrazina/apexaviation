// Systems Lab end-to-end check in real Chrome (desktop + phone emulation). Not part of `node --test`: it needs
// playwright-core and a Chrome binary, which this repo does not install.
//
//   node test/systems-lab/e2e/lab.e2e.mjs <outDir> <playwright-core dir> <chrome.exe> [--base <preview URL>]
//
// --base runs against a deployed preview (e.g. a Cloudflare Pages branch URL). The test browser then answers
// /portal-supabase.js with a stub that reports a signed-in session (no credentials needed); every lab file comes
// from the deployment. The real gate is still checked separately, without the stub.
//
// Serves site/ itself on 127.0.0.1 (pretty URLs like Cloudflare Pages). The page skips the sign-in gate only on
// localhost/127.0.0.1; the gate itself is checked by loading the page under another hostname (Chrome host rules).
import os from 'node:os';
import { packageSite } from '../../../scripts/systems-lab/package-site.mjs';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [outDir, pwDir, chromeExe, flag, remoteBase] = process.argv.slice(2);
const REMOTE = flag === '--base' ? remoteBase.replace(/\/$/, '') : null;
const SESSION_STUB = 'window.apexSupabase = { auth: { getSession: async () => ({ data: { session: { user: { id: "e2e" } } }, error: null }) } };';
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
const results = { devices: {}, checks: [] };
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const BASE = REMOTE || `http://127.0.0.1:${port}`;
results.base = BASE;

const check = (device, name, ok, detail) => results.checks.push({ device, name, pass: !!ok, detail });

const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  iphone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },
  android_small: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};

const browser = await chromium.launch({ executablePath: chromeExe });
for (const [dev, opts] of Object.entries(DEVICES)) {
  const ctx = await browser.newContext(opts);
  // v0.2 lab pages load analytics-events.js: keep test runs out of the production analytics_events table.
  await ctx.route('**/analytics-events.js*', r => r.fulfill({ contentType: 'text/javascript', body: 'window.apexTrack = function () {};' }));
  if (REMOTE) await ctx.route('**/portal-supabase.js*', r => r.fulfill({ contentType: 'text/javascript', body: SESSION_STUB }));
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push(`pageerror: ${e.message}`));
  page.on('requestfailed', r => errs.push(`requestfailed: ${r.url()}`));
  const t0 = Date.now();
  await page.goto(`${BASE}/systems-lab/pitot-static`);
  await page.waitForFunction(() => window.APEX_LAB?.ready, null, { timeout: 20000 });
  const readyMs = Date.now() - t0;
  await page.waitForFunction(() => window.APEX_LAB.viewer()?.ready, null, { timeout: 40000 });
  const modelMs = Date.now() - t0;
  results.devices[dev] = { lab_ready_ms: readyMs, model_ready_ms: modelMs };
  const shot = (n, full = false) => page.screenshot({ path: path.join(outDir, `${dev}_${n}.png`), fullPage: full });

  // layout
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(dev, 'no horizontal overflow (aircraft tab)', overflow <= 1, { overflow });
  const comps = await page.evaluate(() => APEX_LAB.viewer().components().length);
  check(dev, 'aircraft model loaded with all components', comps === 52, { comps });
  await shot('01_aircraft');

  // find the pitot mast, then a real tap/click on it
  await page.click('#btn-find-pitot');
  await page.waitForTimeout(1100);
  check(dev, '"Find the pitot mast" selects PITOT_MAST_L', await page.evaluate(() => APEX_LAB.viewer().selected()) === 'PITOT_MAST_L');
  check(dev, 'info card shows the lesson note', /left wing/i.test(await page.textContent('#info-desc')));
  await page.evaluate(() => APEX_LAB.viewer().select(null));
  await page.evaluate(() => document.getElementById('viewer-canvas').scrollIntoView({ block: 'center', behavior: 'instant' }));
  const p = await page.evaluate(() => APEX_LAB.viewer().screenPos('FUSELAGE'));
  if (opts.hasTouch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(300);
  const picked = await page.evaluate(() => APEX_LAB.viewer().selected());
  check(dev, `${opts.hasTouch ? 'tap' : 'click'} on the 3-D model selects a part`, !!picked, { picked });
  await shot('02_pitot');

  // keyboard tabs
  await page.focus('#t-aircraft');
  await page.keyboard.press('ArrowRight');
  check(dev, 'ArrowRight moves to the Explore tab', await page.getAttribute('#t-lab', 'aria-selected') === 'true');
  await page.keyboard.press('End');
  // v0.2: on 127.0.0.1 (a preview host) the last visible tab is the draft Diagnose tab.
  check(dev, 'End moves to the last visible tab (Diagnose on preview hosts)', await page.getAttribute('#t-diagnose', 'aria-selected') === 'true');
  await page.keyboard.press('Home');
  await page.click('#t-lab');

  // lab: each operating state through the real controls, then fast-forward the physics
  const S = () => page.evaluate(() => APEX_LAB.snapshot());
  const mode = (m) => page.click(`input[name="mode"][value="${m}"] + span`);
  await page.click('#btn-reset');
  await page.click('[data-alt="500"]');
  await page.evaluate(() => APEX_LAB.advance(3));          // climb just started: the VSI is still catching up
  const lag = await S();
  check(dev, 'normal VSI lag is not flagged as a failure', Math.abs(lag.indicated.vsi_fpm - lag.actual.vs_fpm) > 100
    && !(await page.$eval('#r-ind-vs', e => e.classList.contains('readout--off'))), { vsi: lag.indicated.vsi_fpm, actual: lag.actual.vs_fpm });
  await page.evaluate(() => APEX_LAB.advance(57));
  let s = await S();
  check(dev, 'normal climb: instruments agree with the aircraft', Math.abs(s.indicated.altimeter_ft - s.actual.altitude_ft) < 1
    && Math.abs(s.indicated.asi_kt - s.actual.kcas) < 0.5 && s.actual.altitude_ft > 3490, s.indicated);

  await page.click('#btn-reset');
  await mode('pitot_and_drain_blocked');
  await page.click('[data-alt="500"]');
  await page.evaluate(() => APEX_LAB.advance(60));
  s = await S();
  check(dev, 'pitot+drain blocked, climb: ASI reads high', s.indicated.asi_kt > s.actual.kcas + 20, { asi: s.indicated.asi_kt });
  check(dev, 'diagram shows trapped pitot line', await page.$eval('.d-line--pitot', e => e.classList.contains('d-line--trapped')));
  check(dev, 'readout flags the wrong ASI', await page.$eval('#r-ind-kt', e => e.classList.contains('readout--off')));
  await shot('03_lab_trapped', true);

  await page.click('#btn-reset');
  await mode('pitot_blocked_drain_open');
  await page.evaluate(() => APEX_LAB.advance(20));
  s = await S();
  check(dev, 'inlet blocked, drain open: ASI drops to zero', s.indicated.asi_kt < 1, { asi: s.indicated.asi_kt });

  await page.click('#btn-reset');
  await mode('static_blocked');
  await page.click('[data-alt="500"]');
  await page.evaluate(() => APEX_LAB.advance(60));
  s = await S();
  check(dev, 'static blocked, climb: altimeter frozen, VSI zero, ASI low', Math.abs(s.indicated.altimeter_ft - 3000) < 1
    && Math.abs(s.indicated.vsi_fpm) < 1 && s.indicated.asi_kt < s.actual.kcas - 10, s.indicated);

  // airspeed slider (keyboard)
  await page.click('#btn-reset');
  await page.focus('#in-kt');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await page.evaluate(() => APEX_LAB.advance(20));
  s = await S();
  check(dev, 'keyboard airspeed slider changes airspeed; ASI follows (normal)', s.actual.kcas > 110 && Math.abs(s.indicated.asi_kt - s.actual.kcas) < 0.5, s.actual);

  // guided scenario
  await page.click('#t-guided');
  await page.waitForTimeout(200);
  const steps = await page.evaluate(() => document.querySelectorAll('.guide__progress').length);
  let asiHigh = null;
  for (let i = 0; i < 8; i++) {
    if (i === 2) { await page.evaluate(() => APEX_LAB.advance(70)); s = await S(); asiHigh = s.indicated.asi_kt - s.actual.kcas; await shot('04_guided_climb', true); }
    if (i < 7) await page.click('.guide__nav .lab-btn--primary');
  }
  check(dev, 'guided step 3 (climb with trapped pitot) makes the ASI read high', asiHigh > 15, { over_kt: asiHigh, steps });
  await page.click('.guide__nav .lab-btn--primary');
  check(dev, 'finishing the guide opens the knowledge check', await page.getAttribute('#t-check', 'aria-selected') === 'true');

  // knowledge check: one wrong answer, then all right
  const answers = await page.evaluate(async () => (await (await fetch('/systems-lab/content/pitot-static-lesson.json')).json()).quiz.questions.map(q => [q.id, q.answer, q.choices.find(c => c.id !== q.answer).id]));
  for (const [id, , wrong] of answers.slice(0, 1)) await page.click(`input[name="${id}"][value="${wrong}"] + span`);
  for (const [id, right] of answers.slice(1)) await page.click(`input[name="${id}"][value="${right}"] + span`);
  await page.click('.quiz__actions .lab-btn--primary');
  check(dev, 'quiz scores 5/6 with one wrong answer and explains it', /5 of 6/.test(await page.textContent('.quiz__result'))
    && /Not quite/.test(await page.textContent(`#${answers[0][0]}-fb`)));
  await shot('05_quiz', true);
  await page.click('.quiz__actions .lab-btn--ghost');
  for (const [id, right] of answers) await page.click(`input[name="${id}"][value="${right}"] + span`);
  await page.click('.quiz__actions .lab-btn--primary');
  check(dev, 'quiz scores 6/6 after retry', /6 of 6/.test(await page.textContent('.quiz__result')));

  // tap targets and names
  const small = await page.evaluate(() => [...document.querySelectorAll('button:not([hidden]), .lab-select, .mode-option span, .quiz__choice span, .seg span')]
    .filter(e => e.offsetParent).map(e => ({ t: (e.textContent || e.id).trim().slice(0, 30), h: e.getBoundingClientRect().height })).filter(x => x.h < 40));
  check(dev, 'visible controls are at least 40 px tall', small.length === 0, small.slice(0, 5));
  const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, input, select')].filter(e =>
    !(e.textContent.trim() || e.getAttribute('aria-label') || (e.id && document.querySelector(`label[for="${e.id}"]`)) || e.closest('label'))).length);
  check(dev, 'every control has an accessible name', unnamed === 0, { unnamed });
  check(dev, 'no console errors or failed requests', errs.length === 0, errs.slice(0, 5));
  await ctx.close();
}

// sign-in gate under a non-local hostname
{
  const b2 = await chromium.launch({ executablePath: chromeExe, args: [`--host-resolver-rules=MAP lab.apex.test 127.0.0.1`] });
  const page = await (await b2.newContext()).newPage();
  await page.goto(REMOTE ? `${REMOTE}/systems-lab/pitot-static` : `http://lab.apex.test:${port}/systems-lab/pitot-static`);
  await page.waitForURL(/portal-login/, { timeout: 15000 }).catch(() => {});
  check('gate', 'signed-out visitor is sent to login with dest=systems-lab-pitot-static', /portal-login(\.html)?\?dest=systems-lab-pitot-static/.test(page.url()), { url: page.url() });
  await b2.close();
}

await browser.close();
server.close();
const failed = results.checks.filter(c => !c.pass);
results.summary = { total: results.checks.length, passed: results.checks.length - failed.length };
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 1));
console.log(JSON.stringify(results.summary), JSON.stringify(results.devices));
for (const f of failed) console.log('FAIL', f.device, f.name, JSON.stringify(f.detail));
process.exit(failed.length ? 1 : 0);
