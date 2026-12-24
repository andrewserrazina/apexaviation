// Cloudflare Pages must run the repository-root build and publish its generated dist/ directory.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = path.join(ROOT, 'site');
const DIST = path.join(ROOT, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const file = path.join(dir, entry.name);
  return entry.isDirectory() ? walk(file, base) : [path.relative(base, file).split(path.sep).join('/')];
});

const excluded = [
  'systems-lab/content/pitot-static-diagnose.json',
  'systems-lab/content/o360-four-stroke-diagnose.json',
  'systems-lab/packages/o360-engine/0.1.1/manifest.json',
];

test('repository build delegates to the controlled packager and writes dist', () => {
  assert.equal(pkg.scripts.build, 'node scripts/systems-lab/package-site.mjs --src site --out dist');
  assert.equal(pkg.scripts['build:systems-lab'], `${pkg.scripts.build} --channel production`);
  assert.ok(fs.existsSync(path.join(DIST, 'index.html')), 'Cloudflare publish output must contain the site');
});

test('dist excludes the three raw-source files and retains release evidence', () => {
  const distFiles = walk(DIST);
  for (const file of excluded) assert.ok(!distFiles.includes(file), `${file} must not be published`);

  const registry = JSON.parse(fs.readFileSync(path.join(DIST, 'systems-lab/content/labs.json'), 'utf8'));
  assert.equal(registry.channel, 'production');
  assert.equal(registry.packaging, undefined);
  assert.deepEqual(registry.labs.map((lab) => lab.id), ['pitot-static', 'o360-four-stroke']);
  assert.deepEqual(Object.keys(registry.labs[0].modes), ['explore', 'learn', 'check']);
  assert.deepEqual(Object.keys(registry.labs[1].modes), ['explore', 'learn', 'check', 'diagnose']);

  const expectedHashes = {
    'systems-lab/content/pitot-static-lesson.json': '877dd6ae018e00a7bda59c5e191713e36f9303788ff4b581b80dcde0cee597e5',
    'systems-lab/content/o360-four-stroke-lesson.json': 'ae0675f4e542289a48421ecc916076c29e5ef441418480264f0b9f1a3df1d6fa',
  };
  for (const [file, expected] of Object.entries(expectedHashes)) {
    assert.equal(createHash('sha256').update(fs.readFileSync(path.join(DIST, file))).digest('hex'), expected, file);
  }

  const unrelated = ['index.html', 'pages.css', 'systems-lab/index.html', 'systems-lab/pitot-static.html'];
  for (const file of unrelated) {
    assert.deepEqual(fs.readFileSync(path.join(DIST, file)), fs.readFileSync(path.join(SITE, file)), `${file} changed`);
  }
});