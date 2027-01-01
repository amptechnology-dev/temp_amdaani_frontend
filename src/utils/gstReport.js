import {
  format,
  startOfMonth,
  endOfMonth,
  subMonths,
  startOfWeek,
} from 'date-fns';
import { commandDates } from './commandDates';

export const isoDay = date => format(date, 'yyyy-MM-dd');
export const displayDate = date => format(date, 'dd/MM/yyyy');

export function gstDates(params = {}, today = new Date()) {
  const custom = commandDates(params);
  if (custom) return custom;
  let start = new Date(
    today.getFullYear() - (today.getMonth() < 3 ? 1 : 0),
    3,
    1,
  );
  if (params.dashboardTodayFlag) start = today;
  if (params.dashboardWeeklyFlag) start = startOfWeek(today);
  if (params.dashboardMonthlyFlag) start = startOfMonth(today);
  if (params.previousMonth) {
    const previous = subMonths(today, 1);
    return { start: startOfMonth(previous), end: endOfMonth(previous) };
  }
  return { start, end: today };
}

const amount = value => Number(value || 0);
const paise = value => Math.round(amount(value) * 100);
export const money = value =>
  '₹' +
  amount(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export function gstReport(rows, purchase) {
  const invoices = new Map();
  const sums = { totalAmount: 0, taxableValue: 0, cgst: 0, sgst: 0, igst: 0 };
  rows.forEach(row => {
    const party = purchase
      ? row.supplierName || row.vendorName
      : row.customerName;
    const gstin = purchase ? row.supplierGst || row.vendorGst : row.customerGst;
    const number = row.invoiceNumber ?? row.billNumber;
    const date = String(row.invoiceDate || row.purchaseDate || '')
      .slice(0, 10)
      .split('-')
      .reverse()
      .join('/');
    const id =
      row._id ||
      (number ? JSON.stringify([number, date, party, gstin]) : invoices.size);
    if (!invoices.has(id)) {
      const total = amount(row.invoiceAmount ?? row.billAmount);
      invoices.set(id, { number, date, party, gstin, total, lines: [] });
      sums.totalAmount += paise(total);
    }
    invoices.get(id).lines.push(row);
    sums.taxableValue += paise(row.taxableValue);
    for (const tax of ['cgst', 'sgst', 'igst'])
      sums[tax] += paise(row[tax + 'Amount']);
  });
  sums.totalGst = sums.cgst + sums.sgst + sums.igst;
  const totals = { count: invoices.size };
  for (const key of Object.keys(sums)) totals[key] = sums[key] / 100;
  const columns = [
    'Date',
    'Invoice No.',
    purchase ? 'Supplier' : 'Customer',
    'GSTIN',
    'Item',
    'HSN',
    'Qty',
    'Taxable',
    'CGST',
    'SGST',
    'IGST',
    'Total GST',
    'Invoice amount',
  ];
  const entries = [];
  for (const invoice of invoices.values()) {
    invoice.lines.forEach((row, index) => {
      const taxes = ['cgst', 'sgst', 'igst'].map(tax =>
        amount(row[tax + 'Amount']),
      );
      const rates = ['cgst', 'sgst', 'igst'].map(tax =>
        amount(row[tax + 'Percent']),
      );
      const cells = [
        ...(index
          ? ['', '↳', '', '']
          : [invoice.date, invoice.number, invoice.party, invoice.gstin]),
        [row.item, row.unit && '(' + row.unit + ')'].filter(Boolean).join(' '),
        row.hsn,
        row.quantity,
        amount(row.taxableValue),
        ...taxes,
        taxes.reduce((sum, n) => sum + paise(n), 0) / 100,
        index ? '' : invoice.total,
      ].map(v => v ?? '');
      entries.push({ cells, rates, first: index === 0 });
    });
  }
  const footer = [
    'Total',
    '',
    '',
    '',
    '',
    '',
    '',
    totals.taxableValue,
    totals.cgst,
    totals.sgst,
    totals.igst,
    totals.totalGst,
    totals.totalAmount,
  ];
  return { columns, entries, totals, footer };
}

export function gstSheet({ columns, entries, footer }, title, store, period) {
  const withRates = (cells, rates) => [
    ...cells.slice(0, 11),
    ...rates,
    ...cells.slice(11),
  ];
  return [
    [title, store.name || '', store.gstNumber || '', period],
    withRates(columns, ['CGST %', 'SGST %', 'IGST %']),
    ...entries.map(row => withRates(row.cells, row.rates)),
    withRates(footer, ['', '', '']),
  ];
}

const escape = value =>
  String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
export function gstHtml(
  { columns, entries, footer, totals },
  title,
  store,
  period,
) {
  const render = (cells, rates) =>
    '<tr>' +
    cells
      .map((value, i) => {
        const rate = rates?.[i - 8];
        return (
          '<td>' +
          escape(i >= 7 && value !== '' ? money(value) : String(value)) +
          (rate ? '<small>' + rate + '%</small>' : '') +
          '</td>'
        );
      })
      .join('') +
    '</tr>';
  return `<html><head><meta charset="utf-8"><style>
    body{font:10px sans-serif;color:#173155}table{border-collapse:collapse;width:100%;font-size:8px}
    td,th{text-align:left;border:1px solid #cedbef;padding:4px;overflow-wrap:anywhere}
    td:nth-child(n+7){text-align:right;white-space:nowrap}
    th,b,tbody:last-child{background:#eaf3ff;font-weight:bold}
    small{display:block;color:#586b82}tr{break-inside:avoid}thead{display:table-header-group}
    </style></head><body><h2>${escape(store.name)} &nbsp; ${escape(title)}</h2>
    <p>${escape(store.gstNumber)} &nbsp; ${escape(period)} &nbsp; ${
    totals.count
  } invoices</p>
    <table><thead><tr>${columns
      .map(c => '<th>' + escape(c) + '</th>')
      .join('')}</tr></thead>
    <tbody>${entries
      .map(e => render(e.cells, e.rates))
      .join('')}</tbody><tbody>${render(footer)}</tbody></table></body></html>`;
}
