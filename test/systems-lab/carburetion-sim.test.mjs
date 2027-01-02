// Systems Lab 003 review candidate: the deterministic qualitative carburetor model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TICK_MS, DEFAULT_INPUTS, INDEX_KEYS, normalizeInputs, initialState, advance, applyActions, derive, mixtureBand }
  from '../../premium/systems-lab/lib/carb-sim.js';

const run = (inputs, ms, state = initialState(DEFAULT_INPUTS)) => advance(state, { ...DEFAULT_INPUTS, ...inputs }, ms);
const see = (state, inputs) => derive(state, { ...DEFAULT_INPUTS, ...inputs });
const look = (inputs, ms = 8000, state) => see(run(inputs, ms, state), inputs);

test('determinism: the same elapsed time gives the same state however frames are sliced', () => {
  const inputs = { ...DEFAULT_INPUTS, throttle: 0.4, condition: 'serious' };
  const once = advance(initialState(), inputs, 9000);
  let sliced = initialState();
  const slices = [7, 16, 17, 33, 50, 120];
  let left = 9000;
  for (let i = 0; left > 0; i++) { const ms = Math.min(left, slices[i % slices.length]); sliced = advance(sliced, inputs, ms); left -= ms; }
  assert.deepEqual(sliced, once);
  assert.deepEqual(advance(initialState(), inputs, 9000), once);
  assert.equal(advance(initialState(), inputs, TICK_MS - 1).ms, 0, 'time below one tick is carried, not applied');
  assert.throws(() => advance(initialState(), inputs, NaN), /ms/);
});

test('determinism: a recorded session of control changes replays to the same state', () => {
  const actions = [{ reset: true }, { set: { condition: 'serious' } }, { run: 7000 }, { set: { carbHeat: true, throttle: 0.2 } }, { run: 3000 }];
  const start = { inputs: { ...DEFAULT_INPUTS, altitude: 'high' }, state: initialState({ mixture: 0 }) };
  assert.deepEqual(applyActions(start, actions), applyActions({ inputs: { ...DEFAULT_INPUTS }, state: initialState() }, actions),
    'reset makes the replay independent of where the student was');
  assert.deepEqual(applyActions(start, [{ view: 'cutaway' }, { part: 'float' }, { pause: true }]), start, 'presentation keys are ignored');
});

