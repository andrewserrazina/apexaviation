// LAB004 candidate: pure qualitative ignition model.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { initialState, reduce, run, view, stateRows, PATH_IDS, SWITCH_POSITIONS, SOURCES, FAULT_VALUES } from '../../premium/systems-lab/lib/ignition-sim.js';

const S = (position) => ({ type: 'switch', position });
const F = (target, id, value) => ({ type: 'fault', target, id, value });
const at = (...actions) => view(run(actions));
const sparks = (v) => v.cylinders.map((c) => c.sparks);
const ALL_FAULTS = [
  ...SOURCES.flatMap((s) => [F('magneto', s, 'failed'), F('pLead', s, 'open')]),
  ...PATH_IDS.flatMap((p) => [F('path', p, 'fouled'), F('path', p, 'leadFault')]),
];

test('normal dual ignition gives two sparks per cylinder', () => {
  const v = at();
  assert.deepEqual(sparks(v), [2, 2, 2, 2]);
  assert.equal(v.indication, 'reference');
  assert.equal(v.hotMagneto, false);
});

test('switch positions ground the deselected magneto and OFF stops the engine', () => {
  assert.equal(at(S('R')).sources.L.reason, 'grounded-by-switch');
  assert.equal(at(S('L')).sources.R.reason, 'grounded-by-switch');
  assert.equal(at(S('R')).indication, 'drop');
  assert.equal(at(S('OFF')).indication, 'stops');
  assert.deepEqual(sparks(at(S('OFF'))), [0, 0, 0, 0]);
});

test('a failed source drops on BOTH and stops the engine when it is the only one selected', () => {
  for (const [dead, deadOnly, other] of [['L', 'L', 'R'], ['R', 'R', 'L']]) {
    assert.equal(at(F('magneto', dead, 'failed')).indication, 'drop');
    assert.equal(at(F('magneto', dead, 'failed'), S(deadOnly)).indication, 'stops');
    assert.equal(at(F('magneto', dead, 'failed'), S(other)).indication, 'no-change');
  }
});

test('one fouled path is masked on BOTH and exposed alone; lead fault looks the same', () => {
  for (const value of ['fouled', 'leadFault']) {
    assert.equal(at(F('path', '1L', value)).indication, 'reference');
    assert.equal(at(F('path', '1L', value)).cylinders[0].sparks, 1);
    assert.equal(at(F('path', '1L', value), S('L')).indication, 'rough-drop');
    assert.equal(at(F('path', '1L', value), S('R')).indication, 'drop');
  }
  const fouled = at(F('path', '3R', 'fouled'), S('R'));
  const lead = at(F('path', '3R', 'leadFault'), S('R'));
  assert.equal(fouled.indication, lead.indication);
  assert.deepEqual(sparks(fouled), sparks(lead));
});

test('both paths lost in one cylinder is rough on BOTH', () => {
  const v = at(F('path', '2L', 'fouled'), F('path', '2R', 'fouled'));
  assert.equal(v.indication, 'rough-drop');
  assert.equal(v.roughOnBoth, true);
});

test('open P-lead: switch cannot ground it, and OFF raises the hot-magneto flag', () => {
  const noChange = at(F('pLead', 'L', 'open'), S('R'));
  assert.equal(noChange.indication, 'no-change');
  assert.equal(noChange.hotMagneto, false);
  const hot = at(F('pLead', 'L', 'open'), S('OFF'));
  assert.equal(hot.engine, 'running');
  assert.equal(hot.hotMagneto, true);
  assert.equal(hot.sources.L.reason, 'open-p-lead');
});

test('hot magneto sparks when a stopped propeller is moved; a healthy one does not', () => {
  const stopped = run([S('OFF')]);
  assert.deepEqual(sparks(view(reduce(stopped, { type: 'rotateProp' }))), [0, 0, 0, 0]);
  // Open lead appears while stopped: no sparks until something rotates.
  const opened = reduce(stopped, F('pLead', 'R', 'open'));
  assert.deepEqual(sparks(view(opened)), [0, 0, 0, 0]);
  const moved = view(reduce(opened, { type: 'rotateProp' }));
  assert.deepEqual(sparks(moved), [1, 1, 1, 1]);
  assert.equal(moved.engine, 'stopped', 'rotating the propeller never starts the model engine');
});

test('a stopped engine only restarts through the explicit start input', () => {
  const stopped = run([S('OFF')]);
  assert.equal(reduce(stopped, S('BOTH')).engine, 'stopped');
  assert.equal(run([S('BOTH'), { type: 'start' }], stopped).engine, 'running');
  assert.equal(reduce(stopped, { type: 'start' }).engine, 'stopped', 'OFF: start cannot keep a healthy system running');
});

test('mirrored source faults mirror the outputs', () => {
  const l = at(F('magneto', 'L', 'failed'));
  const r = at(F('magneto', 'R', 'failed'));
  assert.deepEqual(sparks(l), sparks(r));
  assert.equal(l.indication, r.indication);
});

test('output and path faults never add sparks; no fault exceeds the healthy BOTH reference', () => {
  for (const position of SWITCH_POSITIONS) {
    const base = sparks(at(S(position)));
    for (const fault of ALL_FAULTS) {
      const after = sparks(at(fault, S(position)));
      after.forEach((n, i) => {
        assert.ok(n <= 2);
        // An open P-lead is the one fault that keeps sparks the switch should have removed: that is the hazard.
        if (fault.target !== 'pLead') assert.ok(n <= base[i], `${position} ${fault.target} ${fault.id}`);
      });
    }
  }
});

test('deterministic, pure, reset idempotent, clear restores health', () => {
  const actions = [F('path', '4L', 'fouled'), S('L'), F('pLead', 'R', 'open'), S('OFF')];
  assert.deepEqual(run(actions), run(actions));
  const s = initialState();
  const frozen = JSON.stringify(s);
  actions.reduce(reduce, s);
  assert.equal(JSON.stringify(s), frozen);
  assert.deepEqual(reduce(run(actions), { type: 'reset' }), s);
  assert.deepEqual(reduce(reduce(s, { type: 'reset' }), { type: 'reset' }), s);
  assert.deepEqual(reduce(run(actions), { type: 'clear' }).paths, s.paths);
  const source = fs.readFileSync(new URL('../../premium/systems-lab/lib/ignition-sim.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Math\.random|Date\.|setTimeout|document\.|window\./);
});

test('unknown and blocked inputs fail closed', () => {
  for (const bad of [{ type: 'nope' }, undefined, S('START'), F('pLead', 'L', 'shorted'), F('magneto', 'X', 'failed'), F('path', '5L', 'fouled'), F('__proto__', 'L', 'ok')]) {
    assert.throws(() => reduce(initialState(), bad), /ignition-sim/);
  }
  assert.ok(!FAULT_VALUES.pLead.includes('shorted'));
});

test('no output carries an operational number', () => {
  const rows = stateRows(at(F('path', '1L', 'fouled'), S('L')));
  assert.equal(rows.length, 9);
  assert.doesNotMatch(JSON.stringify(rows), /rpm|°|degrees|psi|volt/i);
});
