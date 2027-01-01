import { generateA5InvoiceHTML } from '../src/utils/generateA5InvoiceHTML';
import { generatePurchaseHTML } from '../src/utils/purchaseTemplate';
import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';

const fixture = () => ({
  createdInvoice: true, pageFormat: 'a5', invoiceNumber: 'DYNAMIC-27',
  invoiceDate: '2026-11-27T12:00:00', isGstInvoice: true,
  storedata: { name: 'Dynamic Store', settings: { invoiceTerms: '<p>Dynamic terms</p>' } },
  formValues: { customerName: 'Dynamic Customer', customerAddress: 'Test address' },
  cartItems: [{ name: 'Dynamic Product', qty: 2, baseRate: 100, taxableValue: 200, gstAmount: 36, gstRate: 18, total: 236 }],
  invoiceData: { subTotal: 236, grandTotal: 225.5, gstTotal: 36, discountTotal: 10.5, roundOff: 0, remarks: 'Dynamic remark' },
  invoiceCalculations: { subtotal: 236, grandTotal: 236, discountTotal: 10.5, gstBreakdown: { 18: { taxableAmount: 200, cgstAmount: 0, sgstAmount: 0, igstAmount: 36 } } },
  payment: { paid: 100, due: 125.5, status: 'partial' },
});

test('print headings stay inside A5 and item totals accompany the summary', () => {
  const html = generateA5InvoiceHTML(fixture());
  expect(html).toContain('padding:5mm 5.2mm 8mm');
  expect(html).toContain('translateY(0mm)');
  expect(html).toContain('grid-template-rows:6mm auto');
  expect(html).toContain('grid-row:1; position:static; transform:none');
  expect(html).toContain('minmax(0,31fr) minmax(0,42fr) minmax(0,27fr)');
  expect(html).toContain('body { font-weight:400; }');
  expect(html).toContain('<tr class="total-row">');
  expect(html).toContain('<b>AMOUNT IN WORDS</b>');
  expect(html).not.toContain('AMOUNT IN WORDS / TAX SUMMARY');
  expect(html).toContain('<div class="a5-summary">');
  expect(html).toContain('NET TOTAL');
});

test('preserves supplied amounts, tax breakdown and dynamic data without mutating input', () => {
  const args = fixture(); const before = JSON.stringify(args);
  const html = generateA5InvoiceHTML(args);
  for (const value of ['Dynamic Store', 'Dynamic Customer', 'Dynamic Product', 'Dynamic terms', 'Dynamic remark', 'DYNAMIC-27', '₹225.50', '₹125.50', 'IGST', '₹36.00']) expect(html).toContain(value);
  expect(JSON.stringify(args)).toBe(before);
  expect(html).not.toMatch(/NaN|undefined/);
});

test('sales and purchases route to the shared A5 design with correct party label', () => {
  const args = fixture();
  expect(generateInvoiceHTML(args)).toContain('data-paper="a5"');
  const html = generatePurchaseHTML({ ...args, formValues: { vendorName: 'Dynamic Supplier' } });
  expect(html).toContain('PURCHASE TAX INVOICE');
  expect(html).toContain('SUPPLIER');
  expect(html).toContain('Dynamic Supplier');
});

test('all items survive multi-page pagination and summary only appears on the final page', () => {
  const args = fixture();
  args.cartItems = Array.from({ length: 25 }, (_, i) => ({ ...args.cartItems[0], name: `Unique product ${i + 1}` }));
  const html = generateA5InvoiceHTML(args);
  // The final page reserves room for partial-payment totals and the footer.
  expect(html.match(/<article class="page">/g).length).toBeGreaterThan(1);
  for (let i = 1; i <= 25; i++) expect(html).toContain(`>Unique product ${i}<`);
  expect(html.match(/NET TOTAL/g)).toHaveLength(1);
});

test('retains every payment and escapes customer content', () => {
  const args = fixture(); args.formValues.customerName = '<script>alert(1)</script>';
  args.invoiceData.transactions = Array.from({ length: 8 }, (_, i) => ({ amount: i + 1, paymentMethod: `METHOD-${i}`, createdAt: args.invoiceDate }));
  const html = generateA5InvoiceHTML(args);
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toContain('<script>alert(1)</script>');
  for (let i = 0; i < 8; i++) expect(html).toContain(`METHOD-${i}`);
});

