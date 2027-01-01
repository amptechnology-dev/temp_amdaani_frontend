import {rememberPurchaseLine, purchasePickerItems, checkPurchaseStock, priceError, purchaseIdentity} from '../src/utils/purchaseReplacement';

import {purchaseLineFields} from '../src/utils/purchaseFields';

const row = {_lineId:'a', product:'old', name:'Sooji ITC', _originalName:'Sooji ITC',
  qty:20, batchNo:'B1', costPrice:500, sellingPrice:150};
const renamed = {...row, name:'Sooji ITCD'};
const inventory = (currentStock, quantity) => ({
  get: jest.fn(async url => ({success:true, data:url.startsWith('/batch/')
    ? [{batchNo:'B1', quantity}] : {currentStock, sold:1}})),
});

test('rename detaches product but reverting restores it', () => {
  expect(purchaseIdentity(renamed)).toEqual({product:null, replacedProductId:'old', itemType:'product', category:null});
  expect(purchaseIdentity({...renamed,name:row.name})).toEqual({product:'old'});
});
test('prior sales do not block a fully available purchase', async () => {
  await checkPurchaseStock([{...row,qty:900}], [{...renamed,qty:900}], inventory(900,900), true);
});
test('sold stock blocks rename, removal and increases', async () => {
  for (const lines of [[renamed], [], [{...row,qty:21}]]) {
    await expect(checkPurchaseStock([row], lines, inventory(19), false)).rejects.toThrow('not enough stock');
  }
  await expect(checkPurchaseStock([row], [renamed], inventory(100,19), true)).rejects.toThrow('not enough stock');
});
test('repeated lines cannot reuse stock and unavailable stock fails closed', async () => {
  await expect(checkPurchaseStock([row,{...row,_lineId:'b'}], [], inventory(30), false)).rejects.toThrow('Need 40');
  await expect(checkPurchaseStock([row], [renamed], inventory(undefined), false)).rejects.toThrow('cannot verify');
});
test('both prices must be positive', () => {
  expect(priceError([row])).toBeUndefined();
  for (const field of ['costPrice','sellingPrice']) {
    for (const value of ['',0,-1,'abc']) expect(priceError([{...row,[field]:value}])).toBeTruthy();
  }
});

test('invoice 854 keeps the original product reference and quantity on replacement', () => {
  const item = {...row, name:'PINK BACK COVER', product:'6b33b6a77ce05b37b43e0ccb',
    previousQty:8542, qty:8542, costPrice:0, _originalRate:0, sellingPrice:9000,
    saleGstRate:null, gstRate:0, saleDiscountValue:null, saleIsTaxInclusive:null};
  expect(priceError([item])).toBeUndefined();
  expect(priceError([{...item,_originalRate:undefined}])).toMatch(/purchase price/);
  for (const qty of [8542, 8500]) {
    const line = {...item, qty};
    expect({...purchaseLineFields(line, {}, true), ...purchaseIdentity(line)}).toMatchObject({
      product:null, replacedProductId:item.product, previousQuantity:8542,
      itemType:'product', category:null, saleSellingPrice:9000, saleGstRate:null,
      saleDiscountValue:null, saleIsTaxInclusive:null,
    });
  }
});

test('renaming a new purchase line never replaces or debits a catalogue product', () => {
  const draft = {product:'chicken-id', _catalogueName:'Chicken', name:'Chicken breast',
    qty:3, category:{_id:'food'}, costPrice:100, sellingPrice:200};
  expect({...purchaseLineFields(draft, {}, false), ...purchaseIdentity(draft)})
    .toMatchObject({product:null, itemType:'product', category:'food', previousQuantity:0});
  expect(purchaseIdentity(draft)).not.toHaveProperty('replacedProductId');
  expect(purchaseIdentity({...draft,name:'Chicken'})).toEqual({product:'chicken-id'});
  expect(priceError([{...draft,costPrice:0}])).toMatch(/purchase price/);
  expect(priceError([{...draft,sellingPrice:0}])).toMatch(/selling price/);
});

test('Afin & Pann appears alongside the original until the draft line is removed', () => {
  const original = {_id:'afin', name:'Afin & Pan', currentStock:500};
  const line = {...original, _lineId:'draft1', _catalogueName:original.name, name:'Afin & Pann', qty:1};
  const pick = (cart, q) => purchasePickerItems(cart, [], [original], q);
  expect(pick([line], 'afin')).toEqual([line, original]);
  expect(pick([line], 'pann')).toEqual([line]);
  expect(pick([{...line,name:'Different'}], 'afin')).toHaveLength(2);
  expect(pick([], 'afin')).toEqual([original]);
  expect(pick([{...line,name:original.name}], 'afin')).toEqual([original]);
});

test('two matching draft names remain individually searchable after removing and re-adding', () => {
  const first = {...renamed, _lineId:'1', name:'Afin & Pann', qty:1, costPrice:850};
  const second = {...first, _lineId:'2', costPrice:100};
  const memory = [first,second].reduce(rememberPurchaseLine, []);
  const find = cart => purchasePickerItems(cart, [], [], 'afin & pann', memory);
  expect(find([first])).toEqual([first, expect.objectContaining({_lineId:'2',qty:0,costPrice:100})]);
  expect(find([]).map(i => i.qty)).toEqual([0,0]);
  expect(find([{...find([])[0],qty:1}]).map(i=>i._lineId)).toEqual(['2','1']);
  expect(rememberPurchaseLine(memory,{...first,name:first._originalName})).toHaveLength(1);
});

test('Afinn remains searchable and validates at the edited price with one line', () => {
  const original = {_id:'1',name:'Afin',costPrice:0,sellingPrice:0};
  const draft = {...original,_lineId:'line',qty:900,name:'Afinn',costPrice:954,sellingPrice:1000};
  expect(priceError([original])).toMatch(/purchase price/);
  expect(priceError([draft])).toBeUndefined();
  expect(purchasePickerItems([draft], [], [original], 'afinn')).toEqual([draft]);
  expect(purchasePickerItems([{...draft,_catalogueName:'Afin'}], [], [original], 'afinn')).toHaveLength(1);
});

test('80 purchased with 79 available permits correction to 79 but rejects 80 and 81', async () => {
  const source = {...row,qty:80};
  const api = inventory(79,79);
  for (const qty of [80,81]) {
    await expect(checkPurchaseStock([source],[{...source,qty}],api,true,'a')).rejects.toThrow('available 79');
  }
  await checkPurchaseStock([source],[{...source,qty:79}],api,true,'a');
  await checkPurchaseStock([source],[{...source,qty:79}],api,true);
  await expect(checkPurchaseStock([source],[{...source,qty:79}],inventory(90,78),true)).rejects.toThrow('available 78');
});
