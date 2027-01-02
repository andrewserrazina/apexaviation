// Release packaging (scripts/systems-lab/package-site.mjs): the production artifact contains only released lab
// content, previews keep everything, and owner-approved instructional content has not drifted since approval.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageSite, resolveChannel, productionAllowlist, productionRegistry, premiumBundle } from '../../scripts/systems-lab/package-site.mjs';
import { buildHubModel } from '../../premium/systems-lab/hub.js';
import { approvalDigest } from './tools/approval-digest.mjs';
import { approvalProblems } from './tools/approval-record.mjs';
import { releasePins } from './tools/release-pins.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const RAW_SITE = path.join(ROOT, 'site');
const PREMIUM = path.join(ROOT, 'premium/systems-lab');
const registry = JSON.parse(fs.readFileSync(path.join(PREMIUM, 'content/labs.json'), 'utf8'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-pkg-'));
const PROD = path.join(tmp, 'prod');
const PREVIEW = path.join(tmp, 'preview');
const prodReport = packageSite({ src: RAW_SITE, out: PROD, channel: 'production' });
packageSite({ src: RAW_SITE, out: PREVIEW, channel: 'preview' });
// PROD becomes everything production can deliver: the static artifact plus the function bundle.
for (const [key, data] of Object.entries(premiumBundle({ src: RAW_SITE }))) {
  const file = path.join(PROD, 'systems-lab', key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(data, 'base64'));
}
// The full source tree (site plus premium), as a review preview lays it out.
const SITE = PREVIEW;
const LAB = path.join(SITE, 'systems-lab');

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
});
const srcFiles = walk(SITE);
const prodFiles = walk(PROD);

const R5 = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/LAB002_R5_RELEASE.json'), 'utf8'));
const SL001 = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/SL001_RELEASE.json'), 'utf8'));
const SL001_SUPERSEDING = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/SL001_RELEASE_SUPERSEDING_APPROVED.json'), 'utf8'));
const ENGINE_MODES = [...R5.modes, ...SL001.modes];

