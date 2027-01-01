import { itemsRequiringBatch, salesBatchFields } from '../src/utils/salesBatch';

test('allows products with no batches and preserves selected batches', async () => {
  const fetch = jest.fn().mockResolvedValue({ success: true, data: [] });
  expect(await itemsRequiringBatch([{ product: 'oil' }, { product: 'rice', batch: 'b1' }], fetch)).toEqual([]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith('oil');
  expect(salesBatchFields({ product: 'oil' })).toEqual({});
  expect(salesBatchFields({ batch: 'b1' }).batch).toBe('b1');
});

test('requires selection only for products that have batches, including unavailable batches', async () => {
  const oil = { product: 'oil', name: 'Oil' };
  const rice = { product: 'rice', name: 'Rice' };
  const fetch = jest.fn(id => Promise.resolve({ success: true, data: id === 'rice' ? [{ _id: 'b1', quantity: 0, isExpired: true }] : [] }));
  expect(await itemsRequiringBatch([oil, rice, { ...rice }], fetch)).toEqual([rice, rice]);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('does not treat failed or invalid lookups as no batches', async () => {
  await expect(itemsRequiringBatch([{ product: 'oil' }], () => Promise.reject(new Error('offline')))).rejects.toThrow('offline');
  await expect(itemsRequiringBatch([{ product: 'oil' }], () => Promise.resolve({ success: false, data: [] }))).rejects.toThrow();
});
