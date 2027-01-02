// Systems Lab 003: deterministic, qualitative model of a representative float-type carburetor.
// No DOM, no rendering, no clock, no randomness, and no student-facing text (content/carburetion.json).
//
// QUALITATIVE INDICES. Every quantity is a unitless teaching index (INDEX_KEYS, each 0..1 in derive().index).
// Thresholds and rates are chosen only to show direction of change. None is a measurement, a specification, a
// property of any particular carburetor, or a basis for operating an aircraft.
//
// Safety behaviour the model is required to keep:
//   - carburetor heat does not guarantee recovery: melting depends on the exhaust heat available;
//   - heavy enough ice stops the engine;
//   - a stopped engine stays stopped. Restarting is not modeled.
//
// Time advances in fixed ticks of whole milliseconds, so the same inputs over the same elapsed time give the same
// state no matter how the caller slices the frames.

export const TICK_MS = 50;

export const ALTITUDES = Object.freeze(['low', 'mid', 'high']);
export const CONDITIONS = Object.freeze(['dry', 'possible', 'serious']);
export const DEFAULT_INPUTS = Object.freeze({ throttle: 0.6, mixture: 1, carbHeat: false, altitude: 'low', condition: 'dry' });
export const INDEX_KEYS = Object.freeze(['airflow', 'venturiDrop', 'fuelFlow', 'richness', 'floatLevel', 'needleOpening', 'ice', 'heatSupply', 'power']);

const IDLE_OPENING = 0.15;       // the throttle stop: the valve never fully closes
const CUTOFF = 0.05;             // mixture positions at or below this shut the fuel off
const AIR_DENSITY = { low: 1, mid: 0.9, high: 0.8 };
const HEATED_DENSITY = 0.9;
const ICE_RATE = { dry: 0, possible: 0.012, serious: 0.03 };    // per second of teaching time
const ICE_LOW_THROTTLE = 0.35;   // below this, ice at the nearly closed valve builds faster
const ICE_LOW_FACTOR = 1.5;
const ICE_MELT = 0.1;            // per second with heat on and full exhaust heat available
const ICE_CHOKE = 0.85;          // share of the passage a full ice build-up takes away
const STALL_ICE = 0.85;          // this much ice stops the engine at any throttle
const STALL_AIRFLOW = 0.07;      // so does choking the airflow below this
const STOPPED_AIRFLOW = 0.1;     // share of airflow drawn once the engine has stopped
const HEAT_FLOOR = 0.1;
const HEAT_FULL_POWER = 0.55;    // power index at which exhaust heat is plentiful
const HEAT_LAG_S = 6;
const FLOAT_GAIN = 5;            // needle opening per unit of level below the shut-off level (1.0): rigid linkage
const NEEDLE_MAX_FLOW = 1.25;    // wide-open inlet valve, always more than the engine can draw
const CHAMBER_RATE = 0.25;
const RPM_LAG_S = 1.2;
const TREND_BAND = 0.002;

const clamp01 = (v) => Math.min(1, Math.max(0, v));

export function normalizeInputs(inputs = {}) {
  const out = { ...DEFAULT_INPUTS, ...inputs };
  for (const k of ['throttle', 'mixture']) {
    if (!Number.isFinite(out[k])) throw new Error(`${k} must be a number`);
    out[k] = clamp01(out[k]);
  }
  out.carbHeat = !!out.carbHeat;
  if (!ALTITUDES.includes(out.altitude)) throw new Error(`unknown altitude ${out.altitude}`);
  if (!CONDITIONS.includes(out.condition)) throw new Error(`unknown condition ${out.condition}`);
  return out;
}

export function mixtureBand(richness) {
  if (richness <= 0) return 'cutoff';
  if (richness < 0.78) return 'too-lean';
  if (richness < 0.9) return 'lean';
  if (richness <= 1.18) return 'balanced';
  return 'rich';
}

const openingFor = (throttle) => IDLE_OPENING + (1 - IDLE_OPENING) * throttle;
const icingRate = ({ condition, throttle }) => ICE_RATE[condition] * (throttle < ICE_LOW_THROTTLE ? ICE_LOW_FACTOR : 1);

/** Why the engine is not firing: null, 'fuel' or 'ice'. A prior cause is never cleared. */
function stopCause(inputs, ice, prior) {
  if (prior) return prior;
  if (inputs.mixture <= CUTOFF) return 'fuel';
  if (ice > 0 && (ice >= STALL_ICE || openingFor(inputs.throttle) * (1 - ICE_CHOKE * ice) < STALL_AIRFLOW)) return 'ice';
  return null;
}

/** The instantaneous air and fuel picture for one set of inputs, amount of ice and stop cause. */
export function flows(inputs, ice = 0, stopped = null) {
  const { mixture, carbHeat, altitude } = inputs;
  const cause = stopCause(inputs, ice, stopped);
  const airflow = openingFor(inputs.throttle) * (1 - ICE_CHOKE * ice) * (cause ? STOPPED_AIRFLOW : 1);
  const density = AIR_DENSITY[altitude] * (carbHeat ? HEATED_DENSITY : 1);
  const metering = mixture <= CUTOFF ? 0 : 0.5 + 0.6 * mixture;
  const richness = metering / density;
  const fuelFlow = cause ? 0 : airflow * metering;
  const melting = !cause && carbHeat && ice > 0.02;
  const band = mixtureBand(richness);
  let power = 0;
  if (!cause) {
    const quality = Math.max(0.35, 1 - Math.abs(richness - 1.03) * 0.8);
    power = airflow * density * quality * (melting ? 0.85 : 1);
  }
  const engine = cause ? 'stopped' : melting || band === 'too-lean' ? 'rough' : 'running';
  return { airflow, venturiDrop: airflow * airflow, density, richness, fuelFlow, mixtureBand: band, melting, power, engine, stopCause: cause };
}

