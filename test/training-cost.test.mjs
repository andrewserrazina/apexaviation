import test from 'node:test';
import assert from 'node:assert/strict';
import { rental, courses, estimate, preset, budget, experienceGaps, illustrations } from '../site/training-cost.mjs';

test('lesson budgets in cents, including ground briefings', () => {
  assert.equal(estimate(courses.private).total, 1762500);
  assert.equal(estimate(courses.instrument).total, 1445500);
  assert.equal(estimate(courses.commercial).total, 1868250);
});

test('rental billed once per flight hour and never for ground', () => {
  assert.deepEqual(estimate({ dual: 1, rentalOnly: 2, ground: 0.25 }),
    { aircraft: 55500, flightInstruction: 7000, groundInstruction: 1750, total: 64250 });
  assert.equal(estimate({ dual: 0, rentalOnly: 0, ground: 0 }).total, 0);
  assert.equal(estimate({ dual: 0.01, rentalOnly: 0, ground: 0 }).total, 255);
});

test('invalid hours never generate a quote', () => {
  for (const ground of [-1, NaN, Infinity, '', null, 1001, 0.001]) {
    assert.equal(estimate({ ...courses.private, ground }), null);
  }
});


test('private illustration explicitly assigns the extra ten hours to dual', () => {
  const plan = preset('private', 'faa');
  assert.deepEqual([plan.dual, plan.rentalOnly, plan.ground], [30, 10, 0]);
  assert.equal(budget('private', plan).total, 950000);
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
  assert.equal(result.total, 440000);
});

test('specialty dual replaced by full outside allowance exactly once', () => {
  const plan = preset('commercial', 'apex');
  plan.expenses.specialFee = 3000;
  const result = budget('commercial', plan);
  assert.equal(result.apex.total, 1613250);
  assert.equal(result.hours, 67.5);
  assert.equal(result.total, 1913250);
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
  assert.equal(result.contingency, 127781);
  assert.equal(result.external, 100001);
  assert.equal(result.total, 1990282);
  assert.equal(result.weeks, 21);
  assert.equal(result.average, 94775);
});

test('logbook deficits are independent from billed hours', () => {
  const plan = preset('private', 'personal');
  plan.prior = {total: 50, priorDual: 19.25, solo: 16};
  assert.deepEqual(budget('private', plan).gaps, {total: 0, priorDual: 0.75, solo: 0});
  assert.equal(budget('private', plan).total, 1762500);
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
    { aircraft: 1137750, flightInstruction: 357000, groundInstruction: 267750, total: 1762500 });
  for (const [extra, subtotal] of [[0, 17625], [5, 18900], [10, 20175], [20, 22725]]) {
    assert.equal(budget('private', { ...preset('private', 'apex'), dual: dual + extra }).total, subtotal * 100);
  }
});

test('Austin instrument guide prices independent scenarios with optional outside expenses', () => {
  const plan = preset('instrument', 'apex');
  assert.deepEqual([plan.dual, plan.ground, plan.rentalOnly], [49, 28, 0]);
  assert.deepEqual(estimate(plan),
    { aircraft: 906500, flightInstruction: 343000, groundInstruction: 196000, total: 1445500 });
  assert.equal(budget('instrument', preset('instrument', 'faa')).total, 1020000);
  const expenses = { ...plan.expenses, knowledge: 200, examiner: 900, checkride: 300, materials: 100 };
  for (const [extraDual, rentalOnly, subtotal, withFees] of [
    [0, 0, 14455, 15955], [5, 0, 15730, 17230], [10, 0, 17005, 18505],
    [0, 20, 18155, 19655], [20, 0, 19555, 21055],
  ]) {
    const scenario = { ...plan, dual: plan.dual + extraDual, rentalOnly };
    assert.equal(budget('instrument', scenario).total, subtotal * 100);
    assert.equal(budget('instrument', { ...scenario, expenses }).total, withFees * 100);
  }
});

test('commercial guide separates outside specialty training from Apex time building', () => {
  const plan = preset('commercial', 'apex');
  const base = budget('commercial', plan);
  assert.deepEqual([plan.dual, plan.specialHours, plan.rentalOnly, plan.ground, base.hours],
    [55, 10, 12.5, 33.5, 67.5]);
  assert.deepEqual(base.apex,
    { aircraft: 1063750, flightInstruction: 315000, groundInstruction: 234500, total: 1613250 });
  assert.equal(base.external, 0);
  const expenses = { ...plan.expenses, specialFee: 3200, knowledge: 200, examiner: 900, checkride: 300, materials: 100 };
  for (const [extraDual, extraRental, subtotal, total] of [
    [0, 0, 1613250, 2083250], [5, 0, 1740750, 2210750], [10, 0, 1868250, 2338250],
    [0, 20, 1983250, 2453250], [0, 50, 2538250, 3008250],
  ]) {
    const scenario = { ...plan, dual: plan.dual + extraDual, rentalOnly: plan.rentalOnly + extraRental };
    assert.equal(budget('commercial', scenario).total, subtotal);
    assert.equal(budget('commercial', { ...scenario, expenses }).total, total);
  }
  const supervised = { ...plan, dual: plan.dual + plan.rentalOnly, rentalOnly: 0 };
  assert.equal(budget('commercial', supervised).total - base.total, 87500);
  for (const [weekly, weeks] of [[3, 23], [5, 14]]) {
    assert.equal(budget('commercial', { ...plan, weekly }).weeks, weeks);
  }
});

test('commercial prior-hour gaps do not add automatic rental charges', () => {
  const faa = preset('commercial', 'faa');
  assert.deepEqual(faa.prior, { total: 220, pic: 90, xc: 40, instrument: 0, specialty: 0 });
  assert.equal(budget('commercial', faa).total, 440000);
  assert.equal(budget('commercial', { ...faa, expenses: { ...faa.expenses, specialFee: 3200 } }).total, 760000);
  for (const [total, gap] of [[150, 100], [200, 50], [240, 10]]) {
    const result = budget('commercial', { ...faa, prior: { ...faa.prior, total } });
    assert.equal(result.gaps.total, gap);
    assert.equal(result.total, 440000);
  }
});

test('rental expense sharing illustrates a split without discounting either calculator preset', () => {
  assert.equal(rental / 2, 92.50);
  for (const program of ['instrument', 'commercial']) {
    const plan = preset(program, 'apex');
    const extra = budget(program, { ...plan, rentalOnly: plan.rentalOnly + 20 });
    const rentalCents = extra.total - budget(program, plan).total;
    assert.equal(rentalCents, 370000);
    assert.equal(rentalCents / 2, 185000);
  }
});
