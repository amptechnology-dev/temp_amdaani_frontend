export function needsPaymentCustomer({editing, paid, total, customer, name, mobile}) {
  return !editing && paid > 0 && paid < total &&
    !(customer?._id || customer?.id || (typeof customer === 'string' && customer.trim())) &&
    !(String(name || '').trim() && /^\d{10}$/.test(String(mobile || '').trim()));
}

export const paymentCustomerMessage = 'Select a saved customer or enter a new customer’s name and 10-digit mobile number before taking a partial payment.';
