import NativeFormData from 'react-native/Libraries/Network/FormData';
const original = global.FormData;
beforeAll(() => {
  global.FormData = NativeFormData;
});
afterAll(() => {
  global.FormData = original;
});

import {
  parseVoiceInvoice,
  parseImageInvoice,
  navigateByVoice,
} from '../src/utils/voiceInvoice';
import { commandDates } from '../src/utils/commandDates';
const uri = 'file:///test.m4a';
test.each(['voice', 'image'])(
  'purchase %s keeps cost and resale price separate',
  async mode => {
    const api = {
      post: jest.fn().mockResolvedValue({
        success: true,
        data: {
          vendor: { id: 'v', name: 'Store' },
          meta: { billNumber: '1234' },
          purchase: {
            items: [
              {
                productId: 'p',
                rate: 60,
                sellingPrice: 70,
                name: 'Atta',
                quantity: 5,
                gstRate: 5,
                total: 315,
              },
            ],
          },
        },
      }),
    };
    const draft = await (mode === 'voice'
      ? parseVoiceInvoice(api, uri, null, true)
      : parseImageInvoice(
          api,
          { uri: 'file:///bill.jpg', type: 'image/jpeg' },
          null,
          true,
        ));
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post.mock.calls[0][1].getParts()[0].fieldName).toBe(
      mode === 'voice' ? 'audio' : 'image',
    );
    expect(api.post.mock.calls[0][0]).toBe('/purchase/' + mode + '-parse');
    expect(draft).toMatchObject({
      vendor: 'v',
      vendorName: 'Store',
      invoiceNumber: '1234',
      items: [
        {
          costPrice: 60,
          sellingPrice: 70,
          qty: 5,
          purchaseGstRate: 5,
          total: 315,
        },
      ],
    });
  },
);
test('upload limits reject before network', async () => {
  const api = { post: jest.fn() };
  await expect(
    parseImageInvoice(api, { fileSize: 8388609, type: 'image/jpeg', uri }),
  ).rejects.toThrow(/8 MB/);
  await expect(navigateByVoice(api, { text: 'x'.repeat(301) })).rejects.toThrow(
    /300/,
  );
  expect(api.post).not.toHaveBeenCalled();
});
test('voice command uses audio attachment', async () => {
  const api = {
    defaults: { baseURL: '/api/v1' },
    post: jest.fn().mockResolvedValue({ success: true, data: { found: true } }),
  };
  await navigateByVoice(api, { uri });
  const [url, body] = api.post.mock.calls[0];
  expect(url).toBe('/invoices/voice-navigate');
  expect(body.getParts()[0]).toMatchObject({ fieldName: 'audio', uri });
});
test('local report dates', () => {
  expect(commandDates({ from: '2026-12-01', to: '2026-12-18' })).toEqual({
    start: new Date(2026, 11, 1),
    end: new Date(2026, 11, 18),
  });
  expect(commandDates({ from: '2026-02-30', to: '2026-12-18' })).toBeNull();
});

jest.mock('react-native-fs', () => ({
  CachesDirectoryPath: '/cache',
  writeFile: jest.fn().mockResolvedValue(undefined),
  unlink: jest.fn().mockResolvedValue(undefined),
}));

test('navigation uploads a WAV file and removes it even after a network error', async () => {
  const fs = require('react-native-fs');
  const api = { post: jest.fn().mockRejectedValue(new Error('offline')) };
  await expect(navigateByVoice(api, { audio: 'encoded' })).rejects.toThrow(
    'offline',
  );
  const [path] = fs.writeFile.mock.calls[0];
  expect(fs.writeFile).toHaveBeenCalledWith(path, 'encoded', 'base64');
  const [url, form] = api.post.mock.calls[0];
  expect(url).toBe('/v1/invoices/voice-navigate');
  expect(form.getParts()[0]).toMatchObject({
    fieldName: 'audio',
    uri: 'file://' + path,
    name: 'command.wav',
    type: 'audio/wav',
  });
  expect(fs.unlink).toHaveBeenCalledWith(path);
});

test('new sale keeps separate additions and unmatched lines without duplicating existing lines', async () => {
  const data = {
    invoice: {
      items: [{ product: 'p', name: 'Tea', quantity: 2, sellingPrice: 12 }],
    },
    newProducts: [
      { productId: 'p', name: 'Tea', quantity: 2, price: 10 },
      { productId: 'q', name: 'Bread', quantity: 3, price: 15 },
    ],
    questions: [{ type: 'not_found', spoken: 'Jam', quantity: 1, price: null }],
  };
  const api = { post: jest.fn().mockResolvedValue({ success: true, data }) };
  const draft = await parseVoiceInvoice(api, uri);
  expect(draft.items).toHaveLength(3);
  expect(draft.items[0]).toMatchObject({
    product: 'p',
    price: 12,
    isNewProduct: true,
  });
  expect(draft.items[1]).toMatchObject({ product: 'q', qty: 3, price: 15 });
  expect(draft.items[2]).toMatchObject({
    product: null,
    name: 'Jam',
    isNewProduct: true,
  });
  data.invoice.items = [];
  const image = await parseImageInvoice(api, {
    uri: 'file:///test.jpg',
    type: 'image/jpeg',
  });
  expect(image.items.map(i => i.name)).toEqual(['Tea', 'Bread', 'Jam']);
});
