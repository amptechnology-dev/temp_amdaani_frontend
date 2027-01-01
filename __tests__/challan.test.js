import { buildChallanPayload, localChallanDate } from '../src/utils/challan';
import { generateDeliveryDocument } from '../src/utils/deliveryDocument';

const info = { invoice: { status: 'active' }, items: [{ key: 'a', name: 'Item A', pendingQty: 2 }, { key: 'b', name: 'Item B', pendingQty: 1 }] };
const fields = { deliveredBy: ' Driver ', deliveredByPhone: '1234567890', challanNo: '', challanDate: '2026-12-11', deliveryAddress: 'Address', lorryNumber: 'WB123', remarks: '' };
test('partial delivery sends exact API keys and omits zero quantities', () => {
  expect(buildChallanPayload(info, fields, { a: '0.5', b: '0' })).toEqual({ ...fields, deliveredBy: 'Driver', items: [{ key: 'a', quantity: 0.5 }] });
});
test.each(['3', '-1', 'bad', 'Infinity'])('rejects invalid quantity %s', quantity => {
  expect(() => buildChallanPayload(info, fields, { a: quantity })).toThrow();
});
test('blocks empty, cancelled and invalid delivery details', () => {
  expect(() => buildChallanPayload(info, fields, {})).toThrow();
  expect(() => buildChallanPayload({ ...info, invoice: { status: 'cancelled' } }, fields, { a: '1' })).toThrow();
  for (const invalid of [{ deliveredBy: ' ' }, { deliveredByPhone: '123' }, { challanDate: '2026-02-30' }]) {
    expect(() => buildChallanPayload(info, { ...fields, ...invalid }, { a: '1' })).toThrow();
  }
});
test('date follows local calendar', () => {
  expect(localChallanDate(new Date(2026, 11, 11, 0, 1))).toBe('2026-12-11');
});
const item = { name: '<Item>', quantity: 2, unit: 'Piece', hsn: '0409', batches: [{ batchNo: '2222', quantity: 2 }] };
const store = { name: 'AMP & Co', settings: { watermarkType: 'image', watermarkOrientation: 'horizontal' }, watermarkImageUrl: 'https://cdn.example.com/w.webp' };
test('challan includes batch, invoice, delivery details and escaped content', () => {
  const html = generateDeliveryDocument({ document: { ...fields, challanNumber: '242424', invoiceNumber: 'ATE-168', items: [item] }, store });
  for (const text of ['DELIVERY CHALLAN', '242424', 'ATE-168', 'Batch 2222: 2', '&lt;Item&gt;', 'AMP &amp; Co', 'w.webp', 'rotate(0deg)', "Receiver's Signature"]) expect(html).toContain(text);
  expect(html).not.toContain('<Item>');
});
test('loading sheet groups invoice customers and paginates without dropping items', () => {
  const html = generateDeliveryDocument({ loadingSheet: true, store, document: { sheetNumber: 'LS-6', orders: [{ customerName: 'Customer', invoiceNumber: 'INV-1', challanNumber: 'CH-1', items: Array.from({ length: 31 }, (_, index) => ({ ...item, name: `Product ${index}` })) }] } });
  expect(html.match(/<article class="page">/g)).toHaveLength(3);
  expect(html.match(/<img class="watermark"/g)).toHaveLength(3);
  expect(html).toContain('LOADING SHEET');
  expect(html).toContain('Customer · Invoice: INV-1 · Challan: CH-1');
  expect(html).toContain('Product 30');
  expect(html).toContain('Total Quantity: 62');
});
