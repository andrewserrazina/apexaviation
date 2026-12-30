// Pitot-static pressure physics for the Apex Advantage Systems Lab.
//
// A line-for-line port of APOS modules/systems/pitot_static/physics.py and controller.simulate() (package
// apex.systems.pitot-static, see ../packages/pitot-static/<version>/manifest.json). APOS is the authority: any change
// here must keep tests/physics-parity.test.mjs passing against the fixtures APOS exports. Pure ES module, no DOM.
//
// Every instrument reading comes only from the pressure its plumbing delivers:
//   ASI       = pitot line minus static line (differential), as calibrated airspeed
//   altimeter = static line against the altimeter setting
//   VSI       = static line against a case pressure that follows it through a calibrated leak (lag)
// Educational simplifications are listed in the package manifest (facts.educational_simplifications).

export const P0_PA = 101325.0;
export const A0_MS = 340.294;
export const KT_MS = 0.514444;
export const FT_M = 0.3048;
export const VSI_TAU_S = 6.0;
export const DRAIN_TAU_S = 2.0;
export const ISA_K = 2.25577e-5;
export const ISA_N = 5.25588;

export function isaPressurePa(altFt) {
  return P0_PA * (1.0 - ISA_K * altFt * FT_M) ** ISA_N;
}

function stdAltitudeFt(pPa) {
  return (1.0 - (pPa / P0_PA) ** (1.0 / ISA_N)) / ISA_K / FT_M;
}

export function pressureAltitudeFt(pPa, settingInhg = 29.92) {
  const pSet = settingInhg * P0_PA / 29.92;
  return stdAltitudeFt(pPa) - stdAltitudeFt(pSet);
}

export function dhDpFtPerPa(pPa) {
  return -(1.0 / ISA_N) * (pPa / P0_PA) ** (1.0 / ISA_N - 1.0) / P0_PA / ISA_K / FT_M;
}

export function impactPressurePa(kcas) {
  const v = Math.max(0.0, kcas) * KT_MS / A0_MS;
  return P0_PA * ((1.0 + 0.2 * v * v) ** 3.5 - 1.0);
}

export function kcasFromDifferential(dpPa) {
  if (dpPa <= 0.0) return 0.0;
  return A0_MS * Math.sqrt(5.0 * ((dpPa / P0_PA + 1.0) ** (2.0 / 7.0) - 1.0)) / KT_MS;
}

export const MODES = Object.freeze({
  normal: Object.freeze({ pitot_inlet: true, drain: true, static_port: true }),
  pitot_blocked_drain_open: Object.freeze({ pitot_inlet: false, drain: true, static_port: true }),
  pitot_and_drain_blocked: Object.freeze({ pitot_inlet: false, drain: false, static_port: true }),
  static_blocked: Object.freeze({ pitot_inlet: true, drain: true, static_port: false }),
});

export class PitotStaticSystem {
  constructor(altFt, kcas, settingInhg = 29.92) {
    const ps = isaPressurePa(altFt);
    this.setting = settingInhg;
    this.openings = { ...MODES.normal };
    this.pitotLine = ps + impactPressurePa(kcas);
    this.staticLine = ps;
    this.vsiCase = ps;
    this.trapped = {};          // { pitot_line, static_line } recorded once, at the moment of obstruction
    this.events = [];
  }

  setOpenings(t, openings) {
    for (const [k, v] of Object.entries(openings)) {
      if (this.openings[k] !== v) {
        this.events.push({ t: round6(t), opening: k, open: v });
        this.openings[k] = v;
      }
    }
    if (!this.openings.pitot_inlet && !this.openings.drain) {
      if (!('pitot_line' in this.trapped)) this.trapped.pitot_line = this.pitotLine;
    } else delete this.trapped.pitot_line;
    if (!this.openings.static_port) {
      if (!('static_line' in this.trapped)) this.trapped.static_line = this.staticLine;
    } else delete this.trapped.static_line;
  }

