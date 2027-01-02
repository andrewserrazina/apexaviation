// Systems Lab 003 review candidate: content and registry contracts, both renderers, and proof that nothing of it
// reaches the production artifact or the delivery bundle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageSite, premiumBundle } from '../../scripts/systems-lab/package-site.mjs';
import { DEFAULT_INPUTS, ALTITUDES, CONDITIONS, initialState, advance, derive } from '../../premium/systems-lab/lib/carb-sim.js';
import { carbSvg, CUTAWAY_PINS, EXTERIOR_PINS } from '../../premium/systems-lab/lib/carb-diagram.js';
import { buildCarburetor } from '../../premium/systems-lab/lib/carb3d.js';
import * as THREE from '../../site/systems-lab/vendor/three/three.module.min.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = path.join(ROOT, 'site');
const PREMIUM = path.join(ROOT, 'premium/systems-lab');
const json = (f) => JSON.parse(fs.readFileSync(path.join(PREMIUM, f), 'utf8'));
const content = json('content/carburetion.json');
const candidates = json('content/candidates.json');
const registry = json('content/labs.json');
const entry = candidates.candidates.find((c) => c.id === 'carburetion');
const ids = Object.keys(content.components);

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name);
  return e.isDirectory() ? walk(p, base) : [path.relative(base, p).split(path.sep).join('/')];
});
const viewFor = (change = {}, ms = 0) => {
  const inputs = { ...DEFAULT_INPUTS, ...change };
  return derive(advance(initialState(inputs), inputs, ms), inputs);
};

test('content contract: candidate status, open review gates, sourced and numbered components', () => {
  assert.equal(content.status, 'candidate');
  for (const gate of ['cfi_technical_review', 'source_text_check', 'owner_release_approval']) assert.equal(content.review[gate], 'pending');
  assert.deepEqual(ids.map((id) => content.components[id].number).sort((a, b) => a - b), ids.map((_, i) => i + 1));
  const sources = new Set(content.sources.map((s) => s.id));
  for (const [id, c] of Object.entries(content.components)) {
    for (const k of ['name', 'function', 'watch']) assert.ok(c[k]?.length > 3, `${id}.${k}`);
    assert.ok(sources.has(c.source), `${id} source`);
    assert.equal(typeof c.internal, 'boolean', id);
  }
});

test('content has a word for every value the model can produce', () => {
  const seen = new Set();
  for (const throttle of [0, 0.5, 1]) for (const mixture of [0, 0.2, 0.5, 0.75, 1]) for (const carbHeat of [false, true]) {
    for (const altitude of ALTITUDES) for (const condition of CONDITIONS) for (const ms of [0, 500, 30000]) {
      const v = viewFor({ throttle, mixture, carbHeat, altitude, condition }, ms);
      for (const [k, value] of Object.entries(v.words)) assert.ok(content.readouts[k]?.values[value], `${k}=${value}`);
      assert.ok(content.messages[v.message], v.message);
      assert.ok(content.iceRisk[v.iceRisk], v.iceRisk);
      seen.add(v.message);
    }
  }
  assert.ok(seen.size >= 6);
  assert.deepEqual(Object.keys(content.controls.altitude.options), [...ALTITUDES]);
  assert.deepEqual(Object.keys(content.controls.condition.options), [...CONDITIONS]);
});

test('representative only: no particular carburetor model is named or claimed anywhere in the candidate', () => {
  assert.match(content.disclaimer, /Representative float-type carburetor/);
  assert.match(entry.configuration, /Representative/);
  for (const f of entry.assets) assert.doesNotMatch(fs.readFileSync(path.join(PREMIUM, f), 'utf8'), /MA-?4-?5|Marvel|Schebler|Volare|N3939K/i, f);
});

test('registry entry: a candidate kept outside the released registry, with planned modes and real assets', () => {
  assert.equal(entry.status, 'candidate');
  assert.equal(entry.modes.explore.status, 'candidate');
  for (const m of ['learn', 'check', 'diagnose']) assert.equal(entry.modes[m].status, 'planned');
  for (const f of entry.assets) assert.ok(fs.existsSync(path.join(PREMIUM, f)), f);
  assert.equal(entry.content, '/systems-lab/content/carburetion.json');
  assert.ok(!registry.labs.some((l) => l.id === 'carburetion'), 'labs.json labs are owner-approved text: unchanged');
  assert.ok(!registry.packaging.framework.some((k) => entry.assets.some((a) => a === k || a.startsWith(k))));
});

test('production artifact and delivery bundle contain no candidate file; preview has them all', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-carb-'));
  const prod = path.join(tmp, 'prod'), preview = path.join(tmp, 'preview');
  const report = packageSite({ src: SITE, out: prod, channel: 'production' });
  packageSite({ src: SITE, out: preview, channel: 'preview' });
  const published = walk(prod);
  const bundle = premiumBundle({ src: SITE });
  assert.ok(entry.assets.length >= 8);
  for (const f of entry.assets) {
    assert.ok(report.excluded.includes(`systems-lab/${f}`), `${f} not reported as excluded`);
    assert.ok(!published.includes(`systems-lab/${f}`), `${f} published`);
    assert.ok(!(f in bundle), `${f} deliverable`);
    assert.ok(fs.readFileSync(path.join(preview, 'systems-lab', f)).equals(fs.readFileSync(path.join(PREMIUM, f))), `${f} missing from preview`);
  }
  assert.doesNotMatch(Buffer.from(bundle['content/labs.json'], 'base64').toString(), /"carburetion"/);
  assert.ok(!report.redirects.some((r) => /carburetion/.test(r)), 'no route, not even a redirect');
});

