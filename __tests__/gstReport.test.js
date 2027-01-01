import {
  gstReport,
  gstDates,
  gstSheet,
  gstHtml,
  isoDay,
} from '../src/utils/gstReport';

const line = {
  _id: 'first',
  invoiceNumber: '1',
  invoiceDate: '2026-04-04T11:36:02.445Z',
  customerName: 'Customer',
  customerGst: 'GST-A',
  invoiceAmount: 1590,
  taxableValue: 847.46,
  cgstAmount: 76.27,
  sgstAmount: 76.27,
  cgstPercent: 9,
  sgstPercent: 9,
  quantity: 1,
  item: 'Shoes',
  unit: 'Pair',
};

test('counts the invoice once and each taxable line once, including IGST', () => {
  const report = gstReport(
    [
      line,
      { ...line, taxableValue: 423.73, cgstAmount: 38.14, sgstAmount: 38.14 },
      {
        ...line,
        _id: 'second',
        invoiceNumber: '2',
        invoiceAmount: 1000,
        taxableValue: 952.38,
        cgstAmount: 0,
        sgstAmount: 0,
        igstAmount: 47.62,
      },
    ],
    false,
  );
  expect(report.totals).toEqual({
    count: 2,
    totalAmount: 2590,
    taxableValue: 2223.57,
    cgst: 114.41,
    sgst: 114.41,
    igst: 47.62,
    totalGst: 276.44,
  });
  expect(report.entries[0].cells.slice(0, 5)).toEqual([
    '04/04/2026',
    '1',
    'Customer',
    'GST-A',
    'Shoes (Pair)',
  ]);
  expect(report.entries[1].cells[12]).toBe('');
});

test('purchase suppliers can reuse invoice numbers', () => {
  const purchase = { ...line, supplierName: 'Vendor', supplierGst: 'GST-B' };
  const report = gstReport(
    [purchase, { ...purchase, _id: 'another', supplierName: 'Other' }],
    true,
  );
  expect(report.totals.count).toBe(2);
  expect(report.totals.totalAmount).toBe(3180);
  expect(report.entries[0].cells.slice(2, 4)).toEqual(['Vendor', 'GST-B']);
  expect(report.entries[1].cells[2]).toBe('Other');
});

test('exports retain numeric totals, rates, store identity and escaped item names', () => {
  const report = gstReport([{ ...line, item: 'A & <B>' }], false);
  const store = { name: 'A & Co', gstNumber: 'GST-C' };
  const sheet = gstSheet(report, 'Sales GST', store, 'April');
  expect(sheet[2][11]).toBe(9);
  expect(sheet[3][15]).toBe(1590);
  const html = gstHtml(report, 'Sales GST', store, 'April');
  expect(html).toContain('A &amp; &lt;B&gt;');
  expect(html).toContain('GST-C');
  expect(html).toContain('9%');
});

test('fiscal year and month presets support year boundaries and custom navigation', () => {
  const today = new Date(2026, 0, 3);
  expect(isoDay(gstDates({}, today).start)).toBe('2025-04-01');
  expect(isoDay(gstDates({ previousMonth: true }, today).end)).toBe(
    '2025-12-31',
  );
  expect(isoDay(gstDates({ dashboardMonthlyFlag: true }, today).start)).toBe(
    '2026-01-01',
  );
  expect(
    isoDay(gstDates({ from: '2025-08-01', to: '2025-08-10' }, today).end),
  ).toBe('2025-08-10');
});
