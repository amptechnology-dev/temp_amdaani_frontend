export function calculateSale(
  cartItems,
  isGstInvoice,
  discount,
  isIgst,
  additionalChargesTotal = 0,
) {
  let subtotal = 0;
  let totalTax = 0;
  const gstBreakdown = {};

  // Build a computed items array (pure — do NOT mutate cartItems)
  const computedItems = (cartItems || []).map(item => {
    const gstRate = Number(item.gstRate || 0);
    const qty = Number(item.qty || 0);
    const sellingPriceRaw = Number(item.sellingPrice ?? 0);
    const itemDiscount = Number(item.discountPrice ?? item.discount ?? 0);
    const isTaxInclusive = Boolean(item.isTaxInclusive);

    // Apply discount safely (before tax)
    const sellingPrice = Math.max(0, sellingPriceRaw - itemDiscount);

    let baseRate = 0;
    let taxableValue = 0;
    let gstAmount = 0;
    let totalAmount = 0;

    if (isGstInvoice) {
      if (isTaxInclusive) {
        // Tax inclusive: price already includes GST
        baseRate = sellingPriceRaw / (1 + gstRate / 100);
        taxableValue = (sellingPrice / (1 + gstRate / 100)) * qty;
        gstAmount = taxableValue * (gstRate / 100);
        totalAmount = sellingPrice * qty; // stays inclusive
      } else {
        // Tax exclusive: add GST after discount
        baseRate = sellingPriceRaw;
        taxableValue = sellingPrice * qty;
        gstAmount = taxableValue * (gstRate / 100);
        totalAmount = taxableValue + gstAmount;
      }
      subtotal += totalAmount;
      totalTax += gstAmount;

      const cgstAmount = isIgst ? 0 : gstAmount / 2;
      const sgstAmount = isIgst ? 0 : gstAmount / 2;
      const igstAmount = isIgst ? gstAmount : 0;

      if (!gstBreakdown[gstRate]) {
        gstBreakdown[gstRate] = {
          taxableAmount: 0,
          cgstAmount: 0,
          sgstAmount: 0,
          igstAmount: 0,
          totalGst: 0,
        };
      }
      gstBreakdown[gstRate].taxableAmount += taxableValue;
      gstBreakdown[gstRate].cgstAmount += cgstAmount;
      gstBreakdown[gstRate].sgstAmount += sgstAmount;
      gstBreakdown[gstRate].igstAmount += igstAmount;
      gstBreakdown[gstRate].totalGst += gstAmount;
    } else {
      // Non-GST: just apply discount
      baseRate = sellingPriceRaw;
      taxableValue = sellingPrice * qty;
      gstAmount = 0;
      totalAmount = taxableValue;
      subtotal += totalAmount;
    }

    return {
      ...item,
      baseRate,
      discount: itemDiscount,
      taxableValue,
      gstAmount,
      total: Number(totalAmount), // computed line total
      qty,
      price: sellingPriceRaw,
      gstRate,
      isTaxInclusive,
    };
  });
  const grandTotalRaw = subtotal;
  const grandTotalAfterDiscount = grandTotalRaw + additionalChargesTotal;

  let discountTotal = 0;
  if (discount?.type === 'flat') {
    discountTotal = Number(discount?.value || 0);
  } else if (discount?.type === 'percent') {
    discountTotal = grandTotalRaw * (Number(discount?.value || 0) / 100);
  }

  const totalQuantity = computedItems.reduce(
    (sum, it) => sum + (it.qty || 0),
    0,
  );

  const netTotal = Math.round(grandTotalAfterDiscount - discountTotal);
  const rawDifference =
    Math.round(grandTotalAfterDiscount - discountTotal) -
    (grandTotalAfterDiscount - discountTotal);

  const roundOff = Number((rawDifference + Number.EPSILON).toFixed(2));

  return {
    subtotal,
    netTotal,
    roundOff,
    totalTax: isGstInvoice ? totalTax : 0,
    grandTotal: grandTotalAfterDiscount,
    roundedTotal: netTotal,
    additionalChargesTotal,
    grandTotalRaw,
    discountTotal: Number(discountTotal.toFixed(2)),
    totalQuantity,
    itemCount: computedItems.length,
    gstBreakdown: isGstInvoice ? gstBreakdown : {},
    computedItems,
  };
}
