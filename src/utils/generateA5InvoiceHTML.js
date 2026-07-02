import { format } from 'date-fns';
import numberToWords from 'number-to-words';

const CONTENT_W_MM = 210;
const CONTENT_H_MM = 148;
const PRINT_SAFE_MARGIN_MM = 3; // keeps content off the physical edge so nothing gets cropped by printer hardware margins or by sharing/export as image/PDF

const ITEMS_PER_CONT_PAGE = 20; // any page that is NOT the last page
const ITEMS_LAST_PAGE_BASE = 16; // last page always reserves room for the totals block (4-row reserve, same as before)
const LAST_PAGE_MAX_CAPACITY = 20; // can reach full 20 if all optional blocks are absent

// ── Figures out how many item rows fit on the LAST page by checking which
//    optional bottom sections (bank strip / remarks / terms / payment note)
//    will actually render. Fewer optional blocks → more leftover space →
//    more items fit before needing another page. Only the last page needs
//    this reduction — earlier pages never render a footer. ─────────────────
function getLastPageCapacity({
  hasBank,
  hasRemarks,
  hasTerms,
  hasPaymentNote,
}) {
  let capacity = ITEMS_LAST_PAGE_BASE;
  if (!hasBank) capacity += 1;
  if (!hasRemarks) capacity += 1;
  if (!hasTerms) capacity += 1;
  if (!hasPaymentNote) capacity += 1;
  return Math.min(capacity, LAST_PAGE_MAX_CAPACITY);
}

// ── Paginates so every page except the last is filled to the full
//    continuation capacity (20). The last page is sized down to
//    `lastPageCapacity` so the footer always has room. If filling front
//    pages fully would leave the last page empty (total is an exact
//    multiple), items are borrowed back from the previous page so the
//    last page always has content alongside the footer. ───────────────────
function paginateItems(items, lastPageCapacity) {
  const total = items.length;
  if (total === 0) return [[]];

  // Everything fits on a single page (which is also the last page).
  if (total <= lastPageCapacity) return [items.slice()];

  const copy = [...items];
  const pages = [];
  let remaining = total;

  while (remaining > lastPageCapacity) {
    pages.push(copy.splice(0, ITEMS_PER_CONT_PAGE));
    remaining -= ITEMS_PER_CONT_PAGE;
  }
  pages.push(copy); // may be empty if total was an exact multiple of ITEMS_PER_CONT_PAGE

  // Avoid a trailing empty last page (footer with nothing above it) by
  // borrowing items back from the previous full page.
  if (pages.length >= 2 && pages[pages.length - 1].length === 0) {
    const prevPage = pages[pages.length - 2];
    const lastPage = pages[pages.length - 1];
    const borrowCount = Math.min(lastPageCapacity, prevPage.length);
    lastPage.push(
      ...prevPage.splice(prevPage.length - borrowCount, borrowCount),
    );
  }

  return pages;
}

// ── Safe date parser (fixes Hermes engine Invalid Date crash) ─────────────────
function parseSafeDate(value) {
  if (!value) return new Date();
  const d = new Date(value);
  return isNaN(d.getTime()) ? new Date() : d;
}

