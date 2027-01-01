import NativeFormData from 'react-native/Libraries/Network/FormData';
const originalForm = global.FormData;
beforeAll(() => {
  global.FormData = NativeFormData;
});
afterAll(() => {
  global.FormData = originalForm;
});
import { checkSaleStock, settingPatch } from '../src/utils/batchStockPolicy';
import { parseVoiceInvoice } from '../src/utils/voiceInvoice';
const pencil = { product: 'p', name: 'Pencil box', qty: 25, sellingPrice: 10 };
const stock = quantity => ({
  get: jest.fn(async () => ({
    success: true,
    data: [{ _id: 'a', quantity, batchNo: 'box' }],
  })),
});

test.each([25, 26, 24, 0, -5])(
  '25 requested with %s available',
  async quantity => {
    const check = await checkSaleStock([pencil], stock(quantity));
    expect(check.shortItems).toHaveLength(quantity < 25 ? 1 : 0);
    expect(check.fields[0].batch).toBe('a');
  },
);
test('repeated rows are counted together and edits credit only original quantity', async () => {
  expect(
    (await checkSaleStock([pencil, pencil], stock(25))).shortItems[0].sold,
  ).toBe(50);
  expect(
    (
      await checkSaleStock([pencil], stock(1), [
        { ...pencil, batch: 'a', quantity: 24 },
      ])
    ).shortItems,
  ).toEqual([]);
});
test('new products and failed stock checks stop billing', async () => {
  await expect(
    checkSaleStock([{ ...pencil, isNewProduct: true }], stock(25)),
  ).rejects.toThrow('manually');
  await expect(
    checkSaleStock([pencil], { get: async () => ({ success: false }) }),
  ).rejects.toThrow();
});
test.each(['batchTracking', 'batchNumberTracking'])('%s enables stock', key => {
  expect(settingPatch(key, true)).toMatchObject({
    stockManagement: true,
    [key]: true,
  });
});
test('voice parser requests no catalogue writes or negative stock', async () => {
  const api = {
    post: jest.fn(async () => ({
      success: true,
      data: { invoice: { items: [] } },
    })),
  };
  await parseVoiceInvoice(
    api,
    'file:///bill.m4a',
    undefined,
    false,
    true,
    true,
  );
  expect(api.post.mock.calls[0][1].getParts()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        fieldName: 'allowNegativeStock',
        string: 'false',
      }),
      expect.objectContaining({
        fieldName: 'autoSaveNewProducts',
        string: 'false',
      }),
    ]),
  );
});
