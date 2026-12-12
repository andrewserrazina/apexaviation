// Release packaging (scripts/systems-lab/package-site.mjs): the production artifact contains only released lab
// content, previews keep everything, and owner-approved instructional content has not drifted since approval.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageSite, resolveChannel, productionAllowlist, productionRegistry } from '../../scripts/systems-lab/package-site.mjs';
import { buildHubModel } from '../../site/systems-lab/hub.js';
import { approvalDigest } from './tools/approval-digest.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = path.join(ROOT, 'site');
const LAB = path.join(SITE, 'systems-lab');
const registry = JSON.parse(fs.readFileSync(path.join(LAB, 'content/labs.json'), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-pkg-'));
const PROD = path.join(tmp, 'prod');
const PREVIEW = path.join(tmp, 'preview');
const prodReport = packageSite({ src: SITE, out: PROD, channel: 'production' });
packageSite({ src: SITE, out: PREVIEW, channel: 'preview' });

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
});
const srcFiles = walk(SITE);
const prodFiles = walk(PROD);

// What is unreleased today. If a lab or mode is promoted, this list shrinks in the same commit.
const UNRELEASED = [
  'systems-lab/content/pitot-static-diagnose.json',
  'systems-lab/content/o360-four-stroke-components.json',
  'systems-lab/content/o360-four-stroke-diagnose.json',
  'systems-lab/content/o360-four-stroke-lesson.json',
  'systems-lab/o360-engine.html',
  'systems-lab/o360-app.js',
  'systems-lab/o360.css',
  'systems-lab/lib/o360-cycle.js',
  'systems-lab/lib/engine3d.js',
  'systems-lab/packages/o360-engine/0.1.1/manifest.json',
  'systems-lab/content/o360-four-stroke-callouts.json',   // LAB002-R3 draft callouts: preview only
];

test('channel: Cloudflare main is production, other branches preview, and no signal means production', () => {
  assert.equal(resolveChannel({ env: { CF_PAGES_BRANCH: 'main' } }), 'production');
  assert.equal(resolveChannel({ env: { CF_PAGES_BRANCH: 'claude/systems-lab-v0.2' } }), 'preview');
  assert.equal(resolveChannel({ env: {} }), 'production');
  assert.equal(resolveChannel({ arg: 'preview', env: { CF_PAGES_BRANCH: 'main' } }), 'preview');
  assert.throws(() => resolveChannel({ env: { SYSTEMS_LAB_CHANNEL: 'staging' } }), /unknown channel/);
});

test('production artifact leaves out exactly the unreleased lab files', () => {
  assert.deepEqual([...prodReport.excluded].sort(), [...UNRELEASED].sort());
  for (const f of UNRELEASED) assert.ok(!fs.existsSync(path.join(PROD, f)), `${f} must not be in production`);
  assert.equal(prodFiles.length, srcFiles.length - UNRELEASED.length);
});

test('production artifact keeps every approved pitot-static file and the framework', () => {
  const { keep } = productionAllowlist(registry);
  for (const k of keep) {
    const hit = prodFiles.some((f) => (k.endsWith('/') ? f.startsWith(`systems-lab/${k}`) : f === `systems-lab/${k}`));
    assert.ok(hit, `${k} missing from production`);
  }
  for (const f of ['systems-lab/pitot-static.html', 'systems-lab/app.js', 'systems-lab/content/pitot-static-lesson.json',
    'systems-lab/packages/pitot-static/0.1.0/model/pa28-140.glb', 'systems-lab/index.html']) assert.ok(prodFiles.includes(f), f);
});

test('everything outside the lab is byte-identical; _redirects only gains the hub redirects before the catch-all', () => {
  for (const f of prodFiles.filter((x) => !x.startsWith('systems-lab/') && x !== '_redirects')) {
    assert.ok(fs.readFileSync(path.join(PROD, f)).equals(fs.readFileSync(path.join(SITE, f))), `${f} changed`);
  }
  const src = fs.readFileSync(path.join(SITE, '_redirects'), 'utf8').split(/\r?\n/);
  const out = fs.readFileSync(path.join(PROD, '_redirects'), 'utf8').split(/\r?\n/);
  const added = out.filter((l) => !src.includes(l));
  assert.deepEqual(added, ['# Systems Lab release packager: labs not released to production redirect to the hub.',
    '/systems-lab/o360-engine  /systems-lab/  302', '/systems-lab/o360-engine.html  /systems-lab/  302']);
  assert.ok(out.indexOf(added[1]) < out.findIndex((l) => /^\/\*\s/.test(l)), 'redirect must precede the /* catch-all');
});

