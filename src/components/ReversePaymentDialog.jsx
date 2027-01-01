import React, { useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, Portal, Text, TextInput, useTheme } from 'react-native-paper';
import api from '../utils/api';

export default function ReversePaymentDialog({ payment, paymentType = 'invoice', onClose, onSuccess }) {
  const theme = useTheme();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  const amount = `₹${Number(payment.amount).toLocaleString('en-IN')}`;
  const surface = theme.dark ? '#252529' : theme.colors.surface;
  const textColor = theme.dark ? '#F4F4F5' : theme.colors.onSurface;
  const mutedColor = theme.dark ? '#C4C4CC' : theme.colors.onSurfaceVariant;

  const submit = async () => {
    if (submitting.current || !reason.trim()) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const response = await api.put(`/${paymentType}/payment/${payment._id}/reverse`, {
        reason: reason.trim(),
      });
      if (!response?.success) {
        throw new Error(response?.message || 'Unable to reverse payment. Please try again.');
      }
      onSuccess(response.data);
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Unable to reverse payment. Please try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  return (
    <Portal>
      <Dialog visible dismissable={!busy} onDismiss={onClose} style={{ backgroundColor: surface }}>
        <Dialog.Title style={{ color: textColor }}>Cancel Receive</Dialog.Title>
        <Dialog.ScrollArea>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text style={[styles.description, { color: mutedColor }]}>
              Cancel {amount} and restore {paymentType === 'purchase' ? 'purchase' : 'invoice'} dues.
            </Text>
            <TextInput
              label="Reason *"
              placeholder="e.g. Entered 1000 instead of 100"
              mode="outlined"
              multiline
              numberOfLines={3}
              maxLength={200}
              value={reason}
              onChangeText={setReason}
              editable={!busy}
              textColor={textColor}
              placeholderTextColor={mutedColor}
              outlineColor={theme.dark ? '#777782' : theme.colors.outline}
              theme={{ colors: { onSurfaceVariant: mutedColor } }}
              style={[styles.input, { backgroundColor: theme.dark ? '#303036' : surface }]}
            />
            <Text variant="bodySmall" style={[styles.counter, { color: mutedColor }]}>{reason.length}/200</Text>
            {!!error && <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text>}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button disabled={busy} textColor={mutedColor} onPress={onClose}>Back</Button>
          <Button mode="contained" icon="delete-outline" buttonColor="#B3261E" textColor="#FFFFFF"
            theme={{ colors: { surfaceDisabled: theme.dark ? '#414148' : '#E3E3E8', onSurfaceDisabled: theme.dark ? '#C4C4CC' : '#60606A' } }}
            loading={busy} disabled={busy || !reason.trim()} onPress={submit}>
            Cancel Receive
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  description: { marginVertical: 12 },
  input: { minHeight: 96 },
  counter: { textAlign: 'right', marginVertical: 6 },
});
