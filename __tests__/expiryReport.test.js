import { expiryParams, expiryPresets, filterExpiryRows, summarizeExpiryRows } from '../src/utils/expiryReport';

const rows = [
  { productName: 'Silver ring', batchNo: 'B1', barcode: '00123', expiryDate: '2044-05-05T00:00:00.000Z', quantity: 50, stockValue: 548484, severity: 'ok' },
  { productName: 'Milk', batchNo: 'B2', barcode: '456', expiryDate: '2026-12-05T00:00:00.000Z', quantity: 2, stockValue: 100, severity: 'expired' },
  { productName: 'Cream', batchNo: 'B3', expiryDate: null, quantity: 3, stockValue: 150, severity: 'critical' },
];
test('presets use the supplied API query contract', () => {
  expect(expiryParams(expiryPresets[0])).toEqual({ status: 'expired' });
  expect(expiryParams(expiryPresets[2])).toEqual({ status: 'expiring', days: 30 });
  expect(expiryParams(expiryPresets[5])).toEqual({ status: 'all' });
});
test('search matches product, batch and leading-zero barcodes', () => {
  expect(filterExpiryRows(rows, 'SILVER', null, null)).toEqual([rows[0]]);
  expect(filterExpiryRows(rows, 'b2', null, null)).toEqual([rows[1]]);
  expect(filterExpiryRows(rows, '00123', null, null)).toEqual([rows[0]]);
});
test('expiry date bounds are inclusive and exclude undated batches', () => {
  expect(filterExpiryRows(rows, '', new Date(2026, 11, 5), new Date(2026, 11, 5))).toEqual([rows[1]]);
  expect(filterExpiryRows(rows, '', new Date(2045, 0, 1), null)).toEqual([]);
});
test('summary reflects the filtered stock and distinguishes expired batches', () => {
  const total = summarizeExpiryRows(rows);
  expect(total.totalValue).toBe(548734);
  expect(total.expired).toEqual({ batches: 1, qty: 2, value: 100 });
  expect(total.expiring).toEqual({ batches: 1, qty: 3, value: 150 });
  expect(summarizeExpiryRows([rows[0]]).totalValue).toBe(548484);
  expect(summarizeExpiryRows([]).totalBatches).toBe(0);
});