const sharedCSS = (CONTENT_W_MM, CONTENT_H_MM, SAFE_MARGIN_MM) => `
  * { margin: 0; padding: 0; box-sizing: border-box; }

  html, body {
    margin: 0; padding: 0; background: #eee;
  }

  @media screen {
    html, body { width: ${CONTENT_W_MM}mm; height: auto; overflow-x: auto; }
    .page {
      width: ${CONTENT_W_MM}mm;
      min-height: ${CONTENT_H_MM}mm;
      background: #fff;
      margin-bottom: 8mm;
    }
    .wrap {
      width: ${CONTENT_W_MM}mm;
      min-height: ${CONTENT_H_MM}mm;
      background: #fff;
      display: flex;
      flex-direction: column;
      font-family: 'Arial', sans-serif;
      font-size: 8.5px;
      line-height: 1.3;
      color: #1a1a1a;
      border: 1px solid #2c5aa0;
      overflow: hidden;
      padding: ${SAFE_MARGIN_MM}mm;
    }
  }

  @media print {
    html, body {
      margin: 0 !important; padding: 0 !important;
      background: #fff !important;
    }
    @page {
      size: ${CONTENT_W_MM}mm ${CONTENT_H_MM}mm landscape;
      margin: 0;
    }
    .page {
      width: ${CONTENT_W_MM}mm !important;
      height: ${CONTENT_H_MM}mm !important;
      page-break-after: always;
      overflow: hidden !important;
      background: #fff !important;
    }
    .page:last-child { page-break-after: avoid; }
    .wrap {
      width: ${CONTENT_W_MM}mm !important;
      height: ${CONTENT_H_MM}mm !important;
      background: #fff !important;
      display: flex !important;
      flex-direction: column !important;
      font-family: 'Arial', sans-serif !important;
      font-size: 8.5px !important;
      line-height: 1.3 !important;
      color: #1a1a1a !important;
      border: none !important;
      overflow: hidden !important;
      padding: ${SAFE_MARGIN_MM}mm !important;
      box-sizing: border-box !important;
    }
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  }

  .brand-strip {
    display: flex; align-items: center; gap: 5px;
    padding: 1.5px 8px; border-bottom: 1px solid #ccc;
    background: #f9fafc; font-size: 7px; color: #666; flex-shrink: 0; line-height: 1.2;
  }
  .brand-strip img { height: 9px; width: auto; }

  /* ─────────────────────────────────────────────────────────────────────────
     HEADER — logo only (top-left), "TAX INVOICE" centered on top, payment
     status badge (top-right). Repeats identically on every page.
     ───────────────────────────────────────────────────────────────────────── */
  .hdr-title-row {
    display: flex; align-items: center; justify-content: space-between;
    padding: 5px 10px; border-bottom: 2px solid #2c5aa0; flex-shrink: 0; gap: 6px;
    background: linear-gradient(180deg, #ffffff 0%, #f0f4ff 100%);
  }
  .hdr-logo-block { display: flex; align-items: center; flex: 1; min-width: 0; }
  .hdr-logo-block .logo { height: 32px; width: auto; max-width: 70px; object-fit: contain; }
  .hdr-logo-placeholder { height: 32px; }

  .hdr-title-center { flex: 1.6; text-align: center; flex-shrink: 0; }
  .hdr-title-center .main-title {
    font-size: 15px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase;
    color: #2c5aa0;
  }
  .hdr-title-center .invoice-rule {
    width: 70px; height: 2px; background: #2c5aa0; margin: 2px auto 0;
  }

  .hdr-status-block {
    flex: 1; display: flex; justify-content: flex-end; align-items: center;
  }
  .hdr-status-block .ps-inline {
    padding: 2px 10px; border-radius: 10px; font-size: 7.5px;
    font-weight: 700; color: #fff; text-transform: uppercase; letter-spacing: 0.4px;
  }
  .hdr-status-block .ps-inline.paid    { background: #43a047; }
  .hdr-status-block .ps-inline.partial { background: #fb8c00; }
  .hdr-status-block .ps-inline.unpaid  { background: #e53935; }

  .hdr-parties-row { display: flex; border-bottom: 1px solid #2c5aa0; font-size: 8px; flex-shrink: 0; }
  .hdr-party { flex: 1; padding: 3px 10px; min-width: 0; }
  .hdr-party + .hdr-party { border-left: 1px solid #d8dee6; }
  .hdr-party .ttl { font-weight: 700; margin-bottom: 1px; color: #2c5aa0; text-transform: uppercase; font-size: 7.5px; letter-spacing: 0.3px; }
  .hdr-party .p-row { line-height: 1.3; }
  .hdr-party .p-lbl { font-weight: 600; }

  .hdr-meta-row {
    display: flex; justify-content: space-between; align-items: center;
    padding: 2.5px 10px; border-bottom: 1.5px solid #2c5aa0; font-size: 8px;
    font-weight: 700; flex-shrink: 0; gap: 8px; background: #f0f4ff; color: #2c5aa0;
  }
  .hdr-meta-row span { white-space: nowrap; }

  .tbl-wrap { position: relative; flex: 1; overflow: hidden; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 8.5px; }
  .tbl th {
    background: #2c5aa0; color: #fff; padding: 2.5px 3px;
    border: 1px solid #2c5aa0; font-size: 7.5px; text-align: center;
    text-transform: uppercase; letter-spacing: 0.2px; font-weight: 700;
  }
  .tbl td { padding: 2px 3px; border: 1px solid #c9d2dc; vertical-align: middle; }
  .tbl .c { text-align: center; }
  .tbl .r { text-align: right; }
  .tbl .l { text-align: left; }
  .tbl .bold { font-weight: 700; }
  .iname { font-weight: 600; }
  .isub { font-size: 7.5px; color: #555; }
  .sum-row td { font-weight: 700; background: #f0f4ff; border-top: 1.5px solid #2c5aa0; }

  .totals-wrap { display: flex; border-top: 2px solid #2c5aa0; flex-shrink: 0; }
  .words-col { flex: 1; padding: 4px 10px; border-right: 1px solid #2c5aa0; font-size: 8px; }
  .words-lbl { font-weight: 700; color: #2c5aa0; margin-bottom: 2px; text-transform: uppercase; font-size: 7.5px; letter-spacing: 0.3px; }
  .words-val { font-size: 9px; font-weight: 600; font-style: italic; }
  .amt-col { width: 160px; flex-shrink: 0; }
  .amt-tbl { width: 100%; border-collapse: collapse; font-size: 8.5px; }
  .amt-tbl td { padding: 3px 6px; border: 1px solid #c9d2dc; }
  .amt-tbl .lbl { font-weight: 600; background: #f8f8f8; }
  .amt-tbl .val { text-align: right; font-weight: 600; }
  .grand .lbl, .grand .val { background: #2c5aa0; color: #fff; font-weight: 700; }
  .pay-red { color: #e53935; }
  .pay-grn { color: #43a047; }

  /* ── Footer block: bank details + UPI QR side by side, formal card look ── */
  .footer-block { border-top: 1.5px solid #2c5aa0; flex-shrink: 0; }

  .bank-qr-strip {
    display: flex; align-items: center; justify-content: space-between;
    padding: 4px 10px; gap: 10px; background: #f0f4ff; border-bottom: 1px solid #d8dee6;
  }
  .qr-info { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; }
  .qr-info img { width: 72px; height: 72px; border: 1px solid #2c5aa0; padding: 2px; background: #fff; }
  .qr-info .qr-cap { font-size: 6.5px; color: #555; text-transform: uppercase; letter-spacing: 0.3px; }
  .bank-info { flex: 1; min-width: 0; font-size: 7.5px; color: #333; }
  .bank-info .ttl { font-weight: 700; color: #2c5aa0; text-transform: uppercase; letter-spacing: 0.3px; margin-bottom: 1px; font-size: 7.5px; }
  .bank-info .b-row { line-height: 1.35; }
  .bank-info .b-row .b-lbl { font-weight: 600; color: #2c5aa0; }

  .ftr { display: flex; justify-content: flex-end; min-height: 40px; flex-shrink: 0; }
  .sig-col { width: 140px; padding: 5px 10px; text-align: center; font-size: 8px; }
  .sig-line {
    border-top: 1px solid #2c5aa0; margin-top: 16px; padding-top: 2px;
    font-weight: 700; font-size: 7.5px; color: #2c5aa0;
  }
  .sig-img { max-height: 26px; max-width: 100%; object-fit: contain; }
  .remarks { font-size: 7.5px; color: #555; padding: 3px 10px; flex-shrink: 0; }

  .continued-note {
    text-align: center; font-size: 7.5px; color: #888;
    font-style: italic; padding: 4px 8px; border-top: 1px solid #eee; flex-shrink: 0;
  }

  .tbl-wrap.cancelled::after {
    content: "CANCELLED";
    position: absolute; inset: 0;
    display: flex; align-items: center; justify-content: center;
    font-size: clamp(28px, 6vw, 60px); font-weight: 900;
    letter-spacing: 0.4em; color: rgba(0,0,0,0.07);
    transform: rotate(-28deg); pointer-events: none; z-index: 2; white-space: nowrap;
  }
`;

