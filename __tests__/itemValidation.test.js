import { requiredItemFieldsReady, itemValidationSchema, itemSaveError } from '../src/utils/itemValidation';

const item = {
  itemName: 'silver ring', salesPrice: '3799', purchasePrice: '3590', mrp: '4999',
  discountPrice: '', selectedUnit: { name: 'Gram' }, selectedCategory: null,
  selectedTaxOption: { id: 'without_tax' }, selectedTaxRate: { rate: 5 },
  discountType: 'amount', discountPercentage: 0,
  purchaseDiscountType: 'amount', purchaseDiscountPercentage: 0,
  mfgDate: '', expiryDate: '',
};
test('generic server failure does not invalidate unrelated fields', () => {
  expect(itemSaveError({ response: { data: { message: 'Validation error' } } })).toEqual({ message: 'Validation error', fields: {} });
});
test('server details identify only the field that failed', () => {
  const result = itemSaveError({ response: { data: { message: 'Validation error', errors: [{ path: 'expiryDate', msg: 'Invalid expiry date' }] } } });
  expect(result.fields).toEqual({ expiryDate: 'Invalid expiry date' });
  expect(result.message).toContain('Invalid expiry date');
});
test('existing zero-discount product can be updated', async () => {
  await expect(itemValidationSchema.validate(item)).resolves.toMatchObject({ discountPrice: null, salesPrice: 3799 });
});
test.each(['', '0', '  '])('optional purchase price, MRP and discount accept %p', async value => {
  await expect(itemValidationSchema.validate({ ...item, purchasePrice: value, mrp: value, discountPrice: value })).resolves.toBeDefined();
});
test.each(['purchasePrice', 'mrp', 'discountPrice'])('%s still rejects negative and invalid values', async field => {
  await expect(itemValidationSchema.validate({ ...item, [field]: '-1' })).rejects.toThrow();
  await expect(itemValidationSchema.validate({ ...item, [field]: 'abc' })).rejects.toThrow();
});
test('required sales price and date ordering remain validated', async () => {
  await expect(itemValidationSchema.validate({ ...item, salesPrice: '' })).rejects.toThrow();
  await expect(itemValidationSchema.validate({ ...item, mfgDate: '2026-12-05', expiryDate: '2026-12-04' })).rejects.toThrow('Expiry date cannot be before MFG date');
});

test('Add Item follows live mandatory inputs including configurable MRP', () => {
  const values = {itemName:'Pen', selectedUnit:{name:'Piece'}, salesPrice:'10'};
  expect(requiredItemFieldsReady(values, false)).toBe(true);
  for (const missing of [{itemName:' '}, {selectedUnit:null}, {salesPrice:''}]) {
    expect(requiredItemFieldsReady({...values, ...missing}, false)).toBe(false);
  }
  expect(requiredItemFieldsReady({...values, mrp:''}, true)).toBe(false);
  expect(requiredItemFieldsReady({...values, mrp:'15'}, true)).toBe(true);
});

test('batch mode uses each batch instead of hidden price inputs', () => {
  const values = {itemName:'Pen', selectedUnit:{name:'Piece'}};
  const row = {batchNo:'', purchasePrice:'', discount:'', quantity:'2', sellingPrice:'10', mrp:'15'};
  expect(requiredItemFieldsReady(values, true, [row,row])).toBe(true);
  for (const field of ['quantity','sellingPrice','mrp']) {
    expect(requiredItemFieldsReady(values, true, [row,{...row,[field]:''}])).toBe(false);
  }
});
