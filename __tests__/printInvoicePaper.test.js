import {printInvoicePaper} from '../src/utils/printInvoicePaper';
import {Printer} from '../src/native/Printer';
import RNPrint from 'react-native-print';
import PDF from 'react-native-html-to-pdf';
jest.mock('react-native', () => ({Platform:{OS:'android'}, NativeModules:{PrinterModule:{printInvoicePdf:jest.fn()}}}));
jest.mock('../src/native/Printer', () => ({Printer:{printInvoicePdf:jest.fn()}}));
jest.mock('react-native-html-to-pdf', () => ({convert:jest.fn()}));
jest.mock('react-native-print', () => ({print:jest.fn()}));
beforeEach(() => jest.clearAllMocks());
test.each(['a4','a5'])('opens Android print with selected %s paper',async mode => {
  PDF.convert.mockResolvedValue({filePath:'/invoice.pdf'});
  await printInvoicePaper({html:'bill'},mode);
  expect(Printer.printInvoicePdf).toHaveBeenCalledWith('/invoice.pdf',mode);
  expect(RNPrint.print).not.toHaveBeenCalled();
});
test('print directly from HTML when conversion fails',async () => {
  PDF.convert.mockRejectedValue(new Error('conversion failed'));
  await printInvoicePaper({html:'bill'},'a4');
  expect(RNPrint.print).toHaveBeenCalledWith({html:'bill'});
});
test('never retry a submitted print job automatically',async () => {
  PDF.convert.mockResolvedValue({filePath:'/invoice.pdf'});
  Printer.printInvoicePdf.mockRejectedValueOnce(new Error('printer error'));
  await expect(printInvoicePaper({html:'bill'},'a4')).rejects.toThrow('printer error');
  expect(RNPrint.print).not.toHaveBeenCalled();
});
