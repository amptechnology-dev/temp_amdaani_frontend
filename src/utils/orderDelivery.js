export const buildDeliveryPayload = (order, fields) => {
  if (order?.status !== 'invoiced') throw new Error('Only invoiced orders can be delivered.');
  const deliveredBy = fields.deliveredBy.trim();
  if (!deliveredBy) throw new Error('Enter the delivery person’s name.');
  const challanDate = fields.challanDate.trim();
  if (challanDate && (!/^\d{4}-\d{2}-\d{2}$/.test(challanDate) ||
      !Number.isFinite(Date.parse(challanDate)) ||
      new Date(challanDate).toISOString().slice(0, 10) !== challanDate)) {
    throw new Error('Enter a valid challan date in YYYY-MM-DD format.');
  }
  return {
    status: 'delivered', deliveredBy,
    challanNo: fields.challanNo.trim(),
    challanDate: challanDate || null,
    lorryNumber: fields.lorryNumber.trim(),
    deliveryAddress: fields.deliveryAddress.trim(),
  };
};
