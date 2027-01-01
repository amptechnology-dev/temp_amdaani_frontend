import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Modal, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, useCameraPermission } from 'react-native-vision-camera';
import { useBarcodeScannerOutput } from 'react-native-vision-camera-barcode-scanner';
import { normalizeBarcode } from '../utils/barcode';

// Product barcode types. Add 'qr-code' here if you need QR codes too.
const FORMATS = ['ean-13', 'ean-8', 'upc-a', 'upc-e', 'code-128', 'code-39', 'itf'];

// Mounted only while scanning, so the camera is off the rest of the time.
const Scanner = ({ onScanned }) => {
  const previous = useRef(null);
  const doneRef = useRef(false);
  const [error, setError] = useState(null);
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);

  const scannerOutput = useBarcodeScannerOutput({
    barcodeFormats: FORMATS,
    onBarcodeScanned(barcodes) {
      if (!active || doneRef.current) return;
      const codes = [...new Set(barcodes.map(b => normalizeBarcode(b.rawValue)).filter(Boolean))];
      if (codes.length !== 1) {
        previous.current = null;
        setError(codes.length > 1 ? 'Keep just one barcode in view' : null);
        return;
      }
      const value = codes[0];
      const now = Date.now();
      const last = previous.current;
      previous.current = { value, time: now };
      setError(null);
      if (last?.value !== value || now - last.time > 1500) return;
      doneRef.current = true;
      onScanned(value);
    },
    onError(e) {
      setError(e.message);
    },
  });

  return (
    <View style={styles.fill}>
      <Camera
        style={StyleSheet.absoluteFill}
        device="back"
        isActive={active}
        outputs={[scannerOutput]}
        onError={e => setError(e.message)}
      />
      <Text style={styles.message}>{error || 'Point the camera at a barcode'}</Text>
    </View>
  );
};

const BarcodeScannerModal = ({ visible, onClose, onScanned }) => {
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const [permissionError, setPermissionError] = useState('');

  useEffect(() => {
    if (visible && !hasPermission && canRequestPermission) {
      setPermissionError('');
      requestPermission().catch(() => setPermissionError('Could not request camera access. Enable it in settings.'));
    }
  }, [visible, hasPermission, canRequestPermission, requestPermission]);

  const handleScanned = useCallback(
    value => {
      onScanned(value);
      onClose();
    },
    [onScanned, onClose],
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <IconButton icon="close" iconColor="white" onPress={onClose} />
        {visible && hasPermission && <Scanner onScanned={handleScanned} />}
        {!hasPermission && (
          <View style={styles.center}>
            <Text style={styles.message}>{permissionError || 'Camera permission is needed to scan.'}</Text>
            <Button mode="contained" onPress={() => Linking.openSettings()}>
              Open settings
            </Button>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'black' },
  fill: { flex: 1, justifyContent: 'flex-end' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  message: { color: 'white', textAlign: 'center', padding: 16 },
});

export default BarcodeScannerModal;