function buildItemsHTML(pageItems, startIndex, isGstInvoice) {
  return pageItems
    .map((item, i) => {
      const index = startIndex + i;
      const qty = item.qty || item.quantity || 0;
      const unit = item.unit || 'PCS';
      const hsn = item.hsn || '—';
      const baseRate = item.baseRate || 0;
      const taxableValue = item.taxableValue || 0;
      const gstRate = item.gstRate || 0;
      const gstAmount = item.gstAmount || 0;
      const cgstAmount = gstAmount / 2;
      const sgstAmount = gstAmount / 2;
      const itemTotal = item.total || 0;
      const isTaxInclusive = item.isTaxInclusive || false;

      let perItemDiscount = Number(item.discount || 0);
      if (isTaxInclusive && gstRate > 0)
        perItemDiscount = perItemDiscount / (1 + gstRate / 100);
      const totalDiscountAmt = perItemDiscount * qty;
      const discountPercent =
        baseRate > 0 && perItemDiscount > 0
          ? ((perItemDiscount / baseRate) * 100).toFixed(1)
          : null;

      return `
        <tr>
          <td class="c">${index + 1}</td>
          <td class="l">
            <div class="iname">${item.name}</div>
          </td>
          <td class="c">${hsn}</td>
          <td class="c">${qty}</td>
          <td class="c">${unit}</td>
          <td class="r">₹${baseRate.toFixed(2)}</td>
          <td class="r">${
            totalDiscountAmt > 0
              ? `₹${totalDiscountAmt.toFixed(2)}${
                  discountPercent ? ` (${discountPercent}%)` : ''
                }`
              : '—'
          }</td>
          ${
            isGstInvoice
              ? `<td class="r">₹${taxableValue.toFixed(2)}</td>
               <td class="c">${gstRate}%</td>
               <td class="r">₹${cgstAmount.toFixed(2)}</td>
               <td class="r">₹${sgstAmount.toFixed(2)}</td>`
              : ''
          }
          <td class="r bold">₹${itemTotal.toFixed(2)}</td>
        </tr>`;
    })
    .join('');
}

