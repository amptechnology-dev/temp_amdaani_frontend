import {createItem} from '../src/utils/createItem';

const product = {type:'product', sellingPrice:42, mrp:50, costPrice:30,
  barcodes:['00123'], openingStock:0, value:0, isTaxInclusive:true};
const failure = {response:{status:400,data:{message:'Batch is required',
  errors:['Please add at least one batch for this item']}}};

test('saves without a batch when allowed', async () => {
  const api = {post:jest.fn().mockResolvedValue({success:true})};
  await createItem(api, product);
  expect(api.post.mock.calls).toEqual([['/product',product]]);
});

test('generates a zero-stock batch only after the missing batch response', async () => {
  const api = {post:jest.fn().mockRejectedValueOnce(failure).mockResolvedValueOnce({success:true})};
  await createItem(api, product);
  const payload = api.post.mock.calls[1][1];
  expect(payload.batches[0]).toMatchObject({batchNo:expect.stringMatching(/^B\d{6}-[A-Z0-9]{4}$/),
    quantity:0, purchasePrice:30, sellingPrice:42, mrp:50, isTaxInclusive:true});
  expect(payload.openingStock).toBeUndefined();
  expect(payload.barcodes).toEqual(['00123']);
});

test('preserves an explicit opening quantity exactly once', async () => {
  const api = {post:jest.fn().mockResolvedValueOnce({success:false,message:'Batch is required'}).mockResolvedValueOnce({success:true})};
  await createItem(api, {...product,openingStock:7});
  expect(api.post.mock.calls[1][1].batches[0].quantity).toBe(7);
  expect(api.post.mock.calls[1][1].openingStock).toBeUndefined();
});

test.each([[{type:'service'},failure],[{batches:[{}]},failure],[{},new Error('timeout')],
  [{},{response:{status:400,data:{message:'Duplicate product'}}}]])('does not retry other failures', async (changes,error) => {
  const api = {post:jest.fn().mockRejectedValue(error)};
  await expect(createItem(api,{...product,...changes})).rejects.toBe(error);
  expect(api.post).toHaveBeenCalledTimes(1);
});
