const idOf = value => typeof value === 'string' ? value : value?._id || value?.id;

// Due Received contains subsequent collections, unlike the invoice's amountPaid.
export async function invoiceEditBlock(api, invoice) {
  const customer = idOf(invoice.customer) || idOf(invoice.customerId);
  if (!customer) return null;
  const response = await api.get('/invoice/due-received/customers/' + customer);
  const transactions = response?.data?.transactions;
  if (!response?.success || !Array.isArray(transactions)) {
    throw new Error('Could not verify due payments. Please try again.');
  }
  let paise = 0;
  for (const row of transactions) {
    if (row.cancelledAt || row.reversedAt ||
        ['cancelled', 'reversed', 'failed', 'pending'].includes(row.status)) continue;
    const id = idOf(row.invoiceId) || idOf(row.invoice) || idOf(row.refId);
    if (id ? id !== invoice._id : !invoice.invoiceNumber || row.refNumber !== invoice.invoiceNumber) continue;
    if (Number(row.amount) > 0) paise += Math.round(Number(row.amount) * 100);
  }
  if (!paise) return null;
  const amount = (paise / 100).toLocaleString('en-IN', {maximumFractionDigits: 2});
  return '₹' + amount + ' due payment has already been received on this invoice. Cancel the due payment(s) first.';
}
