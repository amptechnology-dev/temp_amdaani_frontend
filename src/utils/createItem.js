import {generateBatchNumber} from './batchNumber';
import {itemSaveError} from './itemValidation';

export async function createItem(api, product) {
  const post = body => api.post('/product', body);
  let message;
  try {
    const response = await post(product);
    if (response?.success !== false) return response;
    message = itemSaveError({response:{data:response}}).message;
  } catch (error) {
    const status = error.response?.status;
    if (!(status >= 400 && status < 500)) throw error;
    message = itemSaveError(error).message;
    if (!needsBatch(product, message)) throw error;
  }
  if (!needsBatch(product, message)) throw new Error(message);

  // Only substitute a batch after an explicit validation rejection.
  const {openingStock, value, batchNo, mfgDate, expiryDate, ...base} = product;
  const {sellingPrice, gstRate, purchaseGstRate, isTaxInclusive, isPurchaseTaxInclusive,
    discountType, discountPrice, discountPercentage, mrp} = base;
  return post({...base, batches:[{
    batchNo: batchNo || generateBatchNumber(), mfgDate:mfgDate || null,
    expiryDate:expiryDate || null, quantity:openingStock ?? 0,
    purchasePrice:base.costPrice, sellingPrice, gstRate, purchaseGstRate,
    isTaxInclusive, isPurchaseTaxInclusive, discountType, discountPrice,
    discountPercentage, mrp,
  }]});
}

function needsBatch(product, message) {
  return product.type === 'product' && !product.batches?.length &&
    /\bbatch is required\b|\badd at least one batch\b/i.test(message);
}
