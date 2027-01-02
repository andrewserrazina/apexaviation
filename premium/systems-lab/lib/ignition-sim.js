// LAB004 candidate: qualitative dual-magneto model (docs/systems-lab-v0.2/SYSTEMS_LAB_004_IGNITION_MAGNETOS_SPEC.md §4).
// Pure reducer: no clock, randomness, DOM or hidden state. Four generic cylinders, no firing order, timing, RPM,
// temperature or limit values. It never decides whether a magneto drop is within limits.
// Path "1L" is the plug path in cylinder 1 fed by the LEFT magneto. It is not an upper/lower plug assignment.
// A shorted P-lead is deliberately not modeled: the spec blocks it until source applicability is established.

export const SWITCH_POSITIONS = Object.freeze(['OFF', 'R', 'L', 'BOTH']);
export const SOURCES = Object.freeze(['L', 'R']);
export const CYLINDERS = Object.freeze([1, 2, 3, 4]);
export const PATH_IDS = Object.freeze(CYLINDERS.flatMap((c) => SOURCES.map((s) => `${c}${s}`)));
export const FAULT_VALUES = Object.freeze({
  magneto: Object.freeze(['ok', 'failed']),
  pLead: Object.freeze(['intact', 'open']),
  path: Object.freeze(['ok', 'fouled', 'leadFault']),
});

export function initialState() {
  return {
    switch: 'BOTH',
    engine: 'running',
    rotation: true,
    magnetos: { L: { output: 'ok', pLead: 'intact' }, R: { output: 'ok', pLead: 'intact' } },
    paths: Object.fromEntries(PATH_IDS.map((p) => [p, 'ok'])),
  };
}

// The switch grounds the magneto it turns off: OFF grounds both, R disables L, L disables R.
const switchGrounds = (position, src) => position === 'OFF' || (position === 'R' && src === 'L') || (position === 'L' && src === 'R');

function sourceStatus(state, src, position = state.switch) {
  const m = state.magnetos[src];
  if (m.output !== 'ok') return { live: false, reason: 'failed' };
  if (!switchGrounds(position, src)) return { live: true, reason: 'enabled' };
  // Grounding only works through an intact P-lead.
  return m.pLead === 'intact' ? { live: false, reason: 'grounded-by-switch' } : { live: true, reason: 'open-p-lead' };
}

/** Effective sparks per cylinder while the engine rotates, at a given switch position. */
function sparkMap(state, position = state.switch) {
  const live = Object.fromEntries(SOURCES.map((s) => [s, sourceStatus(state, s, position).live]));
  return CYLINDERS.map((c) => Object.fromEntries(SOURCES.map((s) => [s, live[s] && state.paths[`${c}${s}`] === 'ok'])));
}

const count = (cyl) => SOURCES.filter((s) => cyl[s]).length;

// A running engine with no effective spark anywhere stops; a stopped engine is not rotating.
function settle(state) {
  if (state.engine === 'running' && sparkMap(state).every((c) => count(c) === 0)) return { ...state, engine: 'stopped', rotation: false };
  return { ...state, rotation: state.engine === 'running' };
}

const need = (ok, message) => { if (!ok) throw new Error(`ignition-sim: ${message}`); };

/** (state, action) -> new state. Unknown actions and values throw (fail closed). */
export function reduce(state, action) {
  switch (action?.type) {
    case 'reset':
      return initialState();
    case 'switch':
      need(SWITCH_POSITIONS.includes(action.position), `unknown switch position ${action.position}`);
      return settle({ ...state, switch: action.position });
    case 'fault': {
      const { target, id, value } = action;
      need(Object.hasOwn(FAULT_VALUES, target), `unknown fault target ${target}`);
      need(FAULT_VALUES[target].includes(value), `unknown ${target} value ${value}`);
      if (target === 'path') {
        need(PATH_IDS.includes(id), `unknown path ${id}`);
        return settle({ ...state, paths: { ...state.paths, [id]: value } });
      }
      need(SOURCES.includes(id), `unknown magneto ${id}`);
      const key = target === 'magneto' ? 'output' : 'pLead';
      return settle({ ...state, magnetos: { ...state.magnetos, [id]: { ...state.magnetos[id], [key]: value } } });
    }
    case 'clear': {
      const fresh = initialState();
      return settle({ ...state, magnetos: fresh.magnetos, paths: fresh.paths });
    }
    case 'start':
      // An explicit model input, not a starting procedure.
      return settle({ ...state, engine: 'running', rotation: true });
    case 'rotateProp':
      // Rotation without a running engine: used only to show the hot-magneto hazard. It never starts the engine.
      return { ...state, rotation: true };
    default:
      throw new Error(`ignition-sim: unknown action ${action?.type}`);
  }
}

