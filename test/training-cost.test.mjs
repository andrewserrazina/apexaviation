import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, estimate, preset, budget, experienceGaps, illustrations } from '../site/training-cost.mjs';

test('lesson budgets in cents, including ground briefings', () => {
  assert.equal(estimate(courses.private).total, 1807125);
  assert.equal(estimate(courses.instrument).total, 1484000);
  assert.equal(estimate(courses.commercial).total, 1912500);
});

test('rental billed once per flight hour and never for ground', () => {
  assert.deepEqual(estimate({ dual: 1, rentalOnly: 2, ground: 0.25 }),
    { aircraft: 55500, flightInstruction: 7500, groundInstruction: 1875, total: 64875 });
  assert.equal(estimate({ dual: 0, rentalOnly: 0, ground: 0 }).total, 0);
  assert.equal(estimate({ dual: 0.01, rentalOnly: 0, ground: 0 }).total, 260);
});

test('invalid hours never generate a quote', () => {
  for (const ground of [-1, NaN, Infinity, '', null, 1001, 0.001]) {
    assert.equal(estimate({ ...courses.private, ground }), null);
  }
});


test('private illustration explicitly assigns the extra ten hours to dual', () => {
  const plan = preset('private', 'faa');
  assert.deepEqual([plan.dual, plan.rentalOnly, plan.ground], [30, 10, 0]);
  assert.equal(budget('private', plan).total, 965000);
});

test('instrument scenario assumes cross-country already satisfied and CFII nested', () => {
  const plan = preset('instrument', 'faa');
  assert.deepEqual(budget('instrument', plan).gaps, { instrument: 40, cfii: 15, xc: 0 });
  assert.equal(plan.plannedInstrument, plan.dual);
  assert.equal(preset('instrument', 'apex').plannedInstrument, 0);
  plan.plannedXC = 40;
  assert.equal(budget('instrument', plan).hours, 40);
  plan.plannedXC = 41;
  assert.equal(budget('instrument', plan), null);
});

test('commercial example overlaps PIC and XC without summing deficits', () => {
  const plan = preset('commercial', 'faa');
  assert.deepEqual(plan.prior, illustrations.commercial.prior);
  const result = budget('commercial', plan);
  assert.deepEqual(result.gaps, {total: 30, pic: 10, xc: 10, instrument: 10, specialty: 10});
  assert.equal(result.hours, 30);
  assert.equal(result.total, 445000);
});

test('specialty dual replaced by full outside allowance exactly once', () => {
  const plan = preset('commercial', 'apex');
  plan.expenses.specialFee = 3000;
  const result = budget('commercial', plan);
  assert.equal(result.apex.total, 1652500);
  assert.equal(result.hours, 67.5);
  assert.equal(result.total, 1952500);
  plan.specialHours = 56;
  assert.equal(budget('commercial', plan), null);
});

test('round reserve once, excluding external dollars and cents', () => {
  const plan = preset('private', 'apex');
  plan.reserve = 7.25;
  plan.expenses.examiner = 987.65;
  plan.expenses.medical = 12.36;
  plan.weekly = 3;
  const result = budget('private', plan);
  assert.equal(result.contingency, 131017);
  assert.equal(result.external, 100001);
  assert.equal(result.total, 2038143);
  assert.equal(result.weeks, 21);
  assert.equal(result.average, 97054);
});

test('logbook deficits are independent from billed hours', () => {
  const plan = preset('private', 'personal');
  plan.prior = {total: 50, priorDual: 19.25, solo: 16};
  assert.deepEqual(budget('private', plan).gaps, {total: 0, priorDual: 0.75, solo: 0});
  assert.equal(budget('private', plan).total, 1807125);
  plan.prior.total = 25;
  assert.equal(budget('private', plan), null);
  assert.equal(experienceGaps('instrument', {instrument: 5, cfii: 6, xc: 0}), null);
  assert.equal(experienceGaps('commercial', {...illustrations.commercial.prior, xc: 100}), null);
});

test('invalid money, time and contingency fail closed', () => {
  const plan = preset('private', 'personal');
  for (const patch of [{weekly: -1}, {reserve: 101}, {dual: '1'}, {expenses: {}},
    {expenses: {...plan.expenses, knowledge: 0.001}}]) {
    assert.equal(budget('private', {...plan, ...patch}), null);
  }
  assert.equal(budget('private', plan).weeks, 0);
});

test('Austin guide scenarios keep illustrative external expenses separate', () => {
  const { dual, rentalOnly, ground } = courses.private;
  assert.deepEqual([dual, rentalOnly, ground], [51, 10.5, 38.25]);
  assert.deepEqual(estimate(courses.private),
    { aircraft: 1137750, flightInstruction: 382500, groundInstruction: 286875, total: 1807125 });
  for (const [extra, subtotal] of [[0, 18071.25], [5, 19371.25], [10, 20671.25], [20, 23271.25]]) {
    assert.equal(budget('private', { ...preset('private', 'apex'), dual: dual + extra }).total, subtotal * 100);
  }
});

test('Austin instrument guide prices independent scenarios with optional outside expenses', () => {
  const plan = preset('instrument', 'apex');
  assert.deepEqual([plan.dual, plan.ground, plan.rentalOnly], [49, 28, 0]);
  assert.deepEqual(estimate(plan),
    { aircraft: 906500, flightInstruction: 367500, groundInstruction: 210000, total: 1484000 });
  assert.equal(budget('instrument', preset('instrument', 'faa')).total, 1040000);
  const expenses = { ...plan.expenses, knowledge: 200, examiner: 900, checkride: 300, materials: 100 };
  for (const [extraDual, rentalOnly, subtotal, withFees] of [
    [0, 0, 14840, 16340], [5, 0, 16140, 17640], [10, 0, 17440, 18940],
    [0, 20, 18540, 20040], [20, 0, 20040, 21540],
  ]) {
    const scenario = { ...plan, dual: plan.dual + extraDual, rentalOnly };
    assert.equal(budget('instrument', scenario).total, subtotal * 100);
    assert.equal(budget('instrument', { ...scenario, expenses }).total, withFees * 100);
  }
});
