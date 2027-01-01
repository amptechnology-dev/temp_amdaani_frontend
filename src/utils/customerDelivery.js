export function deliveryAddressOf(document) {
  return document?.deliveryAddress || document?.customerDeliveryAddress ||
    document?.customerDetails?.deliveryAddress || document?.customer?.deliveryAddress || '';
}
