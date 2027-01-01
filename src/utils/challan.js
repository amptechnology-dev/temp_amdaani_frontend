export const localChallanDate = (date = new Date()) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');

export const buildChallanPayload = (info, fields, quantities) => {
  if (info?.invoice?.status !== 'active') throw new Error('Only active invoices can have a challan.');
  if (!fields.deliveredBy.trim()) throw new Error('Enter the delivery person’s name.');
  if (!/^\d{10}$/.test(fields.deliveredByPhone.trim())) throw new Error('Enter a 10 digit phone number.');
  const date = fields.challanDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) throw new Error('Select a valid challan date.');
  const items = (info.items || []).map(item => {
    const quantity = Number(quantities[item.key] || 0);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > Number(item.pendingQty)) throw new Error(`Enter a quantity between 0 and ${item.pendingQty} for ${item.name}.`);
    return { key: item.key, quantity };
  }).filter(item => item.quantity > 0);
  if (!items.length) throw new Error('Enter a delivery quantity for at least one item.');
  return { deliveredBy: fields.deliveredBy.trim(), deliveredByPhone: fields.deliveredByPhone.trim(), lorryNumber: fields.lorryNumber.trim(), challanNo: fields.challanNo.trim(), challanDate: date, deliveryAddress: fields.deliveryAddress.trim(), remarks: fields.remarks.trim(), items };
};
