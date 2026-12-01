// Lycoming O-360-A4M four-stroke cycle: browser port of APOS modules/systems/o360_engine/cycle.py.
// APOS is the authority. This file must reproduce reference-fixtures.json exactly
// (test/systems-lab/o360-parity.test.mjs). All angles are degrees of crankshaft rotation.
//
// A cylinder's own cycle ("local") angle runs 0-720: 0 TDC start of intake, 180 BDC, 360 firing TDC, 540 BDC.
// Those four equal strokes are the SIMPLIFIED instructional phases. Valve events (representative, not Lycoming cam
// data) lead and lag the dead centres and are reported separately.

export const PHASES = ['intake', 'compression', 'power', 'exhaust'];

export const norm720 = (a) => ((a % 720) + 720) % 720;

export function createCycle(model) {
  const r = model.crank_radius_in;
  const l = model.rod_length_in;
  const edu = model.educational;
  const offsets = Object.fromEntries(Object.entries(model.cycle_offsets).map(([c, o]) => [Number(c), o]));
  const cylinders = Object.keys(offsets).map(Number).sort((a, b) => a - b);
  const events = {
    intake: [norm720(720 - edu.intake_opens_btdc), 180 + edu.intake_closes_abdc],
    exhaust: [540 - edu.exhaust_opens_bbdc, norm720(720 + edu.exhaust_closes_atdc)],
  };
  const sparkLocal = 360 - model.spark_btc_deg;

  const localAngle = (crank, cyl) => norm720(crank - offsets[cyl]);
  const phase = (a) => PHASES[Math.floor(norm720(a) / 180) % 4];
  const rad = (d) => (d * Math.PI) / 180;

  function pistonTravel(a) {
    const t = rad(a);
    const pin = r * Math.cos(t) + Math.sqrt(l * l - (r * Math.sin(t)) ** 2);
    return (r + l) - pin;
  }
  function pinDistance(a) {          // crank centreline to piston pin, along the cylinder axis
    const t = rad(a);
    return r * Math.cos(t) + Math.sqrt(l * l - (r * Math.sin(t)) ** 2);
  }
  const rodAngle = (a) => (Math.asin((r * Math.sin(rad(a))) / l) * 180) / Math.PI;

  function valveLift(a, valve) {
    const [open, close] = events[valve];
    const span = norm720(close - open);
    const into = norm720(a - open);
    if (into > span) return 0;
    const u = into / span;
    return u <= 0 || u >= 1 ? 0 : Math.sin(Math.PI * u);
  }

  function cylinderState(crank, cyl) {
    const a = localAngle(crank, cyl);
    const intake = valveLift(a, 'intake');
    const exhaust = valveLift(a, 'exhaust');
    return {
      cylinder: cyl, local_deg: a, phase: phase(a),
      piston_travel_in: pistonTravel(a), rod_angle_deg: rodAngle(a),
      intake_lift: intake, exhaust_lift: exhaust, overlap: intake > 0 && exhaust > 0,
      pin_distance_in: pinDistance(a),
      // Direction the piston is moving (true = toward the crankshaft). Local 0-180 and 360-540 move inward.
      moving_in: norm720(a) % 360 < 180,
      // Within 30 degrees after the spark (and before BDC), for the "combustion glow" only.
      burning: a >= sparkLocal && a < sparkLocal + 30 + model.spark_btc_deg,
    };
  }

  function engineState(crank) {
    return { crank_deg: norm720(crank), cylinders: cylinders.map((c) => cylinderState(crank, c)) };
  }

  const firingSequence = () => cylinders.map((c) => [offsets[c] + 360, c]).sort((a, b) => a[0] - b[0]);

  return { cylinders, events, sparkLocal, localAngle, phase, pistonTravel, rodAngle, valveLift,
    cylinderState, engineState, firingSequence, model };
}
