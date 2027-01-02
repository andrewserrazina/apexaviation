// Systems Lab 003: deterministic, qualitative model of a representative float-type carburetor.
// No DOM, no rendering, no clock, no randomness, and no student-facing text (content/carburetion.json).
//
// Every quantity is a unitless teaching index. Nothing here is a measurement, a specification or a property of any
// particular carburetor, and none of the indices is shown to students as a number.
//
// Time advances in fixed ticks of whole milliseconds, so the same inputs over the same elapsed time give the same
// state no matter how the caller slices the frames.

export const TICK_MS = 50;

export const ALTITUDES = Object.freeze(['low', 'mid', 'high']);
export const CONDITIONS = Object.freeze(['dry', 'possible', 'serious']);
export const DEFAULT_INPUTS = Object.freeze({ throttle: 0.6, mixture: 1, carbHeat: false, altitude: 'low', condition: 'dry' });

const IDLE_OPENING = 0.15;       // the throttle stop: the valve never fully closes
const CUTOFF = 0.05;             // mixture positions at or below this shut the fuel off
const AIR_DENSITY = { low: 1, mid: 0.9, high: 0.8 };
const HEATED_DENSITY = 0.9;
const ICE_RATE = { dry: 0, possible: 0.012, serious: 0.035 };   // per second of teaching time
const ICE_LOW_THROTTLE = 0.35;   // below this, ice at the nearly closed valve builds faster
const ICE_MELT = 0.1;            // per second with heat on
const ICE_CHOKE = 0.6;           // share of the passage a full ice build-up takes away
const FLOAT_GAIN = 5;            // needle opening per unit of level below the shut-off level (1.0)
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

/** The instantaneous air and fuel picture for one set of inputs and one amount of ice. */
export function flows(inputs, ice = 0) {
  const { throttle, mixture, carbHeat, altitude } = inputs;
  const stopped = mixture <= CUTOFF;
  const opening = IDLE_OPENING + (1 - IDLE_OPENING) * throttle;
  const airflow = opening * (1 - ICE_CHOKE * ice);
  const density = AIR_DENSITY[altitude] * (carbHeat ? HEATED_DENSITY : 1);
  const metering = stopped ? 0 : 0.5 + 0.6 * mixture;
  const richness = metering / density;
  const fuelFlow = airflow * metering;
  const melting = carbHeat && ice > 0.02;
  const band = mixtureBand(richness);
  let power = 0;
  if (!stopped) {
    const quality = Math.max(0.35, 1 - Math.abs(richness - 1.03) * 0.8);
    power = airflow * density * quality * (melting ? 0.85 : 1);
  }
  const engine = stopped ? 'stopped' : melting || band === 'too-lean' ? 'rough' : 'running';
  return { airflow, venturiDrop: airflow * airflow, density, richness, fuelFlow, mixtureBand: band, melting, power, engine };
}

const needleFor = (level) => clamp01((1 - level) * FLOAT_GAIN);
const restingLevel = (fuelFlow) => 1 - fuelFlow / NEEDLE_MAX_FLOW / FLOAT_GAIN;

/** A settled state for the given inputs (float at rest, RPM no longer changing). */
export function initialState(inputs = {}, { ice = 0 } = {}) {
  const i = normalizeInputs(inputs);
  const f = flows(i, clamp01(ice));
  return Object.freeze({ ms: 0, carry: 0, ice: clamp01(ice), level: restingLevel(f.fuelFlow), rpm: f.power });
}

function tick(state, inputs) {
  const dt = TICK_MS / 1000;
  const rate = ICE_RATE[inputs.condition] * (inputs.throttle < ICE_LOW_THROTTLE ? 1.5 : 1);
  const ice = clamp01(state.ice + (inputs.carbHeat ? -ICE_MELT : rate) * dt);
  const f = flows(inputs, ice);
  const inflow = needleFor(state.level) * NEEDLE_MAX_FLOW;
  const level = clamp01(state.level + (inflow - f.fuelFlow) * CHAMBER_RATE * dt);
  const rpm = state.rpm + (f.power - state.rpm) * (dt / RPM_LAG_S);
  return { ms: state.ms + TICK_MS, ice, level, rpm };
}

/** Pure: the state `ms` milliseconds later with the inputs held. Leftover time below one tick is carried. */
export function advance(state, inputs, ms) {
  const i = normalizeInputs(inputs);
  let left = state.carry + Math.max(0, Math.round(ms));
  let next = state;
  while (left >= TICK_MS) { next = tick(next, i); left -= TICK_MS; }
  return Object.freeze({ ms: next.ms, ice: next.ice, level: next.level, rpm: next.rpm, carry: left });
}

const size = (v, low = 0.35, high = 0.7) => (v < low ? 'low' : v < high ? 'moderate' : 'high');

/** Pure: everything a presentation needs, as numbers to draw with and keys to look words up with. */
export function derive(state, inputs) {
  const i = normalizeInputs(inputs);
  const f = flows(i, state.ice);
  const needle = needleFor(state.level);
  const diff = f.power - state.rpm;
  const rpmTrend = f.engine === 'stopped' ? 'stopped' : diff > TREND_BAND ? 'rising' : diff < -TREND_BAND ? 'falling' : 'steady';
  const iceBand = state.ice <= 0.02 ? 'none' : state.ice < 0.5 ? 'forming' : 'heavy';
  return {
    inputs: i,
    ...f,
    ice: state.ice,
    level: state.level,
    needle,
    rpmTrend,
    words: {
      airflow: size(f.airflow),
      venturiDrop: size(f.venturiDrop, 0.2, 0.55),
      fuelFlow: f.fuelFlow <= 0 ? 'none' : size(f.fuelFlow),
      needle: needle < 0.02 ? 'closed' : needle < 0.4 ? 'slight' : 'open',
      mixtureBand: f.mixtureBand,
      airPath: i.carbHeat ? 'heated' : 'filtered',
      ice: iceBand,
      rpmTrend,
      engine: f.engine,
    },
    iceRisk: i.condition,
    message: messageKey(f, i, state.ice),
  };
}

/** The one thing most worth saying right now (a key into content.messages). */
function messageKey(f, i, ice) {
  if (f.engine === 'stopped') return 'cutoff';
  if (f.melting) return 'melting';
  if (ice > 0.02) return i.condition === 'dry' ? 'iceRemains' : 'icing';
  if (f.mixtureBand === 'too-lean') return 'tooLean';
  if (i.carbHeat) return 'heatClear';
  if (f.mixtureBand === 'lean') return 'lean';
  if (f.mixtureBand === 'rich') return 'rich';
  return 'normal';
}
