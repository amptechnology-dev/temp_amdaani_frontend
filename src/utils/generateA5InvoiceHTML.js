import { generateReferenceInvoiceHTML } from './referenceInvoiceTemplate';

export const generateA5InvoiceHTML = args => generateReferenceInvoiceHTML({ ...args, pageFormat: 'a5' });