test('no public route: nothing under site/ names or links the candidate lab', () => {
  for (const f of walk(SITE).filter((x) => /\.(html|js|json|xml|txt)$|_redirects$|_headers$/.test(x) && !x.startsWith('vendor/'))) {
    assert.doesNotMatch(fs.readFileSync(path.join(SITE, f), 'utf8'), /systems-lab\/carburetion|carburetion-app|carb-sim/, f);
  }
});

test('page: every element the app looks up exists, and it writes no progress or analytics', () => {
  const html = fs.readFileSync(path.join(PREMIUM, 'carburetion.html'), 'utf8');
  const app = fs.readFileSync(path.join(PREMIUM, 'carburetion-app.js'), 'utf8');
  for (const [, id] of app.matchAll(/\$\('([a-zA-Z][\w-]*)'\)/g)) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /noindex, nofollow/);
  assert.doesNotMatch(app, /progress\.js|track\.js|labTracker|apexTrack|\.from\(/);
  assert.match(app, /requireSession\('systems-lab-carburetion'\)/);
});

test('diagram: every part has a pin in the cutaway, only visible features in the exterior', () => {
  assert.deepEqual(Object.keys(CUTAWAY_PINS).sort(), [...ids].sort());
  assert.deepEqual(Object.keys(EXTERIOR_PINS).sort(), ids.filter((id) => !content.components[id].internal).sort());
  for (const mode of ['cutaway', 'exterior']) {
    const svg = carbSvg(viewFor(), content, { mode });
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
    for (const tag of ['svg', 'g', 'text', 'defs']) {
      assert.equal((svg.match(new RegExp(`<${tag}[ >]`, 'g')) || []).length, (svg.match(new RegExp(`</${tag}>`, 'g')) || []).length, `${mode} <${tag}>`);
    }
    for (const id of Object.keys(mode === 'cutaway' ? CUTAWAY_PINS : EXTERIOR_PINS)) assert.ok(svg.includes(`data-part="${id}"`), `${mode} ${id}`);
  }
  assert.throws(() => carbSvg(viewFor(), content, { mode: 'x-ray' }), /unknown view/);
});

test('diagram follows the state: selection, ice, heat, flow and escaping', () => {
  assert.match(carbSvg(viewFor(), content, { selected: 'float' }), /data-part="float" data-selected="true"/);
  assert.doesNotMatch(carbSvg(viewFor(), content), /data-ice/);
  assert.match(carbSvg(viewFor({ condition: 'serious' }, 30000), content), /data-ice/);
  assert.notEqual(carbSvg(viewFor(), content), carbSvg(viewFor({ carbHeat: true }), content));
  assert.match(carbSvg(viewFor(), content), /data-flow="fuel"/);
  assert.doesNotMatch(carbSvg(viewFor({ mixture: 0 }, 20000), content), /data-flow="fuel"/);
  const hostile = structuredClone(content);
  hostile.ui.candidateBanner = '<script>x</script>';
  assert.doesNotMatch(carbSvg(viewFor(), hostile, { legend: true }), /<script>/);
});

test('3-D model: every part is selectable, views swap, and moving parts follow the state', () => {
  const model = buildCarburetor(THREE);
  assert.deepEqual([...model.byPart.keys()].sort(), [...ids].sort());
  const shown = (id) => model.byPart.get(id).some((m) => m.visible);
  model.apply(viewFor());
  for (const id of ids) assert.ok(shown(id), `cutaway ${id}`);
  model.setMode('exterior');
  for (const id of ids) assert.equal(shown(id), !content.components[id].internal || id === 'needle-seat', `exterior ${id}`);
  model.setMode('cutaway');

  model.apply(viewFor({ throttle: 0 }));
  const { float, plate, flapPivot, ice, airDots, fuelDots } = model.refs;
  const low = { float: float.position.y, plate: plate.rotation.z, flap: flapPivot.rotation.z, air: airDots.filter((d) => d.visible).length };
  model.apply(viewFor({ throttle: 1, carbHeat: true }));
  assert.ok(float.position.y < low.float && plate.rotation.z > low.plate && flapPivot.rotation.z !== low.flap);
  assert.ok(airDots.filter((d) => d.visible).length > low.air);
  model.apply(viewFor({ mixture: 0 }, 20000));
  assert.equal(fuelDots.filter((d) => d.visible).length, 0);
  assert.ok(ice.every((m) => !m.visible));
  model.apply(viewFor({ condition: 'serious' }, 30000));
  assert.ok(ice.every((m) => m.visible));
  model.highlight('venturi');
  assert.ok(model.byPart.get('venturi').every((m) => m.material.emissive.getHex() !== 0));
  assert.ok(model.byPart.get('float').every((m) => m.material.emissive.getHex() === 0));
});
