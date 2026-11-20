/* eslint-env jest */
import { getPlanDisplayType } from '../src/utils/planDisplayType';

test.each([
  ['TopUp Lite', 'regular', 'topup'],
  ['TopUp Pro', 'regular', 'topup'],
  [' topup lite ', 'regular', 'topup'],
  ['Invoice Pack', 'topup', 'topup'],
  ['Basic', 'regular', 'regular'],
  ['Free', 'regular', 'regular'],
])('groups %s under %s correctly without mutating the payment plan', (name, planType, expected) => {
  const plan = { _id: 'plan-id', name, planType, price: 49 };
  const original = { ...plan };
  expect(getPlanDisplayType(plan)).toBe(expected);
  expect(plan).toEqual(original);
});
