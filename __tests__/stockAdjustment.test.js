import { adjustmentBatches, adjustmentBatchId, canAdjustBatch, stockAdjustmentPayload } from '../src/utils/stockAdjustment';

test('a successful empty batch lookup enables Add Stock without a batch', () => {
  const batches = [];
  expect(canAdjustBatch(true, batches, '')).toBe(true);
  const body = stockAdjustmentPayload('pendant', {...values, quantity:'100', rate:''}, batches.length > 0);
  expect(body).toMatchObject({quantity:100, rate:0, transactionType:'STOCK_CORRECTION'});
  expect(body).not.toHaveProperty('batchId');
});

test('pending or failed lookups and invalid selections cannot bypass batch selection', () => {
  expect(canAdjustBatch(true, null, '')).toBe(false);
  const batches = [{_id:'current'}];
  expect(canAdjustBatch(true, batches, '')).toBe(false);
  expect(canAdjustBatch(true, batches, 'old')).toBe(false);
  expect(canAdjustBatch(true, batches, 'current')).toBe(true);
  expect(canAdjustBatch(false, null, '')).toBe(true);
});

const values = { actionType: 'add', quantity: '222', rate: '50', remarks: '', reason: 'STOCK_CORRECTION', batchId: 'opening-batch', adjustmentDate: new Date(2026, 11, 5) };
test('matches the supplied batch adjustment payload', () => {
  expect(stockAdjustmentPayload('bottle', values, true)).toEqual({ productId: 'bottle', quantity: 222, rate: 50, remarks: '', transactionType: 'STOCK_CORRECTION', batchId: 'opening-batch', date: '2026-12-05' });
});
test('reduces decimal stock and allows omitted optional cost', () => {
  expect(stockAdjustmentPayload('bottle', { ...values, actionType: 'reduce', quantity: '1.25', rate: '' }, true)).toMatchObject({ quantity: -1.25, rate: 0 });
});
test('does not send a stale batch when batch tracking is off', () => {
  expect(stockAdjustmentPayload('bottle', values, false)).not.toHaveProperty('batchId');
});

test('stock adjustments send calendar dates without a timezone shift', () => {
  expect(stockAdjustmentPayload('bottle', {
    ...values, mfgDate: new Date(2026, 11, 24), expiryDate: new Date(2027, 0, 1),
  }, true)).toMatchObject({ mfgDate: '2026-12-24', expiryDate: '2027-01-01' });
  expect(stockAdjustmentPayload('bottle', {...values, expiryDate:null}, true)).toHaveProperty('expiryDate', null);
});

test('a sole empty batch is automatically selected for replenishment', () => {
  const rows = adjustmentBatches({batches: [{batchId: 'only', quantity: 0}]});
  expect(adjustmentBatchId(rows, 'previous')).toBe('only');
});

test('multiple batches require a current selection and submit its ID', () => {
  const rows = adjustmentBatches({docs: [{id: 'first'}, {_id: 'second'}]});
  expect(adjustmentBatchId(rows, 'previous')).toBe('');
  const batchId = adjustmentBatchId(rows, 'second');
  expect(stockAdjustmentPayload('product', {...values, batchId}, true).batchId).toBe('second');
});

test('invalid or incomplete results cannot be mistaken for an unbatched product', () => {
  expect(() => adjustmentBatches(null)).toThrow();
  expect(() => adjustmentBatches([{}])).toThrow();
  expect(() => adjustmentBatches({docs: [], hasNextPage: true})).toThrow();
});
