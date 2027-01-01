import React from 'react';
import { Modal, View, Pressable, KeyboardAvoidingView, ScrollView, Keyboard, StyleSheet } from 'react-native';
import { Text, IconButton, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ItemEditorModal({ title, footer, children, onChange, onShow }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const close = () => {
    Keyboard.dismiss();
    onChange?.(-1);
  };
  return (
    <Modal transparent visible animationType="fade" onShow={onShow} onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior="padding">
        <Pressable style={StyleSheet.absoluteFillObject} onPress={close} accessibilityRole="button" accessibilityLabel="Close item editor" />
        <View style={[styles.panel, { backgroundColor: theme.colors.surface }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text variant="titleMedium" numberOfLines={1} style={{ flex: 1 }}>{title}</Text>
            <IconButton icon="close" accessibilityLabel="Close item editor" onPress={close} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="none" style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}>
            {children}
          </ScrollView>
          <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: Math.max(insets.bottom, 12) }}>
            {footer}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: { height: '90%', maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingVertical: 8 },
});
