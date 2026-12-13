import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, estimate } from '../site/training-cost.mjs';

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