function tableHeader(isGstInvoice) {
  return `<thead>
    <tr>
      <th style="width:18px">#</th>
      <th style="text-align:left">Item</th>
      <th>HSN</th>
      <th>Qty</th>
      <th>Unit</th>
      <th>Rate(₹)</th>
      <th>Discount</th>
      ${
        isGstInvoice
          ? '<th>Taxable(₹)</th><th>GST%</th><th>CGST(₹)</th><th>SGST(₹)</th>'
          : ''
      }
      <th>Amt(₹)</th>
    </tr>
  </thead>`;
}

export const generateA5InvoiceHTML = ({
  preview,
  createdInvoice,
  invoiceData,
  formValues,
  cartItems,
  invoiceCalculations,
  invoiceNumber,
  storedata,
  invoiceDate,
  isGstInvoice,
  isFreePlan = true,
  appBrand = { name: 'AMDAANI', logoUrl: '' },
  payment = { paid: 0, due: 0, status: 'unpaid' },
}) => {
  // ── FIX: Safe date parse — prevents Hermes engine crash on ISO strings ───────
  const safeDate = parseSafeDate(invoiceDate);

  // ── Aggregate totals ─────────────────────────────────────────────────────────
  let totalQty = 0;
  let totalDiscount = 0;
  let totalTaxable = 0;
  let totalGST = 0;
  let totalAmount = 0;

  cartItems.forEach(item => {
    const qty = item.qty || item.quantity || 0;
    const gstRate = item.gstRate || 0;
    const isTaxInclusive = item.isTaxInclusive || false;
    let discount = (item.discount || 0) * qty;
    if (isTaxInclusive && gstRate > 0)
      discount = discount / (1 + gstRate / 100);

    totalQty += qty;
    totalDiscount += discount;
    totalTaxable += item.taxableValue || 0;
    totalGST += item.gstAmount || 0;
    totalAmount += item.total || 0;
  });

  // ── Grand total / words ──────────────────────────────────────────────────────
  const roundedGrandTotal = Math.round(
    invoiceCalculations.grandTotal - (invoiceCalculations?.discountTotal || 0),
  );
  const rawGrandTotal =
    invoiceCalculations.grandTotal - (invoiceCalculations?.discountTotal || 0);
  const roundOffValue = (roundedGrandTotal - rawGrandTotal).toFixed(2);

  const amountInWords =
    numberToWords
      .toWords(roundedGrandTotal)
      .replace(/\b\w/g, c => c.toUpperCase()) + ' Rupees Only';

  // ── Derived flags ────────────────────────────────────────────────────────────
  const hasCustomerDetails =
    formValues.contactNumber ||
    formValues.customerName ||
    formValues.customerAddress ||
    formValues.customerGstNumber;

  const hasBankDetails =
    storedata?.bankDetails &&
    (storedata.bankDetails.bankName ||
      storedata.bankDetails.accountNo ||
      storedata.bankDetails.ifsc ||
      storedata.bankDetails.upiId);

  const storeAddressLine = [
    storedata?.address?.street,
    storedata?.address?.city,
    storedata?.contactNo,
    storedata?.address?.postalCode ? `– ${storedata.address.postalCode}` : '',
  ]
    .filter(Boolean)
    .join(', ')
    .replace(/,\s*–/, ' –');

  let qrURL = '';
  if (storedata?.bankDetails?.upiId) {
    const upiString = `upi://pay?pa=${
      storedata.bankDetails.upiId
    }&pn=${encodeURIComponent(
      storedata?.name || 'Merchant',
    )}&am=${roundedGrandTotal}&cu=INR`;
    qrURL = `https://quickchart.io/qr?text=${encodeURIComponent(upiString)}`;
  }

  const isCancelled = invoiceData?.status?.toLowerCase() === 'cancelled';

  // ── Paginate items ───────────────────────────────────────────────────────────
  // Compute which optional bottom-of-page blocks will render so we can work
  // out how much spare room is left on the LAST page for item rows.
  // (Earlier pages never render a footer, so they always use full capacity.)
  const willShowRemarks = Boolean(invoiceData?.remarks);
  const willShowTerms = Boolean(!preview && storedata?.settings?.invoiceTerms);
  const willShowPaymentNote = Boolean(
    invoiceData?.paymentMethod || invoiceData?.paymentNote,
  );
  const lastPageCapacity = getLastPageCapacity({
    hasBank: !preview && hasBankDetails,
    hasRemarks: willShowRemarks,
    hasTerms: willShowTerms,
    hasPaymentNote: willShowPaymentNote,
  });
  const pages = paginateItems(cartItems, lastPageCapacity);
  const totalPages = pages.length;

  // ── Reusable partials ────────────────────────────────────────────────────────
  const brandStrip = isFreePlan
    ? `<div class="brand-strip">
        ${
          appBrand?.logoUrl
            ? `<img src="${appBrand.logoUrl}" alt="${
                appBrand?.name || ''
              }" onerror="this.style.display='none'">`
            : ''
        }
        <span>Powered by ${appBrand?.name || 'AMDAANI'}</span>
      </div>`
    : '';

  /* ───────────────────────────────────────────────────────────────────────
     HEADER — repeats identically on every page:
       Row 1 (titleRow): logo only (left) | TAX INVOICE (center) | payment
                          status badge (right)
       Row 2 (partiesRow): "From, <Store>" (left) | "To, <Customer>" (right)
       Row 3 (metaRow): Invoice No | Invoice Date | Page X of Y
     ─────────────────────────────────────────────────────────────────────── */

  const titleRow = `<div class="hdr-title-row">
    <div class="hdr-logo-block">
      ${
        storedata?.logoUrl
          ? `<img class="logo" src="${storedata.logoUrl}" alt="Logo" onerror="this.style.display='none'">`
          : `<div class="hdr-logo-placeholder"></div>`
      }
    </div>
    <div class="hdr-title-center">
      <div class="main-title">${isGstInvoice ? 'Tax Invoice' : 'Invoice'}</div>
      <div class="invoice-rule"></div>
    </div>
    <div class="hdr-status-block">
      <span class="ps-inline ${payment.status?.toLowerCase()}">
        ${
          payment.status === 'paid'
            ? 'Paid'
            : payment.status === 'partial'
            ? 'Partial'
            : 'Unpaid'
        }
      </span>
    </div>
  </div>`;

  const partiesRow = `<div class="hdr-parties-row">
    <div class="hdr-party">
      <div class="ttl">From, ${storedata?.name || 'YOUR COMPANY NAME'}</div>
      ${
        storeAddressLine
          ? `<div class="p-row">Address: ${storeAddressLine}${
              storedata?.address?.state ? `, ${storedata.address.state}` : ''
            }</div>`
          : ''
      }
      ${storedata?.contactNo ? `${storedata.contactNo}<br>` : ''}
      ${
        isGstInvoice && storedata?.gstNumber
          ? `<div class="p-row"><span class="p-lbl">GSTIN No:</span> ${storedata.gstNumber}</div>`
          : ''
      }
      ${
        storedata?.phone || storedata?.phoneNumber
          ? `<div class="p-row"><span class="p-lbl">Phone No:</span> ${
              storedata.phone || storedata.phoneNumber
            }</div>`
          : ''
      }
    </div>
    <div class="hdr-party">
      <div class="ttl">To, ${
        hasCustomerDetails
          ? formValues.customerName || formValues.partyName || 'Customer'
          : 'Walk-in Customer'
      }</div>
      ${
        formValues.customerAddress || formValues.address
          ? `<div class="p-row"><span class="p-lbl">Address:</span> ${
              formValues.customerAddress || formValues.address
            }${
              formValues.customerState || formValues.state
                ? `, ${formValues.customerState || formValues.state}`
                : ''
            }</div>`
          : ''
      }
      <div class="p-row"><span class="p-lbl">GSTIN No:</span> ${
        formValues.customerGstNumber || formValues.gstNumber || 'NA'
      }</div>
      ${
        formValues.contactNumber
          ? `<div class="p-row"><span class="p-lbl">Phone No:</span> ${formValues.contactNumber}</div>`
          : ''
      }
    </div>
  </div>`;

  const metaRow = (pageNum, pageTotal) => `<div class="hdr-meta-row">
    <span>INV_NO : ${invoiceNumber}</span>
    <span>Invoice Date : ${format(
      safeDate,
      'dd/MM/yyyy',
    )} &nbsp;|&nbsp; ${format(safeDate, 'hh:mm a')}</span>
    <span>Page ${pageNum} of ${pageTotal}</span>
  </div>`;

  // Full header block — now rendered on EVERY page (not just page 1).
  const headerBlock = (pageNum, pageTotal) =>
    preview ? '' : `${titleRow}${partiesRow}${metaRow(pageNum, pageTotal)}`;

  // ── Bank details + UPI QR, combined into one formal footer strip.
  //    QR code is shown big on the left, bank details sit to its side. ──────
  const bankQrStrip =
    !preview && (hasBankDetails || qrURL)
      ? `<div class="bank-qr-strip">
          ${
            qrURL
              ? `<div class="qr-info">
                  <img src="${qrURL}" alt="UPI QR">
                  <div class="qr-cap">Scan &amp; Pay</div>
                </div>`
              : ''
          }
          <div class="bank-info">
            <div class="ttl">Bank Details</div>
            ${
              storedata.bankDetails.bankName
                ? `<div class="b-row"><span class="b-lbl">Bank:</span> ${storedata.bankDetails.bankName}</div>`
                : ''
            }
            ${
              storedata.bankDetails.accountNo
                ? `<div class="b-row"><span class="b-lbl">A/C No:</span> ${storedata.bankDetails.accountNo}</div>`
                : ''
            }
            ${
              storedata.bankDetails.ifsc
                ? `<div class="b-row"><span class="b-lbl">IFSC:</span> ${storedata.bankDetails.ifsc}</div>`
                : ''
            }
            ${
              storedata.bankDetails.upiId
                ? `<div class="b-row"><span class="b-lbl">UPI ID:</span> ${storedata.bankDetails.upiId}</div>`
                : ''
            }
          </div>
        </div>`
      : '';

  const totalsBlock = `<div class="totals-wrap">
    <div class="words-col">
      <div class="words-lbl">Amount in Words:</div>
      <div class="words-val">${amountInWords}</div>
    </div>
    <div class="amt-col">
      <table class="amt-tbl">
        <tr>
          <td class="lbl">Subtotal</td>
          <td class="val">₹${
            createdInvoice
              ? invoiceData?.subTotal?.toFixed(2)
              : invoiceCalculations.subtotal.toFixed(2)
          }</td>
        </tr>
        ${
          (invoiceCalculations?.discountTotal ?? 0) > 0
            ? `<tr>
              <td class="lbl">Extra Disc.</td>
              <td class="val pay-red">−₹${
                createdInvoice
                  ? Number(invoiceData?.discountTotal).toFixed(2)
                  : Number(invoiceCalculations.discountTotal).toFixed(2)
              }</td>
            </tr>`
            : ''
        }
        ${
          roundOffValue != 0
            ? `<tr>
              <td class="lbl">Round Off</td>
              <td class="val ${
                Number(roundOffValue) < 0 ? 'pay-red' : 'pay-grn'
              }">${
                createdInvoice
                  ? `${Number(invoiceData?.roundOff) >= 0 ? '+' : ''}${Number(
                      invoiceData?.roundOff,
                    ).toFixed(2)}`
                  : `${Number(roundOffValue) < 0 ? '−' : '+'}₹${Math.abs(
                      Number(roundOffValue),
                    ).toFixed(2)}`
              }</td>
            </tr>`
            : ''
        }
        <tr class="grand">
          <td class="lbl">Net Total</td>
          <td class="val">₹${
            createdInvoice
              ? Math.round(invoiceData?.grandTotal).toFixed(2)
              : Math.round(
                  invoiceCalculations.grandTotal -
                    (invoiceCalculations?.discountTotal || 0),
                ).toFixed(2)
          }</td>
        </tr>
        ${
          payment.status !== 'paid' || payment.due > 0
            ? `<tr>
              <td class="lbl">Paid</td>
              <td class="val">₹${Number(payment.paid || 0).toFixed(2)}</td>
            </tr>
            <tr>
              <td class="lbl">Due</td>
              <td class="val ${payment.due > 0 ? 'pay-red' : ''}">₹${Math.round(
                payment.due,
              ).toFixed(2)}</td>
            </tr>`
            : ''
        }
      </table>
    </div>
  </div>`;

  const paymentMethodRow =
    invoiceData?.paymentMethod || invoiceData?.paymentNote
      ? `<div style="text-align:right; font-size:7.5px; padding: 2px 10px 4px; color:#444;">
          ${
            invoiceData.paymentMethod
              ? `<span style="color:#666;">Method:</span> <strong>${invoiceData.paymentMethod.toUpperCase()}</strong>`
              : ''
          }
          ${
            invoiceData.paymentNote
              ? ` &nbsp;|&nbsp; <span style="color:#666;">Note:</span> ${invoiceData.paymentNote}`
              : ''
          }
        </div>`
      : '';

  const footer = preview
    ? ''
    : `<div class="ftr">
        <div class="sig-col" style="margin-left:auto;">
          <div style="font-size:8px; font-weight:600; color:#2c5aa0;">For ${
            storedata?.name || 'YOUR COMPANY NAME'
          }</div>
          ${
            storedata?.signatureUrl
              ? `<img class="sig-img" src="${storedata.signatureUrl}"><br>`
              : ''
          }
          <div class="sig-line">Authorized Signatory</div>
        </div>
      </div>`;

  const remarksRow = invoiceData?.remarks
    ? `<div class="remarks">Remarks: ${invoiceData.remarks}</div>`
    : '';

  const termsRow =
    !preview && storedata?.settings?.invoiceTerms
      ? `<div class="remarks">${storedata.settings.invoiceTerms}</div>`
      : '';

  // ── Build all page HTML blocks ───────────────────────────────────────────────
  let itemOffset = 0;
  const pageBlocks = pages.map((pageItems, pageIndex) => {
    const isLastPage = pageIndex === totalPages - 1;
    const pageNum = pageIndex + 1;

    const itemsHTML = buildItemsHTML(pageItems, itemOffset, isGstInvoice);
    itemOffset += pageItems.length;

    const pageQty = pageItems.reduce(
      (s, i) => s + (i.qty || i.quantity || 0),
      0,
    );
    const pageDiscount = pageItems.reduce((s, i) => {
      const qty = i.qty || i.quantity || 0;
      const gstRate = i.gstRate || 0;
      const isTI = i.isTaxInclusive || false;
      let d = (i.discount || 0) * qty;
      if (isTI && gstRate > 0) d = d / (1 + gstRate / 100);
      return s + d;
    }, 0);
    const pageTaxable = pageItems.reduce(
      (s, i) => s + (i.taxableValue || 0),
      0,
    );
    const pageGST = pageItems.reduce((s, i) => s + (i.gstAmount || 0), 0);
    const pageAmount = pageItems.reduce((s, i) => s + (i.total || 0), 0);

    const sumGST = isLastPage ? totalGST : pageGST;
    const sumCGST = sumGST / 2;
    const sumSGST = sumGST / 2;

    const sumRow = `<tr class="sum-row">
      <td></td>
      <td class="l bold">${isLastPage ? 'Total' : `Page ${pageNum} Total`}</td>
      <td></td>
      <td class="c bold">${isLastPage ? totalQty : pageQty}</td>
      <td></td>
      <td></td>
      <td class="r bold">₹${(isLastPage ? totalDiscount : pageDiscount).toFixed(
        2,
      )}</td>
      ${
        isGstInvoice
          ? `<td class="r bold">₹${(isLastPage
              ? totalTaxable
              : pageTaxable
            ).toFixed(2)}</td>
             <td></td>
             <td class="r bold">₹${sumCGST.toFixed(2)}</td>
             <td class="r bold">₹${sumSGST.toFixed(2)}</td>`
          : ''
      }
      <td class="r bold">₹${(isLastPage ? totalAmount : pageAmount).toFixed(
        2,
      )}</td>
    </tr>`;

    return `
