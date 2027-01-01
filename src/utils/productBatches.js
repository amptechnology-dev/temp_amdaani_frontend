export function initialBatch(values, quantity = '') {
  return {
    batchNo: values.batchNo || '',
    mfgDate: values.mfgDate || '',
    expiryDate: values.expiryDate || '',
    quantity: String(quantity ?? ''),
    purchasePrice: values.purchasePrice || '',
    sellingPrice: values.salesPrice || '',
    mrp: values.mrp || '',
    gstRate: Number(values.selectedTaxRate?.rate || 0),
    purchaseGstRate: Number(values.selectedPurchaseTaxRate?.rate || 0),
    isTaxInclusive: values.selectedTaxOption?.id === 'with_tax',
    isPurchaseTaxInclusive: !!values.isPurchaseTaxInclusive,
    discount: String(values.discountPrice ?? ''),
    discountType: values.selectedDiscountType?.id === 'percentage' ? 'percentage' : 'amount',
  };
}

// Purchase receipts are not opening stock and must never be resubmitted as such.
export function openingBatchRows(product, rows = []) {
  const opening = Array.isArray(product.openingBatches) && product.openingBatches.length
    ? product.openingBatches
    : Array.isArray(product.batches) && product.batches.some(row => row.isOpening)
    ? product.batches.filter(row => row.isOpening)
    : product.openingBatch ? [product.openingBatch] : [];
  const known = rows.filter(row => row.isOpening === true || opening.some(saved =>
    (saved._id && saved._id === row._id) || (saved.batchNo && saved.batchNo === row.batchNo)));
  const source = [...known];
  for (const saved of opening) {
    const i = source.findIndex(row => (saved._id && saved._id === row._id) ||
      (saved.batchNo && saved.batchNo === row.batchNo));
    if (i < 0) source.push(saved);
    else source[i] = {...source[i], ...saved};
  }
  return source.map((batch, index) => {
    const value = (key, fallback = '') => batch[key] ?? product[key] ?? fallback;
    const discountType = value('discountType', 'amount');
    return {
      key: index + 1, existing: true, _id: batch._id,
      batchNo: String(batch.batchNo ?? ''),
      mfgDate: String(batch.mfgDate || '').slice(0, 10),
      expiryDate: String(batch.expiryDate || '').slice(0, 10),
      quantity: String(batch.openingQuantity ?? batch.openingStock ?? batch.quantity ??
        (source.length === 1 ? product.openingStock ?? '' : '')),
      purchasePrice: String(batch.purchasePrice ?? batch.costPrice ?? product.costPrice ?? ''),
      sellingPrice: String(value('sellingPrice')), mrp: String(value('mrp')),
      gstRate: Number(value('gstRate', 0)), purchaseGstRate: Number(value('purchaseGstRate', 0)),
      isPurchaseTaxInclusive: !!value('isPurchaseTaxInclusive', false),
      isTaxInclusive: !!value('isTaxInclusive', false),
      discountType, discount: String(value(discountType === 'percentage' ? 'discountPercentage' : 'discountPrice')),
    };
  });
}

const numeric = value => /^(?:\d+\.?\d*|\.\d+)$/.test(String(value).trim()) && Number.isFinite(Number(value));

export function batchErrors(rows, requireMrp) {
  const seen = new Set();
  return rows.map(row => {
    const errors = {};
    const id = row.batchNo.trim().toLowerCase();
    if (id && seen.has(id)) errors.batchNo = 'Batch number already used';
    seen.add(id);
    if (row.mfgDate && row.expiryDate && row.expiryDate < row.mfgDate)
      errors.expiryDate = 'Expiry cannot be before manufacture';
    for (const field of ['quantity', 'sellingPrice']) {
      if (!numeric(row[field]) || (Number(row[field]) <= 0 && !(row.existing && field === 'quantity'))) errors[field] = 'Enter a value above 0';
    }
    if (row.purchasePrice !== '' && !numeric(row.purchasePrice))
      errors.purchasePrice = 'Invalid price';
    if ((requireMrp || row.mrp !== '') && !numeric(row.mrp))
      errors.mrp = 'Enter a valid MRP';
    const percent = row.discountType === 'percentage';
    if (row.discount !== '' && (!numeric(row.discount) || Number(row.discount) > (percent ? 100 : Number(row.sellingPrice))))
      errors.discount = percent ? 'Enter 0 to 100%' : 'Check discount against sales price';
    return errors;
  });
}

export function withProductBatches(product, rows, requireMrp) {
  const batches = rows.map(row => {
    const percentage = row.discountType === 'percentage';
    const discount = Number(row.discount);
    return {
      ...(row._id && {_id: row._id}),
      batchNo: row.batchNo.trim(),
      mfgDate: row.mfgDate || null,
      expiryDate: row.expiryDate || null,
      quantity: Number(row.quantity),
      purchasePrice: Number(row.purchasePrice),
      purchaseGstRate: row.purchaseGstRate,
      isPurchaseTaxInclusive: row.isPurchaseTaxInclusive,
      sellingPrice: Number(row.sellingPrice),
      gstRate: row.gstRate,
      isTaxInclusive: row.isTaxInclusive,
      discountType: row.discountType,
      discountPercentage: percentage ? discount : 0,
      discountPrice: percentage ? Number((Number(row.sellingPrice) * discount / 100).toFixed(2)) : discount,
      ...(requireMrp || row.mrp !== '' ? {mrp: Number(row.mrp)} : {}),
    };
  });
  // The product holds default pricing, while only batches contribute stock.
  const result = {...product, batches};
  for (const field of ['openingStock','value','batchNo','mfgDate','expiryDate','barcodes','mrp'])
    delete result[field];
  if (product.barcodes?.length) result.barcode = product.barcodes[0];
  const first = batches[0];
  result.costPrice = first.purchasePrice;
  for (const field of ['sellingPrice','gstRate','purchaseGstRate','isTaxInclusive',
    'isPurchaseTaxInclusive','discountType','discountPrice','discountPercentage','mrp']) {
    if (field in first) result[field] = first[field];
  }
  return result;
}
