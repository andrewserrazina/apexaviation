// Systems Lab v0.2 end-to-end checks in real Chrome (Playwright, emulated devices; NOT physical devices).
//
//   node test/systems-lab/e2e/v02.e2e.mjs <outDir> <playwright-core dir> <chrome.exe>
//
// Covers: hub, Explore/Learn/Check/Diagnose navigation, diagnose scoring and feedback, guided-lesson resume across a
// reload, production-host gating (a non-preview hostname with a stubbed signed-in session), progress rows and
// analytics events written through that stub, WebGL fallback, reduced motion, landscape/tablet/zoom layouts,
// keyboard operation, tap targets, overflow, console errors, load/transfer/heap baselines and WebGL cleanup
// between labs. Writes screenshots and results.json to <outDir>. No real Supabase project is contacted.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [outDir, pwDir, chromeExe] = process.argv.slice(2);
const SITE = fileURLToPath(new URL('../../../site/', import.meta.url));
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
const results = { local: LOCAL, coverage: 'Chrome (Chromium 1255) with device emulation; no physical devices, no Safari/WebKit engine', checks: [], perf: {} };
const check = (dev, name, ok, detail) => { results.checks.push({ device: dev, name, pass: !!ok, detail }); if (!ok) console.log('FAIL', dev, name, JSON.stringify(detail)); };

const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const DEVICES = {
  desktop: { viewport: { width: 1440, height: 900 } },
  iphone_se: { viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA_IPHONE },
  iphone_15: { viewport: { width: 393, height: 852 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA_IPHONE },
  android_small: { viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  phone_landscape: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA_IPHONE },
  zoom_200: { viewport: { width: 720, height: 450 }, deviceScaleFactor: 2 },   // a 1440x900 window at 200% browser zoom
};

// Signed-in Supabase stub for non-local hostnames: records every write so the test can check row shapes.
const stubClient = (signedIn) => `
window.__writes = [];
window.__signedIn = ${signedIn};
(function () {
  function q(table) {
    const b = { _t: table, _op: 'select' };
    const done = () => Promise.resolve({ data: b._op === 'select' ? (b._single ? null : []) : null, error: null });
    ['select', 'eq', 'like', 'order', 'limit'].forEach((m) => { b[m] = () => b; });
    b.maybeSingle = () => { b._single = true; return done(); };
    b.insert = (row) => { window.__writes.push({ table, op: 'insert', row }); b._op = 'insert'; return done(); };
    b.upsert = (row, o) => { window.__writes.push({ table, op: 'upsert', row, o }); b._op = 'upsert'; return done(); };
    b.then = (ok, bad) => done().then(ok, bad);
    return b;
  }
  window.apexSupabase = { from: q, auth: { getSession: async () => ({ data: { session: window.__signedIn ? { user: { id: '11111111-1111-4111-8111-111111111111' } } : null } }) } };
})();`;

async function newPage(browser, opts, { stub = false, noWebGL = false, reducedMotion = false } = {}) {
  const ctx = await browser.newContext({ ...opts, reducedMotion: reducedMotion ? 'reduce' : 'no-preference' });
  // Always stubbed: the real client would send analytics_events rows to the production project.
  await ctx.route('**/portal-supabase.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: stubClient(stub) }));
  await ctx.route('**/supabase-js@2/**', (r) => r.fulfill({ contentType: 'text/javascript', body: '/* offline in tests */' }));
  if (noWebGL) await ctx.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/.test(type) ? null : orig.call(this, type, ...a); };
  });
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', (e) => errs.push(`pageerror: ${e.message}`));
  // ERR_ABORTED = a request cancelled by the next navigation (rapid page.goto), not a missing file.
  page.on('requestfailed', (r) => { if (!/fonts\.(googleapis|gstatic)/.test(r.url()) && !/ERR_ABORTED/.test(r.failure()?.errorText || '')) errs.push(`requestfailed: ${r.url()} ${r.failure()?.errorText}`); });
  let bytes = 0;
  page.on('response', async (r) => { try { const b = await r.body(); bytes += b.length; } catch { /* redirects */ } });
  return { ctx, page, errs, bytes: () => bytes };
}

