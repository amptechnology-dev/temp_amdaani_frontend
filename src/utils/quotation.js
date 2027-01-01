import { format, parseISO } from 'date-fns';
import { salesProductId } from './salesBatch';

export const quoteStatus = q =>
  q.isInvoiceCreated ? 'invoiced' : String(q.status || 'pending').toLowerCase();

export function quotationInvoiceParams(quote) {
  if (quoteStatus(quote) !== 'approved') throw Error('Select an approved quotation.');
  if (!quote.items?.length) throw Error('The quotation has no items.');
  const items = quote.items.map(item => {
    const product = salesProductId(item);
    if (
      !product ||
      !(Number(item.quantity) > 0) ||
      item.sellingPrice == null ||
      !Number.isFinite(Number(item.sellingPrice)) ||
      Number(item.sellingPrice) < 0
    ) {
      throw Error('Check the product, quantity and price for ' + item.name + '.');
    }
    return {
      ...item,
      productId: product,
      mrp: item.mrp ?? item.productPrice ?? item.sellingPrice,
    };
  });
  return { mode: 'create', sourceQuotation: { ...quote, items } };
}

export async function approveQuotation(api, quote) {
  if (!quote._id || quoteStatus(quote) !== 'pending') {
    throw Error('Only pending quotations can be approved.');
  }
  const response = await api.put('/quotation/approve/' + encodeURIComponent(quote._id));
  if (!response?.success || response.data?.status !== 'approved') {
    throw Error(response?.message || 'Approval could not be confirmed.');
  }
  // The approval response contains a staff ID, while the list includes the staff name.
  return { ...quote, ...response.data, userId: quote.userId };
}
export const quoteDate = value =>
  value ? format(parseISO(value.slice(0, 10)), 'dd MMM yyyy') : '—';
