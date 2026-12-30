// Reference-physics parity: the browser pitot-static model must reproduce the APOS reference fixtures
// (apex.systems.pitot-static, exported by APOS modules/systems/pitot_static/web_export.py).
// Run: node --test test/systems-lab/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as S from '../../premium/systems-lab/lib/pitot-static-sim.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const FX = JSON.parse(readFileSync(here('./fixtures/pitot-static-0.1.0.reference.json'), 'utf8'));
const MANIFEST = JSON.parse(readFileSync(here('../../premium/systems-lab/packages/pitot-static/0.1.0/manifest.json'), 'utf8'));

// "Material" disagreement thresholds. Observed errors are float-rounding level (see the report test below).
const TOL = { asi_kt: 0.01, altimeter_ft: 0.01, vsi_fpm: 0.05, pa: 1e-3 };

test('fixtures and manifest describe the same physics constants as the port', () => {
  assert.equal(FX.schema, 'apex.pitot-static-fixtures/1');
  assert.equal(FX.model.vsi_tau_s, S.VSI_TAU_S);
  assert.equal(FX.model.drain_tau_s, S.DRAIN_TAU_S);
  for (const [k, v] of Object.entries({ p0_pa: S.P0_PA, a0_ms: S.A0_MS, isa_k_per_m: S.ISA_K, isa_n: S.ISA_N,
    vsi_tau_s: S.VSI_TAU_S, drain_tau_s: S.DRAIN_TAU_S })) assert.equal(MANIFEST.model[k], v, k);
  const pkgModes = JSON.parse(readFileSync(here('../../premium/systems-lab/packages/pitot-static/0.1.0/scenarios.json'), 'utf8')).modes;
  assert.deepEqual(JSON.parse(JSON.stringify(S.MODES)), pkgModes);
});

test('pure functions match APOS on the reference grid', () => {
  const f = FX.functions;
  for (const [a, p] of f.isa_pressure_pa) assert.ok(Math.abs(S.isaPressurePa(a) - p) < 1e-6, `isa ${a}`);
  for (const [v, q] of f.impact_pressure_pa) assert.ok(Math.abs(S.impactPressurePa(v) - q) < 1e-6, `q ${v}`);
  for (const [dp, kt] of f.kcas_from_differential) assert.ok(Math.abs(S.kcasFromDifferential(dp) - kt) < 1e-9, `kt ${dp}`);
  for (const [p, s, h] of f.pressure_altitude_ft) assert.ok(Math.abs(S.pressureAltitudeFt(p, s) - h) < 1e-6, `alt ${p} ${s}`);
  for (const [p, d] of f.dh_dp_ft_per_pa) assert.ok(Math.abs(S.dhDpFtPerPa(p) - d) < 1e-12, `dhdp ${p}`);
});

const REQUIRED_CASES = ['normal_climb', 'normal_descent', 'pitot_blocked_drain_open_level', 'pitot_drain_open_climb',
  'pitot_and_drain_blocked_climb', 'static_blocked_descent', 'static_blocked_climb', 'onset_mid_climb_then_descend',
  'trapped_pitot_speed_changes', 'static_blocked_speed_changes', 'normal_speed_changes', 'normal_setting_3012'];

test('the fixture set covers every required behaviour', () => {
  const ids = FX.cases.map(c => c.scenario.id);
  for (const id of REQUIRED_CASES) assert.ok(ids.includes(id), `missing fixture case ${id}`);
});

