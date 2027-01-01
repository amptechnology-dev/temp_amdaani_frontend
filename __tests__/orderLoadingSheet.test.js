import { buildOrderLoadingSheet, pendingDelivery } from '../src/utils/orderLoadingSheet';
const fields = { deliveredBy: ' Driver ', deliveredByPhone: '1234567890', lorryNumber: 'WB123', challanNo: '2525', challanDate: '2026-12-11' };
const orders = [{ _id: 'o1', items: [{ product: 'p1', name: 'Product', quantity: 0, invoicedQty: 3, deliveredQty: 1, addedInInvoice: true }] }];
test('uses remaining invoice quantity including items added at invoice', () => {
  expect(pendingDelivery(orders[0].items[0])).toBe(2);
  expect(buildOrderLoadingSheet(orders, { 'o1:p1': '2' }, fields)).toEqual({ ...fields, deliveredBy: 'Driver', orders: [{ order: 'o1', items: [{ product: 'p1', quantity: 2 }] }] });
});
test.each(['3', '-1', 'bad', '0'])('rejects invalid or empty delivery %s', quantity => {
  expect(() => buildOrderLoadingSheet(orders, { 'o1:p1': quantity }, fields)).toThrow();
});
test('multiple orders use automatic challan numbering', () => {
  const second = { ...orders[0], _id: 'o2' };
  expect(buildOrderLoadingSheet([...orders, second], { 'o1:p1': 1, 'o2:p1': 2 }, fields).challanNo).toBe('');
});
test('validates delivery person phone and calendar date', () => {
  for (const invalid of [{ deliveredBy: '' }, { deliveredByPhone: '123' }, { challanDate: '2026-02-30' }]) {
    expect(() => buildOrderLoadingSheet(orders, { 'o1:p1': 1 }, { ...fields, ...invalid })).toThrow();
  }
});