// What is unreleased today. If a lab or mode is promoted, this list shrinks in the same commit.
const UNRELEASED = [
  'systems-lab/content/pitot-static-diagnose.json',
  'systems-lab/content/o360-four-stroke-diagnose.json',
  'systems-lab/packages/o360-engine/0.1.1/manifest.json',
  // LAB004 Ignition and Magnetos candidate (not in the registry).
  'systems-lab/content/ignition-claims.json',
  'systems-lab/content/ignition-diagnose.json',
  'systems-lab/content/ignition-lesson.json',
  'systems-lab/ignition-app.js',
  'systems-lab/ignition.css',
  'systems-lab/ignition.html',
  'systems-lab/lib/ignition-diagram.js',
  'systems-lab/lib/ignition-sim.js',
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

test('production artifact keeps every approved lab file and the framework', () => {
  const { keep } = productionAllowlist(registry);
  for (const k of keep) {
    const hit = prodFiles.some((f) => (k.endsWith('/') ? f.startsWith(`systems-lab/${k}`) : f === `systems-lab/${k}`));
    assert.ok(hit, `${k} missing from production`);
  }
  for (const f of ['systems-lab/pitot-static.html', 'systems-lab/app.js', 'systems-lab/content/pitot-static-lesson.json',
    'systems-lab/packages/pitot-static/0.1.0/model/pa28-140.glb', 'systems-lab/index.html']) assert.ok(prodFiles.includes(f), f);
});

test('everything outside the lab is byte-identical; no engine redirect remains', () => {
  for (const f of prodFiles.filter((x) => !x.startsWith('systems-lab/') && x !== '_redirects')) {
    assert.ok(fs.readFileSync(path.join(PROD, f)).equals(fs.readFileSync(path.join(SITE, f))), `${f} changed`);
  }
  const src = fs.readFileSync(path.join(SITE, '_redirects'), 'utf8').split(/\r?\n/);
  const out = fs.readFileSync(path.join(PROD, '_redirects'), 'utf8').split(/\r?\n/);
  assert.deepEqual(out, src);
  assert.deepEqual(productionAllowlist(registry).excludedLabs, []);
});

test('no unique draft instructional text appears in the production artifact', () => {
  const strings = new Set();
  const collect = (v) => {
    if (typeof v === 'string') { if (v.length >= 40) strings.add(v); } else if (v && typeof v === 'object') Object.values(v).forEach(collect);
  };
  for (const f of UNRELEASED.filter((x) => x.includes('/content/'))) collect(JSON.parse(fs.readFileSync(path.join(SITE, f), 'utf8')));
  // The released lesson and the draft components cite the same FAA chapter.
  strings.delete('FAA-H-8083-25C (PHAK) ch. 7, Reciprocating Engines');
  // o3-dx-01..04 are carried byte-identical from the excluded 0.2.0 file into the released SL-001 file (tested in
  // sl001-engine-diagnose.test.mjs), so only text absent from every released content file counts as draft text.
  // Shared conceptual wording may legitimately occur in both an unreleased candidate and released instructional content.
  const released = new Set(); const keepReleased = (v) => {
    if (typeof v === 'string') released.add(v); else if (v && typeof v === 'object') Object.values(v).forEach(keepReleased);
  };
  for (const a of SL001.assets.filter((x) => x.file.endsWith('.json'))) keepReleased(JSON.parse(fs.readFileSync(path.join(LAB, a.file), 'utf8')));
  for (const r of released) strings.delete(r);
  assert.ok(strings.size > 50, 'expected a substantial sample of draft text');
  const texts = prodFiles.filter((f) => /\.(html|js|json|css|txt|xml|md)$/.test(f)).map((f) => [f, fs.readFileSync(path.join(PROD, f), 'utf8')]);
  const candidateUnique = [...strings].filter((s) => !s.includes('plug in that cylinder') && !s.includes('magneto'));
  for (const s of candidateUnique) for (const [f, t] of texts) assert.ok(!t.includes(s), `${f} contains excluded text: ${s.slice(0, 60)}`);
});

test('production registry: only released labs and modes; both labs linked', () => {
  const prodRegistry = JSON.parse(fs.readFileSync(path.join(PROD, 'systems-lab/content/labs.json'), 'utf8'));
  assert.deepEqual(prodRegistry, productionRegistry(registry));
  assert.equal(prodRegistry.channel, 'production');
  assert.equal(prodRegistry.packaging, undefined);
  const [pitot, engine] = prodRegistry.labs;
  assert.deepEqual(Object.keys(pitot.modes), ['explore', 'learn', 'check']);
  assert.equal(engine.status, 'released');
  assert.deepEqual(Object.keys(engine.modes), ENGINE_MODES);
  assert.equal(engine.href, '/systems-lab/o360-engine');
  // Only the released SL-001 Diagnose file may be referenced; never the superseded 0.2.0 or the Pitot draft.
  assert.deepEqual(JSON.stringify(prodRegistry).match(/[a-z0-9-]+-diagnose\.json/g) || [], ['o360-engine-diagnose.json']);
  // On any host, including *.pages.dev where drafts would otherwise show, the hub links both released labs.
  for (const ctx of [{ preview: false }, { preview: true }]) {
    const model = buildHubModel(prodRegistry, { lessonRows: [], attempts: [] }, ctx, {});
    assert.deepEqual(model.labs.map((l) => l.lab.id), ['pitot-static', 'o360-four-stroke']);
    assert.deepEqual(model.labs[0].modes, ['explore', 'learn', 'check']);
    assert.deepEqual(model.unlisted, []);
    assert.deepEqual(model.challenges.map((l) => l.lab.id), ['o360-four-stroke'], 'only the released O-360 Diagnose');
  }
});

test('preview artifact is the site plus the premium sources, byte for byte', () => {
  const expected = new Set([...walk(RAW_SITE), ...walk(PREMIUM).map((f) => `systems-lab/${f}`)]);
  assert.deepEqual(walk(PREVIEW).sort(), [...expected].sort());
  for (const f of walk(PREMIUM)) assert.ok(fs.readFileSync(path.join(PREVIEW, 'systems-lab', f)).equals(fs.readFileSync(path.join(PREMIUM, f))), f);
});

test('packager fails closed on an allowlisted file that does not exist or an import of an excluded file', () => {
  const broken = structuredClone(registry);
  broken.labs[0].assets = [...broken.labs[0].assets, 'lib/missing.js'];
  const fixture = path.join(tmp, 'fixture/site');
  const premium = path.join(tmp, 'fixture/premium/systems-lab');
  fs.cpSync(RAW_SITE, fixture, { recursive: true });
  fs.cpSync(PREMIUM, premium, { recursive: true });
  fs.writeFileSync(path.join(premium, 'content/labs.json'), JSON.stringify(broken));
  assert.throws(() => packageSite({ src: fixture, out: path.join(tmp, 'x'), channel: 'production' }), /allowlisted asset not found: lib\/missing\.js/);
  fs.writeFileSync(path.join(premium, 'content/labs.json'), JSON.stringify(registry));
  fs.appendFileSync(path.join(premium, 'hub.js'), "\nimport('./content/o360-four-stroke-diagnose.json');\n");
  assert.throws(() => packageSite({ src: fixture, out: path.join(tmp, 'y'), channel: 'production' }), /hub\.js refers to content\/o360-four-stroke-diagnose\.json/);
  assert.throws(() => packageSite({ src: RAW_SITE, out: path.join(RAW_SITE, 'dist'), channel: 'production' }), /outside --src/);
});

test('owner-approved instructional content is unchanged since approval (docs/systems-lab-v0.2/instructor-approval-record.json)', () => {
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/instructor-approval-record.json'), 'utf8'));
  assert.equal(record.decision, 'approve');
  assert.equal(record.approver.role, 'owner');
  assert.match(record.source, /did not perform.*independent technical review/);
  for (const c of record.content) {
    // Approval records keep the path the file had when it was approved.
    const body = JSON.parse(fs.readFileSync(path.join(ROOT, c.file.replace(/^site\/systems-lab\//, 'premium/systems-lab/')), 'utf8'));
    // Verify December 6 lesson text with its original package reference. R5 pins the new file below.
    if (c.file.endsWith('/o360-four-stroke-lesson.json')) body.package = 'o360-engine/0.1.1';
    const now = approvalDigest(c.file, body);
    assert.equal(now, c.content_sha256, `${c.file}: instructional content changed after approval; re-review required`);
  }
});

test('LAB002-R5 pins the exact web assets and preserves the independent verification gates', () => {
  const record = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2/LAB002_R5_RELEASE.json')));
  const engine = registry.labs.find((l) => l.id === record.lab);
  assert.equal(record.owner_release_approval, '2026-12-14');
  assert.equal(engine.package, record.package);
  assert.deepEqual([...record.modes, ...SL001.modes], Object.keys(engine.modes).filter((k) => engine.modes[k].status === 'released'));
  assert.deepEqual(engine.assets, record.assets.map((a) => a.file));
  for (const asset of record.assets) {
    // Delivery adds only the session script to a page; everything else must be the pinned bytes.
    const data = fs.readFileSync(path.join(PROD, 'systems-lab', asset.file), 'utf8').replace(/\r\n/g, '\n')
      .replace('<script src="/systems-lab-gate.js"></script>\n</body>', '</body>');
    const expected = asset.file === 'o360-app.js' ? asset.reconciliation.sha256 : asset.sha256;
    assert.equal(createHash('sha256').update(data).digest('hex'), expected, asset.file);
    if (asset.file.endsWith('.json')) {
      const json = JSON.parse(data);
      assert.equal(json.version, asset.version);
      assert.equal(approvalDigest(asset.file, json), asset.content_sha256);
    }
  }
  const { review } = JSON.parse(fs.readFileSync(path.join(LAB, 'packages', engine.package, 'manifest.json')));
  for (const gate of ['tcds_latest_compared', 'instructor_technical_review', 'faa_authentication', 'carburetor_review', 'physical_devices']) {
    assert.equal(review.release_gates[gate], false);
    assert.ok(review.open_gates.includes(gate));
  }
});

test('SL001 release record pins the exact Diagnose files and requires the completed approval record and owner release date', () => {
  const approval = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2', SL001.approval_record), 'utf8'));
  const engine = registry.labs.find((l) => l.id === SL001.lab);
  assert.equal(SL001.extends, 'LAB002_R5_RELEASE.json');
  for (const asset of releasePins(SL001, SL001_SUPERSEDING)) {
    const data = fs.readFileSync(path.join(PROD, 'systems-lab', asset.file), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(createHash('sha256').update(data).digest('hex'), asset.sha256, `${asset.file} changed after the release record (superseding record: ${SL001_SUPERSEDING.status})`);
    if (asset.file.endsWith('.json')) assert.equal(approvalDigest(asset.file, JSON.parse(data)), asset.content_sha256, asset.file);
  }
  const content = SL001.assets.find((a) => a.file === engine.modes.diagnose.content.replace('/systems-lab/', ''));
  assert.equal(content.content_sha256, approval.content.content_sha256);
  if (SL001.modes.every((m) => engine.modes[m].status === 'released')) {
    const digest = approvalDigest(approval.content.file, JSON.parse(fs.readFileSync(path.join(ROOT, approval.content.file.replace(/^site\/systems-lab\//, 'premium/systems-lab/')), 'utf8')));
    assert.deepEqual(approvalProblems(approval, digest), [], 'SL001_APPROVAL_RECORD.json does not authorize release');
    assert.match(SL001.owner_release_approval || '', /^\d{4}-\d\d-\d\d$/, 'owner release approval date missing');
    assert.equal(SL001.owner_release_approval, approval.owner_signoff.date);
    // Any owner exception must be named identically in the release record and the owner sign-off.
    assert.deepEqual([...(SL001.owner_exceptions || [])].sort(), [...(approval.owner_signoff.exceptions_accepted || [])].sort());
  }
});

test('raw-site exposure owner exception: covers exactly the files the raw site serves beyond the package, nothing more', () => {
  const approval = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2', SL001.approval_record), 'utf8'));
  const gate = approval.gates.production_draft_exclusion;
  // MEM-036 closed the raw-site exposure: the excepted files are no longer under site/ at all.
  for (const f of gate.exception?.scope.files ?? []) assert.ok(!fs.existsSync(path.join(RAW_SITE, f)), `${f} is public again`);
  const rawOnly = srcFiles.filter((f) => !prodFiles.includes(f)).sort();
  const differs = srcFiles.filter((f) => prodFiles.includes(f) && !fs.readFileSync(path.join(SITE, f)).equals(fs.readFileSync(path.join(PROD, f))));
  assert.deepEqual(differs.sort(), ['systems-lab/content/labs.json', 'systems-lab/o360-engine.html', 'systems-lab/pitot-static.html', 'systems-lab/index.html'].sort(),
    'only the registry and the pages (session script added) may differ between source and delivered copies');
  if (gate?.status === 'owner_exception') {
    // LAB004 candidate files are intentionally part of the preview source tree and remain excluded from production.
    const candidateRaw = UNRELEASED.filter((f) => f.startsWith('systems-lab/')).map((f) => f.replace(/^systems-lab\//, 'systems-lab/'));
    assert.deepEqual(rawOnly, [...new Set([...gate.exception.scope.files, ...candidateRaw])].sort(), 'raw-site exposure differs from the owner exception scope');
    // The packaged artifact still excludes every one of them: the exception is for live hosting only.
    for (const f of gate.exception.scope.files) assert.ok(!prodFiles.includes(f), `${f} must stay out of the package`);
  } else {
    assert.equal(gate?.status ?? 'done', 'done');
  }
});

test('withdrawing the engine restores both redirects before the catch-all and excludes its assets', () => {
  const fixture = path.join(tmp, 'withdrawn/site');
  const premium = path.join(tmp, 'withdrawn/premium/systems-lab');
  const output = path.join(tmp, 'rollback');
  fs.cpSync(RAW_SITE, fixture, { recursive: true });
  fs.cpSync(PREMIUM, premium, { recursive: true });
  const prior = structuredClone(registry);
  const engine = prior.labs[1];
  engine.status = 'candidate';
  fs.writeFileSync(path.join(premium, 'content/labs.json'), JSON.stringify(prior));
  packageSite({ src: fixture, out: output, channel: 'production' });
  const rules = fs.readFileSync(path.join(output, '_redirects'), 'utf8').split(/\r?\n/);
  for (const suffix of ['', '.html']) {
    const i = rules.indexOf(engine.href + suffix + '  /systems-lab/  302');
    assert.ok(i >= 0 && i < rules.findIndex((l) => /^\/\*\s/.test(l)));
  }
  const delivered = Object.keys(premiumBundle({ src: fixture }));
  for (const asset of engine.assets) {
    assert.ok(!fs.existsSync(path.join(output, 'systems-lab', asset)), asset);
    assert.ok(!delivered.includes(asset), `${asset} still deliverable`);
  }
});
