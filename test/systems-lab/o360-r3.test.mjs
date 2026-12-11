// LAB002-R3: opening state, draft "Why it matters" callouts and the representative engine model (no browser).
// Run: node --test test/systems-lab/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createCycle } from '../../site/systems-lab/lib/o360-cycle.js';

const read = (p) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const manifest = JSON.parse(read('../../site/systems-lab/packages/o360-engine/0.1.1/manifest.json'));
const registry = JSON.parse(read('../../site/systems-lab/content/labs.json'));
const callouts = JSON.parse(read('../../site/systems-lab/content/o360-four-stroke-callouts.json'));
const app = read('../../site/systems-lab/o360-app.js');
const engine = read('../../site/systems-lab/lib/engine3d.js');
const cycle = createCycle(manifest.model);
const START = Number(app.match(/export const EXPLORE_START_CRANK = (\d+);/)[1]);

test('Explore opens mid-intake with the intake valve open and the exhaust valve closed (both timing views)', () => {
  assert.match(app, /\{ crank: EXPLORE_START_CRANK \}/, 'boot uses the constant');
  const c1 = cycle.engineState(START).cylinders.find((c) => c.cylinder === 1);
  assert.equal(c1.phase, 'intake', 'simplified strokes: intake');
  assert.ok(c1.local_deg >= 60 && c1.local_deg <= 150, 'well into the stroke, away from the dead centres');
  assert.ok(c1.intake_lift > 0.9, `valve events: intake valve near full lift (${c1.intake_lift.toFixed(3)})`);
  assert.equal(c1.exhaust_lift, 0, 'valve events: exhaust valve closed');
  assert.equal(c1.overlap, false);
  // the exhaust valve closes 20 degrees after TDC in the model: the start is clear of overlap by a wide margin
  assert.ok(START - cycle.events.exhaust[1] >= 45);
});

test('the full 720-degree cycle, including overlap, is still reachable', () => {
  const overlapAngles = Array.from({ length: 720 }, (_, a) => a).filter((a) => cycle.cylinderState(a, 1).overlap);
  assert.ok(overlapAngles.length > 0);
  assert.match(read('../../site/systems-lab/o360-engine.html'), /id="crank" min="0" max="719"/);
});

test('callouts carry the owner-supplied wording verbatim and are a separate draft pending instructor acceptance', () => {
  assert.equal(callouts.status, 'draft');
  assert.match(callouts.review.status, /pending instructor acceptance/);
  assert.deepEqual(callouts.phases, {
    intake: 'The cylinder draws in a fuel-air mixture. Restrictions in the induction system can reduce airflow and available engine power.',
    compression: 'The piston compresses the fuel-air mixture before ignition. Poor cylinder compression can reduce engine power and efficiency.',
    power: 'Expanding combustion gases drive the piston, turning the crankshaft and ultimately the propeller.',
    exhaust: 'The piston expels burned gases, preparing the cylinder for the next intake stroke.',
  });
  assert.equal(callouts.timeline, 'Staggered power strokes across the four cylinders help deliver smoother, more continuous torque to the crankshaft.');
  const lesson = read('../../site/systems-lab/content/o360-four-stroke-lesson.json');
  assert.ok(!lesson.includes('Restrictions in the induction system'), 'approved lesson file untouched');
  assert.equal(callouts.version, '0.2.0');
});

test('callouts stay out of production: preview-host gate in the page and not in the release packager allowlist', () => {
  assert.match(app, /currentContext\(\)\.preview \? fetch\(CALLOUTS_URL\)/);
  const lab = registry.labs.find((l) => l.id === 'o360-four-stroke');
  const listed = [...registry.packaging.framework, ...(lab.assets || []), ...Object.values(lab.modes).flatMap((m) => m.assets || [])];
  assert.ok(!listed.some((p) => p.includes('callouts')), 'not packaged for production');
});

test('the engine model is procedural, uses only vendored three.js modules and labels its illustration geometry', () => {
  const imports = [...engine.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1]).sort();
  assert.deepEqual(imports, ['./dispose.js', 'three', 'three/addons/controls/OrbitControls.js', 'three/addons/utils/BufferGeometryUtils.js']);
  assert.ok(!/https?:\/\//.test(engine), 'no remote assets');
  assert.match(engine, /export const REPRESENTATIVE = Object\.freeze/);
  assert.match(engine, /Not a Lycoming drawing/);
  // mechanics still come from the cycle model, not from the drawing code
  for (const k of ['pin_distance_in', 'intake_lift', 'exhaust_lift', 'burning', 'local_deg']) assert.ok(engine.includes(`cs.${k}`), k);
});

test('the 3-D view renders on demand and respects reduced motion', () => {
  assert.match(engine, /if \(!needsRender\) return;/);
  assert.match(engine, /controls\.enableDamping = !reducedMotion/);
  assert.match(engine, /if \(instant \|\| reducedMotion\)/, 'camera presets jump instead of easing');
  assert.match(engine, /const glow = reducedMotion \? 0/, 'no combustion flash under reduced motion');
});
