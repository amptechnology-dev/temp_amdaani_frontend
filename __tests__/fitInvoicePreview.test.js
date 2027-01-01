/* eslint-env jest */
import { fitInvoicePreview } from '../src/utils/fitInvoicePreview';
import { generateA5InvoiceHTML } from '../src/utils/generateA5InvoiceHTML';

const invoice = '<html><head><meta name="viewport" content="width=device-width, initial-scale=0.8"></head><body><div class="invoice-container">Invoice</div></body></html>';

test.each([320, 360, 768, 1024])('fits the full page into a %ipx preview', width => {
  const result = fitInvoicePreview(invoice, width);
  expect(result).toContain(`width=${width}, initial-scale=1`);
  expect(result).toContain(`data-viewport-width="${width}"`);
  expect(result).toContain('data-page-width="816"');
  expect(result).toContain('user-scalable=no');
  expect(result).toContain('table-layout: fixed');
  expect(invoice).toContain('initial-scale=0.8');
});

test('preserves other print formats and waits for a measured preview', () => {
  const a5 = '<html><head></head><body><div class="page">A5</div></body></html>';
  expect(fitInvoicePreview(a5, 360)).toContain('invoice-preview-stage');
  expect(fitInvoicePreview(invoice, 0)).toBe(invoice);
  expect(fitInvoicePreview('', 360)).toBe('');
});

test('keeps content in document flow and initializes before external resources finish loading', () => {
  const result = fitInvoicePreview(invoice, 390);
  expect(result).toContain('#invoice-preview-content { position: relative;');
  expect(result).toContain('</div></div><script>');
  expect(result).toContain('window.invoicePreviewLayout = layout');
});

test.each([320, 390, 768])('fits the generated A5 page into %ipx without competing transforms', width => {
  const html = generateA5InvoiceHTML({
    cartItems: [], invoiceData: {}, formValues: {}, storedata: {},
    invoiceCalculations: {}, invoiceNumber: 'TEST-1', invoiceDate: '2026-11-26',
  });
  const result = fitInvoicePreview(html, width);
  expect(result).toContain(`width=${width}, initial-scale=1`);
  expect(result).toContain('data-page-width="794"');
  expect(result).not.toContain('function scalePages');
  expect(html).toContain('size: 210mm 148mm;');
  expect(html).not.toContain('width=794');
});
