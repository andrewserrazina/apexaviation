import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const siteRoot = new URL('../site/', import.meta.url);

async function readSiteFile(name) {
  return readFile(new URL(name, siteRoot), 'utf8');
}

test('Austin page keeps both mobile conversion paths persistently available', async () => {
  const html = await readSiteFile('flight-training-austin.html');
  const sticky = html.match(/<div class="home-sticky-cta austin-sticky-cta"[^>]*>([\s\S]*?)<\/div>/);

  assert.ok(sticky, 'Austin page should render the shared mobile sticky CTA component');
  assert.match(sticky[1], /href="#austin-waitlist"[^>]*data-aus-cta="sticky_waitlist"/);
  assert.match(sticky[1], /href="apex-advantage-private-instruction#book"[^>]*data-aus-cta="sticky_online"/);
  assert.match(sticky[1], />Waitlist<\/a>/);
  assert.match(sticky[1], />Online \$55\/hr<\/a>/);
});

test('Austin sticky CTA is constrained to mobile and preserves safe-area spacing', async () => {
  const css = await readSiteFile('styles.css');

  assert.match(css, /@media \(max-width: 720px\) \{[\s\S]*?\.home-sticky-cta\s*\{[\s\S]*?position:\s*fixed;[\s\S]*?bottom:\s*0;/);
  assert.match(css, /body:has\(\.home-sticky-cta\)\s*\{\s*padding-bottom:\s*68px;\s*\}/);
});
