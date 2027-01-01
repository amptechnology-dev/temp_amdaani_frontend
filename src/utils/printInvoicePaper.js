import { NativeModules, Platform } from 'react-native';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import RNPrint from 'react-native-print';
import { Printer } from '../native/Printer';

export async function printInvoicePaper(options, mode) {
  const android = Platform.OS === 'android';
  if (!android && mode !== 'a5') return RNPrint.print({html: options.html});

  let path;
  try {
    const pdf = await RNHTMLtoPDF.convert(options);
    if (!pdf?.filePath) throw new Error('Invoice PDF was not created.');
    path = pdf.filePath;
  } catch (error) {
    if (!android) throw error;
    // No print job has started yet. Let Android render the invoice directly.
    return RNPrint.print({html: options.html});
  }
  if (android && NativeModules.PrinterModule?.printInvoicePdf) {
    return Printer.printInvoicePdf(path, mode === 'a5' ? 'a5' : 'a4');
  }
  return RNPrint.print({filePath: android ? path.replace(/^file:\/\//, '') : path});
}
