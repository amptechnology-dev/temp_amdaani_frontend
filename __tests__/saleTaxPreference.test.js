import storage from '@react-native-async-storage/async-storage';
import {saleTaxKey, rememberSaleTax, withSaleTaxDefault, loadSaleTax} from '../src/screens/sales/saleTaxPreference';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn().mockResolvedValue(undefined),
}));

test('saved sales tax choice follows new products without modifying earlier lines', () => {
  const key = saleTaxKey({_id:'u', store:{_id:'s'}});
  const product = {isTaxInclusive:false};
  rememberSaleTax(key, true);
  const line = withSaleTaxDefault(product, key);
  expect(line.isTaxInclusive).toBe(true);
  expect(product.isTaxInclusive).toBe(false);
  expect(withSaleTaxDefault(product, saleTaxKey({_id:'other', store:{_id:'s'}}))).toBe(product);
  expect(withSaleTaxDefault(product, saleTaxKey({_id:'u', store:{_id:'other'}}))).toBe(product);
  rememberSaleTax(key, false);
  expect(withSaleTaxDefault({isTaxInclusive:true}, key).isTaxInclusive).toBe(false);
  expect(line.isTaxInclusive).toBe(true);
});

test('restores the last saved choice', async () => {
  storage.getItem.mockResolvedValueOnce('true');
  await loadSaleTax('restored');
  expect(withSaleTaxDefault({}, 'restored').isTaxInclusive).toBe(true);
});