<div class="page">
<div class="wrap">

  ${brandStrip}

  ${headerBlock(pageNum, totalPages)}

  <div class="tbl-wrap ${isCancelled ? 'cancelled' : ''}">
    <table class="tbl">
      ${tableHeader(isGstInvoice)}
      <tbody>
        ${itemsHTML}
        ${sumRow}
      </tbody>
    </table>
  </div>

  ${
    isLastPage
      ? `<div class="footer-block">
          ${totalsBlock}
          ${paymentMethodRow}
          ${bankQrStrip}
          ${footer}
          ${remarksRow}
          ${termsRow}
        </div>`
      : `<div class="continued-note">Continued on next page… (${
          cartItems.length - itemOffset
        } more item${cartItems.length - itemOffset !== 1 ? 's' : ''})</div>`
  }

</div>
</div>`;
  });

  // ── Assemble final HTML document ─────────────────────────────────────────────
  return /*html*/ `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Invoice #${invoiceNumber}</title>
  <style>${sharedCSS(CONTENT_W_MM, CONTENT_H_MM, PRINT_SAFE_MARGIN_MM)}</style>
</head>
<body>

${pageBlocks.join('\n')}

<script>
  (function() {
    var screenW = window.innerWidth;
    document.querySelectorAll('.page').forEach(function(page) {
      var contentW = page.scrollWidth;
      if (contentW > screenW) {
        var scale = screenW / contentW;
        page.style.transformOrigin = '0 0';
        page.style.transform = 'scale(' + scale + ')';
        page.style.marginBottom = ((${CONTENT_H_MM * 3.7795275591} * scale) - ${
    CONTENT_H_MM * 3.7795275591
  } + 8) + 'px';
      }
    });
  })();
</script>

</body>
</html>`;
};
