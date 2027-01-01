import { isService } from './itemType';
import {
  batchId,
  salesProductId,
  defaultSaleBatch,
  selectedBatchFields,
  salesBatchFields,
} from './salesBatch';
import { generateBatchNumber } from './batchNumber';

export const managesBatches = settings =>
  settings?.batchTracking === true || settings?.batchNumberTracking === true;

export function settingPatch(key, value) {
  const patch = { [key]: value };
  if (value && managesBatches(patch)) {
    patch.stockManagement = true;
    patch[
      key === 'batchTracking' ? 'batchNumberTracking' : 'batchTracking'
    ] = false;
  }
  return patch;
}

export function needsManualProduct(item) {
  return !isService(item) && (item.isNewProduct || !salesProductId(item));
}

// Check the complete bill, including repeated lines. An edited sale can reuse
// only the quantity previously deducted from the very same batch.
export async function checkSaleStock(items, api, originalItems = []) {
  const products = new Map();
  const groups = new Map();
  const credits = new Map();
  const keyOf = (id, batch) => JSON.stringify([String(id), batch || null]);
  for (const item of originalItems) {
    const key = keyOf(salesProductId(item), batchId(item.batch));
    credits.set(
      key,
      (credits.get(key) || 0) + Number(item.quantity ?? item.qty ?? 0),
    );
  }
  for (const item of items) {
    if (isService(item)) continue;
    if (needsManualProduct(item))
      throw new Error(
        'Add or select ' + item.name + ' manually before billing.',
      );
    const id = salesProductId(item);
    if (!products.has(id)) products.set(id, null);
  }
  await Promise.all(
    [...products.keys()].map(async id => {
      const encoded = encodeURIComponent(id);
      const res = await api.get('/batch/product/' + encoded, {
        params: { all: true },
      });
      if (!res?.success || !Array.isArray(res.data))
        throw new Error('Unable to verify batch stock. Please retry.');
      let available;
      if (!res.data.length) {
        const product = await api.get('/product/id/' + encoded);
        if (product?.success) available = product.data?.currentStock;
      }
      products.set(id, { rows: res.data, available });
    }),
  );
  const fields = items.map(item => {
    if (isService(item)) return {};
    const id = salesProductId(item);
    const { rows, available } = products.get(id);
    const chosen = batchId(item.batch);
    const qty = Number(item.qty ?? item.quantity);
    const batch = chosen
      ? rows.find(b => b._id === chosen)
      : defaultSaleBatch(rows, item) ||
        // Keep empty stock in shortage checks so the user can replenish it.
        rows.find(row => row._id && !row.isExpired && Number(row.quantity) === 0);
    if ((chosen || rows.length) && (!batch || batch.isExpired)) {
      throw new Error(
        'Select an available, unexpired batch for ' + item.name + '.',
      );
    }
    const stock = batch ? batch.quantity : available;
    if (
      stock == null ||
      stock === '' ||
      !Number.isFinite(Number(stock)) ||
      !Number.isFinite(qty) ||
      qty <= 0
    )
      throw new Error('Check quantity and stock for ' + item.name + '.');
    const key = keyOf(id, batch?._id);
    const detail = batch
      ? selectedBatchFields(batch)
      : {
          ...salesBatchFields(item),
          batchNo: String(item.batchNo ?? '').trim() || generateBatchNumber(),
        };
    if (!groups.has(key))
      groups.set(key, {
        ...item,
        ...detail,
        stock: Number(stock) + (credits.get(key) || 0),
        sold: 0,
      });
    groups.get(key).sold += qty;
    return detail;
  });
  const shortItems = [...groups.values()].filter(
    row => row.sold - row.stock > 1e-8,
  );
  return { fields, shortItems };
}
