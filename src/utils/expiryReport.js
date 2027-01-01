export const expiryPresets = [
  { label: 'Expired', status: 'expired' },
  ...[7, 30, 60, 90].map(days => ({ label: `Next ${days} days`, status: 'expiring', days })),
  { label: 'All batches', status: 'all' },
];
export const expiryParams = preset => ({ status: preset.status, ...(preset.days ? { days: preset.days } : {}) });
export const expiryDay = value => {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
};
export const filterExpiryRows = (rows, search, start, end) => {
  const query = search.trim().toLowerCase();
  const from = expiryDay(start);
  const to = expiryDay(end);
  return rows.filter(row => {
    const day = expiryDay(row.expiryDate);
    return [row.productName, row.batchNo, row.barcode].some(value => String(value || '').toLowerCase().includes(query)) &&
      (!from || (day && day >= from)) && (!to || (day && day <= to));
  });
};
export const summarizeExpiryRows = rows => rows.reduce((total, row) => {
  const value = Number(row.stockValue) || 0;
  const qty = Number(row.quantity) || 0;
  total.totalBatches += 1;
  total.totalValue += value;
  total.qty += qty;
  const severity = String(row.severity || '').toLowerCase();
  const group = severity === 'expired' ? total.expired : ['expiring', 'critical', 'warning', 'soon'].includes(severity) ? total.expiring : null;
  if (group) { group.batches += 1; group.qty += qty; group.value += value; }
  if (severity === 'critical') total.critical += 1;
  return total;
}, { totalBatches: 0, totalValue: 0, qty: 0, expired: { batches: 0, qty: 0, value: 0 }, expiring: { batches: 0, qty: 0, value: 0 }, critical: 0 });
