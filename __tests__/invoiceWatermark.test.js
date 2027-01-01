import { generateInvoiceHTML } from '../src/utils/invoiceTemplate';
import { generatePurchaseHTML } from '../src/utils/purchaseTemplate';

describe.each(['a4', 'a5'])('%s invoice watermark', pageFormat => {
  test.each(['diagonal', 'horizontal', 'vertical'])('renders API image watermark %s on every page', orientation => {
    for (const generate of [generateInvoiceHTML, generatePurchaseHTML]) {
      const html = generate({ pageFormat,
        cartItems: Array.from({ length: 70 }, () => ({ name: 'Product', quantity: 1, total: 10 })),
        storedata: { watermarkImageUrl: 'https://cdn.example.com/image.webp?a=1&b=2', settings: {
          watermarkType: 'image', watermarkText: 'Old text', watermarkOrientation: orientation,
        } },
      });
      expect(html.match(/<div class="bill-watermark"/g)).toHaveLength(html.match(/<article class="page">/g).length);
      expect(html).toContain('<img src="https://cdn.example.com/image.webp?a=1&amp;b=2" alt="" />');
      expect(html).not.toContain('<span>Old text</span>');
      expect(html).toContain(`rotate(${orientation === 'horizontal' ? 0 : orientation === 'vertical' ? -90 : -35}deg)`);
    }
  });
  test('image mode without an image does not fall back to old text', () => {
    expect(generateInvoiceHTML({ pageFormat, storedata: { settings: { watermarkType: 'image', watermarkText: 'Old text' } } })).not.toContain('<div class="bill-watermark"');
  });
  test('invoice image overrides the current store image and can explicitly be cleared', () => {
    const args = { pageFormat, storedata: { watermarkImageUrl: 'store.webp', settings: { watermarkType: 'image' } } };
    expect(generateInvoiceHTML({ ...args, invoiceData: { watermarkImageUrl: 'invoice.webp' } })).toContain('<img src="invoice.webp"');
    expect(generateInvoiceHTML({ ...args, invoiceData: { watermarkImageUrl: '' } })).not.toContain('<div class="bill-watermark"');
  });
  test.each(['diagonal', 'horizontal', 'vertical'])('renders %s watermark in sales and purchases', orientation => {
    for (const generate of [generateInvoiceHTML, generatePurchaseHTML]) {
      const html = generate({ pageFormat, storedata: { settings: {
        watermarkText: 'AMP & Company', watermarkOrientation: orientation,
      } } });
      expect(html).toContain('<div class="bill-watermark" aria-hidden="true"><span>AMP &amp; Company</span></div>');
      expect(html).toContain(`rotate(${orientation === 'horizontal' ? 0 : orientation === 'vertical' ? -90 : -35}deg)`);
    }
  });
  test('missing invoice snapshot settings fall back to business watermark', () => {
    expect(generateInvoiceHTML({ pageFormat, invoiceData: { settings: { invoicePrefix: 'ATE' } }, storedata: { settings: { watermarkText: 'Saved watermark' } } })).toContain('<span>Saved watermark</span>');
  });
  test('explicit blank invoice watermark stays hidden', () => {
    expect(generateInvoiceHTML({ pageFormat, invoiceData: { settings: { watermarkText: '' } }, storedata: { settings: { watermarkText: 'Saved watermark' } } })).not.toContain('<div class="bill-watermark"');
  });
  test('watermark repeats on every page without changing pagination', () => {
    const args = { pageFormat, cartItems: Array.from({ length: 70 }, () => ({ name: 'Product', quantity: 1, total: 10 })) };
    const plain = generateInvoiceHTML(args);
    const marked = generateInvoiceHTML({ ...args, storedata: { settings: { watermarkText: '<script>test</script>' } } });
    const pages = plain.match(/<article class="page">/g).length;
    expect(marked.match(/<div class="bill-watermark"/g)).toHaveLength(pages);
    expect(marked).toContain('&lt;script&gt;test&lt;/script&gt;');
  });
});