test('the model has no clock, randomness, DOM or student-facing words', () => {
  const src = fs.readFileSync(new URL('../../premium/systems-lab/lib/carb-sim.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /Math\.random|Date\.|performance\.|document\.|window\.|import /);
});

test('inputs are clamped and unknown values are rejected', () => {
  assert.equal(normalizeInputs({ throttle: 7 }).throttle, 1);
  assert.equal(normalizeInputs({ mixture: -1 }).mixture, 0);
  assert.throws(() => normalizeInputs({ throttle: NaN }), /throttle/);
  assert.throws(() => normalizeInputs({ altitude: 'space' }), /altitude/);
  assert.throws(() => normalizeInputs({ condition: 'snow' }), /condition/);
});

test('every reading has an explicit unitless index between 0 and 1', () => {
  for (const throttle of [0, 1]) for (const mixture of [0, 1]) for (const altitude of ['low', 'high']) for (const ms of [0, 40000]) {
    const v = look({ throttle, mixture, altitude, condition: 'serious' }, ms);
    assert.deepEqual(Object.keys(v.index).sort(), [...INDEX_KEYS].sort());
    for (const [k, x] of Object.entries(v.index)) assert.ok(x >= 0 && x <= 1, `${k}=${x}`);
  }
});

test('throttle: more opening means more airflow, venturi pressure drop and fuel flow', () => {
  const [idle, mid, full] = [0, 0.5, 1].map((throttle) => look({ throttle }));
  for (const k of ['airflow', 'venturiDrop', 'fuelFlow']) assert.ok(idle[k] < mid[k] && mid[k] < full[k], k);
  assert.ok(idle.airflow > 0, 'the idle stop never fully closes the passage');
});

test('float and needle: a lower float always means a further open needle, and fuel cut off closes it', () => {
  const idle = look({ throttle: 0 });
  const full = look({ throttle: 1 });
  assert.ok(full.level < idle.level && full.needle > idle.needle);
  let s = initialState({ throttle: 0 });
  let previous = s.level;
  for (let i = 0; i < 40; i++) {
    s = run({ throttle: 1 }, TICK_MS * 2, s);
    const v = see(s, { throttle: 1 });
    assert.ok(s.level <= previous + 1e-9, 'the float settles without overshooting');
    assert.ok(Math.abs(v.needle - Math.min(1, (1 - s.level) * 5)) < 1e-9, 'needle position follows float position');
    previous = s.level;
  }
  assert.equal(look({ mixture: 0 }, 20000).words.needle, 'closed');
});

test('mixture: cutoff stops the engine; lean and rich bands follow the control', () => {
  const cut = look({ mixture: 0 });
  assert.equal(cut.words.engine, 'stopped');
  assert.equal(cut.words.fuelFlow, 'none');
  assert.equal(cut.words.rpmTrend, 'stopped');
  assert.equal(cut.message, 'cutoff');
  assert.equal(look({ mixture: 0.2 }).words.mixtureBand, 'too-lean');
  assert.equal(look({ mixture: 0.2 }).words.engine, 'rough');
  assert.equal(look({ mixture: 0.5 }).words.mixtureBand, 'lean');
  assert.equal(look({ mixture: 1 }).words.mixtureBand, 'balanced');
  assert.equal(mixtureBand(1.5), 'rich');
});

test('altitude: thinner air makes the same setting richer', () => {
  assert.equal(look({ altitude: 'high', mixture: 1 }).words.mixtureBand, 'rich');
  assert.equal(look({ altitude: 'high', mixture: 0.65 }).words.mixtureBand, 'balanced');
  assert.equal(look({ altitude: 'low', mixture: 0.5 }).words.mixtureBand, 'lean');
});

test('carburetor heat with a clear passage: heated air, richer mixture, RPM drops and stays lower', () => {
  const cold = look({});
  const first = look({ carbHeat: true }, 200);
  const settled = look({ carbHeat: true }, 10000);
  assert.equal(first.words.airPath, 'heated');
  assert.ok(first.richness > cold.richness);
  assert.equal(first.words.rpmTrend, 'falling');
  assert.equal(settled.words.rpmTrend, 'steady');
  assert.ok(settled.power < cold.power);
  assert.equal(settled.message, 'heatClear');
});

test('icing: none in dry air; faster in the most likely band and at low throttle; RPM falls gradually', () => {
  assert.equal(run({ condition: 'dry' }, 60000).ice, 0);
  const possible = run({ condition: 'possible' }, 10000).ice;
  const serious = run({ condition: 'serious' }, 10000).ice;
  assert.ok(possible > 0 && serious > possible);
  assert.ok(run({ condition: 'serious', throttle: 0.2 }, 10000).ice > serious);
  const icing = look({ condition: 'serious' }, 12000);
  assert.equal(icing.words.rpmTrend, 'falling');
  assert.equal(icing.message, 'icing');
  assert.ok(icing.airflow < look({}).airflow);
});

test('severe icing stops the engine, and nothing restarts it', () => {
  const inputs = { condition: 'serious' };
  const dead = run(inputs, 40000);
  const v = see(dead, inputs);
  assert.equal(v.words.engine, 'stopped');
  assert.equal(v.stopCause, 'ice');
  assert.equal(v.words.fuelFlow, 'none');
  assert.equal(v.message, 'stoppedIce');
  for (const change of [{ carbHeat: true }, { condition: 'dry', throttle: 1 }, { carbHeat: true, condition: 'dry' }]) {
    const later = run(change, 120000, dead);
    assert.equal(see(later, change).words.engine, 'stopped', JSON.stringify(change));
    assert.ok(later.ice > 0, 'with no exhaust heat the ice does not clear');
  }
  assert.ok(run({ condition: 'serious', throttle: 0 }, 20000).stopped, 'at idle less ice is needed');
  const cut = run({ mixture: 0 }, 1000);
  assert.equal(run({ mixture: 1 }, 10000, cut).stopped, 'fuel', 'restart is not modeled after fuel cutoff either');
});

test('heat applied at cruise power: rough first, then the passage can clear', () => {
  const iced = run({ condition: 'serious' }, 12000);
  const heatOn = { condition: 'serious', carbHeat: true };
  const early = run(heatOn, 500, iced);
  const melting = see(early, heatOn);
  assert.equal(melting.words.engine, 'rough');
  assert.equal(melting.words.rpmTrend, 'falling');
  assert.equal(melting.message, 'melting');
  let s = early, rose = false;
  for (let i = 0; i < 100; i++) { s = run(heatOn, 200, s); rose ||= see(s, heatOn).words.rpmTrend === 'rising'; }
  assert.ok(rose);
  assert.equal(s.ice, 0);
  assert.equal(see(s, heatOn).words.engine, 'running');
});

test('recovery is not guaranteed: at idle, heat may not keep up and the engine can still stop', () => {
  const iced = run({ condition: 'serious', throttle: 0 }, 6000);
  const heatOn = { condition: 'serious', throttle: 0, carbHeat: true };
  const soon = run(heatOn, 4000, iced);
  const v = see(soon, heatOn);
  assert.equal(v.words.heatSupply, 'reduced');
  assert.equal(v.message, 'heatWeak');
  assert.ok(soon.ice > 0.2);
  assert.equal(see(run(heatOn, 40000, iced), heatOn).stopCause, 'ice');
});

test('ice already formed does not vanish when the air turns dry without heat', () => {
  const iced = run({ condition: 'serious' }, 12000);
  const dry = run({ condition: 'dry' }, 20000, iced);
  assert.equal(dry.ice, iced.ice);
  assert.equal(see(dry, {}).message, 'iceRemains');
});
