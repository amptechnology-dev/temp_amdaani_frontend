import {isService} from './itemType';

export function priceError(items) {
  for (const item of items) {
    const buy = Number(item.costPrice ?? item.price ?? item.rate);
    const sell = Number(item.sellingPrice ?? item.saleSellingPrice);
    if (!Number.isFinite(buy) || buy < 0 || (buy === 0 && item._originalRate !== 0)) return item.name + ': purchase price is required';
    if (!Number.isFinite(sell) || sell <= 0) return item.name + ': selling price is required';
  }
}

export function isRenamedDraft(item) {
  return !item?._originalName && !!item?._catalogueName &&
    item.name.trim() !== item._catalogueName.trim();
}

export function purchaseIdentity(item) {
  if (isRenamedDraft(item)) {
    return {
      product: null,
      itemType: 'product',
      category: item.category?._id || item.category || null,
      previousQuantity: 0,
    };
  }
  if (item._originalName && item.name.trim() !== item._originalName.trim()) {
    return {
      product: null,
      replacedProductId: item.product || item.productId,
      itemType: 'product',
      category: item.category?._id || item.category || null,
    };
  }
  return {product: item.product || item.productId};
}

// Check entered quantities for edits and the original quantity for removed lines.
export async function checkPurchaseStock(original, current, api, batches, editingId) {
  const lines = new Map(current.map(row => [row._lineId, row]));
  const groups = new Map();
  for (const row of original) {
    if (isService(row)) continue;
    const next = lines.get(row._lineId);
    if (next && row._lineId !== editingId && next.name === row.name && next.product === row.product &&
        next.batchNo === row.batchNo && Number(next.qty) === Number(row.qty) &&
        next.unit === row.unit) continue;
    const id = row.product;
    if (!id) throw new Error(row.name + ': cannot verify original stock.');
    if (!groups.has(id)) groups.set(id, {name: row.name, qty: 0, lots: new Map()});
    const group = groups.get(id);
    const required = Number(next?.qty ?? row.qty);
    group.qty += required;
    if (batches && row.batchNo) {
      group.lots.set(row.batchNo, (group.lots.get(row.batchNo) || 0) + required);
    }
  }
  await Promise.all([...groups].map(async ([id, group]) => {
    const encoded = encodeURIComponent(id);
    const check = (stock, required) => {
      if (stock == null || stock === '' || !Number.isFinite(Number(stock)))
        throw new Error(group.name + ': cannot verify stock. Please retry.');
      if (Number(stock) < required)
        throw new Error(group.name + ': not enough stock. Need ' + required + ', available ' + stock + '.');
    };
    const product = await api.get('/product/id/' + encoded);
    check(product?.success ? product.data?.currentStock : null, group.qty);
    if (!group.lots.size) return;
    const result = await api.get('/batch/product/' + encoded, {params: {all: true}});
    for (const [number, qty] of group.lots) {
      const lot = result?.success && Array.isArray(result.data)
        ? result.data.find(b => b.batchNo === number) : null;
      check(lot?.quantity, qty);
    }
  }));
}

export function isRenamedLine(item) {
  const source = item?._originalName ?? item?._catalogueName;
  return !!source && item.name.trim() !== source.trim();
}

// Keep unsaved products searchable for this purchase only, separate from bill totals.
export function rememberPurchaseLine(lines, item) {
  if (!item._lineId) return lines;
  const others = lines.filter(line => line._lineId !== item._lineId);
  return isRenamedLine(item) ? [{...item, qty: 0, quantity: 0}, ...others] : others;
}

export function purchasePickerItems(cart, created, products, query, remembered = []) {
  const selected = new Set(cart.map(line => line._lineId));
  const catalogue = [
    ...created,
    ...products.filter(p => !created.some(c => c._id === p._id)),
  ];
  const term = query.trim().toLowerCase();
  const names = new Set(catalogue.map(p => p.name?.trim().toLowerCase()));
  const rows = [
    ...cart.filter(line => isRenamedLine(line) ||
      (term && !names.has(line.name?.trim().toLowerCase()))),
    ...remembered.filter(line => !selected.has(line._lineId)),
    ...catalogue,
  ];
  if (!term) return rows;
  return rows.filter(p => [
    p.name, p.sku, p.hsn, p.category?.name, ...(p.barcodes || []),
    ...(isRenamedLine(p) ? [p._originalName ?? p._catalogueName] : []),
  ].some(value => String(value || '').toLowerCase().includes(term)));
}