test('no text from an excluded file appears anywhere in the production artifact', () => {
  const strings = new Set();
  const collect = (v) => {
    if (typeof v === 'string') { if (v.length >= 40) strings.add(v); } else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  for (const f of UNRELEASED.filter((x) => x.endsWith('.json'))) collect(JSON.parse(fs.readFileSync(path.join(SITE, f), 'utf8')));
  assert.ok(strings.size > 100, 'expected a substantial sample of draft text');
  const texts = prodFiles.filter((f) => /\.(html|js|json|css|txt|xml|md)$/.test(f)).map((f) => [f, fs.readFileSync(path.join(PROD, f), 'utf8')]);
  for (const s of strings) for (const [f, t] of texts) assert.ok(!t.includes(s), `${f} contains excluded text: ${s.slice(0, 60)}`);
});

test('production registry: only released labs and modes; the engine shows as in review, unlinked', () => {
  const prodRegistry = JSON.parse(fs.readFileSync(path.join(PROD, 'systems-lab/content/labs.json'), 'utf8'));
  assert.deepEqual(prodRegistry, productionRegistry(registry));
  assert.equal(prodRegistry.channel, 'production');
  assert.equal(prodRegistry.packaging, undefined);
  const [pitot, engine] = prodRegistry.labs;
  assert.deepEqual(Object.keys(pitot.modes), ['explore', 'learn', 'check']);
  assert.deepEqual(engine, { id: 'o360-four-stroke', number: '002', title: 'Inside the Engine', summary: registry.labs[1].summary, status: 'review', modes: {} });
  assert.ok(!JSON.stringify(prodRegistry).includes('diagnose.json'));
  // On any host, including *.pages.dev where drafts would otherwise show, the hub links only pitot-static.
  for (const ctx of [{ preview: false }, { preview: true }]) {
    const model = buildHubModel(prodRegistry, { lessonRows: [], attempts: [] }, ctx, {});
    assert.deepEqual(model.labs.map((l) => l.lab.id), ['pitot-static']);
    assert.deepEqual(model.labs[0].modes, ['explore', 'learn', 'check']);
    assert.deepEqual(model.unlisted.map((l) => l.lab.id), ['o360-four-stroke']);
    assert.equal(model.challenges.length, 0);
  }
});

test('preview artifact is the full source tree, byte for byte', () => {
  const previewFiles = walk(PREVIEW);
  assert.deepEqual(previewFiles.sort(), [...srcFiles].sort());
  for (const f of previewFiles) assert.ok(fs.readFileSync(path.join(PREVIEW, f)).equals(fs.readFileSync(path.join(SITE, f))), f);
});

test('packager fails closed on an allowlisted file that does not exist or an import of an excluded file', () => {
  const broken = structuredClone(registry);
  broken.labs[0].assets = [...broken.labs[0].assets, 'lib/missing.js'];
  const fixture = path.join(tmp, 'fixture');
  fs.cpSync(SITE, fixture, { recursive: true });
  fs.writeFileSync(path.join(fixture, 'systems-lab/content/labs.json'), JSON.stringify(broken));
  assert.throws(() => packageSite({ src: fixture, out: path.join(tmp, 'x'), channel: 'production' }), /allowlisted asset not found: lib\/missing\.js/);
  fs.writeFileSync(path.join(fixture, 'systems-lab/content/labs.json'), JSON.stringify(registry));
  fs.appendFileSync(path.join(fixture, 'systems-lab/hub.js'), "\nimport('./lib/engine3d.js');\n");
  assert.throws(() => packageSite({ src: fixture, out: path.join(tmp, 'y'), channel: 'production' }), /hub\.js refers to lib\/engine3d\.js/);
  assert.throws(() => packageSite({ src: SITE, out: path.join(SITE, 'dist'), channel: 'production' }), /outside --src/);
});

test('owner-approved instructional content is unchanged since approval (docs/systems-lab-v0.2/instructor-approval-record.json)', () => {
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/instructor-approval-record.json'), 'utf8'));
  assert.equal(record.decision, 'approve');
  assert.equal(record.approver.role, 'owner');
  assert.match(record.source, /did not perform.*independent technical review/);
  for (const c of record.content) {
    const now = approvalDigest(c.file, JSON.parse(fs.readFileSync(path.join(ROOT, c.file), 'utf8')));
    assert.equal(now, c.content_sha256, `${c.file}: instructional content changed after approval; re-review required`);
  }
});
