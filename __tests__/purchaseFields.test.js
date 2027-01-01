import {
  blankPurchaseLine, batchDetailDraft, batchDetailPatch,
  purchaseBatchNumber,
  purchaseEditorFields,
  purchaseLineFields,
  purchaseBatchFields,
} from '../src/utils/purchaseFields';

test('web purchase line keeps sales data separate and rounds tax amounts', () => {
  const saved = {
    quantity: 1,
    rate: 666,
    gstRate: 5,
    isPurchaseTaxInclusive: true,
    saleSellingPrice: 666,
    saleGstRate: 5,
    saleDiscountType: 'amount',
    saleDiscountValue: 10,
    saleIsTaxInclusive: null,
    batchNo: '888888888',
    mfgDate: '2026-12-02T00:00:00.000Z',
    expiryDate: '2028-05-15T00:00:00.000Z',
  };
  const row = { ...saved, ...purchaseEditorFields(saved), previousQty: 0 };
  expect(row).toMatchObject({
    mfgDate: '2026-12-02',
    expiryDate: '2028-05-15',
    discountPrice: 10,
  });
  const base = 666 / 1.05;
  expect(
    purchaseLineFields(
      row,
      { baseRate: base, taxableValue: base, gstAmount: 666 - base, total: 666 },
      false,
    ),
  ).toEqual({
    previousQuantity: 1,
    baseRate: 634.29,
    taxableValue: 634.29,
    gstAmount: 31.71,
    total: 666,
    saleSellingPrice: 666,
    saleGstRate: 5,
    saleIsTaxInclusive: null,
    saleDiscountType: 'amount',
    saleDiscountValue: 10,
  });
  expect(
    purchaseLineFields(
      { ...row, isTaxInclusive: true, _saleTaxChanged: true },
      {},
      true,
    ).saleIsTaxInclusive,
  ).toBe(true);
});

test('editing preserves original quantity and zero sales GST', () => {
  const row = purchaseEditorFields({
    gstRate: 18,
    saleGstRate: 0,
    saleSellingPrice: 666,
    saleDiscountType: 'percentage',
    saleDiscountValue: 6,
    saleIsTaxInclusive: false,
  });
  expect(row).toMatchObject({
    purchaseGstRate: 18,
    gstRate: 0,
    discountPrice: 39.96,
  });
  expect(
    purchaseLineFields({ ...row, qty: 4, previousQty: 2 }, {}, true),
  ).toMatchObject({
    saleDiscountType: 'percentage',
    saleDiscountValue: 6,
    previousQuantity: 2,
    saleGstRate: 0,
    saleIsTaxInclusive: false,
  });
});

test('existing batch copies dates and barcode without replacing purchased quantity', () => {
  expect(
    purchaseBatchFields({
      batchNo: '0001',
      mfgDate: '2026-12-02T00:00:00Z',
      barcode: '007',
      quantity: 99,
    }),
  ).toEqual({
    batchNo: '0001',
    mfgDate: '2026-12-02',
    expiryDate: null,
    barcode: '007',
  });
  expect(purchaseBatchFields(null)).toEqual({
    batchNo: '',
    mfgDate: null,
    expiryDate: null,
  });
});

test('selecting a batch keeps the saved or manually scanned product barcode', () => {
  const batch = { batchNo:'A', barcode:'999' };
  for (const item of [{barcodes:['00123']}, {barcode:'00123'}]) {
    expect(purchaseBatchFields(batch, item)).not.toHaveProperty('barcode');
  }
});

