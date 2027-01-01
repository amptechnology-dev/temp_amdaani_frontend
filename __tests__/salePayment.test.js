import { needsPaymentCustomer } from '../src/utils/salePayment';

test.each([
  [false, 100, '', null, true],
  [false, 100, 'Raju Samanta', null, true],
  [false, 100, '', 'existing', false],
  [false, 0, '', null, false],
  [false, 416, '', null, false],
  [true, 100, '', null, false],
  [true, 100, 'Raju Samanta', null, false],
])('customer requirement for edit=%s paid=%s name=%s customer=%s', (editing, paid, name, customer, expected) => {
  expect(needsPaymentCustomer({editing, paid, total:416, name, customer})).toBe(expected);
});

test('new customer details allow partial payment', () => {
  expect(needsPaymentCustomer({paid:100,total:416,name:'Raju',mobile:'9876543210'})).toBe(false);
});
