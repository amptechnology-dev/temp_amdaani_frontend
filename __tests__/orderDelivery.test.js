import { buildDeliveryPayload } from '../src/utils/orderDelivery';

const fields = { deliveredBy: ' Menakshi ', challanNo: '1001', challanDate: '2026-11-27', lorryNumber: '123456WER', deliveryAddress: 'Delivery address' };

test('sends the delivery fields and delivered status for an invoiced order', () => {
  expect(buildDeliveryPayload({ status: 'invoiced' }, fields)).toEqual({ ...fields, deliveredBy: 'Menakshi', status: 'delivered' });
});
test.each(['order_taken', 'approved', 'delivered'])('rejects delivery for %s orders', status => {
  expect(() => buildDeliveryPayload({ status }, fields)).toThrow('Only invoiced');
});
test('requires a delivery person', () => {
  expect(() => buildDeliveryPayload({ status: 'invoiced' }, { ...fields, deliveredBy: ' ' })).toThrow('name');
});
test('rejects impossible dates', () => {
  expect(() => buildDeliveryPayload({ status: 'invoiced' }, { ...fields, challanDate: '2026-02-30' })).toThrow('valid challan date');
});
