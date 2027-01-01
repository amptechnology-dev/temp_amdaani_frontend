import { generateReferenceInvoiceHTML } from './referenceInvoiceTemplate';
import { fitInvoicePreview } from './fitInvoicePreview';

export const generatePurchaseHTML = args => {
  const pageFormat = (args.pageFormat || args.storedata?.settings?.printMode) === 'a5' ? 'a5' : 'a4';
  const html = generateReferenceInvoiceHTML({ ...args, pageFormat, documentType: 'purchase' });
  return args.previewWidth ? fitInvoicePreview(html, args.previewWidth) : html;
};
