import React from 'react';
import { StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useAuth } from '../context/AuthContext';

// Display catalogue purchase pricing only; this does not change the item price.
export default function PurchaseRateInfo({ product, context }) {
  const { authState } = useAuth();
  const theme = useTheme();
  const settings = authState?.user?.store?.settings;
  const visible = context === 'purchase' || (context === 'order'
    ? settings?.showPurchaseRateInOrder === true
    : settings?.showPurchaseRateInSale === true);
  if (!visible) return null;

  const rawPrice = Number(product.costPrice ?? product.purchasePrice ?? product.lastPurchasePrice ?? 0);
  const price = Number.isFinite(rawPrice) ? rawPrice : 0;
  const gst = Number(product.purchaseGstRate ?? 0);
  const taxLabel = gst > 0
    ? `${product.isPurchaseTaxInclusive ? 'incl.' : 'excl.'} ${gst}% GST`
    : 'No GST';

  return (
    <Text variant="bodySmall" style={[styles.label, { color: theme.colors.onSurfaceVariant }]}>
      Purchase: ₹{price.toFixed(2)} ({taxLabel})
    </Text>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: 4, marginBottom: 4, fontSize: 12 },
});
