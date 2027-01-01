import {openingBatchRows, batchErrors, initialBatch, withProductBatches} from '../src/utils/productBatches';
import {barcodeDrawing} from '../src/utils/barcodeDrawing';

const first = initialBatch({
  batchNo: '1234567890', mfgDate:'2026-12-23', expiryDate:'2028-06-21',
  salesPrice:'666', purchasePrice:'666', mrp:'669',
  selectedTaxRate:{rate:5}, selectedPurchaseTaxRate:{rate:5},
  selectedTaxOption:{id:'with_tax'}, isPurchaseTaxInclusive:true,
  selectedDiscountType:{id:'percentage'}, discountPrice:'6',
}, '11');

test('maps the supplied batch and product defaults without duplicate opening stock', () => {
  expect(batchErrors([first],true)).toEqual([{}]);
  const payload = withProductBatches({type:'product', name:'kkk', barcodes:['7777777'],
    openingStock:11, value:6977.19, batchNo:'old', mfgDate:'', expiryDate:''}, [first], true);
  const pricing = {sellingPrice:666, gstRate:5, purchaseGstRate:5, isTaxInclusive:true,
    isPurchaseTaxInclusive:true, discountPercentage:6, discountPrice:39.96,
    discountType:'percentage', mrp:669};
  expect(payload).toEqual({type:'product', name:'kkk', barcode:'7777777', costPrice:666,
    ...pricing, batches:[{...pricing, purchasePrice:666, batchNo:'1234567890',
      mfgDate:'2026-12-23', expiryDate:'2028-06-21', quantity:11}]});
});

test('batch prices, quantities and tax flags stay independent', () => {
  const second = {...initialBatch({},'3.5'), sellingPrice:'50', discount:'4'};
  expect(batchErrors([first,second],false)).toEqual([{},{}]);
  const payload = withProductBatches({},[first,second],false);
  expect(payload.costPrice).toBe(666);
  expect(payload.batches[1]).toMatchObject({batchNo:'',quantity:3.5,sellingPrice:50,
    purchasePrice:0,discountType:'amount',discountPrice:4,discountPercentage:0,
    gstRate:0,isTaxInclusive:false});
  expect(payload.batches[1]).not.toHaveProperty('mrp');
});

test('flags duplicates, invalid prices, dates, quantities and percentage', () => {
  const bad = {...first, mrp:'', discount:'101', sellingPrice:'0', purchasePrice:'-1',
    expiryDate:'2026-01-01', quantity:'abc'};
  expect(Object.keys(batchErrors([first,bad],true)[1]).sort()).toEqual(
    ['batchNo','discount','expiryDate','mrp','purchasePrice','quantity','sellingPrice']);
  expect(batchErrors([{...first,batchNo:''},{...first,batchNo:''}],true)).toEqual([{},{}]);
});

test('barcode includes quiet zones, start, data, checksum and stop', () => {
  const drawing = barcodeDrawing('7777777');
  expect(drawing.width).toBe(20 + 9 * 11 + 13);
  expect(drawing.path.match(/M/g)).toHaveLength(31);
  expect(barcodeDrawing('')).toBeNull();
});

test('edit loads opening rows only and keeps their identity, MRP and pricing', () => {
  const product = {sellingPrice:666, costPrice:540, mrp:669, gstRate:5, isTaxInclusive:true};
  const rows = openingBatchRows(product, [
    {_id:'first', batchNo:'A', isOpening:true, openingQuantity:11, quantity:3, mfgDate:'2026-12-23T00:00:00Z'},
    {_id:'second', batchNo:'B', isOpening:true, quantity:0, isTaxInclusive:false, mrp:710},
    {_id:'purchase', batchNo:'P', isOpening:false, quantity:20},
  ]);
  expect(rows).toHaveLength(2);
  expect(batchErrors(rows,true)).toEqual([{},{}]);
  rows[0].quantity = '15';
  const saved = withProductBatches(product,rows,true);
  expect(saved.batches[0]).toMatchObject({_id:'first', quantity:15, mrp:669, mfgDate:'2026-12-23', isTaxInclusive:true});
  expect(saved.batches[1]).toMatchObject({_id:'second', quantity:0, mrp:710, isTaxInclusive:false});
  expect(saved.mrp).toBe(669);
  expect(saved).not.toHaveProperty('openingStock');
});

test('a single opening batch can be matched by number without including receipts', () => {
  const rows = openingBatchRows({openingBatch:{batchNo:'A'}},[
    {_id:'1',batchNo:'A',quantity:4}, {_id:'2',batchNo:'B',quantity:9},
  ]);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({_id:'1',quantity:'4'});
});
