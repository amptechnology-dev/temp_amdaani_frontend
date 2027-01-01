import api from '../src/utils/api';
import {
  openItemEditor,
  loadItemForEdit,
  productPrefill,
} from '../src/utils/itemEditor';

jest.mock('../src/utils/api', () => ({ get: jest.fn() }));

beforeEach(() => api.get.mockReset());

test('the first tap after each return opens immediately and reuses its product request', async () => {
  const navigation = { isFocused: () => true, navigate: jest.fn() };
  const item = { id: 'a', name: 'Product' };
  for (let i = 0; i < 3; i++) {
    const result = { data: { mrp: i + 1 } };
    api.get.mockResolvedValueOnce(result);
    openItemEditor(navigation, item);
    expect(navigation.navigate).toHaveBeenCalledTimes(i + 1);
    const [screen, params] = navigation.navigate.mock.calls[i];
    expect(screen).toBe('AddItem');
    expect(params.item).toBe(item);
    expect(api.get).toHaveBeenCalledTimes(i + 1);
    expect(await loadItemForEdit(item.id, params.editRequest)).toBe(result);
    expect(api.get).toHaveBeenCalledTimes(i + 1);
  }
});

test('unfocused taps are ignored without locking out the next valid tap', () => {
  let focused = false;
  const navigation = { isFocused: () => focused, navigate: jest.fn() };
  api.get.mockResolvedValue({});
  openItemEditor(navigation, { id: 'a' });
  expect(navigation.navigate).not.toHaveBeenCalled();
  focused = true;
  openItemEditor(navigation, { id: 'b' });
  expect(navigation.navigate).toHaveBeenCalledTimes(1);
  expect(api.get).toHaveBeenCalledWith('/product/id/b');
});

test('different items and restored routes cannot take a previous request', async () => {
  const navigation = { isFocused: () => true, navigate: jest.fn() };
  api.get.mockImplementation(async url => url);
  openItemEditor(navigation, { id: 'a' });
  const { editRequest } = navigation.navigate.mock.calls[0][1];
  expect(await loadItemForEdit('b', editRequest)).toBe('/product/id/b');
  expect(await loadItemForEdit('a')).toBe('/product/id/a');
  expect(api.get).toHaveBeenCalledTimes(3);
});

test('a late product response fills untouched fields and preserves new input', () => {
  const initial = {
    batchNo: '',
    mrp: '',
    mfgDate: '',
    expiryDate: '',
    barcodes: [],
  };
  const current = {
    ...initial,
    mrp: '99',
    expiryDate: '2028-02-01',
    barcodes: ['typed'],
  };
  const data = {
    openingBatch: { batchNo: 'AB', mfgDate: '2026-01-01T00:00:00Z' },
    barcodes: ['old'],
    mrp: 51,
  };
  expect(productPrefill(data, initial, current, true, false)).toEqual({
    ...current,
    batchNo: 'AB',
    mfgDate: '2026-01-01',
  });
  expect(productPrefill(data, initial, initial, true, true)).toMatchObject({
    mrp: '51',
    barcodes: [],
  });
});
