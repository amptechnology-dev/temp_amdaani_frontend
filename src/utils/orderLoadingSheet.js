export const deliveryProductId = item => item.product?._id || item.product;
export const pendingDelivery = item => Math.max(0, Number(item.invoicedQty || 0) - Number(item.deliveredQty || 0));
export const buildOrderLoadingSheet = (orders, quantities, fields) => {
  if (!fields.deliveredBy.trim()) throw new Error('Enter the delivery person’s name.');
  if (!/^\d{10}$/.test(fields.deliveredByPhone.trim())) throw new Error('Enter a 10 digit phone number.');
  if (fields.challanDate && (!/^\d{4}-\d{2}-\d{2}$/.test(fields.challanDate) || !Number.isFinite(Date.parse(fields.challanDate)) || new Date(fields.challanDate).toISOString().slice(0, 10) !== fields.challanDate)) throw new Error('Select a valid challan date.');
  const selected = orders.map(order => ({ order: order._id, items: (order.items || []).map(item => {
    const product = deliveryProductId(item);
    const quantity = Number(quantities[`${order._id}:${product}`] || 0);
    if (!Number.isFinite(quantity) || quantity < 0 || quantity > pendingDelivery(item)) throw new Error(`Invalid delivery quantity for ${item.name}. Pending: ${pendingDelivery(item)}.`);
    if (quantity > 0 && !product) throw new Error('A delivery item is missing its product. Reload orders.');
    return { product, quantity };
  }).filter(item => item.quantity > 0) })).filter(order => order.items.length);
  if (!selected.length) throw new Error('Select at least one item to deliver.');
  return { ...(orders.length === 1 && fields.deliveryAddress != null ? { deliveryAddress: fields.deliveryAddress.trim() } : {}), deliveredBy: fields.deliveredBy.trim(), deliveredByPhone: fields.deliveredByPhone.trim(), lorryNumber: fields.lorryNumber.trim(), challanDate: fields.challanDate || null, challanNo: selected.length === 1 ? fields.challanNo.trim() : '', orders: selected };
};
