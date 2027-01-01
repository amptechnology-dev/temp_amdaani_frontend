import { batchErrors } from './productBatches';
import * as Yup from 'yup';

const optionalNumber = () => Yup.number().transform((value, original) =>
  original == null || (typeof original === 'string' && !original.trim()) ? null : value,
).nullable();

export const itemSaveError = error => {
  const body = error?.response?.data;
  const fallback = body?.message || (typeof body?.error === 'string' ? body.error : null) || error?.message || 'Could not save item. Please try again.';
  const details = body?.errors || body?.details || body?.error?.details;
  const messages = [];
  const fields = {};
  const names = { name: 'itemName', sellingPrice: 'salesPrice', costPrice: 'purchasePrice', category: 'selectedCategory', unit: 'selectedUnit', hsn: 'hsnCode', sku: 'itemCode', gstRate: 'selectedTaxRate', mrp: 'mrp', discountPrice: 'discountPrice', mfgDate: 'mfgDate', expiryDate: 'expiryDate' };
  const entries = Array.isArray(details) ? details.map(detail => [null, detail]) : details && typeof details === 'object' ? Object.entries(details) : [];
  names.batchNo = 'batchNo';
  for (const [key, detail] of entries) {
    const message = typeof detail === 'string' ? detail : detail?.message || detail?.msg;
    if (typeof message !== 'string') continue;
    const rawPath = detail?.path || detail?.field || key;
    const path = Array.isArray(rawPath) ? rawPath.join('.') : rawPath;
    if (names[path]) fields[names[path]] = message;
    messages.push(message);
  }
  return { message: [fallback, ...new Set(messages)].join('\n'), fields };
};

export const itemValidationSchema = Yup.object().shape({
  itemName: Yup.string()
    .trim()
    .required('Item name is required')
    .min(2, 'Item name must be at least 2 characters'),
  itemCode: Yup.string().trim(),
  batchNo: Yup.string().trim(),
  hsnCode: Yup.string().trim(),
  mfgDate: Yup.string().nullable(),
  expiryDate: Yup.string().nullable().test(
    'after-manufacture',
    'Expiry date cannot be before MFG date',
    function (value) { return !value || !this.parent.mfgDate || value >= this.parent.mfgDate; },
  ),
  salesPrice: Yup.number()
    .required('Sales price is required')
    .positive('Sales price must be positive'),
  purchasePrice: optionalNumber().min(0, 'Purchase price cannot be negative').typeError('Purchase price must be a valid number'),
  mrp: optionalNumber()
    .min(0, 'MRP cannot be negative')
    .typeError('MRP must be a valid number'),
  selectedUnit: Yup.object().nullable().required('Unit is required'),
  selectedCategory: Yup.object().nullable(),
  selectedTaxOption: Yup.object().nullable().required('Tax option is required'),
  selectedTaxRate: Yup.object()
    .nullable()
    .when('selectedTaxOption', {
      is: taxOption => taxOption && taxOption.id !== 'without_tax',
      then: schema =>
        schema.required('Tax rate is required when tax is applicable'),
      otherwise: schema => schema.nullable(),
    }),
  discountPrice: optionalNumber()
    .min(0, 'Discount price cannot be negative')
    .typeError('Discount must be a valid number'),
  selectedDiscountType: Yup.object().nullable(),
  discountType: Yup.string().oneOf(['percentage', 'amount']),
  discountPercentage: Yup.number()
    .typeError('Discount percentage must be a number')
    .min(0, 'Discount percentage cannot be negative')
    .max(100, 'Discount percentage cannot be more than 100'),
  purchaseDiscountType: Yup.string().oneOf(['percentage', 'amount']),
  purchaseDiscountPercentage: Yup.number()
    .typeError('Purchase discount percentage must be a number')
    .min(0, 'Purchase discount percentage cannot be negative')
    .max(100, 'Purchase discount percentage cannot be more than 100'),
});


// Read the current inputs directly. Formik errors can still reflect the last blur.
export function requiredItemFieldsReady(values, requireMrp, batches = []) {
  const fields = itemValidationSchema.fields;
  if (!fields.itemName.isValidSync(values.itemName) ||
      !fields.selectedUnit.isValidSync(values.selectedUnit)) return false;
  if (batches.length) {
    return batchErrors(batches, requireMrp).every(
      errors => !errors.quantity && !errors.sellingPrice && !(requireMrp && errors.mrp),
    );
  }
  return fields.salesPrice.isValidSync(values.salesPrice) &&
    (!requireMrp || fields.mrp.required().isValidSync(values.mrp));
}
