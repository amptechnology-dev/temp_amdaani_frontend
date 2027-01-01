import React from 'react';
import { StyleSheet, View } from 'react-native';
import { TouchableOpacity } from 'react-native-gesture-handler';
import { Icon, useTheme } from 'react-native-paper';

export default function PaymentHistoryButton({ navigation, documentId, invoiceNumber, purchase = false }) {
  const theme = useTheme();
  return (
    <TouchableOpacity
      activeOpacity={0.65}
      disallowInterruption
      accessibilityRole="button"
      accessibilityLabel={`Payment history for invoice ${invoiceNumber || ''}`}
      style={styles.button}
      onPress={() => navigation.navigate(purchase ? 'PurchasePayments' : 'InvoicePayments', {
        [purchase ? 'purchaseId' : 'invoiceId']: documentId,
      })}
    >
      <View pointerEvents="none">
        <Icon source="wallet-outline" size={20} color={theme.colors.primary} />
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
});
