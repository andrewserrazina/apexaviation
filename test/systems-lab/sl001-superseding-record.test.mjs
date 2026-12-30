// SL-001 superseding release record: the historical records stay as approved, and a candidate that the owner has
// not approved changes nothing about what the release test accepts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';

const read = (p) => fs.readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const sha = (p) => createHash('sha256').update(read(p)).digest('hex');
const DOCS = 'docs/systems-lab-v0.2/';
const record = JSON.parse(read(`${DOCS}SL001_RELEASE.json`));
const candidate = () => JSON.parse(read(`${DOCS}SL001_RELEASE_SUPERSEDING_CANDIDATE.json`));
const tools = () => import('./tools/release-pins.mjs');
const pin = (assets, file) => assets.find((a) => a.file === file).sha256;

test('the historical SL-001 release and approval records are unchanged', () => {
  assert.equal(sha(`${DOCS}SL001_RELEASE.json`), 'ccce1d9a338f4ea247a4275600b07f0bf4f8fc21e29b58741e2571a7cc5d11dd');
  assert.equal(sha(`${DOCS}SL001_APPROVAL_RECORD.json`), 'faf4a97cf7e424770593f06229bafea650bd4a1ed2d03d3056bc0d611f5581dd');
});

test('the candidate records the original and revised progress.js, and claims no approval while pending', async () => {
  const c = candidate();
  const { ownerApproved } = await tools();
  assert.equal(c.supersedes, 'SL001_RELEASE.json');
  assert.equal(c.changed_assets.length, 1);
  const [a] = c.changed_assets;
  assert.equal(a.file, 'lib/progress.js');
  assert.equal(a.original_path, 'site/systems-lab/lib/progress.js');
  assert.equal(a.original_sha256, pin(record.assets, a.file));
  assert.equal(a.revised_path, 'premium/systems-lab/lib/progress.js');
  assert.equal(a.revised_sha256, sha(a.revised_path), 'progress.js changed after the candidate was prepared');
  if (c.status === 'pending_owner_review') {
    assert.equal(c.owner_signoff, null);
    assert.equal(c.owner_release_approval, null);
  } else assert.ok(ownerApproved(c), `status ${c.status} without a complete owner sign-off`);
});

test('a pending candidate is not a release: the historical pins still apply', async () => {
  const { releasePins } = await tools();
  const pending = { ...candidate(), status: 'pending_owner_review', owner_signoff: null };
  assert.deepEqual(releasePins(record, pending), record.assets);
  assert.deepEqual(releasePins(record, undefined), record.assets);
});

test('only a complete owner sign-off naming the revised bytes supersedes a code pin', async () => {
  const { releasePins } = await tools();
  const c = candidate();
  const [a] = c.changed_assets;
  // Synthetic, in memory only: not an approval.
  const signoff = {
    decision: 'approve', date: '2000-01-01', source: 'synthetic test fixture',
    approver: { role: 'owner', name: 'Test Owner' }, revised_sha256: { [a.file]: a.revised_sha256 },
  };
  const approved = { ...c, status: 'owner_approved', owner_signoff: signoff, owner_release_approval: '2000-01-01' };
  const pins = releasePins(record, approved);
  assert.equal(pin(pins, a.file), a.revised_sha256);
  assert.deepEqual(pins.filter((x) => x.file !== a.file), record.assets.filter((x) => x.file !== a.file));

  const incomplete = [
    { ...approved, status: 'pending_owner_review' },
    { ...approved, owner_signoff: null },
    { ...approved, owner_release_approval: null },
    { ...approved, owner_release_approval: '2000-01-02' },
    { ...approved, owner_signoff: { ...signoff, approver: { role: 'engineer', name: 'Someone' } } },
    { ...approved, owner_signoff: { ...signoff, source: '' } },
    { ...approved, owner_signoff: { ...signoff, revised_sha256: { [a.file]: '0'.repeat(64) } } },
  ];
  for (const bad of incomplete) assert.deepEqual(releasePins(record, bad), record.assets);

  // Instructional content (JSON) needs its own content re-review and can never be re-pinned this way.
  const content = record.assets.find((x) => x.file.endsWith('.json'));
  const swapped = {
    ...approved,
    changed_assets: [{ file: content.file, original_sha256: content.sha256, revised_sha256: '1'.repeat(64) }],
    owner_signoff: { ...signoff, revised_sha256: { [content.file]: '1'.repeat(64) } },
  };
  assert.deepEqual(releasePins(record, swapped), record.assets);
});

// The one revision the owner approved (owner directive, 2026-12-28). Any other bytes need a new decision.
const APPROVED_SHA = '7c1b9d697b60f219dace778ab989c9a63ea656df629db1d156e33d61e6299e06';

test('the approved artifact supersedes only the progress.js pin, with the exact hash the owner approved', async () => {
  const { ownerApproved, releasePins } = await tools();
  const approved = JSON.parse(read(`${DOCS}SL001_RELEASE_SUPERSEDING_APPROVED.json`));
  const pending = candidate();

  assert.equal(sha(`${DOCS}SL001_RELEASE_SUPERSEDING_CANDIDATE.json`), '9a846e085143e9dd9b47c7f2c4e5525a7a997ae2d30e7cf1e866f278b68e6a44', 'the pending candidate stays as prepared');
  assert.equal(pending.status, 'pending_owner_review');
  assert.deepEqual(releasePins(record, pending), record.assets);

  assert.ok(ownerApproved(approved));
  assert.equal(approved.supersedes, 'SL001_RELEASE.json');
  assert.equal(approved.candidate, 'SL001_RELEASE_SUPERSEDING_CANDIDATE.json');
  assert.deepEqual(approved.changed_assets, pending.changed_assets);
  assert.deepEqual(approved.owner_signoff.revised_sha256, { 'lib/progress.js': APPROVED_SHA });
  assert.equal(sha('premium/systems-lab/lib/progress.js'), APPROVED_SHA);
  assert.deepEqual(releasePins(record, approved), record.assets.map((a) =>
    a.file === 'lib/progress.js' ? { ...a, sha256: APPROVED_SHA } : a));

  // The sign-off covers this hash only: it grants no deployment, migration or other activation.
  assert.deepEqual(approved.authorization, {
    release_pin_supersede: true, deployment: false, migration: false, stripe_changes: false,
    billing_activation: false, content_publication: false, campaigns: false,
  });
});
