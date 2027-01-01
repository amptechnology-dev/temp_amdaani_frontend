import {
  resolveSaleBatches,
  withSaleBatchNumbers,
} from '../src/utils/salesBatch';
import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';

const item = { product: 'pen', name: 'Pen', qty: 35, sellingPrice: 10 };
const lookup = data => jest.fn(async () => ({ success: true, data }));
test.each([0, -3])(
  'auto sale keeps batch with stock %s and full requested quantity',
  async quantity => {
    const fetch = lookup([
      { _id: 'old', isExpired: true, quantity: 45 },
      { _id: 'b', batchNo: '008', quantity },
    ]);
    const [fields] = await resolveSaleBatches([item], fetch);
    expect({ ...item, ...fields }).toMatchObject({
      batch: 'b',
      batchNo: '008',
      qty: 35,
    });
  },
);
test('select newest in-stock batch and respect manual selections', async () => {
  const fetch = lookup([
    { _id: 'a', quantity: 10, createdAt: '2026-01-01' },
    { _id: 'b', quantity: 1, createdAt: '2026-06-01' },
  ]);
  const result = await resolveSaleBatches(
    [item, { ...item, batch: 'a' }],
    fetch,
  );
  expect(result.map(row => row.batch)).toEqual(['b', 'a']);
  expect(fetch).toHaveBeenCalledTimes(1);
});
test.each(['a4', 'a5'])(
  'prints generated number on %s if server omits it',
  async pageFormat => {
    const [fields] = await resolveSaleBatches([item], lookup([]));
    expect(fields.batchNo).toMatch(/^B\d{6}-[A-Z0-9]{4}$/);
    expect(fields.batch).toBeUndefined();
    const saved = withSaleBatchNumbers({ items: [item] }, [
      { ...item, ...fields },
    ]);
    expect(
      generateInvoiceHTML({ pageFormat, cartItems: saved.items }),
    ).toContain('Batch: ' + fields.batchNo);
  },
);
test('failed and expired-only lookups cannot manufacture a replacement batch', async () => {
  await expect(
    resolveSaleBatches([item], lookup([{ _id: 'old', isExpired: true }])),
  ).rejects.toThrow();
  await expect(
    resolveSaleBatches([item], async () => ({ success: false })),
  ).rejects.toThrow();
});
