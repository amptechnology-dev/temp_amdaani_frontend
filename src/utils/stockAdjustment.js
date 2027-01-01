import { format } from 'date-fns';

export function adjustmentBatches(data) {
  const rows = Array.isArray(data) ? data : data?.batches ?? data?.docs;
  if (!Array.isArray(rows) || data?.hasNextPage) throw new Error('Could not load all batches.');
  return rows.map(row => {
    const id = row?._id || row?.batchId || row?.id;
    if (!id || typeof id !== 'string') throw new Error('Missing batch ID. Please retry.');
    return {...row, _id: id};
  });
}

export function adjustmentBatchId(rows, selectedId) {
  if (rows?.length === 1) return rows[0]._id;
  return rows?.find(row => row._id === selectedId)?._id || '';
}

// Only a successful empty lookup permits a product-level adjustment.
export const canAdjustBatch = (tracking, batches, batchId) =>
  !tracking || (Array.isArray(batches) &&
    (!batches.length || (!!batchId && batches.some(batch => batch._id === batchId))));

export const stockAdjustmentPayload = (productId, values, batchTracking) => ({
  productId,
  quantity: (values.actionType === 'reduce' ? -1 : 1) * Math.abs(Number(values.quantity)),
  rate: Number(values.rate) || 0,
  remarks: values.remarks || '',
  transactionType: values.reason,
  ...(values.mfgDate !== undefined && { mfgDate: values.mfgDate ? format(values.mfgDate, 'yyyy-MM-dd') : null }),
  ...(values.expiryDate !== undefined && { expiryDate: values.expiryDate ? format(values.expiryDate, 'yyyy-MM-dd') : null }),
  date: format(values.adjustmentDate, 'yyyy-MM-dd'),
  ...(batchTracking ? { batchId: values.batchId } : {}),
});
