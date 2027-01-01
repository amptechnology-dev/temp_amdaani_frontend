import { editVoiceInvoice, parseImageInvoice, parseVoiceInvoice, voiceSummary } from '../src/utils/voiceInvoice';
import NativeFormData from 'react-native/Libraries/Network/FormData';
const original = global.FormData;
beforeAll(() => {
  global.FormData = NativeFormData;
});
afterAll(() => {
  global.FormData = original;
});

const invoice = {
  invoiceNumber: 'ANYTH-2627-1023',
  customerName: '',
  customerMobile: '',
  type: 'gst',
  isIgst: false,
  amountPaid: 400,
  amountDue: 0,
  grandTotal: 400,
  gstTotal: 25,
  paymentMethod: 'cash',
  paymentStatus: 'paid',
  items: [
    {
      product: 'a',
      name: 'Jacket',
      quantity: 2,
      unit: 'Piece',
      sellingPrice: 150,
      gstRate: 5,
      isTaxInclusive: true,
      total: 300,
    },
    {
      productId: 'b',
      name: 'Muri',
      quantity: 2,
      unit: 'Box',
      sellingPrice: 50,
      gstRate: 12,
      isTaxInclusive: true,
      total: 100,
    },
  ],
};
test('posts an audio file and maps the draft without saving', async () => {
  const api = {
    post: jest.fn().mockResolvedValue({ success: true, data: { invoice, unresolved: ['Tea'] } }),
  };
  const draft = await parseVoiceInvoice(api, 'file:///cache/bill.m4a');
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith(
    '/invoice/voice-parse',
    expect.any(FormData),
    expect.objectContaining({
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    }),
  );
  expect(api.post.mock.calls[0][1].getParts()).toEqual([
    expect.objectContaining({
      fieldName: 'audio',
      uri: 'file:///cache/bill.m4a',
      type: 'audio/mp4',
    }),
  ]);
  expect(draft).toMatchObject(invoice);
  expect(draft.items[1]).toMatchObject({ product: 'b', qty: 2, price: 50, discountPrice: 0 });
  expect(voiceSummary(draft)).toContain('Tea');
  expect(voiceSummary(draft)).toContain('₹400.00');
});
test('empty, unmatched and malformed bills stay in the recorder', async () => {
  const api = { post: jest.fn() };
  await expect(parseVoiceInvoice(api, ' ')).rejects.toThrow();
  expect(api.post).not.toHaveBeenCalled();
  for (const items of [[], [null], [{ ...invoice.items[0], quantity: -1 }]]) {
    api.post.mockResolvedValueOnce({ success: true, data: { invoice: { items } } });
    await expect(parseVoiceInvoice(api, 'file:///cache/bill.m4a')).rejects.toThrow();
  }
});

test('empty drafts surface backend clarification or recognized words', async () => {
  const api = {post: jest.fn()};
  for (const [fields, expected] of [
    [{questions: [{question: 'Which tea?'}]}, 'Which tea?'],
    [{transcript: 'two teas'}, 'two teas'],
    [{transcript: ''}, 'Record again'],
  ]) {
    api.post.mockResolvedValueOnce({success:true, data:{invoice:{items:[]},...fields}});
    await expect(parseVoiceInvoice(api,'file:///cache/test.m4a')).rejects.toMatchObject({
      code:'empty_draft', message:expect.stringContaining(expected)
    });
  }
});

