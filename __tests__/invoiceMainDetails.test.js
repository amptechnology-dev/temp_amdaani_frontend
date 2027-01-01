/* eslint-env jest */
import { generatePurchaseHTML } from '../src/utils/purchaseTemplate';
import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';

test.each(['a4', 'a5'])(
  'large main details fit the preview without changing %s print output',
  pageFormat => {
    const args = {
      pageFormat,
      invoiceNumber: 'ABC-123',
      invoiceDate: new Date(2026, 1, 10),
      storedata: { name: 'Store', bankDetails: { accountNo: 'PRIVATEBANK' } },
      formValues: { partyName: 'A & B' },
      isGstInvoice: true,
      cartItems: [
        {
          name: '<Kissan>',
          quantity: 1,
          sellingPrice: 300,
          total: 300,
          gstRate: 5,
          gstAmount: 14.29,
        },
      ],
      invoiceCalculations: { roundedTotal: 300, totalTax: 14.29 },
      payment: { paid: 200, due: 100, status: 'partial' },
    };
    const html = generateInvoiceHTML({
      ...args,
      preview: true,
      previewWidth: 360,
      mainDetailsOnly: true,
    });
    for (const content of [
      'data-page-width="360"',
      'data-initial-zoom="1"',
      'TAX INVOICE',
      'ABC-123',
      'A &amp; B',
      '&lt;Kissan&gt;',
      '₹300.00',
      '₹14.29',
      '₹100.00',
      'font:16px',
      'font-size:20px',
    ])
      expect(html).toContain(content);
    expect(html).not.toContain('PRIVATEBANK');
    expect(html).not.toContain('TERMS & CONDITIONS');
    expect(generateInvoiceHTML({ ...args, mainDetailsOnly: true })).toEqual(
      generateInvoiceHTML(args),
    );
    expect(
      generateInvoiceHTML({ ...args, preview: true, previewWidth: 360 }),
    ).toContain('BANK DETAILS');
  },
);

test.each(['a4', 'a5'])('purchase phone preview uses supplier and buying terms for %s', pageFormat => {
  const args = {
    pageFormat, invoiceNumber: 'PO-954', invoiceDate: new Date(2026, 11, 29),
    storedata: {name:'Store'}, formValues: {vendorName:'A & B'},
    isGstInvoice: true, payment: {paid:100,due:795,status:'partial'},
    cartItems: [{name:'Shades',qty:1,unit:'Piece',costPrice:852,sellingPrice:1234,
      purchaseDiscount:0,discountPrice:35,purchaseGstRate:5,gstRate:18,gstAmount:42.6,total:894.6}],
    invoiceCalculations:{roundedTotal:895,totalTax:42.6,roundOff:0.4},
  };
  const html = generatePurchaseHTML({...args,preview:true,mainDetailsOnly:true,previewWidth:360});
  for (const value of ['SUPPLIER','A &amp; B','PO-954','₹852.00 / Piece','GST 5%','₹42.60','₹894.60','₹895.00','₹795.00','₹0.40','font:16px'])
    expect(html).toContain(value);
  expect(html).not.toMatch(/1234.00|Discount ₹35|BILL TO/);
  expect(generatePurchaseHTML({...args,mainDetailsOnly:true})).toEqual(generatePurchaseHTML(args));
});
