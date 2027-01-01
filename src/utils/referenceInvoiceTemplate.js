import { deliveryAddressOf } from './customerDelivery';
import { invoiceSignatureScript } from './invoiceSignature';
import { format } from 'date-fns';
import numberToWords from 'number-to-words';
import QRCode from 'qrcode';

const n = value => (Number.isFinite(Number(value)) ? Number(value) : 0);
const esc = value =>
  String(value ?? '').replace(
    /[&<>"']/g,
    c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[
        c
      ]),
  );
const money = value =>
  `₹${n(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
const number = value => money(value).slice(1);
const splitAddress = value => {
  const words = String(value || '').split(/\s+/);
  let left = '';
  while (words.length > 1 && left.length < String(value || '').length / 2) left += (left ? ' ' : '') + words.shift();
  return esc(left) + (words.length ? '<br>' + esc(words.join(' ')) : '');
};
const date = value => {
  const d = new Date(value || Date.now());
  return Number.isNaN(d.getTime()) ? new Date() : d;
};
const text = value =>
  String(value || '')
    .replace(/<\/(?:p|div|li)>|<br\s*\/?\s*>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .trim();

// Uses the caller's computed amounts; this renderer does not change invoice calculations.
export const generateReferenceInvoiceHTML = ({
  pageFormat = 'a5',
  createdInvoice = false,
  preview = false,
  mainDetailsOnly = false,
  invoiceData = {},
  formValues = {},
  cartItems = [],
  invoiceCalculations = {},
  invoiceNumber = '',
  storedata = {},
  invoiceDate,
  isGstInvoice = false,
  isMrpEnabled = false,
  isNetRateEnabled = true,
  isFreePlan = true,
  appBrand = { name: 'AMDAANI' },
  payment = { paid: 0, due: 0, status: 'unpaid' },
  documentType = 'sale',
}) => {
  const purchase = documentType === 'purchase';
  const isA4 = pageFormat === 'a4';
  const paperHeight = isA4 ? 297 : 148;
  const baseRowArea = isA4 ? 175.3 : 33.8;
  const itemNumber = isA4 ? money : number;
  const calc = invoiceCalculations;
  const items = calc.computedItems?.length ? calc.computedItems : cartItems;
  const totalGST = items.reduce((sum, item) => sum + n(item.gstAmount), 0);
  const totalAmount = items.reduce(
    (sum, item) => sum + n(item.total ?? item.subtotal),
    0,
  );
  const discount = n(
    createdInvoice
      ? invoiceData.discountTotal ?? calc.discountTotal
      : calc.discountTotal,
  );
  const rawTotal = n(calc.grandTotal ?? totalAmount) - n(calc.discountTotal);
  const netTotal =
    createdInvoice && invoiceData.grandTotal != null
      ? n(invoiceData.grandTotal)
      : n(calc.roundedTotal ?? Math.round(rawTotal));
  const roundOff = n(
    invoiceData.roundOff ?? calc.roundOff ?? Math.round(rawTotal) - rawTotal,
  );
  const taxTotal = n(invoiceData.gstTotal ?? calc.totalTax ?? totalGST);
  const discountBase = netTotal - roundOff + discount;
  const discountPercent = discountBase > 0
    ? Number((discount / discountBase * 100).toFixed(2)) : 0;
  const discountLabel = `Extra Disc (${discountPercent}%)`;
  const totalMoney = value => n(value) < 0 ? `(-) ${money(Math.abs(n(value)))}` : money(value);
  // Explicit API flags override inferred tax mode for older invoices.
  const interstate = invoiceData.isIgst ?? calc.isIgst ??
    Object.values(calc.gstBreakdown || {}).some(tax => n(tax.igstAmount) > 0);
  const taxKinds = isGstInvoice && taxTotal > 0
    ? [
        ...(!interstate && invoiceData.isCgst !== false ? ['CGST'] : []),
        ...(!interstate && invoiceData.isSgst !== false ? ['SGST'] : []),
        ...(interstate ? ['IGST'] : []),
      ]
    : [];
  const words =
    numberToWords
      .toWords(Math.max(0, Math.round(netTotal)))
      .replace(/\b\w/g, c => c.toUpperCase()) + ' Rupees Only';
  const company = storedata.name || '';
  const watermarkType = invoiceData.settings?.watermarkType ?? storedata.settings?.watermarkType ?? 'text';
  const watermarkImageUrl = String(invoiceData.watermarkImageUrl ?? storedata.watermarkImageUrl ?? '').trim();
  const watermarkText = String(invoiceData.settings?.watermarkText ?? storedata.settings?.watermarkText ?? '').trim();
  const watermarkOrientation = invoiceData.settings?.watermarkOrientation ?? storedata.settings?.watermarkOrientation;
  const watermarkAngle = watermarkOrientation === 'horizontal' ? 0 : watermarkOrientation === 'vertical' ? -90 : -35;
  const watermarkWidth = watermarkOrientation === 'vertical'
    ? paperHeight - 30
    : watermarkOrientation === 'horizontal' ? 185 : 210;
  // Fit one large line across the sheet, including longer business names.
  const watermarkFontSize = Math.min(100, watermarkWidth * 2.835 /
    Math.max(1, Array.from(watermarkText).reduce((width, char) =>
      width + (/\s/.test(char) ? 0.32 : /[MW@%]/.test(char) ? 0.95 : /[ilI.,'!]/.test(char) ? 0.32 : 0.68), 0)));
  const watermark = watermarkType === 'image'
    ? (watermarkImageUrl ? `<div class="bill-watermark" aria-hidden="true"><img src="${esc(watermarkImageUrl)}" alt="" /></div>` : '')
    : watermarkText
    ? `<div class="bill-watermark" aria-hidden="true"><span>${esc(watermarkText)}</span></div>`
    : '';
  const bank = storedata.bankDetails || {};
  const address =
    typeof storedata.address === 'string'
      ? storedata.address
      : [
          storedata.address?.street,
          storedata.address?.city,
          storedata.address?.postalCode,
          storedata.address?.state,
        ]
          .filter(Boolean)
          .join(', ');
  const partyName =
    formValues.vendorName ||
    formValues.customerName ||
    formValues.partyName ||
    invoiceData.customerName ||
    invoiceData.vendorName ||
    '';
  const deliveryAddress = deliveryAddressOf(formValues) || deliveryAddressOf(invoiceData);
  const partyAddress =
    formValues.customerAddress ||
    formValues.address ||
    invoiceData.customerAddress ||
    invoiceData.vendorAddress ||
    '-';
  const partyPhone =
    formValues.vendorNumber ||
    formValues.contactNumber ||
    invoiceData.customerMobile ||
    invoiceData.vendorMobile ||
    '-';
  const partyGst =
    formValues.customerGstNumber ||
    formValues.gstNumber ||
    invoiceData.customerGstNumber ||
    '-';
  const invoiceDay = date(
    invoiceDate || invoiceData.invoiceDate || invoiceData.date,
  );
  const status = String(
    invoiceData.status === 'cancelled'
      ? 'cancelled'
      : payment.status || 'unpaid',
  ).toUpperCase();
  const method = invoiceData.paymentMethod || formValues.paymentMethod || '';
  const upi = bank.upiId
    ? `upi://pay?pa=${encodeURIComponent(bank.upiId)}&pn=${encodeURIComponent(
        company,
      )}&am=${netTotal}&cu=INR`
    : '';
  let qr = '';
  if (upi) {
    const { modules } = QRCode.create(upi, { errorCorrectionLevel: 'M' });
    const size = modules.size + 4;
    let path = '';
    modules.data.forEach((dark, index) => {
      if (dark)
        path += `M${(index % modules.size) + 2} ${
          Math.floor(index / modules.size) + 2
        }h1v1h-1z`;
    });
    qr =
      'data:image/svg+xml;charset=utf-8,' +
      encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="100%" height="100%" fill="white"/><path d="${path}" fill="black"/></svg>`,
      );
  }
  const transactions = (invoiceData.transactions || []).filter(
    t => n(t.amount) > 0,
  );
  const payments = transactions.length
    ? transactions
    : n(payment.paid) > 0
    ? [{ createdAt: invoiceDay, amount: payment.paid, paymentMethod: method }]
    : [];
  const taxes = Object.entries(calc.gstBreakdown || {});
  const terms = text(storedata.settings?.invoiceTerms);
  const remarks = invoiceData.remarks || formValues.remarks || '';
  // Reserve space for the actual summary/footer before allocating item rows.
  // Extra GST/payment rows and a signature must consume blank table space,
  // rather than pushing the signature onto an otherwise empty printed page.
  const summaryExtra = isA4 ? Math.max(
    Math.max(0, taxes.length - 1) * 3.5,
    Math.max(0, payments.length - 1) * 5,
    (payment.status !== 'paid' || n(payment.due) > 0 ? 7 : 0) +
      (discount ? 3.5 : 0) +
      (roundOff ? 3.5 : 0),
  ) :
    (isGstInvoice ? 4 : 0) +
    (invoiceData.paymentNote ? Math.ceil(String(invoiceData.paymentNote).length / 100) * 3.5 : 0);
  const footerExtra =
    (isA4 ? (storedata.signatureUrl ? 3 : 0) : (storedata.signatureUrl ? 4 : 0)) +
    Math.max(0, Math.ceil(terms.length / 145) - 1) * 3.5 +
    Math.max(0, Math.ceil(String(remarks).length / 120) - 1) * 3.5;
  const rowArea = Math.max(4.2, baseRowArea + (isA4 ? 0 : 8) - summaryExtra - footerExtra - 4);

  // Match the roomier cell padding when allocating printed rows.
  const batchLabel = item => {
    const number = item.batchNo || item.batch?.batchNo;
    return number ? 'Batch: ' + number : '';
  };
  const linesOf = item =>
    Math.max(
      1,
      Math.ceil(String(item.name || '').length / 30),
      String(item.unit || '').length > 10 ? 2 : 1,
    ) + Math.ceil(batchLabel(item).length / 30);
  const heightOf = item => {
    const l = linesOf(item);
    return isA4 ? (l === 1 ? 4.7 : 1.8 + l * 2.8) : (l === 1 ? 3.9 : 0.7 + l * 3.34);
  };

  // Space for rows on a page without the summary, and on the last page with it.
  // Reserve the additional header and summary padding as well as the footer.
  const rowCapMm = isA4 ? baseRowArea + 19.2 - footerExtra + 1 : 66 - footerExtra;
  const lastCapMm = isA4 ? rowArea - 6 : 59 - footerExtra - summaryExtra;

  const maxRowsPerPage = 40;
  const totalRowMm = 5; // Reserve print clearance above the summary.

  const pages = [];
  let rest = items.map((item, index) => ({ item, index }));
  const heightSum = list => list.reduce((s, e) => s + heightOf(e.item), 0);

  while (rest.length) {
    const page = [];
    let used = 0;
    const limit = Math.min(maxRowsPerPage, rest.length);
    while (page.length < limit) {
      const h = heightOf(rest[page.length].item);
      if (page.length && used + h > rowCapMm - totalRowMm) break;
      page.push(rest[page.length]);
      used += h;
    }
    pages.push(page);
    rest = rest.slice(page.length);
  }
  if (!pages.length) pages.push([]);

  // The page where the items and the Total row end
  let itemsEndIndex = pages.length - 1;
  // If the summary does not fit under the Total, it goes on its own page
  if (heightSum(pages[itemsEndIndex]) > lastCapMm - totalRowMm) {
    if (isA4) pages.push([]);
    else {
      const previous = pages[itemsEndIndex];
      const finalItem = previous[previous.length - 1];
      // Keep the preceding page full instead of filling the new final page
      // backwards. One trailing item anchors the totals on the final page.
      if (previous.length > 1 && heightOf(finalItem.item) <= lastCapMm - totalRowMm) {
        pages.push([previous.pop()]);
        itemsEndIndex += 1;
      } else {
        pages.push([]);
      }
    }
  }

  // Additional payments get their own continuation pages, never displacing items.
  const summaryPageIndex = pages.length - 1;
  const firstPaymentLimit = Math.min(18, Math.max(2, Math.floor((lastCapMm - totalRowMm - heightSum(pages[summaryPageIndex])) / 4.5)));
  const paymentBatches = [payments.slice(0, firstPaymentLimit)];
  if (!isA4) {
    for (let offset = firstPaymentLimit; offset < payments.length; offset += 18) {
      paymentBatches.push(payments.slice(offset, offset + 18));
      pages.push([]);
    }
  }
  const compactSummary = (batch = paymentBatches[0], continued = false) => {
    const paymentTable = `<table class="a5-payments"><thead><tr><th colspan="3">PAYMENT SUMMARY${continued ? ' (CONTINUED)' : payments.length > firstPaymentLimit ? ' (MORE ON NEXT PAGE)' : ''}</th></tr><tr><th>Date</th><th>Method</th><th>Amount (₹)</th></tr></thead><tbody>${batch.length ? batch.map(t => `<tr><td>${format(date(t.createdAt || t.date), 'dd-MMM-yyyy')}</td><td>${esc(String(t.paymentMethod || t.method || '-').toUpperCase())}</td><td>${number(t.amount)}</td></tr>`).join('') : '<tr><td colspan="3">No payment received</td></tr>'}</tbody></table>`;
    if (continued) return `<div class="a5-summary payment-continuation">${paymentTable}</div>`;
    const pairs = [...(discount ? [[discountLabel, -discount]] : []), ...(roundOff ? [['Round Off', roundOff]] : []), ['NET TOTAL', netTotal],  ...(payment.status !== 'paid' || n(payment.due) > 0 ? [['Paid', payment.paid], ['Due', payment.due]] : [])];
    const totalRows = pairs.map(([label, amount]) => `<tr class="${label === 'Total' || label === 'NET TOTAL' ? 'prominent-total' : ''}"><th>${label}</th><td>${totalMoney(amount)}</td></tr>`).join('');
    return `<div class="a5-summary"><div class="a5-summary-panels"><div class="a5-payment-panel"><div class="a5-words"><b>AMOUNT IN WORDS</b> ${words}</div><div class="a5-pay-row">${paymentTable}${isGstInvoice ? `<table class="a5-tax-box"><thead><tr><th>Total Tax</th></tr></thead><tbody><tr><td>${money(taxTotal)}</td></tr></tbody></table>` : ''}</div>${invoiceData.paymentNote ? `<div class="a5-words">Payment Note: ${esc(invoiceData.paymentNote)}</div>` : ''}</div><table class="a5-totals"><tbody>${totalRows}</tbody></table></div></div>`;

  };

  const columns = [
    ['Sl.', 4.2],
    ['Item Description', 18.8],
    ['HSN', 9.5],
    ['Qty', 5],
    ['Unit', 6.8],
    ...(isMrpEnabled ? [[isA4 ? 'MRP' : 'MRP (₹)', 7]] : []),
    [isA4 ? 'Price/Unit' : 'Price/Unit (₹)', 9.4],
    [isA4 ? 'Discount' : 'Disc. (₹)', 8.3],
    ...(isGstInvoice
      ? [
          [isA4 ? 'Taxable' : 'Taxable (₹)', 8.5],
          ['GST %', 5.5],
          ...(isA4 ? [['GST Amt (₹)', 8.5]] : taxKinds.map(label => [label + ' (₹)', 7])),
        ]
      : []),
    ...(isNetRateEnabled ? [[isA4 ? 'Net Rate' : 'Net Rate (₹)', 8.5]] : []),
    [isA4 ? 'Amount' : 'Amount (₹)', 8.5],
  ];
  const itemDiscount = item => {
    let value = n(item.purchaseDiscount ?? item.discount ?? item.discountPrice);
    if (!purchase && item.isTaxInclusive && n(item.gstRate) > 0) value /= 1 + n(item.gstRate) / 100;
    return value * n(item.qty ?? item.quantity);
  };
  const columnTotals = {
    'Disc. (₹)': items.reduce((sum, item) => sum + itemDiscount(item), 0),
    'Amount (₹)': totalAmount,
    'Taxable (₹)': items.reduce((sum, item) => sum + n(item.taxableValue), 0),
    'GST Amt (₹)': totalGST,
    ...Object.fromEntries(['CGST', 'SGST', 'IGST'].map(label => [label + ' (₹)', items.reduce((sum, item) => {
      return sum + (label === 'IGST' ? (interstate ? n(item.gstAmount) : 0) : (interstate ? 0 : n(item.gstAmount) / 2));
    }, 0)])),
  };
  const itemTotalsRow = '<tr class="total-row">' + columns.map(([label], index) =>
    '<td>' + (index === 1 ? 'Total' : Object.prototype.hasOwnProperty.call(columnTotals, label) ? number(columnTotals[label]) : '') + '</td>'
  ).join('') + '</tr>';
  const weight = columns.reduce((sum, col) => sum + col[1], 0);
  const row = ({ item, index }) => {
    const gst = n(item.gstAmount);
    const qty = n(item.qty ?? item.quantity);
    const rate = n(
      item.baseRate ?? item.costPrice ?? item.price ?? item.sellingPrice,
    );
    const amount = n(item.total ?? item.subtotal);
    const cells = [
      index + 1,
      esc(item.name) + (batchLabel(item) ? '<br><small>' + esc(batchLabel(item)) + '</small>' : ''),
      esc(item.hsn || item.hsnCode || '-'),
      qty,
      esc(item.unit || 'Piece'),
      ...(isMrpEnabled ? [itemNumber(item.mrp)] : []),
      itemNumber(rate),
      itemNumber(itemDiscount(item)),
      ...(isGstInvoice
        ? [
            itemNumber(item.taxableValue),
            isA4 ? `${n(item.gstRate)}%` : n(item.gstRate).toFixed(2),
            ...(isA4 ? [itemNumber(gst)] : taxKinds.map(label => itemNumber(label === 'IGST' ? gst : gst / 2))),
          ]
        : []),
      ...(isNetRateEnabled ? [itemNumber(qty ? amount / qty : 0)] : []),
      itemNumber(amount),
    ];
    return `<tr>${cells
      .map(
        (cell, i) => `<td class="${i === 1 ? 'description' : ''}">${cell}</td>`,
      )
      .join('')}</tr>`;
  };
  const title = purchase
    ? isGstInvoice
      ? 'PURCHASE TAX INVOICE'
      : 'PURCHASE INVOICE'
    : isGstInvoice
    ? 'TAX INVOICE'
    : 'INVOICE';
  // Phone review keeps the invoice grid but sizes text in screen pixels.
  if (preview && mainDetailsOnly) {
    const summary = (label, value, cls = '') =>
      `<div class="sum ${cls}"><span>${label}</span><strong>${money(value)}</strong></div>`;
    const rows = items.map(item => {
      const qty = n(item.qty ?? item.quantity);
      const rate = purchase
        ? item.costPrice ?? item.rate ?? item.price ?? item.baseRate
        : item.sellingPrice ?? item.price ?? item.baseRate;
      const off = n(purchase ? item.purchaseDiscount ?? item.discount : item.discountPrice ?? item.discount);
      return `<tr>
        <td><strong>${esc(item.name)}</strong>
          ${batchLabel(item) ? '<small>' + esc(batchLabel(item)) + '</small>' : ''}
          <small>${money(rate)} / ${esc(item.unit || 'unit')}</small>
          ${off ? `<small>Discount ${money(off)} / unit</small>` : ''}
          ${isGstInvoice ? `<small>GST ${n(purchase ? item.purchaseGstRate ?? item.gstRate : item.gstRate)}% · ${money(item.gstAmount)}</small>` : ''}
        </td>
        <td>${qty}</td><td><strong>${money(item.total ?? item.subtotal)}</strong></td>
      </tr>`;
    }).join('');
    return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
      <style>
        *{box-sizing:border-box}
        body{margin:0;background:white;color:#142337;font:16px/1.4 system-ui,sans-serif;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
        main{padding:12px}
        header,.sum,.brand{display:flex;align-items:center;justify-content:space-between;gap:8px}
        header{padding-bottom:12px;border-bottom:2px solid #4076cc}
        .brand{justify-content:flex-start;font-size:19px;font-weight:700;flex:1;min-width:0}
        img{width:38px;height:38px;object-fit:contain}
        h1{font-size:16px;margin:0 0 4px}
        .stamp{text-align:right;max-width:45%}
        .stamp span{display:inline-block;border:1px solid currentColor;padding:2px 9px;font-size:14px;font-weight:bold;color:${status === 'PAID' ? '#087151':'#24589e'}}
        .info{display:grid;grid-template-columns:1fr 1fr;margin:12px 0}
        section,th,td{border:1px solid #b8cce9}
        section+section{border-left:0}
        h2,th{background:#e8f0fc;color:#183763;font-weight:700;font-size:14px;padding:8px;margin:0;text-align:left}
        p{padding:8px;margin:0}
        small{display:block;font-size:14px;color:#42546a;margin-top:3px}
        table{width:100%;border-collapse:collapse;table-layout:fixed}
        td{padding:11px 7px;vertical-align:top}
        td:nth-child(2),th:nth-child(2){width:16%;text-align:center}
        td:last-child,th:last-child{width:35%;text-align:right}
        .totals{border:1px solid #b8cce9;margin-top:12px;padding:5px 0}
        .sum{padding:5px 10px}
        .net{font-size:20px;font-weight:700;background:#e8f0fc;color:#124782;padding:10px;margin:4px 0}
        @media(max-width:340px){main{padding:6px}td,th{padding:8px 4px}.brand{font-size:17px}img{width:28px;height:28px}}
      </style></head><body><main>
      <header><div class="brand">${storedata.logoUrl ? `<img src="${esc(storedata.logoUrl)}" alt="">` : ''}<div>${esc(company)}</div></div>
      <div class="stamp"><h1>${title}</h1><span>${esc(status)}</span></div></header>
      <div class="info"><section><h2>INVOICE DETAILS</h2><p><strong>${esc(invoiceNumber)}</strong><small>${format(invoiceDay,'dd MMM yyyy')}</small></p></section>
      <section><h2>${purchase ? 'SUPPLIER' : 'BILL TO'}</h2><p><strong>${esc(partyName || '—')}</strong>${partyPhone !== '-' ? `<small>${esc(partyPhone)}</small>` : ''}${partyGst !== '-' ? `<small>GSTIN ${esc(partyGst)}</small>` : ''}</p></section></div>
      <table><thead><tr><th>Item / Rate</th><th>Qty</th><th>Amount</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="totals">
      ${isGstInvoice ? summary('Taxable amount',totalAmount-taxTotal)+summary('GST',taxTotal) : ''}
      ${discount ? summary('Extra discount',-discount) : ''}
      ${calc.additionalChargesTotal ? summary('Additional charge',calc.additionalChargesTotal) : ''}
      ${roundOff ? summary('Round off',roundOff) : ''}
      ${summary('Net total',netTotal,'net')}
      ${summary('Paid',payment.paid)}${summary('Balance due',payment.due)}
      </div></main></body></html>`;
  }
  const section = (heading, body, cls = '') =>
    `<section class="${cls}"><h3>${heading}</h3><div class="panel-body">${body}</div></section>`;
  const totalsRow = (label, value, bold = false) =>
    `<div class="total-line ${
      bold ? 'bold' : ''
    }"><span>${label}</span><strong>${totalMoney(value)}</strong></div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><script>${invoiceSignatureScript}</script><title>${esc(
    title,
  )} ${esc(invoiceNumber)}</title><style>
    *{box-sizing:border-box}html,body{margin:0;padding:0;font-family:Verdana,Tahoma,Arial,sans-serif;color:#23354e;font-size:7.5pt;background:#eee}
    @page{size: 210mm ${paperHeight}mm;margin:0}
    .page{width:210mm;height:${paperHeight - 1}mm;min-height:${
    paperHeight - 1
  }mm;padding:${
    isA4 ? '8mm 5.2mm 8mm' : '5mm 5.2mm 8mm'
  };background:white;display:flex;flex-direction:column;break-after:page;position:relative}
    .page:last-child{break-after:auto}.heading{position:relative;min-height:18.5mm;display:flex;align-items:center;border-bottom:0.6pt solid #6684aa;margin-bottom:1.5mm;padding-top:0}
    .logo{width:15mm;height:15mm;object-fit:contain;margin-right:2mm}.company{max-width:92mm;padding-top:1mm}.company h1{font-size:14pt;color:#2e5282;margin:0 0 0.4mm;font-weight:800}.company p{margin:0;line-height:1.35;font-size:7.5pt}
    .doc-title{z-index:1;position:absolute;top:-1mm;left:36%;width:42%;text-align:center;color:#2e5282;font-size:${
      purchase ? 10.5 : 13
    }pt;font-weight:800}
    .brand{z-index:1;position:absolute;right:0;top:0.5mm;font-size:6pt;color:#2e5282;font-weight:bold}.status{z-index:1;position:absolute;right:0;top:4mm;background:#399957;color:white;padding:1mm 3.5mm;font-weight:bold;font-size:8pt}.status.UNPAID,.status.CANCELLED{background:#bd4848}.status.PARTIAL{background:#c78b22}
    .info{display:grid;grid-template-columns:28% 27% 16.5% 28.5%;border-top:0.5pt solid #adc3df;border-left:0.5pt solid #adc3df;min-height:28mm;margin-bottom:2mm}
    section{min-width:0;border-right:0.5pt solid #adc3df;border-bottom:0.5pt solid #adc3df}h3{margin:0;background:#e4edf7;color:#2d5384;font-size:7pt;padding:0.7mm 2mm;border-bottom:0.5pt solid #adc3df;font-weight:800}.panel-body{padding:1mm 2mm;line-height:1.3;overflow-wrap:anywhere}.panel-body p{margin:0 0 0.4mm}.qr .panel-body{text-align:center;padding:1mm}.qr img{width:21mm;height:21mm;object-fit:contain;display:block;margin:0 auto}
    .items{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7pt;margin:0}.items th{color:#2d5384;background:#e4edf7;height:5mm;font-size:7pt}.items th,.items td{border-left:0.5pt solid #adc3df;border-right:0.5pt solid #adc3df;text-align:center;padding:0.65mm 1mm;overflow-wrap:anywhere}.items th{border-top:0.5pt solid #adc3df;border-bottom:0.5pt solid #adc3df}.items .description{text-align:left;font-weight:bold}.items tbody td:last-child{font-weight:normal}.items .filler td{padding:0}.items tfoot td{background:#e4edf7;border-top:0.5pt solid #adc3df;border-bottom:0.5pt solid #adc3df;font-weight:bold;height:4.8mm}.items th:nth-child(2){text-align:left}
    .items .total-row td{background:#e4edf7;border-top:0.5pt solid #adc3df;border-bottom:0.5pt solid #adc3df;font-weight:bold;height:4.8mm}
    .items .filler td{border-bottom:none}
    .item-area{position:relative}
    .bill-watermark{position:absolute;inset:5mm;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:2;overflow:hidden;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .bill-watermark img{display:block;width:100mm;height:100mm;object-fit:contain;opacity:0.1;transform:rotate(${watermarkAngle}deg)}
    .bill-watermark span{display:block;flex-shrink:0;width:${watermarkWidth}mm;text-align:center;white-space:nowrap;font-size:${watermarkFontSize.toFixed(2)}pt;line-height:1;font-weight:700;color:rgba(60,65,75,0.09);transform:rotate(${watermarkAngle}deg)}
    .item-area .items{position:relative;z-index:1}
    .summary{display:grid;grid-template-columns:31% 42% 27%;margin-top:0;border-top:0.5pt solid #adc3df;border-left:0.5pt solid #adc3df;min-height:18mm}.summary h3{font-size:7pt}.summary .panel-body{line-height:1.25;font-size:7pt;padding:1mm 1.5mm}.payment-table,.tax-table{width:100%;border-collapse:collapse;font-size:7pt}.payment-table th{text-align:left;background:#e4edf7;color:#2d5384}.payment-table td,.payment-table th{padding:1mm 1.5mm;border-right:0.5pt solid #adc3df}.payment-table th{border-bottom:0.5pt solid #adc3df}.payment-panel .panel-body{padding:0}.summary .tax-summary-heading{font-size:8pt;font-weight:800;line-height:1.3;color:#000;background:#e4edf7;border-top:0.5pt solid #adc3df;border-bottom:0.5pt solid #adc3df;margin:0.5mm -1.5mm 0.7mm;padding:0.7mm 1.5mm}.words{font-weight:bold;margin-bottom:1mm}.tax-table th{text-align:left;color:#2d5384;font-size:6pt}.tax-table td{padding-top:0.8mm}.total-line{display:flex;justify-content:space-between;gap:2mm;margin-bottom:1mm}.bold{font-weight:bold}
    .bottom{margin-top:auto;padding-top:1.5mm}.footer{border-top:0.6pt solid #6684aa;display:flex;min-height:17mm;padding-top:1.5mm}.terms{flex:1;padding-right:3mm}.terms h4{margin:0 0 2mm;font-size:7pt;color:#2d5384}.terms-text{font-size:7pt;line-height:1.5;white-space:pre-wrap}.signature{width:55mm;text-align:center;display:flex;flex-direction:column;color:#2e5282;font-weight:bold}.signature-title{font-size:10pt}.signature img{height:${isA4 ? 8 : 10}mm;max-width:50mm;filter:grayscale(1) contrast(1.3);background:white;;object-fit:contain;margin:auto}.signature-ink{height:${isA4 ? 8 : 10}mm;width:50mm;max-width:100%;margin:auto;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-shrink:0}.signature-ink img{margin:0;transform:scale(2);transform-origin:center}.signature-ink img[data-cropped="true"]{transform:none}.signature-line{border-top:0.6pt solid #6684aa;padding-top:1mm;margin-top:auto;font-size:8.5pt}.remarks{font-size:7pt;margin-top:2mm;overflow-wrap:anywhere}.generated{position:absolute;bottom:${isA4 ? '4' : '9'}mm;left:5.2mm;right:5.2mm;display:flex;align-items:center;justify-content:center;gap:1.5mm;font-size:6pt;color:#000;min-height:2mm;white-space:nowrap}.generated svg{width:2mm;height:2mm;flex-shrink:0}.page-number{font-size:6pt;text-align:right}.cancelled{position:absolute;top:45%;left:20%;font-size:42pt;color:rgba(180,0,0,.16);transform:rotate(-25deg);pointer-events:none}
    .heading{display:grid;grid-template-columns:17mm 70mm 70mm 1fr;grid-template-rows:auto auto;align-items:center}
    .logo{grid-column:1;grid-row:1 / 3}.company{grid-column:2;grid-row:1 / 3;max-width:none}.doc-title{position:static;grid-column:1 / -1;grid-row:1;justify-self:center;align-self:start;width:auto;white-space:nowrap;transform:translateY(${
      0
    }mm)}.brand{position:static;grid-column:4;grid-row:1;text-align:right;align-self:start}.status{position:static;grid-column:4;grid-row:1;justify-self:end;align-self:start;margin-top:4mm}.heading:not(:has(.logo)) .company{grid-column:1 / 3}
    .item-area{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}.item-area .items{flex:1 1 auto;height:100%}.items tr{height:4.2mm}.items .filler{height:auto}.items .filler td{height:auto}.heading,.info,.summary{flex-shrink:0}.summary.summary-only{flex:1 0 auto}
    .bottom,.footer,.signature{break-inside:avoid;page-break-inside:avoid;flex-shrink:0}.signature img{flex-shrink:0}
    @media screen{.page{margin-bottom:12px}}@media print{html,body{background:white}.page{margin:0;min-height:${
      paperHeight - 1
    }mm}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
  ${isA4 ? '* { font-weight: 400 !important; }' : 'body { font-weight:400; }'}
    .page { color:#000; font-variant-numeric:tabular-nums lining-nums; }
    .page h1,.page h3,.page h4,.doc-title,.brand,.signature,.generated,.items th,.payment-table th,.tax-table th { color:#000; }
    .items td,.tax-table td,.payment-table td { line-height:1.35; }
    .tax-table th { font-size:7pt; }
    .status { color:#000; background:#fff !important; border:0.6pt solid #000; }
    .summary .panel-body { line-height:1.35; }
    /* Keep the A5 title in its own row inside the printable content. */
    body[data-paper="a5"] .heading { grid-template-rows:6mm auto; }
    body[data-paper="a5"] .doc-title { grid-row:1; position:static; transform:none; margin:0; line-height:1.3; align-self:center; }
    body[data-paper="a5"] .company, body[data-paper="a5"] .logo { grid-row:2; }
    body[data-paper="a5"] .summary { grid-template-columns:minmax(0,31fr) minmax(0,42fr) minmax(0,27fr); width:100%; }
    body[data-paper="a5"] .summary section { min-width:0; }
    .summary h3 { height:auto; white-space:normal; overflow:visible; overflow-wrap:anywhere; line-height:1.4; }
    body[data-paper="a5"] .item-area{flex:0 0 auto}
    body[data-paper="a5"] .item-area .items{height:auto;flex:none}
    body[data-paper="a5"] .items .filler{display:none}
    .a5-summary{width:100%;border-collapse:collapse;table-layout:fixed;font-size:7pt;flex-shrink:0;margin-top:0}
    .a5-summary th,.a5-summary td{border:0.5pt solid #adc3df;padding:0.5mm 1mm;vertical-align:top;text-align:left;overflow-wrap:anywhere}
    .a5-summary th{width:23%;background:#e4edf7;color:#2d5384}
    .a5-summary td span{display:inline-block;margin-right:3mm;line-height:1.4}
    .a5-summary tr{page-break-inside:avoid}
    ${!isA4 ? `    .page{break-inside:avoid;page-break-inside:avoid}.document-bar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;min-height:5mm;margin-bottom:0.5mm;flex-shrink:0}
    .document-bar .doc-title,.document-bar .status{position:static;transform:none;margin:0;width:auto}.document-bar .doc-title{grid-column:2;grid-row:1;text-align:center}.document-bar .status{grid-column:3;grid-row:1;justify-self:end}
    .info{grid-template-columns:34% 28% 25% 13%;margin-bottom:0;min-height:0}
    .info .qr{grid-column:4;grid-row:1}.info section:last-child{grid-column:3;grid-row:1}
    .company-identity{display:flex;align-items:center;gap:1mm;margin-bottom:0.3mm}
    .company-identity .logo{width:8mm;height:8mm;flex-shrink:0;margin:0}
    .company{min-width:0;padding:0}.company h1{font-size:12pt;overflow-wrap:anywhere;font-weight:800}
    .invoice-details{font-weight:700;display:flex;flex-wrap:wrap;gap:2mm 6mm;border:0.5pt solid #adc3df;border-top:0;padding:0.6mm 2mm;margin-bottom:1mm;flex-shrink:0}
    .signature-title,.signature-line{color:#000;font-weight:700}.footer{min-height:18mm}.signature-ink{margin:0.5mm auto}.signature-ink img{margin:0}.signature-line{margin-top:0.5mm}
    .info h3{padding:0.4mm 1mm}.info .panel-body{padding:0.5mm 1mm;line-height:1.15}
    .info .panel-body p{margin-bottom:0.2mm}.company p{font-size:7pt;line-height:1.15}
    .info .qr{display:flex;flex-direction:column}.info .qr .panel-body{position:relative;flex:1;min-height:0;padding:0}.qr img{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:20mm;height:20mm;max-width:calc(100% - 2mm);max-height:calc(100% - 1mm);margin:0;object-fit:contain}.items tr{height:3.5mm}.items th,.items td{padding-top:0.05mm;padding-bottom:0.05mm}
    .bottom{padding-top:0.7mm}.footer{padding-top:0.7mm}.terms h4{margin-bottom:0.8mm}.remarks{margin-top:0.8mm}
    .a5-summary{display:block;margin:0;font-size:7pt}
    .a5-summary-panels{display:grid;grid-template-columns:73% 27%;align-items:start}
    .a5-payments,.a5-totals{width:100%;table-layout:fixed;border-collapse:collapse;font-size:7pt}
    .a5-summary th,.a5-summary td{width:auto;padding:0.1mm 0.8mm;line-height:1;font-size:7pt}
    .a5-payment-panel{min-width:0}.a5-totals th{width:55%}.a5-totals td{width:45%}
    .a5-summary thead th{background:#e4edf7;font-weight:bold}
    .a5-payments td:last-child,.a5-totals td{text-align:right;white-space:nowrap}
    .a5-words{border:0.5pt solid #adc3df;border-top:0;padding:0.2mm 1mm;font-size:7pt;line-height:1}
    .a5-words b{margin-right:2mm}.payment-follow{font-size:6pt;padding:0.2mm 1mm}
    .payment-continuation .a5-payments{width:65%}
    .a5-pay-row{display:flex;align-items:stretch}
    .a5-pay-row .a5-payments{flex:1 1 0;min-width:0;width:auto}
    .a5-tax-box{flex:0 0 26mm;width:26mm;table-layout:auto;border-collapse:collapse;border-left:0.5pt solid #adc3df}
    .a5-tax-box th{text-align:center}
    .a5-tax-box td{text-align:center;font-weight:700;vertical-align:middle;white-space:nowrap}
    .a5-totals .prominent-total td{font-size:8pt;font-weight:700}.generated svg{width:3mm;height:3mm}
    .generated{font-size:7pt}.items .total-row td{font-weight:700 !important;font-size:6pt}.items .total-row td:last-child{font-size:7.5pt;font-weight:700 !important;white-space:nowrap}.items th{overflow-wrap:normal}.items td:not(.description){padding-left:0.4mm;padding-right:0.4mm}
` : ''}
    /* Modest breathing room without changing columns, type sizes or layout. */
    body[data-paper="a4"] .items tr{height:4.7mm}
    body[data-paper="a4"] .items th,body[data-paper="a4"] .items td{padding-top:0.9mm;padding-bottom:0.9mm}
    body[data-paper="a4"] .items .filler{height:auto}
    body[data-paper="a4"] .items .filler td{padding:0}
    body[data-paper="a4"] .panel-body{padding-top:1.3mm;padding-bottom:1.3mm;line-height:1.4}
    body[data-paper="a4"] .payment-panel .panel-body{padding:0}
    body[data-paper="a4"] h3{padding-top:0.9mm;padding-bottom:0.9mm}
    body[data-paper="a5"] .info h3{padding-top:0.6mm;padding-bottom:0.6mm}
    body[data-paper="a5"] .info .panel-body{padding-top:0.75mm;padding-bottom:0.75mm;line-height:1.25}
    body[data-paper="a5"] .info .qr .panel-body{padding:0}
    body[data-paper="a5"] .info .panel-body p{margin-bottom:0.35mm}
    body[data-paper="a5"] .company p{line-height:1.25}
    body[data-paper="a5"] .items tr{height:3.9mm}
    body[data-paper="a5"] .items th,body[data-paper="a5"] .items td{padding-top:0.35mm;padding-bottom:0.35mm}
    body[data-paper="a5"] .a5-summary th,body[data-paper="a5"] .a5-summary td{padding-top:0.35mm;padding-bottom:0.35mm;line-height:1.15}
    body[data-paper="a5"] .a5-words{padding-top:0.45mm;padding-bottom:0.45mm;line-height:1.15}
  </style></head><body data-paper="${isA4 ? 'a4' : 'a5'}">${pages
    .map((pageItems, pageIndex) => {
      const last = pageIndex === (isA4 ? pages.length - 1 : summaryPageIndex);
      const paymentContinuation = !isA4 && pageIndex > summaryPageIndex;
      const isItemsEnd = pageIndex === itemsEndIndex;
      const summaryOnly = paymentContinuation || (last && !pageItems.length && pages.length > 1);
      const itemRows = pageItems.map(row).join('');
      return `<article class="page">${watermark}${
        status === 'CANCELLED' ? '<div class="cancelled">CANCELLED</div>' : ''
      }
${isA4 ? `      <header class="heading">${storedata.logoUrl ? `<img class="logo" src="${esc(storedata.logoUrl)}" onerror="this.style.visibility='hidden'">` : ''}<div class="company"><h1>${esc(company.toUpperCase())}</h1><p>${esc(storedata.tagline || '')}</p><p>${esc(address)}</p><p>Contact: ${esc(storedata.contactNo || storedata.phone || '-')} &nbsp;|&nbsp; GSTIN: ${esc(storedata.gstNumber || '-')}</p></div><div class="doc-title">${title}</div>${isFreePlan ? `<div class="brand">Powered by ${esc(appBrand.name || 'AMDAANI')}</div>` : ''}<div class="status ${esc(status)}">${esc(status)}</div></header>
      <div class="info">
      ${section('INVOICE DETAILS', `<p><b>Invoice No:<br>${esc(invoiceNumber)}</b></p><p>Invoice Date: ${format(invoiceDay, 'dd-MMM-yyyy')}</p><p>Invoice Time: ${format(invoiceDay, 'hh:mm a')}</p>`)}
` : `      <div class="document-bar"><div class="doc-title">${title}</div><div class="status ${esc(status)}">${esc(status)}</div></div>
      <div class="info">
      ${section('COMPANY DETAILS', `<div class="company-identity">${storedata.logoUrl ? `<img class="logo" src="${esc(storedata.logoUrl)}" alt="Company logo">` : ''}<div class="company"><h1>${esc(company.toUpperCase())}</h1><p>${esc(storedata.tagline || '')}</p></div></div><p>${splitAddress(address)}</p><p>Contact: ${esc(storedata.contactNo || storedata.phone || '-')}</p><p>GSTIN: ${esc(storedata.gstNumber || '-')}</p>`, 'company-panel')}
`}
      ${section(
        purchase ? 'SUPPLIER' : isA4 ? 'BILL TO' : 'BILL TO (Party)',
        `<p><b>Name: ${esc(partyName)}</b></p><p>Address: ${esc(
          partyAddress,
        )}</p>${deliveryAddress ? `<p>Delivery Address: ${esc(deliveryAddress)}</p>` : ''}<p>Contact: ${esc(partyPhone)}</p><p>GSTIN: ${esc(partyGst)}</p>`,
      )}
      ${section(
        'SCAN &amp; PAY',
        qr
          ? `<img src="${esc(
              qr,
            )}" alt="UPI QR" onerror="this.style.visibility='hidden'">`
          : '<span>-</span>',
        'qr',
      )}
      ${section(
        'BANK DETAILS',
        `<p>Bank: ${esc(bank.bankName || '-')}</p><p>A/C No: ${esc(
          bank.accountNo || '-',
        )}</p><p>IFSC: ${esc(bank.ifsc || '-')}</p><p>UPI ID: ${esc(
          bank.upiId || '-',
        )}</p><p><b>Payment Method: ${esc(
          String(method || '-').toUpperCase(),
        )}</b></p>`,
      )}
      </div>
      ${!isA4 ? `<div class="invoice-details"><span>Invoice No: ${esc(invoiceNumber)}</span><span>Invoice Date: ${format(invoiceDay, 'dd-MMM-yyyy')} &nbsp; ${format(invoiceDay, 'hh:mm a')}</span></div>` : ''}
      ${
        summaryOnly
          ? ''
          : `<div class="item-area"><table class="items"><colgroup>${columns
              .map(col => `<col style="width:${(col[1] / weight) * 100}%">`)
              .join('')}</colgroup><thead><tr>${columns
              .map(col => `<th>${col[0]}</th>`)
              .join('')}</tr></thead><tbody>${itemRows}${!isA4 && isItemsEnd ? itemTotalsRow : ''}<tr class="filler">${columns
              .map(() => '<td></td>')
              .join('')}</tr></tbody>${
              isItemsEnd
                ? ''
                : `<tfoot><tr><td></td><td colspan="${columns.length - 1}" style="text-align:left">continued in the next page...</td></tr></tfoot>`
            }</table></div>`
      }
      ${
        last
          ? !isA4 ? compactSummary() : `<div class="summary ${summaryOnly ? 'summary-only' : ''}">${section(
              'PAYMENT SUMMARY',
              `<table class="payment-table"><thead><tr><th>Date</th><th>Amount</th><th>Payment</th></tr></thead><tbody>${payments
                .map(
                  t =>
                    `<tr><td>${format(
                      date(t.createdAt || t.date),
                      'dd-MMM-yyyy',
                    )}</td><td>${money(t.amount)}</td><td>${esc(
                      String(t.paymentMethod || t.method || '-').toUpperCase(),
                    )}</td></tr>`,
                )
                .join('')}</tbody></table>${
                invoiceData.paymentNote
                  ? `<p>${esc(invoiceData.paymentNote)}</p>`
                  : ''
              }`,
              'payment-panel',
            )}
      ${section(
        'AMOUNT IN WORDS',
        `<div class="words">${words}</div>${
          taxKinds.length > 0
            ? `<h3 class="tax-summary-heading">TAX SUMMARY</h3><table class="tax-table"><thead><tr><th>GST Rate</th><th>Taxable Value</th>${taxKinds.map(label => `<th>${label}</th>`).join('')}</tr></thead><tbody>${taxes
                .map(
                  ([rate, tax]) =>
                    `<tr><td>${isA4 ? esc(rate) : n(rate).toFixed(2)}%</td><td>${money(
                      tax.taxableAmount ?? tax.taxableValue,
                    )}</td>${taxKinds.map(label => `<td>${money(tax[label.toLowerCase() + 'Amount'])}</td>`).join('')}</tr>`,
                )
                .join('')}</tbody></table>`
            : ''
        }`,
      )}
      ${section(
        'TOTALS',
        (discount ? totalsRow(discountLabel, -discount) : '') +
          (n(invoiceData.additionalChargesTotal ?? calc.additionalChargesTotal) ? totalsRow('Additional charge', n(invoiceData.additionalChargesTotal ?? calc.additionalChargesTotal)) : '') +
          (roundOff ? totalsRow('Round Off', roundOff) : '') +
          totalsRow('NET TOTAL', netTotal, true) +
          (payment.status !== 'paid' || n(payment.due) > 0
            ? totalsRow('Paid', payment.paid) + totalsRow('Due', payment.due)
            : ''),
      )}</div>`
          : paymentContinuation ? compactSummary(paymentBatches[pageIndex - summaryPageIndex], true) : ''
      }
      <div class="bottom"><div class="footer"><div class="terms"><h4>TERMS &amp; CONDITIONS</h4><div class="terms-text">${esc(
        terms,
      ).replace(/\n+/g, ' &nbsp; ')}</div>${
        remarks ? `<div class="remarks">Remarks: ${esc(remarks)}</div>` : ''
      }</div><div class="signature"><div class="signature-title">For ${esc(
        company,
      )}</div>${
        storedata.signatureUrl
          ? `<div class="signature-ink"><img crossorigin="anonymous" data-original="${esc(storedata.signatureUrl)}" src="${esc(storedata.signatureUrl)}" alt="Signature" onload="prepareInvoiceSignature(this)" onerror="retryInvoiceSignature(this)"></div>`
          : ''
      }<div class="signature-line">Authorized Signatory</div></div></div><div class="generated"><span>Amdaani Billing App | amdaani.com |</span><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 26" role="img" aria-label="Google Play Store"><path d="M2 1L14 13L2 25Z" fill="#4285F4"/><path d="M2 1L18 10L14 13Z" fill="#34A853"/><path d="M14 13L18 16L2 25Z" fill="#EA4335"/><path d="M18 10L23 13L18 16L14 13Z" fill="#FBBC04"/></svg></div>${
        pages.length > 1
          ? `<div class="page-number">Page ${pageIndex + 1} of ${
              pages.length
            }</div>`
          : ''
      }</div></article>`;
    })
    .join('')}</body></html>`;
};
