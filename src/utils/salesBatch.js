import { generateBatchNumber } from './batchNumber';
import { isService } from './itemType';
export const batchId = batch =>
  typeof batch === 'object' ? batch?._id : batch;

export const salesProductId = item => {
  const product = item?.productId ?? item?.product ?? item?._id;
  return typeof product === 'object' ? product?._id : product;
};

// An empty successful response permits an unbatched sale. Failed lookups must
// never be interpreted as proof that no batches exist.
export const itemsRequiringBatch = async (items, fetchBatches) => {
  const unselected = items.filter(
    item => !isService(item) && !batchId(item.batch),
  );
  const checks = new Map();
  for (const item of unselected) {
    const id = salesProductId(item);
    if (!id) throw new Error('Product is missing. Select the item again.');
    if (!checks.has(id))
      checks.set(
        id,
        fetchBatches(id).then(response => {
          if (!response?.success || !Array.isArray(response.data)) {
            throw new Error(
              response?.message || 'Could not check item batches',
            );
          }
          return response.data.length > 0;
        }),
      );
  }
  const results = await Promise.all(
    [...checks].map(async ([id, check]) => [id, await check]),
  );
  const required = new Map(results);
  return unselected.filter(item => required.get(salesProductId(item)));
};

export const salesBatchFields = item =>
  !isService(item) && (batchId(item?.batch) || item?.batchNo)
    ? {
        ...(batchId(item.batch) && { batch: batchId(item.batch) }),
        batchNo: item.batchNo || item.batch?.batchNo || '',
        mfgDate: item.mfgDate ?? item.batch?.mfgDate ?? null,
        expiryDate: item.expiryDate ?? item.batch?.expiryDate ?? null,
      }
    : {};

export const batchDateLabel = value => {
  if (!value) return 'No expiry';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown expiry'
    : date.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      });
};


export const hasNonzeroBatchQuantity = row => Number(row.quantity) !== 0;

export function defaultSaleBatch(rows, item) {
  const usable = rows
    .filter(row => row._id && !row.isExpired && hasNonzeroBatchQuantity(row))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const number = item.batchNo || item.batch?.batchNo;
  return (
    (number && usable.find(row => row.batchNo === number)) ||
    usable.find(row => Number(row.quantity) >= Number(item.qty ?? item.quantity ?? 1)) ||
    usable.find(row => Number(row.quantity) > 0) ||
    usable[0]
  );
}

export function selectedBatchFields(row) {
  return {
    batch: row._id,
    batchNo: row.batchNo,
    mfgDate: row.mfgDate ?? null,
    expiryDate: row.expiryDate ?? null,
  };
}

// Direct printing can reach submit before the picker has ever mounted.
export async function resolveSaleBatches(items, fetchRows) {
  const requests = new Map();
  return Promise.all(
    items.map(async item => {
      if (isService(item) || batchId(item.batch)) return salesBatchFields(item);
      const id = salesProductId(item);
      if (!id) throw new Error('Select a product for ' + item.name);
      if (!requests.has(id)) requests.set(id, fetchRows(id));
      const response = await requests.get(id);
      if (!response?.success || !Array.isArray(response.data)) {
        throw new Error(
          'Could not check batches for ' + item.name + '. Please retry.',
        );
      }
      const selected = defaultSaleBatch(response.data, item);
      if (selected) return selectedBatchFields(selected);
      if (response.data.length)
        throw new Error('No usable batch for ' + item.name);
      return {
        ...salesBatchFields(item),
        batchNo: String(item.batchNo || '').trim() || generateBatchNumber(),
      };
    }),
  );
}

// Some create responses return only the batch ID. Keep the submitted number
// for immediate printing if the saved line can be matched unambiguously.
export function withSaleBatchNumbers(invoice, submitted) {
  if (!Array.isArray(invoice?.items)) return invoice;
  const items = invoice.items.map(row => {
    if (row.batchNo || row.batch?.batchNo || isService(row)) return row;
    const id = salesProductId(row);
    const matches = submitted.filter(
      line =>
        id &&
        salesProductId(line) === id &&
        (!batchId(row.batch) ||
          !line.batch ||
          batchId(row.batch) === batchId(line.batch)),
    );
    return matches.length === 1 && matches[0].batchNo
      ? { ...row, batchNo: matches[0].batchNo }
      : row;
  });
  return { ...invoice, items };
}
