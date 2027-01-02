// Systems Lab 003 review candidate: content and registry contracts, the Learn, Check and Diagnose files against the
// shared model, both renderers, and proof that nothing of it reaches the production artifact or delivery bundle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { packageSite, premiumBundle } from '../../scripts/systems-lab/package-site.mjs';
import { DEFAULT_INPUTS, ALTITUDES, CONDITIONS, initialState, advance, applyActions, derive } from '../../premium/systems-lab/lib/carb-sim.js';
import { carbSvg, CUTAWAY_PINS, EXTERIOR_PINS } from '../../premium/systems-lab/lib/carb-diagram.js';
import { buildCarburetor, carbLabels, ANCHORS } from '../../premium/systems-lab/lib/carb3d.js';
import { validateDiagnoseFile, checkObservation } from '../../premium/systems-lab/lib/diagnose.js';
import { scoreQuiz } from '../../premium/systems-lab/lib/lesson.js';
import * as THREE from '../../site/systems-lab/vendor/three/three.module.min.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SITE = path.join(ROOT, 'site');
const PREMIUM = path.join(ROOT, 'premium/systems-lab');
const json = (f) => JSON.parse(fs.readFileSync(path.join(PREMIUM, f), 'utf8'));
const content = json('content/carburetion.json');
const lesson = json('content/carburetion-lesson.json');
const diagnose = json('content/carburetion-diagnose.json');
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
const session = () => ({ inputs: { ...DEFAULT_INPUTS }, state: initialState() });
const checkActions = (actions, at) => {
  assert.deepEqual(actions[0], { reset: true }, `${at} must start from the same state every time`);
  for (const a of actions) {
    const [key, ...rest] = Object.keys(a);
    assert.equal(rest.length, 0, `${at}: one key per action`);
    assert.ok(['reset', 'set', 'run', 'view', 'part', 'pause'].includes(key), `${at}: ${key}`);
    if (key === 'part') assert.ok(ids.includes(a.part), `${at}: ${a.part}`);
    if (key === 'view') assert.ok(['cutaway', 'exterior'].includes(a.view), at);
    if (key === 'set') for (const k of Object.keys(a.set)) assert.ok(k in DEFAULT_INPUTS, `${at}: ${k}`);
  }
};

test('content contract: candidate status, open review gates, sourced and numbered components', () => {
  for (const file of [content, lesson, diagnose]) assert.equal(file.status, 'candidate');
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
  assert.ok(seen.size >= 8);
  assert.deepEqual(Object.keys(content.controls.altitude.options), [...ALTITUDES]);
  assert.deepEqual(Object.keys(content.controls.condition.options), [...CONDITIONS]);
});

test('wording: no promise of recovery and no prescriptive leaning instruction', () => {
  const words = [content, lesson, diagnose].map((f) => JSON.stringify(f)).join(' ');
  assert.doesNotMatch(words, /will clear|will recover|will return|lean the mixture|until you lean|you should lean|enrich the mixture/i);
  assert.match(content.messages.melting, /not assured/);
  assert.match(content.disclaimer, /not operating guidance/);
});

test('Learn: eight replayable steps that show what their text says', () => {
  assert.equal(lesson.guided.steps.length, entry.modes.learn.steps);
  assert.ok(entry.modes.learn.objectives.length >= 3);
  assert.equal(new Set(lesson.guided.steps.map((s) => s.id)).size, lesson.guided.steps.length, 'unique step ids');
  const shown = {};
  for (const step of lesson.guided.steps) {
    for (const k of ['title', 'body', 'explain']) assert.ok(step[k]?.length > 3, `${step.id}.${k}`);
    checkActions(step.actions, step.id);
    for (const w of step.watch) assert.ok(ids.includes(w), `${step.id}: ${w}`);
    const { inputs, state } = applyActions(session(), step.actions);
    shown[step.id] = derive(state, inputs);
  }
  assert.equal(shown.float.words.needle, 'open');
  assert.equal(shown.throttle.words.airflow, 'low');
  assert.equal(shown.mixture.words.mixtureBand, 'rich');
  assert.equal(shown['carb-heat'].message, 'heatClear');
  assert.equal(shown.ice.words.ice, 'forming');
  assert.equal(shown.ice.words.rpmTrend, 'falling');
  assert.equal(shown['heat-on-ice'].words.engine, 'rough');
  assert.equal(shown['heat-on-ice'].words.rpmTrend, 'falling');
});

