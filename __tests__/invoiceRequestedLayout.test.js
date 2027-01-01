import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';
import { generatePurchaseHTML } from '../src/utils/purchaseTemplate';
const args = {
  invoiceNumber: 'TEST-1', invoiceDate: '2026-12-02T12:30:00', isGstInvoice: true,
  storedata: {name: 'Test Company', address: 'First street Second city', signatureUrl: 'signature.png'},
  cartItems: [{name: 'Test item', qty: 2, baseRate: 100, discount: 10, gstRate: 18, gstAmount: 32.4, taxableValue: 180, total: 212.4}],
};
test.each([generateInvoiceHTML, generatePurchaseHTML])('A5 formats item numbers and aligned totals', generate => {
  const html = generate({...args, pageFormat: 'a5'});
  expect(html).toContain('<th>Disc. (₹)</th>');
  expect(html).toContain('<th>Amount (₹)</th>');
  expect(html).toContain('>18.00</td>');
  expect(html).not.toContain('Invoice Time:');
  expect(html).toContain('class="invoice-details"');
  const rows = html.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  expect(rows).not.toMatch(/[₹%]/);
  expect(rows).toContain('<tr class="total-row">');
  expect(rows).toContain('>20.00</td>');
  expect(rows).toContain('>212.40</td>');
});
test('A4 retains its original headers, time, signature size and item formatting', () => {
  const html = generateInvoiceHTML({...args, pageFormat: 'a4'});
  expect(html).toContain('<th>Discount</th>');
  expect(html).toContain('<th>Amount</th>');
  expect(html).toContain('Invoice Time:');
  expect(html).toContain('height:8mm;max-width:50mm');
  expect(html).toContain('>18%</td>');
  expect(html).toContain('₹20.00');
  expect(html).not.toContain('<tr class="total-row">');
  expect(html).not.toContain('class="company-panel"');
});
test('A5 repeats the complete footer and header on every page without losing items', () => {
  const html = generateInvoiceHTML({...args, pageFormat: 'a5', cartItems: Array.from({length:25}, (_,i) => ({...args.cartItems[0], name: 'Item-'+i}))});
  const pages = html.split('<article class="page">').slice(1);
  expect(pages.length).toBeGreaterThan(1);
  for (const page of pages) for (const label of ['COMPANY DETAILS', 'Invoice No:', 'Authorized Signatory', 'signature.png', 'Amdaani Billing App']) expect(page).toContain(label);
  expect(html.match(/<tr class="total-row">/g)).toHaveLength(1);
  for (let i=0;i<25;i++) expect(html).toContain('>Item-'+i+'<');
  expect(html).toContain('bottom:7mm');
  expect(html).toContain('height:10mm');
});

test('A5 keeps earlier pages full when the final item page needs room for totals', () => {
  const html = generateInvoiceHTML({...args, pageFormat: 'a5', payment: {paid: 0, due: 0, status: 'paid'}, cartItems: Array.from({length: 34}, (_,i) => ({...args.cartItems[0], name: 'Item-'+i}))});
  const pages = html.split('<article class="page">').slice(1);
  const counts = pages.map(page => (page.match(/class="description"/g) || []).length);
  expect(counts).toEqual([14, 14, 6]);
  expect(pages[1]).toContain('>Item-27<');
  expect(pages[2]).toContain('>Item-33<');
  expect(pages[1]).not.toContain('NET TOTAL');
  expect(pages[2]).toContain('NET TOTAL');
});

 test('A5 paginates 15 roomier items with totals and signature without shrinking fonts', () => {
 const html = generateInvoiceHTML({...args, pageFormat: 'a5', cartItems: Array.from({length:15}, (_,i) => ({...args.cartItems[0], name:'Item '+i}))});
 expect(html.match(/<article class="page">/g)).toHaveLength(2);
 expect(html).toContain('NET TOTAL');
 expect(html).toContain('Authorized Signatory');
 expect(html).toContain('table-layout:fixed;font-size:7pt');
 });

 test('multiple payments preserve all roomier item rows and continue without loss or repeated totals', () => {
 const transactions = Array.from({length:24}, (_,i) => ({createdAt:'2026-12-02', amount:i+1, paymentMethod:'METHOD-'+i}));
 const html = generateInvoiceHTML({...args, pageFormat:'a5', invoiceData:{transactions}, cartItems:Array.from({length:15}, (_,i)=>({...args.cartItems[0], name:'Row-'+i}))});
 const pages=html.split('<article class="page">').slice(1);
 expect((html.match(/class="description"/g)||[]).length).toBe(15);
 expect(pages[1]).toContain('class="a5-payments"');
 expect(pages[1]).toContain('class="a5-totals"');
 expect(pages.length).toBeGreaterThan(1);
 for(let i=0;i<24;i++) expect(html.split('>METHOD-'+i+'<')).toHaveLength(2);
 expect(html.match(/>NET TOTAL</g)).toHaveLength(1);
 for(const page of pages) expect(page).toContain('Authorized Signatory');
 });

 test('A5 uses the requested header order, bold details and vertical totals', () => {
 const html=generateInvoiceHTML({...args,pageFormat:'a5'});
 expect(html).not.toContain('>INVOICE DETAILS<');
 expect(html).toContain('12:30 PM');
 expect(html).toContain('.invoice-details{font-weight:700');
 expect(html).toContain('.info .qr{grid-column:4;grid-row:1}');
 expect(html).toContain('grid-template-columns:73% 27%');
 expect(html.indexOf('<b>AMOUNT IN WORDS')).toBeLessThan(html.indexOf('<table class="a5-payments">'));
 expect(html).toContain('<tr><th>Subtotal</th><td>');
 });
