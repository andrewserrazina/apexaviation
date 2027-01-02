// Systems Lab 003 review candidate: drives the real page on this machine, checks it and saves screenshots.
//
//   node test/systems-lab/e2e/carburetion.e2e.mjs <outDir> <playwright-core dir> <chrome.exe>
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createPreviewServer } from '../../../review-artifacts/sl003/serve.mjs';

const [outDir, pwDir, chromeExe] = process.argv.slice(2);
if (!outDir || !pwDir || !chromeExe) throw new Error('usage: carburetion.e2e.mjs <outDir> <playwright-core dir> <chrome.exe>');
const { chromium } = await import(pathToFileURL(path.join(pwDir, 'index.mjs')).href);
fs.mkdirSync(outDir, { recursive: true });

const server = createPreviewServer();
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const URL_ = `http://127.0.0.1:${server.address().port}/systems-lab/carburetion`;
const browser = await chromium.launch({ executablePath: chromeExe, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let checks = 0;
const check = (ok, message) => { assert.ok(ok, message); checks++; };

async function open(viewport, { noWebGL = false } = {}) {
  const context = await browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  if (noWebGL) await context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : original.call(this, kind, ...rest); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL_);
  await page.waitForFunction(() => window.APEX_CARB?.ready);
  return { context, page, errors };
}

const act = (page, actions) => page.evaluate((a) => window.APEX_CARB.runActions(a), actions);
const view = (page) => page.evaluate(() => window.APEX_CARB.view());
const ICED = [{ reset: true }, { set: { condition: 'serious' } }, { run: 12000 }, { pause: true }];

for (const [device, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
  const { context, page, errors } = await open(viewport);
  const shot = (name) => page.screenshot({ path: path.join(outDir, `${device}-${name}.png`), fullPage: true });
  const noOverflow = async (where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${device} ${where}: horizontal overflow`);

  await act(page, [{ reset: true }, { pause: true }]);
  await noOverflow('explore');
  await shot('01-explore-cutaway-3d');
  await page.evaluate(() => window.APEX_CARB.setMode('exterior'));
  await shot('02-explore-exterior-3d');
  await page.evaluate(() => { window.APEX_CARB.setMode('cutaway'); window.APEX_CARB.setRender('diagram'); });
  await shot('03-explore-diagram');
  await act(page, ICED);
  check((await view(page)).words.ice === 'forming', 'ice forms');
  await shot('04-icing');
  await act(page, [...ICED.slice(0, 3), { set: { carbHeat: true } }, { run: 800 }, { pause: true }]);
  check((await view(page)).words.engine === 'rough', 'heat on ice runs rough');
  await shot('05-carb-heat-melting');
  await act(page, [{ reset: true }, { set: { condition: 'serious' } }, { run: 40000 }, { pause: true }]);
  check((await view(page)).words.engine === 'stopped', 'severe ice stops the engine');
  await shot('06-engine-stopped');

  await page.click('#btn-reset');
  check((await view(page)).words.engine === 'running', 'Reset restores a running model');
  await page.click('#t-explore');
  await page.keyboard.press('ArrowRight');
  check(await page.isVisible('#p-learn'), 'arrow keys move between tabs');
  await noOverflow('learn');
  await shot('07-learn');
  await page.click('#t-check');
  check(await page.locator('#quiz fieldset').count() === 7, 'seven questions');
  await noOverflow('check');
  await shot('08-check');
  await page.click('#t-diagnose');
  await page.locator('#diagnose .dx-list button').first().click();
  await noOverflow('diagnose');
  await shot('09-diagnose');
  check(errors.length === 0, `${device} console errors: ${errors.join(' | ')}`);
  await context.close();
}

const { context, page, errors } = await open({ width: 390, height: 844 }, { noWebGL: true });
check(await page.isVisible('#carb-diagram svg'), 'diagram shown without WebGL');
check(await page.isVisible('#viewer-status'), 'fallback is explained');
await page.screenshot({ path: path.join(outDir, 'phone-10-no-webgl.png'), fullPage: true });
check(errors.length === 0, `no-WebGL console errors: ${errors.join(' | ')}`);
await context.close();

await browser.close();
server.close();
console.log(`carburetion e2e: ${checks} checks passed, screenshots in ${path.resolve(outDir)}`);
