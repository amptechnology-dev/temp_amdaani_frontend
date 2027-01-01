import { deliveryAddressOf } from './customerDelivery';
const round2 = n => Number((n + Number.EPSILON).toFixed(2));

// Builds the invoice payload from an order, same maths as NewSale
export const buildInvoicePayload = (order, store, invoiceNumber) => {
  const isGst = Boolean(store?.gstNumber);
  const storeGst = store?.gstNumber;
  const custGst = order.customerGstNumber;
  const isIgst =
    storeGst && custGst ? storeGst.slice(0, 2) !== custGst.slice(0, 2) : false;

  let subtotal = 0;
  let gstTotal = 0;

  const items = (order.items || []).map(it => {
    const qty = Number(it.quantity || 0);
    const base = Number(it.sellingPrice || 0);
    const discount = Number(it.discount || 0);
    const rate = Number(it.gstRate || 0);
    const price = Math.max(0, base - discount);
    const lineTotal = price * qty;

    if (isGst) {
      let taxable;
      let totalWithTax;
      if (it.isTaxInclusive) {
        taxable = (price / (1 + rate / 100)) * qty;
        totalWithTax = price * qty;
      } else {
        taxable = price * qty;
        totalWithTax = taxable + taxable * (rate / 100);
      }
      subtotal += totalWithTax;
      gstTotal += taxable * (rate / 100);
    } else {
      subtotal += lineTotal;
    }

    return {
      product: it.product,
      name: it.name,
      hsn: it.hsn || '',
      unit: it.unit || 'pcs',
      sellingPrice: base,
      gstRate: rate,
      isTaxInclusive: !!it.isTaxInclusive,
      quantity: qty,
      discount,
      total: round2(lineTotal),
      mrp: Number(it.mrp) > 0 ? Number(it.mrp) : null,
    };
  });

  const netTotal = Math.round(subtotal);

  return {
    customer: order.customer,
    customerName: order.customerName,
    customerMobile: order.customerMobile,
    customerAddress: order.customerAddress || order.customer?.address || '',
    deliveryAddress: deliveryAddressOf(order),
    customerGstNumber: order.customerGstNumber || '',
    invoiceNumber,
    type: isGst ? 'gst' : 'non-gst',
    isIgst,
    items,
    subTotal: round2(subtotal),
    gstTotal: round2(isGst ? gstTotal : 0),
    discountTotal: 0,
    roundOff: round2(netTotal - subtotal),
    grandTotal: netTotal,
    // TODO: let the user choose payment; this matches the backend sample (paid in cash)
    amountPaid: netTotal,
    amountDue: 0,
    paymentStatus: 'paid',
    paymentMethod: 'cash',
    paymentNote: '',
    remarks: `Created from order ${order.orderNumber}`,
  };
};