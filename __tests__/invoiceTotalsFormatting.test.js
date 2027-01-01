import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';

test.each(['a4', 'a5'])('%s shows effective discount percentage and bracketed deductions in A5 order', pageFormat => {
  const html = generateInvoiceHTML({
    pageFormat, createdInvoice: true,
    invoiceData: { grandTotal: 989.5, discountTotal: 10, roundOff: -0.5 },
    payment: { status: 'partial', paid: 500, due: 489.5 },
  });
  expect(html).toContain('Extra Disc (1%)');
  expect(html).toContain('(-) ₹10.00');
  expect(html).toContain('(-) ₹0.50');
  const labels = ['Extra Disc (1%)', 'Round Off', 'NET TOTAL'];
  expect(html.indexOf(labels[0])).toBeLessThan(html.indexOf(labels[1]));
  expect(html.indexOf(labels[1])).toBeLessThan(html.indexOf(labels[2]));
  expect(html).not.toContain('AMOUNT IN WORDS / TAX SUMMARY');
  expect(html).toContain(`bottom:${pageFormat === 'a4' ? '4' : '9'}mm`);
});
