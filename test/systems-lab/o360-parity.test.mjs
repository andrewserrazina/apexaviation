// The browser port must reproduce APOS's reference fixtures. Run: node --test test/systems-lab/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createCycle } from '../../site/systems-lab/lib/o360-cycle.js';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const fx = JSON.parse(readFileSync(path('./fixtures/o360-engine-0.1.1.reference.json'), 'utf8'));
const manifest = JSON.parse(readFileSync(path('../../site/systems-lab/packages/o360-engine/0.1.1/manifest.json'), 'utf8'));
const cycle = createCycle(manifest.model);
const TOL = 1e-6;

test('fixtures are the exact file the shipped manifest was built with', () => {
  // APOS writes LF; a Windows checkout (core.autocrlf) may hold CRLF. Hash the LF form so the check is checkout-independent.
  const lf = readFileSync(path('./fixtures/o360-engine-0.1.1.reference.json'), 'utf8').replace(/\r\n/g, '\n');
  const sha = createHash('sha256').update(lf, 'utf8').digest('hex');
  assert.equal(sha, manifest.files['reference-fixtures.json'].sha256);
  assert.deepEqual(fx.constants, manifest.model);
});

test('valve events and firing sequence match APOS', () => {
  assert.deepEqual([cycle.events.intake, cycle.events.exhaust], [fx.valve_events.intake, fx.valve_events.exhaust]);
  assert.deepEqual(cycle.firingSequence(), fx.firing_sequence);
});

test(`every reference state matches APOS within ${TOL}`, () => {
  assert.ok(fx.states.length >= 144);
  for (const ref of fx.states) {
    const got = cycle.engineState(ref.crank_deg);
    ref.cylinders.forEach((rc, i) => {
      const gc = got.cylinders[i];
      const where = `crank ${ref.crank_deg} cyl ${rc.cylinder}`;
      assert.equal(gc.cylinder, rc.cylinder, where);
      assert.equal(gc.phase, rc.phase, where);
      assert.equal(gc.overlap, rc.overlap, where);
      for (const k of ['local_deg', 'piston_travel_in', 'rod_angle_deg', 'intake_lift', 'exhaust_lift']) {
        assert.ok(Math.abs(gc[k] - rc[k]) <= TOL, `${where} ${k}: ${gc[k]} vs ${rc[k]}`);
      }
    });
  }
});

test('manifest carries the candidate label, pending items and approximations', () => {
  assert.equal(manifest.review.asset_label, 'CANDIDATE: not instructor-approved');
  // Operator's-manual facts verified 2026-11-30; the lab stays CANDIDATE while any release gate is open.
  assert.deepEqual(manifest.review.pending_verification, []);
  assert.ok(manifest.review.open_gates.length > 0, 'a release-ready manifest needs a deliberate status change');
  assert.ok(manifest.review.open_gates.includes('instructor_technical_review'));
  assert.ok(manifest.approximations.length >= 5);
  assert.match(manifest.engine.installed_in, /not assumed/);
});