export const money = value => '₹' + Number(value || 0).toFixed(2);
export function nextQuote(rows) {
  const highest = rows.reduce(
    (max, q) => Math.max(max, Number(/^QT-(\d+)$/i.exec(q.quotationNumber)?.[1] || 0)),
    1000,
  );
  return 'QT-' + (highest + 1);
}
export function matchQuotes(rows, query, status) {
  const term = query.trim().replace(/^#/, '').toLowerCase();
  return rows.filter(
    q =>
      (status === 'all' || quoteStatus(q) === status) &&
      [q.quotationNumber, q.customerName, q.customerMobile, q.userId?.name].some(field =>
        String(field || '')
          .toLowerCase()
          .includes(term),
      ),
  );
}
export function lineAmount(item) {
  const subtotal = Number(item.sellingPrice) * Number(item.quantity);
  return subtotal * (item.isTaxInclusive ? 1 : 1 + Number(item.gstRate || 0) / 100);
}
export function quotePayload({ customer, quotationNumber, quotationDate, validTill, items }) {
  if (!customer?._id) throw Error('Select a customer.');
  if (!quotationNumber.trim()) throw Error('Enter a quotation number.');
  if (!quotationDate || (validTill && validTill < quotationDate))
    throw Error('Validity cannot end before the quotation date.');
  if (!items.length) throw Error('Add at least one product.');
  const lines = items.map(({ product, quantity, sellingPrice, name }) => {
    const qty = Number(quantity),
      price = Number(sellingPrice);
    if (
      !product ||
      !Number.isFinite(qty) ||
      qty <= 0 ||
      !String(sellingPrice ?? '').trim() ||
      !Number.isFinite(price) ||
      price < 0
    )
      throw Error('Check quantity and quote price for ' + name + '.');
    return { product, quantity: qty, sellingPrice: price };
  });
  return {
    customer: customer._id,
    quotationNumber: quotationNumber.trim(),
    quotationDate,
    ...(validTill ? { validTill } : {}),
    items: lines,
  };
}
export async function fetchQuotationDocument(api, id, proforma = false) {
  const [quote, store] = await Promise.all([
    proforma ? api.get('/proforma').then(res => ({success:res.success, data:(res.data?.docs ?? res.data)?.find(row => row._id === id)})) : api.get('/quotation/id/' + encodeURIComponent(id)),
    api.get('/store'),
  ]);
  if (!quote?.success || quote.data?._id !== id || !Array.isArray(quote.data.items))
    throw Error('Could not load the document.');
  if (!store?.success || !store.data || (quote.data.store && quote.data.store !== store.data._id))
    throw Error('Could not verify the store for this document.');
  return { quote: quote.data, store: store.data };
}

export function quotationHtml(q, store = {}, size = 'a4', preview = false) {
  const small = size === 'a5';
  const esc = v =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const image = (url, cls) =>
    /^https:\/\//i.test(url || '') ? `<img class="${cls}" src="${esc(url)}" alt="">` : '';
  const settings = store.settings || {},
    bank = store.bankDetails || {},
    customer = q.customer || {};
  const address = a =>
    typeof a === 'string'
      ? a
      : [a?.street, a?.city, a?.postalCode, a?.state].filter(Boolean).join(', ');
  const field = (key, v) => `<div>${key}: ${esc(v || '—')}</div>`;
  const watermark =
    settings.watermarkType === 'image'
      ? image(store.watermarkImageUrl, 'mark')
      : esc(settings.watermarkText);
  let gst = 0,
    subtotal = 0;
  const rows = q.items
    .map((i, index) => {
      const rate = Number(i.gstRate || 0),
        price = Number(i.sellingPrice);
      const unit = i.isTaxInclusive ? price / (1 + rate / 100) : price;
      const amount = Number(i.total ?? lineAmount(i)),
        tax = (unit * i.quantity * rate) / 100;
      gst += tax;
      subtotal += amount;
      return `<tr><td>${index + 1}</td><td class="left"><b>${esc(i.name)}</b></td><td>${esc(
        i.hsn,
      )}</td><td>${esc(i.quantity)}</td><td>${esc(i.unit)}</td><td>${unit.toFixed(
        2,
      )}</td><td>${rate}%</td><td>${tax.toFixed(2)}</td><td>${amount.toFixed(2)}</td></tr>`;
    })
    .join('');
  const total = Number(q.grandTotal ?? subtotal);
  const terms = String(settings.invoiceTerms || '')
    .replace(/<br\s*\/?>|<\/p>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
  return `<!DOCTYPE html><html><head><meta charset="utf-8">${
    preview ? '<meta name="viewport" content="width=794, maximum-scale=5">' : ''
  }
 <style>
 @page{size:${small ? 'A5 landscape' : 'A4 portrait'};margin:0}
 *{box-sizing:border-box}body{margin:0;background:#eef2f7;color:#101a30;font:${
   small ? 10 : 11.5
 }px/1.45 Arial,sans-serif}
 main{position:relative;background:white;padding:20px;min-height:${
   small ? 559 : 1122
 }px;overflow:hidden}
 header,.bottom,.summary{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}
 header{border-bottom:1px solid #6488cf;padding-bottom:7px}
 .brand{width:42%;overflow-wrap:anywhere}.logo{float:left;max-width:65px;max-height:64px;margin-right:8px}
 h1,h2{margin:0;font-size:1.65em;text-transform:uppercase}h2{font-size:1.55em}
 .status{width:30%;text-align:right}.status b{display:inline-block;border:1px solid;padding:3px 13px;text-transform:uppercase}
 table{border-collapse:collapse;width:100%;margin-top:8px}td,th{border:1px solid #a8c3ef;padding:3px 5px;vertical-align:top;text-align:center;overflow-wrap:anywhere}
 th{background:#e6eef9}tr,.bottom,.summary{break-inside:avoid}.info{table-layout:fixed}.info td,.info th,.left{text-align:left}
 .lines{position:relative;min-height:${
   small ? 160 : 630
 }px}.water{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%) rotate(${
    settings.watermarkOrientation === 'diagonal' ? '-35deg' : '0deg'
  });opacity:.09;color:#3468af;font-size:50px;text-align:center;width:65%}.mark{width:100%;max-height:${
    small ? 180 : 480
  }px;object-fit:contain}
 .summary,.bottom{padding-top:10px;border-top:1px solid #a8c3ef;margin-top:8px}.summary strong{font-size:1.35em}.signature{display:block;max-width:112px;max-height:50px;margin:auto}
 .terms{white-space:pre-line;max-width:65%}
 @media print{main,.lines{min-height:0}body{background:white}*{-webkit-print-color-adjust:exact}}
 </style></head><body><main>
 <header><div class="brand">${image(store.logoUrl, 'logo')}<h2>${esc(store.name)}</h2>${esc(
    store.tagline,
  )}<br>${esc(address(store.address))}<br>Contact: ${esc(store.contactNo)} &nbsp; GSTIN: ${esc(
    store.gstNumber || '—',
  )}</div><h1>${q.proformaNumber ? 'Proforma Invoice' : 'Quotation'}</h1><div class="status"><b>${esc(quoteStatus(q))}</b></div></header>
 <table class="info"><tr><th>${q.proformaNumber ? 'PROFORMA' : 'QUOTATION'} DETAILS</th><th>CUSTOMER DETAILS</th><th>BANK DETAILS</th></tr>
 <tr><td><b>${q.proformaNumber ? 'Proforma' : 'Quotation'} No: ${esc(q.proformaNumber || q.quotationNumber)}${q.sourceQuotationNumber ? field('Ref', q.sourceQuotationNumber) : ''}</b>${field(
    'Date',
    quoteDate(q.proformaDate || q.quotationDate),
  )}${field('Valid till', quoteDate(q.validTill))}</td>
 <td><b>${field('Name', q.customerName || customer.name)}</b>${field(
    'Address',
    address(q.customerAddress || customer.address),
  )}${field('Contact', q.customerMobile || customer.mobile)}${field(
    'GSTIN',
    q.customerGstNumber || customer.gstNumber,
  )}</td>
 <td>${field('Bank', bank.bankName)}${field('A/C No', bank.accountNo)}${field(
    'IFSC',
    bank.ifsc,
  )}${field('UPI ID', bank.upiId)}</td></tr></table>
 <section class="lines"><div class="water">${watermark}</div>
 <table><thead><tr><th>Sl.</th><th class="left" style="width:29%">Item Description</th><th>HSN</th><th>Qty</th><th>Unit</th><th>Price/Unit</th><th>GST %</th><th>GST Amt</th><th>Amount (₹)</th></tr></thead><tbody>${rows}</tbody></table></section>
 <div class="summary"><span>Taxable value &nbsp; ${money(
   subtotal - gst,
 )}</span><span>GST &nbsp; ${money(gst)}</span><span>Round off &nbsp; ${money(
    (total - subtotal).toFixed(2),
  )}</span><strong>Total &nbsp; ${money(total)}</strong></div>
 <div class="bottom"><div class="terms">${
   terms ? '<b>Terms &amp; conditions</b><br>' + esc(terms) : ''
 }</div><div>${image(store.signatureUrl, 'signature')}Authorised signatory</div></div>
 </main></body></html>`;
}
