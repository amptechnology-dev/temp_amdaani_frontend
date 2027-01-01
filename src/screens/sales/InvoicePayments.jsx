import React from 'react';
import PaymentHistory from '../../components/PaymentHistory';
export default function InvoicePayments({ route }) {
  return <PaymentHistory documentId={route.params?.invoiceId} type="invoice" />;
}
