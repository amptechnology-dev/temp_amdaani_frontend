import React, { useEffect } from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Surface } from 'react-native-paper';

// Keep the menu in the invoice card so it cannot cover the next stack screen.
export default function InvoiceActionsMenu({ top, onDismiss, children }) {
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) {
      onDismiss();
      return;
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    return () => back.remove();
  }, [focused, onDismiss]);

  if (!focused) return null;
  return (
    <View style={styles.overlay} accessibilityViewIsModal>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close invoice actions"
        onPress={onDismiss}
        style={StyleSheet.absoluteFill}
      />
      <Surface elevation={4} style={[styles.menu, { top }]}>
        <ScrollView keyboardShouldPersistTaps="handled">{children}</ScrollView>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 10, elevation: 12 },
  menu: {
    position: 'absolute',
    right: 16,
    maxHeight: '70%',
    borderRadius: 12,
    paddingVertical: 8,
  },
});
