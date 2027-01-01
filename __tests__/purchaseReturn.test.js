import {cancelReturn, calculateReturn, getSaleBills, getPurchaseBills, returnNote, matchesReturn} from '../src/utils/purchaseReturn';

const bill = {_id:'bill',amountDue:0,lines:[{itemId:'line',name:'Water ROO',soldQty:1,returnable:1,unitValue:954}]};
test('purchase return uses bill line IDs and cash settlement', () => {
  expect(calculateReturn(bill,{line:'1'},' hello world ')).toMatchObject({
    total:954,adjusted:0,refund:954,payload:{type:'purchase',refId:'bill',reason:'hello world',refundMethod:'cash',
      items:[{itemId:'line',quantity:1,isDamaged:false}]}});
});
test('due is adjusted before refund and cannot exceed the return',()=>{
  expect(calculateReturn({...bill,amountDue:400},{line:'.5'},'x')).toMatchObject({adjusted:400,refund:77});
  expect(calculateReturn({...bill,amountDue:1000},{line:'1'},'x')).toMatchObject({adjusted:954,refund:0});
});
test('invalid and previously returned lines cannot be submitted',()=>{
  for(const line of ['','0','-1','1.1','a','1e0']) expect(calculateReturn(bill,{line},'x').payload).toBeNull();
  expect(calculateReturn(bill,{line:'1'},'  ').payload).toBeNull();
  expect(calculateReturn({...bill,lines:[{...bill.lines[0],returnable:0}]},{line:'1'},'x').payload).toBeNull();
});
test('bill lookup includes later pages and excludes cancelled purchases',async()=>{
  const get=jest.fn().mockResolvedValueOnce({success:true,data:{docs:[{status:'cancelled'}],hasNextPage:true,page:1}})
    .mockResolvedValueOnce({success:true,data:{docs:[bill]}});
  expect(await getPurchaseBills({get})).toEqual([bill]);
});
test('return lookup and safe debit note',()=>{
  const note={refNumber:'999',returnNumber:'PR-1',partyName:'Vendor',reason:'<test>',items:bill.lines,totalAmount:954};
  for(const q of ['#999','pr-1','vendor']) expect(matchesReturn(note,q,'All')).toBe(true);
  const html=returnNote(note,{name:'Shop'});
  expect(html).toContain('&lt;test&gt;');
  expect(html).toContain('₹954.00');
  expect(html).toContain('Water ROO');
});
test('cancel uses the return ID, accepts null data and rejects repeat cancellation', async () => {
  const api = {put:jest.fn().mockResolvedValue({success:true,data:null})};
  const row = {_id:'return-id',refId:'bill-id',type:'purchase',status:'active'};
  await cancelReturn(api,row);
  expect(api.put).toHaveBeenCalledWith('/returns/return-id/cancel');
  await expect(cancelReturn(api,{...row,status:'cancelled'})).rejects.toThrow();
  await expect(cancelReturn(api,{...row,type:'sale'})).rejects.toThrow();
  expect(api.put).toHaveBeenCalledTimes(1);
  api.put.mockResolvedValue({success:false,message:'Permission denied'});
  await expect(cancelReturn(api,row)).rejects.toThrow('Permission denied');
});

test('sales bill lookup, return and cancellation', async () => {
  const api = {get:jest.fn().mockResolvedValue({success:true,data:[{_id:'b',number:'ATE-251',party:'Cash',grandTotal:380}]}),
    put:jest.fn().mockResolvedValue({success:true,data:null})};
  expect(await getSaleBills(api,' A & B ')).toMatchObject([{invoiceNumber:'ATE-251',partyName:'Cash'}]);
  expect(api.get).toHaveBeenCalledWith('/returns/bills?type=sale&q=A%20%26%20B', {signal:undefined});
  const sale = {_id:'sr',type:'sale',status:'active',items:[]};
  const summary = calculateReturn({...bill, lines:[{...bill.lines[0],unitValue:380}]},{line:'1'},'1234','sale');
  expect(summary).toMatchObject({refund:380,payload:{type:'sale',refId:'bill',items:[{itemId:'line',quantity:1,isDamaged:false}]}});
  expect(returnNote(sale,{})).toContain('CREDIT NOTE');
  await cancelReturn(api,sale,'sale');
  expect(api.put).toHaveBeenCalledWith('/returns/sr/cancel');
  await expect(cancelReturn(api,{...sale,status:'cancelled'},'sale')).rejects.toThrow();
  expect(api.put).toHaveBeenCalledTimes(1);
});
