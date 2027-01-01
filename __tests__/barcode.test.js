import { normalizeBarcode, productHasBarcode, productMatchesSearch } from '../src/utils/barcode';

test('barcode lookup preserves leading zeroes and uses exact identifiers', () => {
  const product = { name: 'Milk', barcodes: [' 0012345678905 ', 'ABC-12'] };
  expect(normalizeBarcode(' 0012345678905 ')).toBe('0012345678905');
  expect(productHasBarcode(product, '0012345678905')).toBe(true);
  expect(productHasBarcode(product, '12345678905')).toBe(false);
  expect(productHasBarcode(product, 'ABC-12')).toBe(true);
  expect(productHasBarcode(product, 'abc-12')).toBe(false);
  expect(productHasBarcode(product, '')).toBe(false);
});

test('item search finds barcode, SKU and name and tolerates missing barcodes', () => {
  const product = { name: 'Milk', sku: 'DAIRY', barcodes: ['0012345678905'] };
  expect(productMatchesSearch(product, '0012345678905')).toBe(true);
  expect(productMatchesSearch(product, 'dairy')).toBe(true);
  expect(productMatchesSearch(product, 'milk')).toBe(true);
  expect(productMatchesSearch({ name: 'Bread' }, '00123')).toBe(false);
  expect(productHasBarcode({ barcodes: null }, '00123')).toBe(false);
});