test('Check: every question has one keyed answer, feedback and a source', () => {
  const quiz = lesson.quiz;
  assert.equal(quiz.questions.length, 7);
  assert.ok(quiz.pass_score >= 1 && quiz.pass_score <= quiz.questions.length);
  for (const q of quiz.questions) {
    assert.ok(q.choices.length >= 3, q.id);
    assert.equal(new Set(q.choices.map((c) => c.id)).size, q.choices.length, q.id);
    assert.ok(q.choices.some((c) => c.id === q.answer), q.id);
    assert.ok(q.feedback.length > 20 && q.source.length > 5, q.id);
  }
  const right = Object.fromEntries(quiz.questions.map((q) => [q.id, q.answer]));
  assert.equal(scoreQuiz(quiz, right).score, quiz.questions.length);
  assert.equal(scoreQuiz(quiz, {}).passed, false);
});

test('Diagnose: valid under the shared contract, and every observation is what the model shows', () => {
  assert.deepEqual(validateDiagnoseFile(diagnose, { componentIds: ids }), []);
  assert.equal(diagnose.scenarios.length, 4);
  for (const s of diagnose.scenarios) {
    checkActions(s.setup, s.id);
    const { inputs, state } = applyActions(session(), s.setup);
    const view = derive(state, inputs);
    for (const o of s.observations) assert.ok(!o.check || checkObservation(view, o.check), `${s.id}: ${o.text}`);
  }
});

test('representative only: no particular carburetor model is named or claimed anywhere in the candidate', () => {
  assert.match(content.disclaimer, /Representative float-type carburetor/);
  assert.match(entry.configuration, /Representative/);
  for (const f of entry.assets) assert.doesNotMatch(fs.readFileSync(path.join(PREMIUM, f), 'utf8'), /MA-?4-?5|Marvel|Schebler|Volare|N3939K/i, f);
});

test('registry entry: a candidate kept outside the released registry, with real assets for every mode', () => {
  assert.equal(entry.status, 'candidate');
  for (const m of ['explore', 'learn', 'check', 'diagnose']) assert.equal(entry.modes[m].status, 'candidate');
  for (const f of entry.assets) assert.ok(fs.existsSync(path.join(PREMIUM, f)), f);
  for (const url of [entry.content, entry.modes.learn.content, entry.modes.diagnose.content]) {
    assert.ok(entry.assets.includes(url.replace('/systems-lab/', '')), url);
  }
  const own = walk(PREMIUM).filter((f) => /carb|candidates\.json/.test(f));
  assert.deepEqual(own.sort(), [...entry.assets].sort(), 'every candidate file is listed');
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
  assert.ok(entry.assets.length >= 10);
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
  for (const mode of Object.keys(entry.modes)) assert.match(html, new RegExp(`data-mode="${mode}"`), mode);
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
    for (const tag of ['svg', 'g', 'text', 'defs', 'pattern']) {
      assert.equal((svg.match(new RegExp(`<${tag}[ >]`, 'g')) || []).length, (svg.match(new RegExp(`</${tag}>`, 'g')) || []).length, `${mode} <${tag}>`);
    }
    for (const id of Object.keys(mode === 'cutaway' ? CUTAWAY_PINS : EXTERIOR_PINS)) assert.ok(svg.includes(`data-part="${id}"`), `${mode} ${id}`);
    for (const words of Object.values(content.ui.diagramLabels)) assert.ok(svg.includes(words), `${mode} ${words}`);
  }
  assert.throws(() => carbSvg(viewFor(), content, { mode: 'x-ray' }), /unknown view/);
});