test('respects non-GST and optional price column settings', () => {
  const html = generateA5InvoiceHTML({ ...fixture(), isGstInvoice: false, isMrpEnabled: true, isNetRateEnabled: false });
  expect(html).toContain('<th>MRP (₹)</th>');
  expect(html).not.toContain('<th>GST %</th>');
  expect(html).not.toContain('<th>Net Rate (₹)</th>');
});

test('A4 sales and purchases use portrait dimensions and retain dynamic amounts', () => {
  for (const generate of [generateInvoiceHTML, generatePurchaseHTML]) {
    const html = generate({ ...fixture(), pageFormat: 'a4' });
    expect(html).toContain('data-paper="a4"');
    expect(html).toContain('size: 210mm 297mm;');
    expect(html).toContain('Dynamic Product');
    expect(html).toContain('₹225.50');
  }
});

test('A4 paginates long invoices without losing items or repeating the final total', () => {
  const args = fixture();
  args.cartItems = Array.from({ length: 55 }, (_, i) => ({ ...args.cartItems[0], name: `Product ${i + 1}` }));
  const html = generateInvoiceHTML({ ...args, pageFormat: 'a4' });
  expect(html.match(/<article class="page">/g)).toHaveLength(2);
  for (let i = 1; i <= 55; i++) expect(html).toContain(`>Product ${i}<`);
  expect(html.match(/NET TOTAL/g)).toHaveLength(1);
});

test.each(['a4', 'a5'])('%s preserves items and reserves the signature and multi-rate tax summary', pageFormat => {
  const args = fixture();
  args.storedata.signatureUrl = 'https://example.test/signature.png';
  args.cartItems = Array.from({ length: 27 }, (_, i) => ({ ...args.cartItems[0], name: `Product ${i + 1}` }));
  args.invoiceCalculations.gstBreakdown = { 0: {}, 5: {}, 12: {} };
  const html = generateInvoiceHTML({ ...args, pageFormat });
  const lastPage = html.split('<article class="page">').pop();
  expect(html).toContain('Product 27');
  expect(lastPage).toContain('NET TOTAL');
  expect(lastPage).toContain('signature.png');
  expect(lastPage).toContain('Authorized Signatory');
  expect(html).toContain('.item-area{flex:1 1 auto;min-height:0;');
  expect(html).toContain('page-break-inside:avoid');
});

 test('A5 continuation pages reclaim summary space for items', () => {
   const args = fixture();
   args.cartItems = Array.from({ length: 27 }, (_, i) => ({ ...args.cartItems[0], name: 'Product ' + (i + 1) }));
   const html = generateA5InvoiceHTML(args);
   const pages = html.split('<article class="page">').slice(1);
   expect(pages[0]).toContain('>Product 1<');
   expect(pages[0]).toContain('continued in the next page...');
   expect(pages[0]).not.toContain('NET TOTAL');
   expect(pages[pages.length - 1]).toContain('>Product 27<');
   expect(pages[pages.length - 1]).toContain('NET TOTAL');
 });


test('A5 keeps five items, multi-rate tax totals and payment on one page', () => {
  const args = fixture();
  args.cartItems = Array.from({ length: 5 }, (_, i) => ({ ...args.cartItems[0], name: 'Item ' + i }));
  args.invoiceCalculations.gstBreakdown = { 0: { taxableAmount: 80 }, 5: { taxableAmount: 100, cgstAmount: 2.5, sgstAmount: 2.5 }, 12: { taxableAmount: 200, cgstAmount: 12, sgstAmount: 12 } };
  const html = generateA5InvoiceHTML(args);
  expect(html.match(/<article class="page">/g)).toHaveLength(1);
  expect(html).not.toContain('<div class="summary ');
  expect(html.indexOf('<th colspan="3">PAYMENT SUMMARY')).toBeLessThan(html.indexOf('<table class="a5-totals">'));
  expect(html.indexOf('<b>AMOUNT IN WORDS')).toBeLessThan(html.indexOf('<th colspan="3">PAYMENT SUMMARY'));
  expect(html).toContain('<th>CGST (₹)</th>');
  expect(html).toContain('<th>SGST (₹)</th>');
  expect(html).toContain('<tr class="total-row">');
});

test('A4 retains the original three-panel summary', () => {
  const html = generateInvoiceHTML({ ...fixture(), pageFormat: 'a4' });
  expect(html).toContain('AMOUNT IN WORDS');
  expect(html).toContain('TAX SUMMARY');
  expect(html).not.toContain('<div class="a5-summary">');
});
