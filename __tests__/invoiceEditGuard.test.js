import {invoiceEditBlock} from '../src/utils/invoiceEditGuard';

const invoice = {_id:'sale',customer:{_id:'buyer'},invoiceNumber:'INV-42'};
const receipt = {refNumber:'INV-42',amount:5000};
const history = transactions => ({success:true,data:{transactions}});
test.each(['paid','partial','unpaid'])('initial %s payment does not lock editing', async paymentStatus => {
  const api = {get:jest.fn().mockResolvedValue(history([{...receipt,refNumber:'other'}]))};
  expect(await invoiceEditBlock(api,{...invoice,paymentStatus})).toBeNull();
  expect(api.get).toHaveBeenCalledWith('/invoice/due-received/customers/buyer');
});
test('only active receipts for this invoice count until the last cancellation',async () => {
  const second = {invoiceId:'sale',amount:25.5};
  const api = {get:jest.fn()
    .mockResolvedValueOnce(history([receipt,second,{...receipt,invoiceId:'other'}]))
    .mockResolvedValueOnce(history([receipt,{...second,status:'cancelled'}]))
    .mockResolvedValueOnce(history([{...receipt,status:'cancelled'},{...second,status:'reversed'}]))};
  expect(await invoiceEditBlock(api,{...invoice,paymentStatus:'paid'})).toContain('₹5,025.5 ');
  expect(await invoiceEditBlock(api,invoice)).toContain('₹5,000 ');
  expect(await invoiceEditBlock(api,invoice)).toBeNull();
});
test('failed lookup cannot be mistaken for zero receipts',async () => {
  await expect(invoiceEditBlock({get:async()=>({success:false})},invoice)).rejects.toThrow();
});
