import { generateReferenceInvoiceHTML } from './referenceInvoiceTemplate';
import { fitInvoicePreview } from './fitInvoicePreview';

export const generateInvoiceHTML = args => {
  const pageFormat = (args.pageFormat || args.storedata?.settings?.printMode) === 'a5' ? 'a5' : 'a4';
  const html = generateReferenceInvoiceHTML({ ...args, pageFormat });
  return args.preview ? fitInvoicePreview(html, args.previewWidth || 0, args.previewZoom) : html;
};
