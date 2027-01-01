export const cancelledReportRows = (response, purchase) => {
  const body = response?.data?.success !== undefined ? response.data : response;
  if (body?.success === false)
    throw new Error(body.message || 'Unable to load report');
  if (!Array.isArray(body?.data))
    throw new Error('Unexpected cancelled report response');
  return body.data.map((item, index) => ({
    id: String(item._id || item.id || index),
    invoice: String(item.invoiceNumber || item.purchaseNumber || '-'),
    party: String((purchase ? item.vendorName : item.customerName) || '-'),
    phone: String((purchase ? item.vendorMobile : item.customerMobile) || ''),
    date: item.invoiceDate || item.date || item.createdAt,
    cancelledAt: item.cancelledAt || item.canceledAt,
    reason: String(
      item.cancellationReason || item.cancelReason || item.reason || '',
    ),
    amount: Number.isFinite(Number(item.grandTotal ?? item.totalAmount))
      ? Number(item.grandTotal ?? item.totalAmount)
      : 0,
  }));
};
export const cancelledReportRange = (start, end) => {
  const from = new Date(start);
  from.setHours(0, 0, 0, 0);
  const to = new Date(end);
  to.setHours(23, 59, 59, 999);
  if (!Number.isFinite(+from) || !Number.isFinite(+to) || from > to)
    throw new Error('Choose a valid date range');
  return { startDate: +from, endDate: +to };
};
export const escapeReportText = value =>
  String(value ?? '').replace(
    /[&<>"']/g,
    c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        c
      ]),
  );