const worst = {};
for (const c of FX.cases) {
  test(`scenario parity: ${c.scenario.id} (${c.scenario.mode})`, () => {
    const sim = S.simulate(c.scenario);
    assert.deepEqual(sim.events, c.events, 'opening events');
    const w = (worst[c.scenario.id] = { asi_kt: 0, altimeter_ft: 0, vsi_fpm: 0, pa: 0 });
    for (const ref of c.frames) {
      const got = sim.frames[ref.frame];
      assert.ok(got, `frame ${ref.frame}`);
      assert.equal(got.failed, ref.failed, `failed @${ref.t}`);
      assert.deepEqual(got.lines, ref.lines, `line states @${ref.t}`);
      assert.deepEqual(Object.keys(got.trapped_pa).sort(), Object.keys(ref.trapped_pa).sort(), `trapped @${ref.t}`);
      for (const k of ['asi_kt', 'altimeter_ft', 'vsi_fpm']) {
        const d = Math.abs(got.indicated[k] - ref.indicated[k]);
        w[k] = Math.max(w[k], d);
        assert.ok(d <= TOL[k], `${k} @t=${ref.t}: browser ${got.indicated[k]} vs APOS ${ref.indicated[k]}`);
      }
      for (const k of ['pitot_line', 'static_line', 'vsi_case']) {
        const d = Math.abs(got.pressure_pa[k] - ref.pressure_pa[k]);
        w.pa = Math.max(w.pa, d);
        assert.ok(d <= TOL.pa, `${k} @t=${ref.t}`);
      }
      for (const k of Object.keys(ref.trapped_pa)) assert.ok(Math.abs(got.trapped_pa[k] - ref.trapped_pa[k]) <= TOL.pa);
    }
  });
}

test('trapped pressure persists: the recorded value never changes after the obstruction', () => {
  const c = FX.cases.find(x => x.scenario.id === 'onset_mid_climb_then_descend');
  const sim = S.simulate(c.scenario);
  const after = sim.frames.filter(f => f.failed);
  assert.ok(after.length > 100);
  const p0 = after[0].trapped_pa.pitot_line;
  for (const f of after) {
    assert.equal(f.trapped_pa.pitot_line, p0);
    assert.equal(f.pressure_pa.pitot_line, p0);
  }
});

test('interactive LiveFlight uses the same physics as a scripted constant-rate climb', () => {
  // Scripted: hold 3000 ft for 2 s, then climb 700 fpm (linear) for 30 s; pitot and drain blocked at t = 1 s.
  const sc = { id: 'live_check', mode: 'pitot_and_drain_blocked', failure_at: 1.0, duration_s: 40, fps: 30,
    setting: 29.92, time_scale: 1.0, conditions: [
      { t: 0, altitude_ft: 3000, kcas: 95, ease: 'linear' }, { t: 2, altitude_ft: 3000, kcas: 95, ease: 'linear' },
      { t: 32, altitude_ft: 3350, kcas: 95, ease: 'linear' }, { t: 40, altitude_ft: 3350, kcas: 95, ease: 'linear' }] };
  const ref = S.simulate(sc);
  const live = new S.LiveFlight({ altitudeFt: 3000, kcas: 95 });
  live.advance(1.0);
  live.setMode('pitot_and_drain_blocked');
  live.advance(1.0);
  live.target = { altitudeFt: 3350, kcas: 95, rateFpm: 700 };
  for (const tCheck of [10, 20, 32, 39]) {
    const snap = live.advance(tCheck - live.t);
    const r = ref.frames[Math.round(tCheck * 30)];
    assert.ok(Math.abs(snap.indicated.asi_kt - r.indicated.asi_kt) < 0.05, `asi @${tCheck}`);
    assert.ok(Math.abs(snap.indicated.altimeter_ft - r.indicated.altimeter_ft) < 0.5, `alt @${tCheck}`);
    assert.ok(Math.abs(snap.indicated.vsi_fpm - r.indicated.vsi_fpm) < 5, `vsi @${tCheck}`);
  }
});

test('instrument needle maps match the APOS dial definitions', () => {
  assert.equal(S.asiNeedleDeg(0), 0);
  assert.equal(S.asiNeedleDeg(40), 30);
  assert.equal(S.asiNeedleDeg(200), 330);
  assert.equal(S.asiNeedleDeg(250), 330);
  assert.deepEqual(S.altimeterNeedlesDeg(3250).map(x => +x.toFixed(6)), [90, 117, 11.7]);
  assert.equal(S.vsiNeedleDeg(0), -90);
  assert.equal(S.vsiNeedleDeg(2000), 80);
  assert.equal(S.vsiNeedleDeg(-5000), -260);
});

test('parity report (largest browser-vs-APOS difference per case)', () => {
  // Printed for the PR description; asserts nothing new.
  console.log(JSON.stringify(worst));
});
