import {linkedQuotationIds, convertQuotation, nextProforma, proformaInvoiceParams, proformaPayload} from '../src/utils/proforma';
import {quotationHtml, fetchQuotationDocument} from '../src/utils/quotation';
import {calculateSale} from '../src/utils/calculateSale';

const row = {
  _id:'pi', store:'store', customer:'c', customerName:'Customer', customerMobile:'9000000000',
  sourceQuotation:'q', sourceQuotationNumber:'QT-1001', proformaNumber:'PI-1002',
  status:'open', proformaDate:'2026-12-24', validTill:'2026-12-31', grandTotal:2533,
  items:[{product:'p', name:'A', unit:'Piece', quantity:1, sellingPrice:2222, gstRate:5, isTaxInclusive:false, total:2333.1},
    {product:'b', name:'B', unit:'Piece', quantity:1, sellingPrice:200, gstRate:5, isTaxInclusive:true, total:200}],
};
test('approved quotations convert through the web endpoint', async () => {
  const api = {post:jest.fn().mockResolvedValue({success:true,data:row})};
  await expect(convertQuotation(api,{_id:'q',status:'pending'})).rejects.toThrow();
  await expect(convertQuotation(api,{_id:'q',status:'approved'})).resolves.toEqual(row);
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith('/proforma/from-quotation/q');
});
test('mixed GST amounts survive edit and conversion to an editable sale', () => {
  expect(nextProforma([row])).toBe('PI-1003');
  const payload=proformaPayload({customer:{_id:'c',name:'Customer'},number:row.proformaNumber,
    date:row.proformaDate,until:row.validTill,items:row.items,original:row});
  expect(payload).toEqual({customer:'c',quotationNumber:'PI-1002',quotationDate:'2026-12-24',
    validTill:'2026-12-31',items:[{product:'p',quantity:1,sellingPrice:2222},
      {product:'b',quantity:1,sellingPrice:200}]});
  const {voiceDraft}=proformaInvoiceParams(row);
  expect(voiceDraft).toMatchObject({manual:true,sourceProforma:'pi',customer:'c',remarks:'Created from proforma PI-1002'});
  expect(calculateSale(voiceDraft.items,true,null,false)).toMatchObject({netTotal:2533,roundOff:-0.1});
  expect(()=>proformaInvoiceParams({...row,isInvoiceCreated:true})).toThrow();
});
test.each(['a4','a5'])('proforma preview uses the correct store and reference on %s',async size=>{
  const api={get:async path=>({success:true,data:path==='/store'?{_id:'store'}:[row]})};
  const doc=await fetchQuotationDocument(api,'pi',true);
  const html=quotationHtml(doc.quote,doc.store,size);
  expect(html).toContain('Proforma Invoice');
  expect(html).toContain('PI-1002');
  expect(html).toContain('QT-1001');
  await expect(fetchQuotationDocument(api,'other',true)).rejects.toThrow();
});

test('standalone proformas do not hide the action for unrelated approved quotations', () => {
  expect(linkedQuotationIds([row, {sourceQuotation:{_id:'q2'}}, {proformaNumber:'PI-1004'}]))
    .toEqual(new Set(['q','q2']));
});
