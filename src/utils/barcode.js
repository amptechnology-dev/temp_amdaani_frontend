// Barcodes are identifiers: preserve leading zeroes and case.
export const normalizeBarcode = value => String(value ?? '').trim();

export const productHasBarcode = (product, value) => {
  const code = normalizeBarcode(value);
  return !!code && Array.isArray(product?.barcodes) &&
    product.barcodes.some(barcode => normalizeBarcode(barcode) === code);
};

export const productMatchesSearch = (product, query) => {
  const text = normalizeBarcode(query).toLowerCase();
  return !text || [product?.name, product?.sku, product?.hsn,
    ...(Array.isArray(product?.barcodes) ? product.barcodes : [])]
    .some(value => String(value ?? '').toLowerCase().includes(text));
};
