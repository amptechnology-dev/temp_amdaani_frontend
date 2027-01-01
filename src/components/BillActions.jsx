import React from 'react';
import { StyleSheet, View } from 'react-native';
import { VoiceButton } from './VoiceBillButton';

export default function BillActions({
  navigation, purchase = false, itemMode = false, showAutomatic = true, offset, children,
}) {
  const label = itemMode ? 'Auto Add' : purchase ? 'Auto Purchase' : 'Automatic Billing';
  return (
    <View pointerEvents="box-none" style={[styles.row, { bottom: offset }]}>
      {showAutomatic && (
        <VoiceButton
          floating
          label={label}
          hint="Use voice or a photo"
          onPress={() => navigation.navigate('VoiceInvoice', { purchase, itemMode })}
        />
      )}
      <View style={styles.create}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 56,
    // Reserve the same room on both sides for the 56dp Create button and glow.
    paddingHorizontal: 68,
  },
  create: {
    position: 'absolute',
    right: 0,
  },
});
