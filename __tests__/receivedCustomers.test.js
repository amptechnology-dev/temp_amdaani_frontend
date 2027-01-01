/* eslint-env jest */
import { mapReceivedCustomers, fetchReceivedCustomers, filterReceivedCustomers } from '../src/utils/receivedCustomers';
test('uses server totals without subtracting cancelled counts or requiring the customer list', () => {
  expect(mapReceivedCustomers([
    { _id: 'tanmoy', name: 'Tanmoy', totalAmount: 1279, paymentCount: 3, cancelledCount: 1 },
    { _id: 'soham', name: 'Soham', totalAmount: 8040, paymentCount: 2, cancelledCount: 0 },
  ], [])).toEqual([
    expect.objectContaining({ id: 'tanmoy', name: 'Tanmoy', totalReceived: 1279, paymentCount: 3, cancelledCount: 1 }),
    expect.objectContaining({ id: 'soham', totalReceived: 8040, paymentCount: 2 }),
  ]);
});
test('keeps unnamed and zero-total customers returned by the server', () => {
  expect(mapReceivedCustomers([{ _id: 'unnamed', name: '', mobile: '123', totalAmount: 0 }], []))
    .toEqual([expect.objectContaining({ id: 'unnamed', name: '', mobile: '123', totalReceived: 0 })]);
});
test('loads all pages from the due-received endpoint', async () => {
  const api = { get: jest.fn()
    .mockResolvedValueOnce({ success: true, data: { docs: [{ _id: 'first' }], totalPages: 2 } })
    .mockResolvedValueOnce({ success: true, data: { docs: [{ _id: 'last' }], totalPages: 2 } }) };
  expect(await fetchReceivedCustomers(api)).toEqual([{ _id: 'first' }, { _id: 'last' }]);
  expect(api.get).toHaveBeenNthCalledWith(2, '/invoice/due-received/customers', { params: { page: 2, limit: 100 } });
});
test('rejects a failed page instead of returning incomplete totals', async () => {
  const api = { get: jest.fn().mockResolvedValue({ success: false, message: 'Unavailable' }) };
  await expect(fetchReceivedCustomers(api)).rejects.toThrow('Unavailable');
});


test('missing names and phones do not crash rendering or search', () => {
  const rows = mapReceivedCustomers([
    { _id: 'missing', totalAmount: 100 },
    { _id: 'null', name: null, mobile: null, totalAmount: 200 },
    { _id: 'numeric', mobile: 8556874554, totalAmount: 300 },
  ], []);
  expect(rows[0]).toEqual(expect.objectContaining({ name: '', mobile: '', totalReceived: 100 }));
  expect(filterReceivedCustomers(rows, '')).toHaveLength(3);
  expect(filterReceivedCustomers(rows, '8556').map(row => row.id)).toEqual(['numeric']);
  expect(filterReceivedCustomers(rows, 'Soham')).toEqual([]);
  expect(filterReceivedCustomers([{ id: 'old' }], '')).toHaveLength(1);
});

test('uses customer details when received data omits them and searches case insensitively', () => {
  const rows = mapReceivedCustomers([{ _id: 'soham', totalAmount: 8040 }], [{ id: 'soham', name: 'Soham', mobile: '8556874554' }]);
  expect(filterReceivedCustomers(rows, ' SOHAM ')).toHaveLength(1);
});
