import React from 'react';
import PaymentHistory from '../../components/PaymentHistory';
export default function PurchasePayments({ route }) {
  return <PaymentHistory documentId={route.params?.purchaseId} type="purchase" />;
}
