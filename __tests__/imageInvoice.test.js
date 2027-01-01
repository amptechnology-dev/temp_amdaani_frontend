import NativeFormData from 'react-native/Libraries/Network/FormData';
import { imageInvoiceError, parseImageInvoice } from '../src/utils/voiceInvoice';
import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';
import { buildOrderLoadingSheet } from '../src/utils/orderLoadingSheet';

const original = global.FormData;
test('distinguishes photo size, format and backend errors', () => {
  expect(imageInvoiceError({ response: { status: 413 } })).toMatch(/too large/);
  expect(imageInvoiceError({ response: { status: 415 } })).toMatch(/JPEG/);
  expect(imageInvoiceError({ response: { status: 422, data: { message: 'Blurry photo' } } })).toBe('Blurry photo');
  expect(imageInvoiceError({ response: { status: 502 } })).toMatch(/502/);
  expect(imageInvoiceError({response: {status: 403, data: {success:false, message:'Recharge AI credits'}}})).toBe('Recharge AI credits');
});
beforeAll(() => { global.FormData = NativeFormData; });
afterAll(() => { global.FormData = original; });

test('uploads one image and preserves extracted invoice lines', async () => {
  const asset = { uri: 'file:///photo.jpeg', type: 'image/jpeg', fileName: 'photo.jpeg' };
  const invoice = { grandTotal: 14250, items: [
    { product: 'a', name: 'Laddu', sellingPrice: 10, quantity: 10, discount: 2, gstRate: 12 },
    { product: 'b', name: 'Keyboard Logitech', sellingPrice: 0, quantity: 2 },
    { product: 'c', name: 'Cycle', sellingPrice: 6000, quantity: 2, gstRate: 18 },
    { product: 'd', name: 'Kisan Jam', sellingPrice: 0, quantity: 15 },
  ] };
  const post = jest.fn().mockResolvedValue({ success: true, data: { invoice, extractedText: 'Laddu 10 ta' } });
  const draft = await parseImageInvoice({ post }, asset);
  const [url, body, config] = post.mock.calls[0];
  expect(url).toBe('/invoice/image-parse');
  expect(config.headers['Content-Type']).toBe('multipart/form-data');
  expect(body.getParts()).toMatchObject([{ fieldName: 'image', uri: asset.uri, name: asset.fileName, type: asset.type }]);
  expect(draft).toMatchObject({ fromImage: true, extractedText: 'Laddu 10 ta', grandTotal: 14250 });
  expect(draft.items.map(i => [i.qty, i.price, i.discountPrice])).toEqual([[10,10,2],[2,0,0],[2,6000,0],[15,0,0]]);
  await expect(parseImageInvoice({ post }, { ...asset, fileSize: 0 })).rejects.toThrow();
  expect(post).toHaveBeenCalledTimes(1);
});

test.each(['a4','a5'])('prints separate escaped delivery address on %s', pageFormat => {
  const html = generateInvoiceHTML({ pageFormat, formValues: { address: 'Office', deliveryAddress: 'Home <A>' }, cartItems: [], storedata: {} });
  expect(html).toContain('Address: Office');
  expect(html).toContain('Delivery Address: Home &lt;A&gt;');
});

test('keeps single delivery override off multi-order sheets', () => {
  const orders = ['a','b'].map(_id => ({ _id, items: [{ product: 'p', invoicedQty: 1 }] }));
  const fields = { deliveredBy: 'Driver', deliveredByPhone: '1234567890', lorryNumber: '', challanNo: '', deliveryAddress: ' Home ' };
  const quantities = { 'a:p': 1, 'b:p': 1 };
  expect(buildOrderLoadingSheet(orders.slice(0,1), quantities, fields).deliveryAddress).toBe('Home');
  expect(buildOrderLoadingSheet(orders, quantities, fields)).not.toHaveProperty('deliveryAddress');
});