  step(dt, altFt, kcas) {
    const psOut = isaPressurePa(altFt);
    const ptOut = psOut + impactPressurePa(kcas);
    const o = this.openings;
    if (o.pitot_inlet) this.pitotLine = ptOut;
    else if (o.drain) this.pitotLine = psOut + (this.pitotLine - psOut) * Math.exp(-dt / DRAIN_TAU_S);
    else this.pitotLine = this.trapped.pitot_line;
    this.staticLine = o.static_port ? psOut : this.trapped.static_line;
    this.vsiCase = this.staticLine + (this.vsiCase - this.staticLine) * Math.exp(-dt / VSI_TAU_S);
    return [psOut, ptOut];
  }

  indications() {
    const diff = this.pitotLine - this.staticLine;
    const rate = (this.staticLine - this.vsiCase) / VSI_TAU_S;
    return {
      asi_kt: kcasFromDifferential(diff),
      altimeter_ft: pressureAltitudeFt(this.staticLine, this.setting),
      vsi_fpm: dhDpFtPerPa(this.staticLine) * rate * 60.0,
      asi_differential_pa: diff,
    };
  }

  lineStates() {
    const o = this.openings;
    return {
      pitot_inlet: o.pitot_inlet ? 'open' : 'blocked',
      drain: o.drain ? 'open' : 'blocked',
      static_port: o.static_port ? 'open' : 'blocked',
      pitot_line: o.pitot_inlet ? 'live' : o.drain ? 'venting' : 'trapped',
      static_line: o.static_port ? 'live' : 'trapped',
    };
  }
}

function round6(x) { return Math.round(x * 1e6) / 1e6; }

// ------------------------------------------------------------------------------------------- scripted scenarios

export function conditionAt(conds, t) {
  if (t <= conds[0].t) return [conds[0].altitude_ft, conds[0].kcas];
  for (let i = 0; i + 1 < conds.length; i++) {
    const a = conds[i], b = conds[i + 1];
    if (t <= b.t) {
      let u = (t - a.t) / (b.t - a.t);
      if (b.ease === 'smooth') u = u * u * (3 - 2 * u);
      return [a.altitude_ft + (b.altitude_ft - a.altitude_ft) * u, a.kcas + (b.kcas - a.kcas) * u];
    }
  }
  const last = conds[conds.length - 1];
  return [last.altitude_ft, last.kcas];
}

/** Same contract as APOS controller.simulate(): one record per frame (t = k / fps), physics in simulated time
 *  (video time x time_scale), `substeps` integration steps per frame, failure applied exactly at failure_at. */
export function simulate(sc, substeps = 8) {
  const fps = sc.fps;
  const n = Math.max(1, Math.round(sc.duration_s * fps));
  const [alt0, v0] = conditionAt(sc.conditions, 0.0);
  const sys = new PitotStaticSystem(alt0, v0, sc.setting);
  const dt = 1.0 / fps / substeps;
  const kS = sc.time_scale ?? 1.0;
  const mode = MODES[sc.mode];
  if (!mode) throw new Error(`unknown mode ${sc.mode}`);
  const frames = [];
  let t = 0.0, failed = false;
  for (let k = 0; k < n; k++) {
    const tk = k / fps;
    while (t < tk - 1e-12) {
      const tNext = Math.min(tk, t + dt);
      if (!failed && sc.failure_at != null && tNext >= sc.failure_at - 1e-12) {
        const [altF, vF] = conditionAt(sc.conditions, sc.failure_at);
        sys.step(Math.max(0.0, sc.failure_at - t) * kS, altF, vF);
        sys.setOpenings(sc.failure_at, mode);
        failed = true;
        t = Math.max(t, sc.failure_at);
      }
      const [alt, v] = conditionAt(sc.conditions, tNext);
      sys.step((tNext - t) * kS, alt, v);
      t = tNext;
    }
    if (k === 0 && sc.failure_at != null && sc.failure_at <= 0.0 && !failed) {
      sys.setOpenings(0.0, mode);
      failed = true;
    }
    const [alt, v] = conditionAt(sc.conditions, tk);
    const psOut = isaPressurePa(alt);
    const [altN] = conditionAt(sc.conditions, tk + 1.0 / fps);
    const [altP] = conditionAt(sc.conditions, Math.max(0.0, tk - 1.0 / fps));
    const span = (tk + 1.0 / fps) - Math.max(0.0, tk - 1.0 / fps);
    frames.push({
      frame: k, t: round6(tk), failed,
      actual: { altitude_ft: alt, kcas: v, vs_fpm: (altN - altP) / (span * kS) * 60.0 },
      pressure_pa: { outside_static: psOut, outside_total: psOut + impactPressurePa(v), pitot_line: sys.pitotLine,
        static_line: sys.staticLine, vsi_case: sys.vsiCase },
      indicated: sys.indications(), lines: sys.lineStates(), trapped_pa: { ...sys.trapped },
    });
  }
  return { events: sys.events, frames };
}