test('recovers explicitly priced speech only for empty sale drafts', async () => {
  const transcript = 'atta 2 kg 20 taka kore maida 500 gm er packet duto 50 taka kore bapi er name bill hobe taka diye debe';
  const data = { invoice: { items: [] }, transcript, warnings: ['Piece used'] };
  const api = { post: jest.fn().mockResolvedValue({ success: true, data }) };
  const uri = 'file:///cache/test.m4a';
  const draft = await parseVoiceInvoice(api, uri, undefined, false, true);
  expect(draft.recoveredFromSpeech).toBe(true);
  expect(draft.items).toMatchObject([
    {name:'atta', qty:2, unit:'Kilogram', sellingPrice:20, product:null},
    {name:'maida 500 gm', qty:2, unit:'Piece', sellingPrice:50, product:null},
  ]);
  await expect(parseVoiceInvoice(api, uri)).rejects.toMatchObject({code:'empty_draft'});
  data.invoice = invoice;
  expect((await parseVoiceInvoice(api, uri)).items[0].name).toBe('Jacket');
});

test.each([true, false])('recovers stock issues once with newProducts present: %s', async includeNew => {
  const item = {productId:'bag', name:'Beej Bag', unit:'Piece'};
  const data = {
    invoice: {items: []},
    newProducts: includeNew ? [{...item, quantity:4, price:null}] : [],
    stockIssues: [{...item, requested:4, available:0, shortfall:4, isNewProduct:includeNew}],
  };
  const api = {post:jest.fn().mockResolvedValue({success:true,data})};
  const draft = await parseVoiceInvoice(api,'file:///cache/bill.m4a',undefined,false,true);
  expect(draft.items).toHaveLength(1);
  expect(draft.items[0]).toMatchObject({product:'bag',qty:4,currentStock:0,sellingPrice:'',isNewProduct:includeNew});
});

test.each(['voice', 'image'])('automatic %s sales identify the source on upload', async source => {
  const api = { post: jest.fn().mockResolvedValue({success: true, data: {invoice}}) };
  if (source === 'voice') await parseVoiceInvoice(api, 'file:///bill.m4a', undefined, false, true);
  else await parseImageInvoice(api, {uri:'file:///bill.jpg', type:'image/jpeg'}, undefined, false, true);
  const [url, body] = api.post.mock.calls[0];
  expect(url).toBe('/invoice/' + source + '-parse');
  expect(body.getParts()).toEqual(expect.arrayContaining([
    expect.objectContaining({fieldName:'billingSource', string:source}),
    expect.objectContaining({fieldName:'allowNegativeStock', string:'true'}),
  ]));
});

test('voice edit posts live invoice JSON and replaces lines without copying another batch', async () => {
  const draft = {...invoice, transcript:'old', items:[
    {product:'a', name:'Moida', qty:2, quantity:1, sellingPrice:500, discountPrice:10, batchNo:'M1'},
    {product:'b', name:'Biriyani', qty:2, sellingPrice:100, batchNo:'B1'},
  ]};
  const updated = {...invoice, grandTotal:1098, amountPaid:1098, items:[
    {product:'c', name:'Haji Biriyani', quantity:2, sellingPrice:0, isNewProduct:true, gstRate:2, isTaxInclusive:true},
    {product:'a', name:'Moida', quantity:2, sellingPrice:500, discount:10, gstRate:12, isTaxInclusive:false},
  ]};
  const api = {post:jest.fn().mockResolvedValue({success:true,data:{invoice:updated,newProducts:[updated.items[0]]}})};
  const result = await editVoiceInvoice(api,'file://edit.m4a',null,draft);
  const [url, body] = api.post.mock.calls[0];
  expect(url).toBe('/invoice/voice-edit');
  const parts = Object.fromEntries(body._parts);
  expect(parts.audio.uri).toBe('file://edit.m4a');
  const sent = JSON.parse(parts.draft);
  expect(sent.items).toBeUndefined();
  expect(sent.invoice.items[0]).toMatchObject({product:'a',quantity:2,discount:10});
  expect(sent.transcript).toBeUndefined();
  expect(result.items).toHaveLength(2);
  expect(result.items[0]).toMatchObject({name:'Haji Biriyani',qty:2,price:0,gstRate:2,isTaxInclusive:true});
  expect(result.items[0].batchNo).toBeUndefined();
  expect(result.items[1]).toMatchObject({batchNo:'M1',discountPrice:10});
  expect(result.amountPaid).toBe(1098);
  expect(require('../src/utils/calculateSale').calculateSale(result.items,true,{type:'flat',value:0},false).netTotal).toBe(1098);
});

