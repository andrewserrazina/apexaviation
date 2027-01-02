// Systems Lab 003 review candidate: the deterministic qualitative carburetor model.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { TICK_MS, DEFAULT_INPUTS, normalizeInputs, initialState, advance, derive, mixtureBand } from '../../premium/systems-lab/lib/carb-sim.js';

const run = (inputs, ms, state = initialState(DEFAULT_INPUTS)) => advance(state, { ...DEFAULT_INPUTS, ...inputs }, ms);
const look = (inputs, ms = 8000, state) => derive(run(inputs, ms, state), { ...DEFAULT_INPUTS, ...inputs });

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

test('throttle: more opening means more airflow, venturi pressure drop and fuel flow', () => {
  const [idle, mid, full] = [0, 0.5, 1].map((throttle) => look({ throttle }));
  for (const k of ['airflow', 'venturiDrop', 'fuelFlow']) assert.ok(idle[k] < mid[k] && mid[k] < full[k], k);
  assert.ok(idle.airflow > 0, 'the idle stop never fully closes the passage');
});

test('float and needle: higher fuel flow holds the float lower with the needle further open', () => {
  const idle = look({ throttle: 0 });
  const full = look({ throttle: 1 });
  assert.ok(full.level < idle.level && full.needle > idle.needle);
  // Just after the throttle opens the float has not yet dropped; it then settles lower.
  const start = initialState({ throttle: 0 });
  const soon = advance(start, { ...DEFAULT_INPUTS, throttle: 1 }, TICK_MS);
  const later = advance(start, { ...DEFAULT_INPUTS, throttle: 1 }, 5000);
  assert.ok(soon.level > later.level && later.level < start.level);
  // With the fuel shut off nothing is drawn, so the chamber fills and the float closes the needle.
  const cut = look({ mixture: 0 }, 20000);
  assert.equal(cut.words.needle, 'closed');
});

test('mixture: cutoff stops the engine, lean and rich bands follow the control', () => {
  assert.equal(look({ mixture: 0 }).words.engine, 'stopped');
  assert.equal(look({ mixture: 0 }).words.fuelFlow, 'none');
  assert.equal(look({ mixture: 0 }).words.rpmTrend, 'stopped');
  assert.equal(look({ mixture: 0.2 }).words.mixtureBand, 'too-lean');
  assert.equal(look({ mixture: 0.2 }).words.engine, 'rough');
  assert.equal(look({ mixture: 0.5 }).words.mixtureBand, 'lean');
  assert.equal(look({ mixture: 1 }).words.mixtureBand, 'balanced');
  assert.equal(mixtureBand(1.5), 'rich');
});

test('altitude: thinner air makes a full-rich setting rich, and leaning restores it', () => {
  assert.equal(look({ altitude: 'high', mixture: 1 }).words.mixtureBand, 'rich');
  assert.equal(look({ altitude: 'high', mixture: 0.65 }).words.mixtureBand, 'balanced');
  assert.equal(look({ altitude: 'low', mixture: 0.5 }).words.mixtureBand, 'lean');
});

test('carburetor heat with a clear passage: heated unfiltered air, richer mixture, lower RPM that stays lower', () => {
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

test('icing: none in dry air; builds in humid air, faster in the most likely band and at low throttle', () => {
  assert.equal(run({ condition: 'dry' }, 60000).ice, 0);
  const possible = run({ condition: 'possible' }, 20000).ice;
  const serious = run({ condition: 'serious' }, 20000).ice;
  assert.ok(possible > 0 && serious > possible);
  assert.ok(run({ condition: 'serious', throttle: 0.2 }, 20000).ice > serious);
  assert.ok(run({ condition: 'serious' }, 10 * 60000).ice <= 1);
});

test('fixed-pitch signature: ice lowers RPM gradually; heat first drops it and roughens, then it recovers', () => {
  const iced = run({ condition: 'serious' }, 20000);
  const icing = derive(iced, { ...DEFAULT_INPUTS, condition: 'serious' });
  assert.equal(icing.words.rpmTrend, 'falling');
  assert.equal(icing.message, 'icing');
  assert.ok(icing.airflow < look({}).airflow);

  const heatOn = { condition: 'serious', carbHeat: true };
  const early = run(heatOn, 500, iced);
  const melting = derive(early, { ...DEFAULT_INPUTS, ...heatOn });
  assert.equal(melting.words.engine, 'rough');
  assert.equal(melting.words.rpmTrend, 'falling');
  assert.equal(melting.message, 'melting');

  let s = early, rose = false;
  for (let i = 0; i < 100; i++) { s = run(heatOn, 200, s); rose ||= derive(s, { ...DEFAULT_INPUTS, ...heatOn }).words.rpmTrend === 'rising'; }
  assert.ok(rose, 'RPM recovers as the ice clears');
  assert.equal(s.ice, 0);
  assert.equal(derive(s, { ...DEFAULT_INPUTS, ...heatOn }).words.engine, 'running');
});

test('ice already formed does not vanish when the air turns dry without heat', () => {
  const iced = run({ condition: 'serious' }, 20000);
  const dry = run({ condition: 'dry' }, 20000, iced);
  assert.equal(dry.ice, iced.ice);
  assert.equal(derive(dry, DEFAULT_INPUTS).message, 'iceRemains');
});
