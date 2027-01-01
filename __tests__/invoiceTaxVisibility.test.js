import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';

const render = (pageFormat, flags, amount = 36) => generateInvoiceHTML({
  pageFormat,
  createdInvoice: true,
  isGstInvoice: true,
  invoiceData: { gstTotal: amount, grandTotal: 200 + amount, ...flags },
  cartItems: [{ name: 'Item', qty: 1, baseRate: 200, taxableValue: 200, gstAmount: amount, gstRate: amount ? 18 : 0, total: 200 + amount }],
  invoiceCalculations: { gstBreakdown: { 18: { taxableAmount: 200, cgstAmount: 18, sgstAmount: 18, igstAmount: 36 } } },
});

describe.each(['a4', 'a5'])('%s PDF tax visibility', page => {
  test('explicit false IGST overrides a conflicting calculated breakdown', () => {
    const html = render(page, { isIgst: false });
    expect(html).not.toContain('IGST');
    expect(html).toContain('CGST');
    expect(html).toContain('SGST');
  });
  test('interstate invoice shows only IGST', () => {
    const html = render(page, { isIgst: true });
    expect(html).toContain('IGST');
    expect(html).not.toContain('CGST');
    expect(html).not.toContain('SGST');
  });
  test('explicitly disabled taxes have no headings or cells', () => {
    expect(render(page, { isIgst: false, isCgst: false, isSgst: false })).not.toMatch(/IGST|CGST|SGST/);
  });
  test('zero-tax API invoice has no component tax headings', () => {
    expect(render(page, { isIgst: false }, 0)).not.toMatch(/IGST|CGST|SGST/);
  });
});
