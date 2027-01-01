import api from './api';

const getFinancialYear = (date = new Date()) => {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  return month >= 4
    ? `${String(year).slice(-2)}${String(year + 1).slice(-2)}`
    : `${String(year - 1).slice(-2)}${String(year).slice(-2)}`;
};

// Same numbering as NewSale: PREFIX-FY-SEQ, resets to 1 on a new financial year
export const getNextInvoiceNumber = async store => {
  const prefix = store?.settings?.invoicePrefix || 'INV';
  const startNo = store?.settings?.invoiceStartNumber || 1;
  const fy = getFinancialYear();

  try {
    const res = await api.get('/invoice/last');
    const last = res?.data?.invoiceNumber;
    if (res?.success && last) {
      const parts = last.split('-');
      const lastFY = parts.length === 3 ? parts[1] : fy;
      const seq = parseInt(parts[parts.length - 1], 10) || 0;
      if (lastFY !== fy) return `${prefix}-${fy}-1`;
      return `${prefix}-${fy}-${seq + 1}`;
    }
  } catch (e) {
    // fall through to the default below
  }
  return `${prefix}-${fy}-${startNo}`;
};