test('Water RO batch keeps custom sale GST separate from zero purchase GST', () => {
  const saved = {
    batchNo:'B261228-IPGR', saleSellingPrice:900, saleGstRate:9,
    saleIsTaxInclusive:null, saleDiscountType:'amount', saleDiscountValue:89,
    barcode:'2000139937725', quantity:1, rate:0, gstRate:0, mrp:0,
    mfgDate:'2026-12-28T00:00:00.000Z', expiryDate:'2028-11-28T00:00:00.000Z',
  };
  const item = {...saved, ...purchaseEditorFields(saved)};
  const patch = batchDetailPatch(batchDetailDraft(item), item);
  expect(patch).toMatchObject({batchNo:saved.batchNo, barcode:saved.barcode,
    mfgDate:'2026-12-28',expiryDate:'2028-11-28',mrp:0,purchaseGstRate:0});
  expect(purchaseLineFields({...item,...patch}, {}, true)).toMatchObject({
    saleSellingPrice:900,saleGstRate:9,saleDiscountValue:89,
    saleDiscountType:'amount',saleIsTaxInclusive:null,
  });
});

test('changing batches loads sales details without copying inventory into purchase quantity', () => {
  const item = {batchNo:'A', qty:2, costPrice:11, gstRate:18, purchaseGstRate:5};
  const draft = batchDetailDraft(item, {batchNo:'B', quantity:60, purchasePrice:42,
    sellingPrice:200, gstRate:0, mrp:240, discountType:'percentage',
    discountPercentage:6, isTaxInclusive:true, barcode:'0012'});
  const row = {...item,...batchDetailPatch(draft,item)};
  expect(row).toMatchObject({batchNo:'B',qty:2,costPrice:11,purchaseGstRate:5,
    sellingPrice:200,gstRate:0,mrp:240,discountPrice:12,barcode:'0012'});
  expect(purchaseLineFields(row,{},false)).toMatchObject({
    saleDiscountType:'percentage',saleDiscountValue:6,saleIsTaxInclusive:true,
  });
});

test('initial purchase and New batch start blank without changing the saved product', () => {
  const product = {name:'Water RO', qty:2, hsn:'0409', unit:'Piece', batchNo:'OLD',
    costPrice:500, lastPurchasePrice:400, sellingPrice:900, mrp:950, gstRate:9,
    discountPrice:89, barcode:'007', barcodes:['007'], expiryDate:'2028-11-28'};
  const line = blankPurchaseLine(product);
  expect(line).toMatchObject({name:'Water RO', qty:2, hsn:'0409', unit:'Piece',
    costPrice:'', lastPurchasePrice:'', price:'', purchaseDiscount:''});
  const empty = {batchNo:'', barcode:'', sellingPrice:'', mrp:'', gstRate:'',
    discount:'', mfgDate:null, expiryDate:null};
  expect(batchDetailDraft(line)).toMatchObject(empty);
  expect(batchDetailDraft(product,null)).toMatchObject(empty);
  expect(batchDetailDraft(product)).toMatchObject({batchNo:'OLD', sellingPrice:'900'});
});

test('New batch keeps line pricing in Edit Purchase only', () => {
  const item = {batchNo:'OLD', barcode:'007', sellingPrice:900, mrp:950,
    gstRate:9, discountPrice:89, expiryDate:'2028-11-28'};
  expect(batchDetailDraft(item, null, true)).toMatchObject({
    batchNo:'', expiryDate:null, barcode:'007', sellingPrice:'900',
    mrp:'950', gstRate:'9', discount:'89',
  });
  expect(batchDetailDraft(item, null, false)).toMatchObject({
    batchNo:'', sellingPrice:'', barcode:'', mrp:'', gstRate:'', discount:'',
  });
  expect(batchDetailDraft(item)).toMatchObject({batchNo:'OLD', expiryDate:'2028-11-28'});
});

test('tracked purchases always carry a batch, even when added without opening the editor', () => {
  expect(purchaseBatchNumber({batchNo:'  '}, true)).toMatch(/^B[0-9]{6}-[A-Z0-9]{4}$/);
  expect(purchaseBatchNumber({batchNo:' LOT-5 '}, true)).toBe('LOT-5');
  expect(purchaseBatchNumber({}, false)).toBeUndefined();
});
