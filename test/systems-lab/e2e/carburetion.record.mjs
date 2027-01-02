// Systems Lab 003 review candidate: one continuous screen recording of a person-paced session (about 76 seconds).
//
//   node test/systems-lab/e2e/carburetion.record.mjs [outDir] [playwright-core dir] [chrome.exe]
//
// Needs Playwright's own ffmpeg for capture (node <playwright-core dir>/cli.js install ffmpeg). If a system ffmpeg is
// on PATH (or in FFMPEG) the .webm is also converted to .mp4.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { startBrowser } from './carburetion-browser.mjs';

const size = { width: 1280, height: 720 };
const END_AT = 76;
const lab = await startBrowser();
try {
  const context = await lab.browser.newContext({ viewport: size, recordVideo: { dir: lab.outDir, size } });
  // A drawn pointer, so the viewer can see what is being used.
  await context.addInitScript(() => addEventListener('DOMContentLoaded', () => {
    const dot = document.body.appendChild(document.createElement('div'));
    dot.style.cssText = 'position:fixed;z-index:9999;width:18px;height:18px;margin:-9px;border-radius:50%;border:2px solid #F4B400;background:rgba(244,180,0,.35);pointer-events:none;left:-40px;top:-40px';
    addEventListener('pointermove', (e) => { dot.style.left = `${e.clientX}px`; dot.style.top = `${e.clientY}px`; }, true);
  }));
  const page = await context.newPage();
  const started = Date.now();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const until = (second) => page.waitForTimeout(Math.max(0, started + second * 1000 - Date.now()));

  await page.goto(lab.url);
  await page.waitForFunction(() => window.APEX_CARB?.ready);
  // The top bar and the mode tabs stay pinned over the page: anything above this line is covered by them.
  const clear = await page.evaluate(() => 64 + document.querySelector('.lab-tabs').offsetHeight + 8);
  const toTools = () => page.evaluate((top) => window.scrollTo({ top: document.querySelector('.carb-tools').getBoundingClientRect().top + window.scrollY - top, behavior: 'smooth' }), clear);

  async function press(selector) {
    const target = page.locator(selector).first();
    await target.scrollIntoViewIfNeeded();
    let box = await target.boundingBox();
    const isTab = selector.startsWith('#t-');
    if (!isTab && (box.y < clear || box.y + box.height > size.height)) {
      await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      box = await target.boundingBox();
    }
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 25 });
    await page.mouse.down();
    await page.waitForTimeout(90);
    await page.mouse.up();
  }
  async function slide(selector, fractions) {
    await page.evaluate(() => document.querySelector('#t-explore').click());
    await toTools();
    await page.waitForSelector(selector, { state: 'visible' });
    const box = await page.locator(selector).boundingBox();
    const value = Number(await page.locator(selector).inputValue()) / 100;
    const y = box.y + box.height / 2;
    const x = (f) => box.x + 9 + f * (box.width - 18);
    await page.mouse.move(x(value), y, { steps: 20 });
    await page.mouse.down();
    for (const f of fractions) { await page.mouse.move(x(f), y, { steps: 45 }); await page.waitForTimeout(900); }
    await page.mouse.up();
  }

  await toTools();
  await until(4);
  const canvas = await page.locator('#carb-canvas').boundingBox();     // turn the model by dragging it
  await page.mouse.move(canvas.x + canvas.width * 0.6, canvas.y + canvas.height * 0.55, { steps: 20 });
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width * 0.35, canvas.y + canvas.height * 0.5, { steps: 60 });
  await page.mouse.move(canvas.x + canvas.width * 0.62, canvas.y + canvas.height * 0.55, { steps: 60 });
  await page.mouse.up();
  await until(10);
  await press('#seg-view button[data-value="exterior"]');
  await until(14);
  await press('#seg-view button[data-value="cutaway"]');
  await until(16);
  await slide('#throttle', [0, 1, 0.6]);
  await until(26);
  await press('#part-list button[data-part="venturi"]');
  await toTools();
  await until(30);
  await press('#part-list button[data-part="float"]');
  await toTools();
  await until(34);
  await page.locator('#condition').focus();
  await page.selectOption('#condition', 'serious');                     // cool, very humid air: ice builds
  await until(45);
  await press('#carbHeat');                                             // rough first, then the passage clears
  await until(55);
  await press('#seg-render button[data-value="diagram"]');
  await until(59);
  await press('#btn-reset');
  await press('#t-learn');
  await until(62);
  await press('#guide button:has-text("Next")');
  await until(65);
  await press('#guide button:has-text("Next")');
  await until(68);
  await press('#t-diagnose');
  await press('#diagnose .dx-list button');
  await until(72);
  await press('#t-about');
  await until(END_AT);
  const seconds = (Date.now() - started) / 1000;

  const video = page.video();
  await context.close();                                                // finishes the file
  const webm = path.join(lab.outDir, 'interaction.webm');
  fs.rmSync(webm, { force: true });
  fs.renameSync(await video.path(), webm);
  assert.equal(errors.length, 0, `page errors: ${errors.join(' | ')}`);
  assert.ok(seconds >= 60 && seconds <= 90, `recording lasted ${seconds.toFixed(1)} s, outside 60 to 90`);
  console.log(`recorded ${webm} (${seconds.toFixed(1)} s, ${fs.statSync(webm).size} bytes)`);

  const mp4 = path.join(lab.outDir, 'interaction.mp4');
  const converted = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-y', '-i', webm, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4], { stdio: 'ignore' });
  if (converted.status === 0) { fs.rmSync(webm); console.log(`converted to ${mp4}`); }
  else console.log('ffmpeg not available: the .webm is the recording');
} finally {
  await lab.close();
}
