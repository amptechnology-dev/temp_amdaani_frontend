import BarcodeScannerModal from './BarcodeScannerModal';
import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Button, IconButton, Text, TextInput, useTheme } from 'react-native-paper';
import api from '../utils/api';

export default function PurchaseBarcodeField({ value, onChange, onBusyChange, onBarcodeLayout, onBarcodeFocus, onBarcodeBlur, compact = false }) {
  const theme = useTheme();
  const [scanning, setScanning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const request = useRef(null);
  const callbacks = useRef({ onChange, onBusyChange });
  callbacks.current = { onChange, onBusyChange };
  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
    callbacks.current.onBusyChange?.(false);
  }, []);

  const generate = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setError('');
    callbacks.current.onBusyChange?.(true);
    try {
      const response = await api.get('/batch/generate-barcode', { signal: controller.signal });
      if (controller.signal.aborted) return;
      const barcode = response?.data?.barcode;
      if (!response?.success || typeof barcode !== 'string' || !barcode.trim()) {
        throw new Error(response?.message || 'No barcode returned. Please retry.');
      }
      callbacks.current.onChange(barcode.trim());
    } catch (err) {
      if (!controller.signal.aborted) setError(err.response?.data?.message || err.message || 'Could not generate barcode. Please retry.');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
        callbacks.current.onBusyChange?.(false);
      }
    }
  };

    const btn = compact && {
    contentStyle: { height: 34 },
    labelStyle: { fontSize: 11, lineHeight: 14, marginVertical: 0, marginHorizontal: 8 },
  };

  return (
    <View onLayout={onBarcodeLayout} style={compact ? { paddingTop: 8 } : styles.container}>
      <View style={[styles.row, compact && { gap: 8 }]}>
        <TextInput
          label="Barcode"
          onFocus={onBarcodeFocus}
          onBlur={onBarcodeBlur}
          mode="outlined"
          dense
          value={value || ''}
          onChangeText={text => { setError(''); onChange(text); }}
          editable={!busy}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, compact && { height: 36, fontSize: 13 }]}
        />
        {scanning && <BarcodeScannerModal visible onClose={() => setScanning(false)}
          onScanned={code => { setError(''); onChange(String(code).trim()); }} />}
        <IconButton
          icon="barcode-scan"
          size={18}
          iconColor={theme.colors.primary}
          containerColor={theme.colors.primaryContainer}
          disabled={busy}
          onPress={() => setScanning(true)}
          accessibilityLabel="Scan item barcode"
          style={{ margin: 0, marginTop: 6, width: 36, height: 36, borderRadius: 10 }}
        />
        <Button {...btn} style={compact && { marginTop: 6, borderRadius: 10 }} compact={compact} mode="outlined" icon="auto-fix" loading={busy} disabled={busy} onPress={generate} accessibilityLabel="Generate barcode">
          Generate
        </Button>
      </View>
      {!!error && <Text accessibilityRole="alert" style={{ color: theme.colors.error, fontSize: compact ? 11 : 14 }}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { paddingHorizontal: 12, paddingVertical: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: { flex: 1, minWidth: 0 },
});