export const run = (actions, from = initialState()) => actions.reduce(reduce, from);

/**
 * Qualitative indication:
 *   reference   normal running on BOTH (a single lost plug path is masked here: model choice)
 *   drop        fewer effective sparks than the BOTH reference, every cylinder still firing
 *   rough-drop  at least one cylinder has no effective spark
 *   no-change   a selection other than BOTH changed nothing
 *   stops       engine not running
 */
function indicationFor(state, map) {
  if (state.engine !== 'running') return 'stops';
  if (map.some((c) => count(c) === 0)) return 'rough-drop';
  if (state.switch === 'BOTH') return SOURCES.every((s) => map.some((c) => c[s])) ? 'reference' : 'drop';
  const both = sparkMap(state, 'BOTH');
  return map.every((c, i) => SOURCES.every((s) => c[s] === both[i][s])) ? 'no-change' : 'drop';
}

/** Everything the page, the text fallback and the tests read. */
export function view(state) {
  const map = sparkMap(state);
  const rotating = state.rotation;
  const cylinders = CYLINDERS.map((cyl, i) => {
    const sparks = { L: rotating && map[i].L, R: rotating && map[i].R };
    return {
      cyl,
      L: { path: state.paths[`${cyl}L`], spark: sparks.L },
      R: { path: state.paths[`${cyl}R`], spark: sparks.R },
      sparks: count(sparks),
    };
  });
  const sources = Object.fromEntries(SOURCES.map((s) => [s, { ...sourceStatus(state, s), pLead: state.magnetos[s].pLead }]));
  return {
    switch: state.switch,
    engine: state.engine,
    rotation: rotating,
    sources,
    cylinders,
    indication: indicationFor(state, map),
    roughOnBoth: state.engine === 'running' && sparkMap(state, 'BOTH').some((c) => count(c) === 0),
    hotMagneto: state.switch === 'OFF' && SOURCES.some((s) => sources[s].reason === 'open-p-lead'),
  };
}

export const INDICATION_TEXT = Object.freeze({
  reference: 'Reference: normal running on both magnetos',
  drop: 'Drop: fewer sparks, every cylinder still firing',
  'rough-drop': 'Rough drop: at least one cylinder has no spark',
  'no-change': 'No change: this selection changed nothing',
  stops: 'Engine stopped',
});

const REASON_TEXT = Object.freeze({
  enabled: 'Producing when rotated',
  'grounded-by-switch': 'Off: grounded through its P-lead',
  failed: 'No output (teaching fault)',
  'open-p-lead': 'STILL LIVE: open P-lead, the switch cannot ground it',
});
const PATH_TEXT = Object.freeze({ ok: '', fouled: ' (fouled plug)', leadFault: ' (lead fault)' });

/** Text-equivalent table for screen readers and the no-graphics view: [label, value] rows. */
export function stateRows(v) {
  return [
    ['Ignition switch', v.switch],
    ['Engine', v.engine === 'running' ? 'Running' : v.rotation ? 'Stopped; propeller being moved' : 'Stopped'],
    ['Left magneto', REASON_TEXT[v.sources.L.reason]],
    ['Right magneto', REASON_TEXT[v.sources.R.reason]],
    ...v.cylinders.map((c) => [`Cylinder ${c.cyl}`, `${c.sparks} of 2 sparks. Left path ${c.L.spark ? 'sparks' : 'no spark'}${PATH_TEXT[c.L.path]}; right path ${c.R.spark ? 'sparks' : 'no spark'}${PATH_TEXT[c.R.path]}`]),
    ['Indication (qualitative)', INDICATION_TEXT[v.indication]],
  ];
}