const needleFor = (level) => clamp01((1 - level) * FLOAT_GAIN);
const restingLevel = (fuelFlow) => 1 - fuelFlow / NEEDLE_MAX_FLOW / FLOAT_GAIN;
const heatTarget = (f) => (f.stopCause ? 0 : HEAT_FLOOR + (1 - HEAT_FLOOR) * Math.min(1, f.power / HEAT_FULL_POWER));

/** A settled state for the given inputs (float at rest, RPM no longer changing). */
export function initialState(inputs = {}, { ice = 0 } = {}) {
  const i = normalizeInputs(inputs);
  const f = flows(i, clamp01(ice));
  return Object.freeze({ ms: 0, carry: 0, ice: clamp01(ice), level: restingLevel(f.fuelFlow), rpm: f.power,
    heat: heatTarget(f), stopped: f.stopCause });
}

function tick(state, inputs) {
  const dt = TICK_MS / 1000;
  const build = state.stopped ? 0 : icingRate(inputs);
  const melt = inputs.carbHeat ? ICE_MELT * state.heat : 0;
  const ice = clamp01(state.ice + (build - melt) * dt);
  const f = flows(inputs, ice, state.stopped);
  const inflow = needleFor(state.level) * NEEDLE_MAX_FLOW;
  const level = clamp01(state.level + (inflow - f.fuelFlow) * CHAMBER_RATE * dt);
  const rpm = state.rpm + (f.power - state.rpm) * (dt / RPM_LAG_S);
  const heat = state.heat + (heatTarget(f) - state.heat) * (dt / HEAT_LAG_S);
  return { ms: state.ms + TICK_MS, ice, level, rpm, heat, stopped: f.stopCause };
}

/** Pure: the state `ms` milliseconds later with the inputs held. Leftover time below one tick is carried. */
export function advance(state, inputs, ms) {
  if (!Number.isFinite(ms)) throw new Error('ms must be a number');
  const i = normalizeInputs(inputs);
  let left = state.carry + Math.max(0, Math.round(ms));
  let next = state;
  while (left >= TICK_MS) { next = tick(next, i); left -= TICK_MS; }
  return Object.freeze({ ms: next.ms, ice: next.ice, level: next.level, rpm: next.rpm, heat: next.heat, stopped: next.stopped, carry: left });
}

/**
 * Pure: apply the model actions of a guided step or scenario to a session {inputs, state}.
 * Model actions are { reset: true }, { set: {...inputs} } and { run: ms }. Other keys (view, part, pause) belong
 * to the presentation and are ignored here.
 */
export function applyActions(session, actions = []) {
  let { inputs, state } = session;
  for (const a of actions) {
    if (a.reset) { inputs = { ...DEFAULT_INPUTS }; state = initialState(inputs); }
    if (a.set) inputs = normalizeInputs({ ...inputs, ...a.set });
    if (a.run) state = advance(state, inputs, a.run);
  }
  return { inputs, state };
}

const size = (v, low = 0.35, high = 0.7) => (v < low ? 'low' : v < high ? 'moderate' : 'high');

/** Pure: everything a presentation needs, as indices to draw with and keys to look words up with. */
export function derive(state, inputs) {
  const i = normalizeInputs(inputs);
  const f = flows(i, state.ice, state.stopped);
  const needle = needleFor(state.level);
  const diff = f.power - state.rpm;
  const rpmTrend = f.engine === 'stopped' ? 'stopped' : diff > TREND_BAND ? 'rising' : diff < -TREND_BAND ? 'falling' : 'steady';
  const iceBand = state.ice <= 0.02 ? 'none' : state.ice < 0.5 ? 'forming' : 'heavy';
  return {
    inputs: i,
    ...f,
    ice: state.ice,
    level: state.level,
    heat: state.heat,
    needle,
    rpmTrend,
    index: {
      airflow: clamp01(f.airflow), venturiDrop: clamp01(f.venturiDrop), fuelFlow: clamp01(f.fuelFlow / 1.1),
      richness: clamp01(f.richness / 1.6), floatLevel: state.level, needleOpening: needle, ice: state.ice,
      heatSupply: clamp01(state.heat), power: clamp01(f.power),
    },
    words: {
      airflow: size(f.airflow),
      venturiDrop: size(f.venturiDrop, 0.2, 0.55),
      fuelFlow: f.fuelFlow <= 0 ? 'none' : size(f.fuelFlow),
      needle: needle < 0.02 ? 'closed' : needle < 0.4 ? 'slight' : 'open',
      mixtureBand: f.mixtureBand,
      airPath: i.carbHeat ? 'heated' : 'filtered',
      heatSupply: state.heat >= 0.7 ? 'ample' : state.heat >= 0.2 ? 'reduced' : 'little',
      ice: iceBand,
      rpmTrend,
      engine: f.engine,
    },
    iceRisk: i.condition,
    message: messageKey(f, i, state),
  };
}

/** The one thing most worth saying right now (a key into content.messages). */
function messageKey(f, i, state) {
  if (f.stopCause === 'ice') return 'stoppedIce';
  if (f.stopCause === 'fuel') return 'cutoff';
  if (f.melting) return icingRate(i) > ICE_MELT * state.heat ? 'heatWeak' : 'melting';
  if (state.ice > 0.02) return i.condition === 'dry' ? 'iceRemains' : state.ice < 0.5 ? 'icing' : 'icingHeavy';
  if (f.mixtureBand === 'too-lean') return 'tooLean';
  if (i.carbHeat) return 'heatClear';
  if (f.mixtureBand === 'lean') return 'lean';
  if (f.mixtureBand === 'rich') return 'rich';
  return 'normal';
}
