import {quotePayload} from './quotation';

export const proformaStatus = row =>
  row.isInvoiceCreated ? 'invoiced' : String(row.status || 'open').toLowerCase();

export function nextProforma(rows) {
  const max = rows.reduce((n, row) =>
    Math.max(n, Number(/^PI-(\d+)$/i.exec(row.proformaNumber)?.[1] || 0)), 1000);
  return 'PI-' + (max + 1);
}

// The write endpoint uses quotation keys, while GET returns proforma keys.
export function proformaPayload({customer, number, date, until, items}) {
  if (!number?.trim()) throw Error('Enter a proforma number.');
  if (!date || (until && until < date)) throw Error('Check the proforma and validity dates.');
  return quotePayload({customer, quotationNumber:number, quotationDate:date,
    validTill:until, items});
}

export function linkedQuotationIds(rows) {
  return new Set(rows.map(row => row.sourceQuotation?._id || row.sourceQuotation).filter(Boolean));
}

export function proformaInvoiceParams(row) {
  if (!row._id || proformaStatus(row) !== 'open') throw Error('Select an open proforma.');
  if (!row.items?.length) throw Error('This proforma has no items.');
  const items = row.items.map(item => {
    const product = item.product?._id || item.product;
    if (!product || !(item.quantity > 0) || item.sellingPrice == null ||
        !Number.isFinite(Number(item.sellingPrice)) || item.sellingPrice < 0)
      throw Error('Check the product, quantity and price for ' + item.name);
    return {...item, product, productId:product, qty:Number(item.quantity),
      sellingPrice:Number(item.sellingPrice), price:Number(item.sellingPrice),
      mrp:item.mrp ?? item.productPrice ?? item.sellingPrice};
  });
  return {mode:'create', voiceDraft:{
    manual:true, sourceProforma:row._id, remarks:'Created from proforma ' + row.proformaNumber,
    customer:row.customer?._id || row.customer, customerName:row.customerName,
    customerMobile:row.customerMobile, customerAddress:row.customerAddress,
    customerGstNumber:row.customerGstNumber, deliveryAddress:row.deliveryAddress,
    customerState:row.customerState, customerCity:row.customerCity,
    customerPostalCode:row.customerPostalCode, paymentMethod:'cash', paymentStatus:'paid',
    type:row.type || 'gst', items,
  }};
}

export async function convertQuotation(api, quote) {
  if (!quote._id || quote.status !== 'approved' || quote.isInvoiceCreated)
    throw Error('Select an approved quotation.');
  const res = await api.post('/proforma/from-quotation/' + encodeURIComponent(quote._id));
  if (!res.success || !res.data?._id) throw Error(res.message || 'Could not create proforma.');
  return res.data;
}