// ------------------------------------------------------------------------------------------- interactive flight

/** Real-time driver for the lab: the student sets a target altitude, vertical rate and airspeed; the aircraft moves
 *  toward them at that rate, and the same PitotStaticSystem.step() integrates the plumbing. Mode changes apply at
 *  the current simulated time, so trapped pressures are captured exactly as in APOS. */
export class LiveFlight {
  constructor({ altitudeFt = 3000, kcas = 95, settingInhg = 29.92 } = {}) {
    this.t = 0;
    this.altitudeFt = altitudeFt;
    this.kcas = kcas;
    this.vsFpm = 0;
    this.target = { altitudeFt, kcas, rateFpm: 700 };
    this.system = new PitotStaticSystem(altitudeFt, kcas, settingInhg);
    this.mode = 'normal';
  }

  setMode(mode) {
    if (!MODES[mode]) throw new Error(`unknown mode ${mode}`);
    this.mode = mode;
    this.system.setOpenings(this.t, MODES[mode]);
  }

  /** Advance by `seconds` of simulated time in steps no longer than maxDt (matches APOS's fine integration). */
  advance(seconds, maxDt = 1 / 240) {
    let left = Math.max(0, seconds);
    while (left > 1e-12) {
      const dt = Math.min(maxDt, left);
      left -= dt;
      const dAlt = this.target.altitudeFt - this.altitudeFt;
      const maxStep = Math.abs(this.target.rateFpm) / 60 * dt;
      const climb = Math.abs(dAlt) <= maxStep ? dAlt : Math.sign(dAlt) * maxStep;
      this.altitudeFt += climb;
      this.vsFpm = climb / dt * 60;
      const dV = this.target.kcas - this.kcas;
      const maxAcc = 3.0 * dt;                    // educational: about 3 kt per second
      this.kcas += Math.abs(dV) <= maxAcc ? dV : Math.sign(dV) * maxAcc;
      this.t += dt;
      this.system.step(dt, this.altitudeFt, this.kcas);
    }
    return this.snapshot();
  }

  snapshot() {
    const s = this.system;
    const psOut = isaPressurePa(this.altitudeFt);
    return {
      t: this.t, mode: this.mode,
      actual: { altitude_ft: this.altitudeFt, kcas: this.kcas, vs_fpm: this.vsFpm },
      pressure_pa: { outside_static: psOut, outside_total: psOut + impactPressurePa(this.kcas),
        pitot_line: s.pitotLine, static_line: s.staticLine, vsi_case: s.vsiCase },
      indicated: s.indications(), lines: s.lineStates(), trapped_pa: { ...s.trapped },
    };
  }
}

// ------------------------------------------------------------------------------------------- instrument needles
// Same dial maps as APOS controller.py (asi_needle_deg, altimeter_needles_deg, vsi_needle_deg).

export function asiNeedleDeg(kt) {
  const k = Math.max(0, Math.min(200, kt));
  return k < 40 ? 30 * k / 40 : 30 + (k - 40) * 300 / 160;
}

export function altimeterNeedlesDeg(ft) {
  const mod = (x, m) => ((x % m) + m) % m;   // Python % semantics for negative altitudes
  return [mod(ft, 1000) / 1000 * 360, mod(ft, 10000) / 10000 * 360, mod(ft, 100000) / 100000 * 360];
}

export function vsiNeedleDeg(fpm) {
  const f = Math.max(-2000, Math.min(2000, fpm));
  return -90 + f / 2000 * 170;
}
