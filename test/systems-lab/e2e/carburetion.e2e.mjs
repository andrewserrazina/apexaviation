// Systems Lab 003 review candidate: drives the real page on this machine, checks it and saves screenshots.
//
//   node test/systems-lab/e2e/carburetion.e2e.mjs [outDir] [playwright-core dir] [chrome.exe]
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { startBrowser } from './carburetion-browser.mjs';

const lab = await startBrowser();
let checks = 0;
const check = (ok, message) => { assert.ok(ok, message); checks++; };

async function open(viewport, { noWebGL = false } = {}) {
  const context = await lab.browser.newContext({ viewport, reducedMotion: 'reduce' });
  await context.route('**/fonts.googleapis.com/**', (r) => r.fulfill({ contentType: 'text/css', body: '' }));
  if (noWebGL) await context.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/.test(kind) ? null : original.call(this, kind, ...rest); };
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(lab.url);
  await page.waitForFunction(() => window.APEX_CARB?.ready);
  return { context, page, errors };
}

const act = (page, actions) => page.evaluate((a) => window.APEX_CARB.runActions(a), actions);
const view = (page) => page.evaluate(() => window.APEX_CARB.view());
const ICED = [{ reset: true }, { set: { condition: 'serious' } }, { run: 12000 }, { pause: true }];

try {
  for (const [device, viewport] of [['desktop', { width: 1280, height: 900 }], ['phone', { width: 390, height: 844 }]]) {
    const { context, page, errors } = await open(viewport);
    const shot = (name, fullPage = true) => page.screenshot({ path: path.join(lab.outDir, `${device}-${name}.png`), fullPage });
    const noOverflow = async (where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `${device} ${where}: horizontal overflow`);

    await act(page, [{ reset: true }, { pause: true }]);
    check(await page.isVisible('#carb-canvas'), `${device}: 3-D view is shown`);
    check(await page.locator('#carb-labels span:visible').count() >= 5, `${device}: parts are labelled on the model`);
    check(await page.evaluate(() => {
      const box = document.querySelector('#carb-canvas').getBoundingClientRect();
      return [...document.querySelectorAll('#carb-labels span:not([hidden])')].every((s) => {
        const r = s.getBoundingClientRect();
        return r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      });
    }), `${device}: every label stays inside the view`);
    await noOverflow('explore');
    await shot('01-explore-cutaway-3d');
    await page.evaluate(() => window.APEX_CARB.setMode('exterior'));
    await shot('02-explore-exterior-3d');
    await page.evaluate(() => { window.APEX_CARB.setMode('cutaway'); window.APEX_CARB.select('venturi'); });
    check((await page.textContent('#selected-name')).includes('Venturi'), `${device}: the selected part is named under the view`);
    check(await page.isVisible('#btn-view'), `${device}: the 3-D view can be put back`);
    await page.evaluate(() => window.APEX_CARB.setRender('diagram'));
    check(await page.locator('#carb-diagram [data-caption]').count() === 1, `${device}: the selected part is named on the diagram`);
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

    // With the throttle in use, the drawing and its readings must still be on screen.
    await page.locator('#throttle').evaluate((el) => el.scrollIntoView({ block: 'end' }));
    await page.locator('#throttle').focus();
    await page.keyboard.press('End');
    const onScreen = await page.evaluate(() => {
      const inside = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return r.bottom > 64 && r.top < window.innerHeight; };
      return { throttle: inside('#throttle'), hud: inside('#hud') };
    });
    check(onScreen.throttle, `${device}: throttle reachable`);
    if (device === 'phone') {
      check(onScreen.hud, 'phone: readings stay pinned while the throttle is used');
      await shot('11-controls-with-view', false);
    }

    await page.locator('#btn-reset').evaluate((el) => el.scrollIntoView({ block: 'end' }));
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
  check(!(await page.isVisible('#carb-labels')), 'no 3-D labels over the fallback');
  await page.screenshot({ path: path.join(lab.outDir, 'phone-10-no-webgl.png'), fullPage: true });
  check(errors.length === 0, `no-WebGL console errors: ${errors.join(' | ')}`);
  await context.close();

  // One sheet of every screenshot just taken, for a quick look.
  const shots = fs.readdirSync(lab.outDir).filter((f) => /^(desktop|phone)-.*\.png$/.test(f)).sort();
  const sheet = await lab.browser.newPage({ viewport: { width: 1200, height: 800 } });
  const figure = (f) => `<figure style="margin:0"><img src="data:image/png;base64,${fs.readFileSync(path.join(lab.outDir, f)).toString('base64')}" style="width:100%;height:280px;object-fit:contain;object-position:top"><figcaption>${f}</figcaption></figure>`;
  await sheet.setContent(`<body style="margin:0;padding:8px;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:8px;background:#0B1F3A;color:#fff;font:11px sans-serif">${shots.map(figure).join('')}</body>`);
  await sheet.screenshot({ path: path.join(lab.outDir, 'contact-sheet.png'), fullPage: true });
  await sheet.close();
  console.log(`carburetion e2e: ${checks} checks passed, ${shots.length} screenshots and a contact sheet in ${lab.outDir}`);
} finally {
  await lab.close();
}