const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const smallTargets = (page) => page.evaluate(() => [...document.querySelectorAll('a.hub-mode, a.hub-continue, button:not([hidden]), .lab-select, .quiz__choice span, .dx-open')]
  .filter((e) => e.offsetParent && getComputedStyle(e).visibility !== 'hidden').map((e) => ({ t: (e.textContent || '').trim().slice(0, 24), h: Math.round(e.getBoundingClientRect().height) })).filter((x) => x.h < 36));

const browser = await chromium.launch({ executablePath: chromeExe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--host-resolver-rules=MAP lab.apex.test 127.0.0.1`] });

// ------------------------------------------------------------------------------------------- 1. hub on every device
for (const [dev, opts] of Object.entries(DEVICES)) {
  const { ctx, page, errs } = await newPage(browser, opts);
  const t0 = Date.now();
  await page.goto(`${LOCAL}/systems-lab/`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  results.perf[`hub_ready_ms_${dev}`] = Date.now() - t0;
  const cards = await page.$$eval('.hub-lab', (e) => e.length);
  check(dev, 'hub lists both labs on a preview host', cards === 2, { cards });
  check(dev, 'hub: no horizontal overflow', (await overflow(page)) <= 1, await overflow(page));
  check(dev, 'hub: tap targets at least 36 px', (await smallTargets(page)).length === 0, await smallTargets(page));
  check(dev, 'hub: no continue card without saved activity', await page.$eval('#continue', (e) => e.hidden));
  check(dev, 'hub: planned labs are not links', await page.$$eval('#planned a', (a) => a.length) === 0);
  check(dev, 'hub: no console errors', errs.length === 0, errs.slice(0, 3));
  await page.screenshot({ path: path.join(outDir, `hub_${dev}.png`), fullPage: true });
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 2. production gating + writes
{
  const dev = 'desktop_prod_host';
  const { ctx, page, errs } = await newPage(browser, DEVICES.desktop, { stub: true });
  await page.goto(`${PROD_LIKE}/systems-lab/`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  const labs = await page.$$eval('.hub-lab__title a', (a) => a.map((x) => x.getAttribute('href')));
  check(dev, 'production host: only the released lab is linked', JSON.stringify(labs) === '["/systems-lab/pitot-static"]', labs);
  check(dev, 'production host: O-360 listed as in technical review, not linked', /Inside the Engine[\s\S]*In technical review/.test(await page.textContent('#planned')));
  const dx = await page.$$eval('a.hub-mode', (a) => a.map((x) => x.getAttribute('href')).filter((h) => h.includes('#diagnose')));
  check(dev, 'production host: only the released pitot Diagnose is linked', dx.length > 0 && dx.every((h) => h === '/systems-lab/pitot-static#diagnose'), dx);
  await page.screenshot({ path: path.join(outDir, 'hub_desktop_production_gating.png'), fullPage: true });
  await page.goto(`${PROD_LIKE}/systems-lab/pitot-static#diagnose`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  check(dev, 'production host: released pitot Diagnose tab visible and #diagnose opens it',
    !(await page.$eval('#t-diagnose', (e) => e.hidden)) && (await page.getAttribute('#t-diagnose', 'aria-selected')) === 'true');
  // a knowledge-check write keeps the v168 shape; a view marker is written; analytics carry profile_id
  await page.click('#t-check');
  await page.$$eval('#quiz fieldset', (fs) => fs.forEach((f) => f.querySelector('input[type=radio]')?.click()));
  await page.click('#quiz button[type=submit]');
  await page.waitForTimeout(300);
  const writes = await page.evaluate(() => window.__writes);
  const kc = writes.find((w) => w.table === 'systems_lab_attempts');
  check(dev, 'knowledge check row keeps the v168 shape', kc && kc.row.attempt_type === 'knowledge_check' && !('client_attempt_id' in kc.row), kc?.row);
  check(dev, 'lab view marker upserted', writes.some((w) => w.table === 'portal_lesson_progress' && w.row.lesson_id === 'lab-pitot-static'));
  const ev = writes.filter((w) => w.table === 'analytics_events').map((w) => w.row);
  const names = ev.map((e) => e.event_name);
  check(dev, 'analytics: opened + mode_entered + quiz_completed sent, each with profile_id', ['systems_lab_opened', 'systems_lab_mode_entered', 'systems_lab_quiz_completed'].every((n) => names.includes(n))
    && ev.every((e) => e.profile_id === '11111111-1111-4111-8111-111111111111'), names);
  await page.click('#t-lab'); await page.click('#t-check'); await page.click('#t-lab');
  const again = (await page.evaluate(() => window.__writes)).filter((w) => w.table === 'analytics_events' && w.row.event_name === 'systems_lab_mode_entered').length;
  // diagnose (opened by #diagnose now that it is released), check and explore: one event each, no repeats.
  check(dev, 'analytics: re-entering a mode does not send it again', again === 3, { mode_entered_events: again });
  check(dev, 'no task_evidence or readiness writes', !(await page.evaluate(() => window.__writes)).some((w) => /evidence|readiness/.test(w.table)));
  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 3. pitot diagnose + learn resume
for (const dev of ['desktop', 'iphone_15', 'android_small']) {
  const { ctx, page, errs } = await newPage(browser, DEVICES[dev], { stub: true });
  // stubbed session on the local (preview) host: writes recorded, draft content visible
  await page.goto(`${LOCAL}/systems-lab/pitot-static#diagnose`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  await page.waitForSelector('.dx-open');
  check(dev, 'pitot #diagnose opens the Diagnose tab', (await page.getAttribute('#t-diagnose', 'aria-selected')) === 'true');
  const tabBox = await page.evaluate(() => { const t = document.getElementById('t-diagnose').getBoundingClientRect(), b = document.querySelector('.lab-tabs').getBoundingClientRect(); return { tl: t.left, tr: t.right, bl: b.left, br: b.right }; });
  check(dev, 'selected tab is scrolled fully into view in the tab bar', tabBox.tl >= tabBox.bl - 1 && tabBox.tr <= tabBox.br + 1, tabBox);
  await page.screenshot({ path: path.join(outDir, `pitot_diagnose_list_${dev}.png`) });
  const file = await page.evaluate(async () => (await fetch('/systems-lab/content/pitot-static-diagnose.json')).json());
  const sc = file.scenarios.find((s) => s.id === 'ps-dx-02');
  await page.click(`.dx-open[aria-describedby="dx-obj-ps-dx-02"]`);
  await page.waitForSelector('.dx-form');
  const snap = await page.evaluate(() => APEX_LAB.snapshot());
  check(dev, 'scenario setup drives the simulator (trapped pitot, ASI high in the climb)', snap.mode === 'pitot_and_drain_blocked' && snap.indicated.asi_kt > snap.actual.kcas + 30, { ind: snap.indicated.asi_kt, act: snap.actual.kcas });
  // wrong (plausible) first answer, best second answer
  const plaus = sc.steps[0].choices.find((c) => c.verdict === 'plausible').id;
  const best2 = sc.steps[1].choices.find((c) => c.verdict === 'best').id;
  await page.click(`input[name="ps-dx-02-${sc.steps[0].id}"][value="${plaus}"] + span`);
  await page.click(`input[name="ps-dx-02-${sc.steps[1].id}"][value="${best2}"] + span`);
  await page.click('.dx-form button[type=submit]');
  const res = await page.textContent('.dx-result');
  check(dev, 'scenario scored 1 of 2 with plausible-answer feedback and debrief', /1 of 2/.test(res) && /Telling the possibilities apart/.test(res)
    && /Reasonable, but not the best/.test(await page.textContent(`#ps-dx-02-${sc.steps[0].id}-fb`)), res.slice(0, 80));
  await page.screenshot({ path: path.join(outDir, `pitot_diagnose_feedback_${dev}.png`), fullPage: dev === 'desktop' });
  check(dev, 'no stray "null"/"undefined" text in a scenario', !/(null|undefined)/.test(await page.innerText('.dx-run')));
  await page.waitForTimeout(200);
  const w = (await page.evaluate(() => window.__writes)).find((x) => x.row?.attempt_type === 'diagnostic_scenario');
  check(dev, 'scenario attempt row: item id, idempotency key, verdicts', w && w.row.item_id === 'ps-dx-02' && /^[0-9a-f-]{36}$/.test(w.row.client_attempt_id) && w.row.results[0].verdict === 'plausible' && w.row.passed === false, w?.row);
  // keyboard: the whole scenario can be answered without a pointer
  await page.click('.dx-form .quiz__actions .lab-btn--ghost');   // Try again -> fresh form
  await page.waitForSelector('.dx-form');
  await page.focus(`input[name="ps-dx-02-${sc.steps[0].id}"]`);
  await page.keyboard.press('Space');
  check(dev, 'diagnose answers are keyboard operable', await page.$eval(`input[name="ps-dx-02-${sc.steps[0].id}"]:checked`, () => true).catch(() => false));
  check(dev, 'diagnose: tap targets at least 36 px', (await smallTargets(page)).length === 0, await smallTargets(page));
  check(dev, 'diagnose: no horizontal overflow', (await overflow(page)) <= 1);

  // Learn: go to step 4, reload, expect resume (local fallback: the stub returns no server row)
  await page.click('#t-guided');
  await page.waitForSelector('.guide__title:not(:empty)');
  for (let i = 0; i < 3; i++) await page.click('.guide__nav .lab-btn--primary');
  const lessonWrite = (await page.evaluate(() => window.__writes)).filter((x) => x.row?.lesson_id === 'lab-pitot-static/guided').pop();
  check(dev, 'lesson position saved with step index and content version', lessonWrite && lessonWrite.row.step_index === 3 && lessonWrite.row.content_version && lessonWrite.o?.onConflict === 'profile_id,lesson_id', lessonWrite?.row);
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  await page.click('#t-guided');
  await page.waitForSelector('#guide-resume:not([hidden])');
  check(dev, 'returning student resumes at step 4', /step 4 of 8/.test(await page.textContent('#guide-resume')) && (await page.getAttribute('.guide__progress', 'aria-valuenow')) === '4');
  await page.screenshot({ path: path.join(outDir, `pitot_learn_resumed_${dev}.png`) });
  const resumedEv = (await page.evaluate(() => window.__writes)).some((x) => x.row?.event_name === 'systems_lab_lesson_resumed');
  check(dev, 'lesson_resumed event sent', resumedEv);
  for (let i = 0; i < 4; i++) await page.click('.guide__nav .lab-btn--primary');
  const fin = (await page.evaluate(() => window.__writes)).filter((x) => x.row?.lesson_id === 'lab-pitot-static/guided').pop();
  check(dev, 'reaching the last step records completion', fin.row.completed === true && fin.row.step_index === 7);
  await page.click('.guide__nav .lab-btn--ghost');    // back one step
  const back = (await page.evaluate(() => window.__writes)).filter((x) => x.row?.lesson_id === 'lab-pitot-static/guided').pop();
  check(dev, 'going back after completion keeps it complete (idempotent)', back.row.completed === true && back.row.step_index === 6);
  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 4. engine: diagnose, pinned viewport, part list
for (const dev of ['desktop', 'iphone_se', 'iphone_15', 'tablet', 'phone_landscape']) {
  const { ctx, page, errs } = await newPage(browser, DEVICES[dev]);
  await page.goto(`${LOCAL}/systems-lab/o360-engine`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
  check(dev, 'engine: no horizontal overflow', (await overflow(page)) <= 1);
  await page.selectOption('#part-select', 'crank');
  check(dev, 'part list shows function, relationships and source', /Crankshaft/.test(await page.textContent('#part-title')) && !(await page.$eval('#part-rel', (e) => e.hidden)) && /Source/.test(await page.textContent('#part-src')));
  await page.screenshot({ path: path.join(outDir, `engine_explore_${dev}.png`) });
  await page.click('#t-diagnose');
  await page.click('.dx-open[aria-describedby="dx-obj-o3-dx-02"]');
  await page.waitForSelector('.dx-form');
  const st = await page.evaluate(() => APEX_O360.state());
  check(dev, 'engine scenario: no stray "null"/"undefined" text', !/(null|undefined)/.test(await page.innerText('.dx-run')));
  check(dev, 'engine scenario sets crank 370 (cyl 3 compressing)', Math.round(st.crank_deg) === 370 && st.cylinders.find((c) => c.cylinder === 3).phase === 'compression');
  if (DEVICES[dev].isMobile && DEVICES[dev].viewport.height > DEVICES[dev].viewport.width && DEVICES[dev].viewport.width < 980) {
    check(dev, 'engine pinned while answering a scenario (portrait)', await page.$eval('.o360-stage', (e) => getComputedStyle(e).position === 'sticky'));
    // Scroll the reading position down to the questions: the engine must still be on screen above them.
    await page.$eval('.dx-form legend', (e) => e.scrollIntoView({ block: 'end', behavior: 'instant' }));
    await page.waitForTimeout(150);
    const g = await page.evaluate(() => ({ viewer: document.querySelector('.o360-viewer').getBoundingClientRect(), q: document.querySelector('.dx-form legend').getBoundingClientRect(), h: innerHeight }));
    check(dev, 'engine stays on screen above the question prompt while scrolled to it', g.viewer.top >= 0 && g.viewer.bottom <= g.q.top + 1 && g.q.bottom <= g.h + 1, { vt: g.viewer.top, vb: g.viewer.bottom, qt: g.q.top, qb: g.q.bottom, h: g.h });
  }
  if (dev === 'phone_landscape') check(dev, 'landscape: engine not pinned (no room)', await page.$eval('.o360-viewer', (e) => getComputedStyle(e).position !== 'sticky'));
  await page.screenshot({ path: path.join(outDir, `engine_diagnose_${dev}.png`) });
  await page.click('#t-guided');
  await page.waitForSelector('.guide__title:not(:empty)');
  await page.screenshot({ path: path.join(outDir, `engine_learn_${dev}.png`) });
  check(dev, 'engine: tap targets at least 36 px', (await smallTargets(page)).length === 0, await smallTargets(page));
  check(dev, 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 5. no WebGL, reduced motion, zoom
{
  const { ctx, page, errs } = await newPage(browser, DEVICES.iphone_15, { noWebGL: true });
  await page.goto(`${LOCAL}/systems-lab/o360-engine`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  check('iphone_15_nowebgl', 'engine without WebGL: text mode, transport still drives the stroke panel',
    (await page.getAttribute('body', 'data-webgl')) === 'unavailable' && /3-D view unavailable/.test(await page.textContent('#viewer-status')));
  await page.click('#btn-play'); await page.click('#btn-play');
  await page.$eval('#crank', (e) => { e.value = '450'; e.dispatchEvent(new Event('input', { bubbles: true })); });
  check('iphone_15_nowebgl', 'stroke panel follows the crank without 3-D', /Power/i.test(await page.textContent('#phase-title')));
  await page.screenshot({ path: path.join(outDir, 'engine_no_webgl_iphone_15.png') });
  await page.goto(`${LOCAL}/systems-lab/pitot-static`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  check('iphone_15_nowebgl', 'pitot without WebGL: text alternative lists what the model shows', (await page.$$eval('#viewer-status li', (l) => l.length)) >= 2);
  await page.screenshot({ path: path.join(outDir, 'pitot_no_webgl_iphone_15.png') });
  check('iphone_15_nowebgl', 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}
{
  const { ctx, page } = await newPage(browser, DEVICES.desktop, { reducedMotion: true });
  await page.goto(`${LOCAL}/systems-lab/o360-engine`);
  await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
  const a = await page.textContent('#crank-out'); await page.waitForTimeout(800); const b = await page.textContent('#crank-out');
  check('desktop_reduced_motion', 'reduced motion: engine does not autoplay', a === b && (await page.textContent('#btn-play')).trim() === 'Play', { a, b });
  await ctx.close();
}
{
  const { ctx, page, errs } = await newPage(browser, DEVICES.zoom_200);
  for (const url of ['/systems-lab/', '/systems-lab/pitot-static#learn', '/systems-lab/o360-engine']) {
    await page.goto(`${LOCAL}${url}`);
    await page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 20000 });
    check('zoom_200', `200% zoom: no horizontal overflow on ${url}`, (await overflow(page)) <= 1, await overflow(page));
  }
  await page.screenshot({ path: path.join(outDir, 'engine_zoom_200.png') });
  check('zoom_200', 'no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ------------------------------------------------------------------------------------------- 6. performance baseline + cleanup
{
  // Transfer per lab in a fresh (cold-cache) context: encoded bytes on the wire, largest resources listed.
  for (const [name, url] of [['hub', '/systems-lab/'], ['pitot', '/systems-lab/pitot-static'], ['engine', '/systems-lab/o360-engine']]) {
    const c = await newPage(browser, DEVICES.desktop);
    const net = await c.ctx.newCDPSession(c.page);
    await net.send('Network.enable');
    const urls = {}, sizes = {};
    net.on('Network.responseReceived', (e) => { urls[e.requestId] = e.response.url; });
    net.on('Network.loadingFinished', (e) => { sizes[e.requestId] = e.encodedDataLength; });
    const t0 = Date.now();
    await c.page.goto(`${LOCAL}${url}`);
    await c.page.waitForFunction(() => document.body.dataset.ready === 'true', null, { timeout: 30000 });
    if (name === 'pitot') await c.page.waitForSelector('#viewer-status', { state: 'hidden', timeout: 30000 });   // 3-D model loaded
    const ready = Date.now() - t0;
    await c.page.waitForTimeout(500);
    const rows = Object.entries(sizes).map(([id, b]) => [urls[id]?.replace(LOCAL, '') || id, b]).sort((a, b) => b[1] - a[1]);
    const local = rows.filter(([u]) => u.startsWith('/'));
    results.perf[`${name}_cold`] = { ready_ms: ready, same_origin_kb: Math.round(local.reduce((a, [, b]) => a + b, 0) / 1024),
      requests: local.length, largest: local.slice(0, 4).map(([u, b]) => `${u} ${Math.round(b / 1024)} KB`) };
    await c.ctx.close();
  }
  const { ctx, page } = await newPage(browser, DEVICES.desktop);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = await cdp.send('Performance.getMetrics'); return Math.round(m.metrics.find((x) => x.name === 'JSHeapUsedSize').value / 1e6 * 10) / 10; };
  const heaps = [];
  for (let i = 0; i < 4; i++) {
    await page.goto(`${LOCAL}/systems-lab/pitot-static`); await page.waitForFunction(() => document.body.dataset.ready === 'true');
    await page.goto(`${LOCAL}/systems-lab/o360-engine`); await page.waitForFunction(() => document.body.dataset.ready === 'true');
    heaps.push(await heap());
  }
  results.perf.js_heap_mb_after_each_round_trip = heaps;
  check('desktop', 'JS heap does not grow across 4 lab round trips (< 25% growth)', heaps[3] <= heaps[0] * 1.25, heaps);
  // the portal itself must not load three.js or any lab asset
  const portalReqs = [];
  page.on('request', (r) => portalReqs.push(r.url()));
  await page.goto(`${LOCAL}/portal.html`).catch(() => {});
  await page.waitForTimeout(1000);
  check('desktop', 'portal page loads no three.js or lab packages', !portalReqs.some((u) => /three|systems-lab\/(packages|lib)/.test(u)), portalReqs.filter((u) => /systems-lab|three/.test(u)));
  await ctx.close();
}

await browser.close();
server.close();
const failed = results.checks.filter((c) => !c.pass);
fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
console.log(JSON.stringify({ total: results.checks.length, passed: results.checks.length - failed.length, failed: failed.length }), JSON.stringify(results.perf));
process.exit(failed.length ? 1 : 0);
