/* eslint-env jest */
import { itemTypeOf, typedProduct } from '../src/utils/itemType';
import { itemsRequiringBatch, salesBatchFields } from '../src/utils/salesBatch';

test('service creation and editing retain pricing and omit inventory', () => {
  const fields = { name: 'Repair', sellingPrice: 551, costPrice: 0, hsn: '04090000', gstRate: 5 };
  const payload = { ...fields, openingStock: 2, value: 5, batchNo: 'B', expiryDate: '2026-12-10', mfgDate: null };
  expect(typedProduct(payload, 'service')).toEqual({...fields, type:'service'});
  expect(typedProduct(payload, itemTypeOf({}))).toEqual({...payload, type:'product'});
  expect(itemTypeOf({type:'service'})).toBe('service');
});
test('service lines never require a batch', async () => {
  const fetch = jest.fn();
  const row = {product:{_id:'service-id', type:'service'}};
  expect(await itemsRequiringBatch([row],fetch)).toEqual([]);
  expect(fetch).not.toHaveBeenCalled();
  expect(salesBatchFields({...row,batch:'old'})).toEqual({});
});