test('voice edit includes separate new and pending items once and respects deletions', async () => {
  const added = {name:'Tea', productId:'tea', quantity:2, price:15, unit:'Cup'};
  const pending = {name:'Cake', quantity:1, unit:'Piece'};
  const api = {post:jest.fn().mockResolvedValue({success:true,data:{
    invoice:{items:[]}, newProducts:[added,{name:'Removed',productId:'old',quantity:1,price:10}], pendingItems:[added,pending],
  }})};
  const result = await editVoiceInvoice(api,'file://edit.m4a',null,{
    items:[{name:'Removed', product:'old', qty:1, sellingPrice:10}],
  });
  expect(result.voiceEdit).toBe(true);
  expect(result.items).toHaveLength(2);
  expect(result.items[0]).toMatchObject({name:'Tea',product:'tea',qty:2,sellingPrice:15});
  expect(result.items[1]).toMatchObject({name:'Cake',product:null,qty:1,sellingPrice:'',isNewProduct:true});
});

test('each edit posts the preceding invoice including the updated quantity', async () => {
  const row = {name:'Pen', product:'p', quantity:1, sellingPrice:10};
  const api = {post:jest.fn(async () => ({success:true,data:{
    invoice:{items:[{...row,quantity:5}],customerName:'Sam'},
  }}))};
  const result = await editVoiceInvoice(api,'file://1.m4a',null,{items:[row]});
  await editVoiceInvoice(api,'file://2.m4a',null,result);
  const sent = api.post.mock.calls.map(([,body]) => JSON.parse(Object.fromEntries(body._parts).draft));
  expect(sent.map(d => d.invoice.items[0].quantity)).toEqual([1,5]);
  expect(sent[1].invoice.customerName).toBe('Sam');
});

test.each([
  {transcript:'Jacket 2 pieces 125 taka kore'},
  {transcript:'Jacket 2 pieces at ₹125 each'},
  {transcript:'2 Jacket at 125 each and Tea at 10'},
  {transcript:'Jacket 125 rupees each'},
  {transcript:'Jacket ১২৫ টাকা করে'},
  {lines:[{productId:'a', price:125}]},
])('voice price overrides only the matching sale line %j', async extra => {
  const api = {post:jest.fn().mockResolvedValue({success:true,data:{invoice,...extra}})};
  const bill = await parseVoiceInvoice(api,'file://bill.m4a',null,false,true);
  expect(bill.items[0]).toMatchObject({product:'a',sellingPrice:125,price:125});
  expect(bill.items[1].sellingPrice).toBe(50);
  expect(invoice.items[0].sellingPrice).toBe(150);
  const calc = require('../src/utils/calculateSale').calculateSale(bill.items,true,{type:'flat',value:0},false);
  expect(calc.computedItems[0].total).toBe(250);
  const updated = {...invoice.items[0],quantity:3};
  api.post.mockResolvedValue({success:true,data:{invoice:{items:[updated]},transcript:'Jacket quantity 3'}});
  const next = await editVoiceInvoice(api,'file://edit.m4a',null,bill);
  expect(next.items[0]).toMatchObject({qty:3,sellingPrice:125,price:125});
  expect(JSON.parse(Object.fromEntries(api.post.mock.calls[1][1]._parts).draft).invoice.items[0].sellingPrice).toBe(125);
});

test('a spoken total is not a unit price', async () => {
  const api = {post:jest.fn().mockResolvedValue({success:true,data:{invoice,transcript:'Jacket 2 pieces total 300 rupees'}})};
  const bill = await parseVoiceInvoice(api,'file://bill.m4a',null,false,true);
  expect(bill.items[0].sellingPrice).toBe(150);
});