test('diagram follows the state: selection, ice, heat, flow, a stopped engine and escaping', () => {
  assert.match(carbSvg(viewFor(), content, { selected: 'float' }), /data-part="float" data-selected="true"/);
  assert.doesNotMatch(carbSvg(viewFor(), content), /data-ice/);
  assert.match(carbSvg(viewFor({ condition: 'serious' }, 12000), content), /data-ice/);
  assert.notEqual(carbSvg(viewFor(), content), carbSvg(viewFor({ carbHeat: true }), content));
  assert.match(carbSvg(viewFor(), content), /data-flow="fuel"/);
  assert.doesNotMatch(carbSvg(viewFor({ mixture: 0 }, 20000), content), /data-flow=/);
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
  for (const id of ids) assert.equal(shown(id), !content.components[id].internal, `exterior ${id}`);
  model.setMode('cutaway');

  model.apply(viewFor({ throttle: 0 }));
  const { floatArm, needle, plate, flapPivot, ice, airDots, fuelDots } = model.refs;
  const low = { arm: floatArm.rotation.z, needle: needle.position.y, plate: plate.rotation.z, flap: flapPivot.rotation.z,
    air: airDots.filter((d) => d.visible).length };
  const rods = Object.values(model.refs.links).map((l) => l.mesh);
  const atIdle = rods.map((m) => m.position.clone());
  model.apply(viewFor({ throttle: 1, carbHeat: true, mixture: 0.2 }));
  rods.forEach((m, i) => assert.ok(m.position.distanceTo(atIdle[i]) > 0.05 && m.scale.y > 0.3, `linkage ${i} follows its lever`));
  assert.ok(floatArm.rotation.z > low.arm, 'float swings down');
  assert.ok(needle.position.y < low.needle, 'needle follows it off the seat');
  assert.ok(plate.rotation.z > low.plate && flapPivot.rotation.z !== low.flap);
  assert.ok(airDots.filter((d) => d.visible).length > low.air);
  model.apply(viewFor({ mixture: 0 }, 20000));
  assert.equal([...airDots, ...fuelDots].filter((d) => d.visible).length, 0);
  assert.ok(ice.every((m) => !m.visible));
  model.apply(viewFor({ condition: 'serious' }, 12000));
  assert.ok(ice.every((m) => m.visible));
  model.highlight('venturi');
  assert.ok(model.byPart.get('venturi').every((m) => m.material.emissive.getHex() !== 0));
  assert.ok(model.byPart.get('float').every((m) => m.material.emissive.getHex() === 0));
});

test('labels: named from content, following the air source, view, selection and ice', () => {
  const text = { ...content.ui.diagramLabels, ice: content.readouts.ice.label, part: (id) => content.components[id].name };
  assert.deepEqual(Object.keys(ANCHORS.parts).sort(), [...ids].sort());
  const keys = (view, options) => carbLabels(view, text, options).map((l) => l.key);
  assert.deepEqual(keys(viewFor()), ['air', 'out', 'fuel', 'venturi', 'float', 'throttle']);
  assert.deepEqual(keys(viewFor(), { wide: false }), ['air', 'out', 'fuel', 'venturi', 'float'], 'fewer on a narrow screen');
  assert.deepEqual(keys(viewFor(), { mode: 'exterior' }), ['air', 'out', 'fuel'], 'no internal part is named from outside');
  const chosen = carbLabels(viewFor(), text, { selected: 'mixture' }).filter((l) => l.selected);
  assert.deepEqual(chosen.map((l) => l.text), [content.components.mixture.name]);
  assert.equal(carbLabels(viewFor({ carbHeat: true }), text)[0].text, content.ui.diagramLabels.heated);
  assert.ok(keys(viewFor({ condition: 'serious' }, 12000)).includes('ice'));
});

test('source register covers every claim-bearing id, and the review documents stay pending', () => {
  const read = (f) => fs.readFileSync(path.join(ROOT, 'docs/systems-lab-v0.2', f), 'utf8');
  const register = read('LAB003_SOURCE_REGISTER.md');
  const claims = [...ids, ...Object.keys(content.messages), ...Object.keys(content.iceRisk), ...lesson.guided.steps.map((s) => s.id),
    ...lesson.quiz.questions.map((q) => q.id), ...diagnose.scenarios.map((s) => s.id)];
  for (const id of claims) assert.ok(register.includes(`\`${id}\``), `${id} missing from the source register`);
  assert.match(register, /could not fetch FAA text/);
  assert.match(read('LAB003_CFI_ACCEPTANCE.md'), /Status: PENDING/);
});

test('diagram: the selected part and any ice are named on the drawing', () => {
  assert.doesNotMatch(carbSvg(viewFor(), content), /data-caption/);
  const selected = carbSvg(viewFor(), content, { selected: 'venturi' });
  assert.match(selected, /data-caption="true"/);
  assert.ok(selected.includes(`3. ${content.components.venturi.name}</text>`));
  assert.ok(carbSvg(viewFor({ condition: 'serious' }, 12000), content).includes(`>${content.readouts.ice.label.toUpperCase()}</text>`));
});
