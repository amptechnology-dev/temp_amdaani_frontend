// Older catalogue records omit type. Invoice lines can contain a populated product.
export const isService = item =>
  item?.type === 'service' || item?.product?.type === 'service';

export const itemTypeOf = item => isService(item) ? 'service' : 'product';

export function typedProduct(payload, type) {
  const result = { ...payload, type };
  if (type === 'service') {
    for (const key of ['openingStock', 'value', 'batchNo', 'mfgDate', 'expiryDate'])
      delete result[key];
  }
  return result;
}
