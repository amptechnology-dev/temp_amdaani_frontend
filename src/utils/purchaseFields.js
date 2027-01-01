import {generateBatchNumber} from './batchNumber';

export function purchaseBatchNumber(item, tracking) {
  const number = String(item.batchNo ?? '').trim();
  return number || (tracking ? generateBatchNumber() : undefined);
}

const money = value => Number(Number(value ?? 0).toFixed(2));
const dateOnly = value => String(value || '').slice(0, 10) || null;
const discountKind = value =>
  String(value).startsWith('percent') ? 'percentage' : 'amount';

// In purchase responses gstRate is purchase GST. The item editor uses gstRate for sales.
export function purchaseEditorFields(item) {
  const sellingPrice = Number(item.saleSellingPrice ?? item.sellingPrice ?? 0);
  const discountType = discountKind(item.saleDiscountType ?? item.discountType);
  const percent = discountType === 'percentage';
  const discountPercentage = percent
    ? Number(item.saleDiscountValue ?? item.discountPercentage ?? 0)
    : 0;
  const discountPrice = percent
    ? money((sellingPrice * discountPercentage) / 100)
    : money(
        item.saleDiscountValue ?? item.discountPrice ?? item.sellingDiscount,
      );
  return {
    sellingPrice,
    productOriginalPrice: sellingPrice,
    purchaseGstRate: Number(item.purchaseGstRate ?? item.gstRate ?? 0),
    gstRate: Number(item.saleGstRate ?? item.gstRate ?? 0),
    isTaxInclusive: Boolean(item.saleIsTaxInclusive ?? item.isTaxInclusive),
    discountType,
    discountPercentage,
    discountPrice,
    sellDiscountType: discountType,
    sellDiscount: discountPrice,
    batchNo: item.batchNo ?? item.batch?.batchNo ?? '',
    mfgDate: dateOnly(item.mfgDate ?? item.batch?.mfgDate),
    expiryDate: dateOnly(item.expiryDate ?? item.batch?.expiryDate),
  };
}

export function purchaseLineFields(item, computed, editing) {
  const saleDiscountType = discountKind(
    item.discountType ?? item.saleDiscountType,
  );
  const saleDiscountValue =
    saleDiscountType === 'percentage'
      ? item.discountPercentage ?? item.discountPercent
      : item.discountPrice ?? item.sellDiscount;
  const qty = Number(item.qty ?? item.quantity ?? 0);
  return {
    saleSellingPrice: Number(item.sellingPrice ?? item.saleSellingPrice ?? 0),
    saleGstRate: editing && item.saleGstRate === null && !Number(item.gstRate) && !item._saleTaxChanged
      ? null : Number(item.gstRate ?? item.saleGstRate ?? 0),
    saleIsTaxInclusive:
      item.saleIsTaxInclusive === null && !item._saleTaxChanged
        ? null
        : item.isTaxInclusive ?? item.saleIsTaxInclusive ?? null,
    saleDiscountType,
    saleDiscountValue: editing && item.saleDiscountValue === null && !Number(saleDiscountValue)
      ? null : Number(saleDiscountValue ?? item.saleDiscountValue ?? 0),
    previousQuantity: editing
      ? Number(item.previousQty ?? item.previousQuantity ?? qty)
      : qty,
    baseRate: money(computed?.baseRate ?? item.baseRate),
    taxableValue: money(computed?.taxableValue ?? item.taxableValue),
    gstAmount: money(computed?.gstAmount ?? item.gstAmount),
    total: money(computed?.total ?? item.total),
  };
}

export function purchaseBatchFields(batch, item) {
  return {
    batchNo: String(batch?.batchNo ?? ''),
    mfgDate: dateOnly(batch?.mfgDate),
    expiryDate: dateOnly(batch?.expiryDate),
    ...(!item?.barcode && !item?.barcodes?.length && batch?.barcode ? { barcode: batch.barcode } : {}),
  };
}

// Keep product identity and quantity, but never seed a new purchase from a prior lot.
export function blankPurchaseLine(item) {
  return {
    ...item, batch: null, batchNo: '', mfgDate: null, expiryDate: null, barcode: '',
    price: '', rate: '', costPrice: '', lastPurchasePrice: '', purchaseDiscount: '',
    purchaseDiscountType: 'amount', purchaseDiscountPercentage: 0,
    purchaseGstRate: 0, isPurchaseTaxInclusive: false,
    mrp: '', sellingPrice: '', productOriginalPrice: '', gstRate: '', isTaxInclusive: false,
    discountType: 'amount', discountPrice: '', discountPercentage: 0, discountPercent: 0,
    sellingDiscount: '', sellDiscount: '', sellDiscountType: 'amount', sellDiscountPercent: 0,
  };
}

// Undefined opens the current line. Null starts a fresh batch.
export function batchDetailDraft(item, batch, isEditMode = false) {
  if (batch === null && !isEditMode) return batchDetailDraft(blankPurchaseLine(item));
  const source = batch ?? {};
  const kind = discountKind(source.saleDiscountType ?? source.discountType ?? item.discountType);
  const percent = kind === 'percentage';
  const discount = source.saleDiscountValue ??
    (percent ? source.discountPercentage : source.discountPrice) ??
    (percent ? item.discountPercentage : item.discountPrice) ?? 0;
  const dates = batch === undefined ? {
    batchNo: String(item.batchNo ?? item.batch?.batchNo ?? ''),
    mfgDate: dateOnly(item.mfgDate), expiryDate: dateOnly(item.expiryDate),
  } : purchaseBatchFields(batch, item);
  return {
    ...dates,
    barcode: String(item.barcode || dates.barcode || (item.barcode ?? item.barcodes?.[0] ?? '')),
    mrp: String(source.mrp ?? item.mrp ?? 0),
    sellingPrice: String(source.saleSellingPrice ?? source.sellingPrice ?? item.sellingPrice ?? 0),
    gstRate: String(source.saleGstRate ?? source.gstRate ?? item.gstRate ?? 0),
    isTaxInclusive: Boolean(source.saleIsTaxInclusive ?? source.isTaxInclusive ?? item.isTaxInclusive),
    discountType: kind,
    discount: String(discount),
  };
}

export function batchDetailPatch(draft, item) {
  const {discount, ...fields} = draft;
  const sellingPrice = Number(fields.sellingPrice);
  const percentage = fields.discountType === 'percentage';
  const discountPercentage = percentage ? Number(discount) : 0;
  const discountPrice = percentage ? money(sellingPrice * discountPercentage / 100) : Number(discount);
  return {
    ...fields, barcode: fields.barcode.trim(), batchNo: fields.batchNo.trim(),
    sellingPrice, productOriginalPrice: sellingPrice, mrp: Number(fields.mrp),
    purchaseGstRate: item.purchaseGstRate ?? item.gstRate ?? 0,
    gstRate: Number(fields.gstRate),
    _saleTaxChanged: !!item._saleTaxChanged || fields.isTaxInclusive !== !!item.isTaxInclusive ||
      fields.batchNo !== item.batchNo,
    discountPercentage, discountPrice, sellDiscountType: fields.discountType,
    sellDiscount: discountPrice, sellingDiscount: discountPrice, sellDiscountPercent: discountPercentage,
  };
}
