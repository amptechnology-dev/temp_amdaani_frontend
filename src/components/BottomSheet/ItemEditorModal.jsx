import React from 'react';
import { Modal, View, Pressable, KeyboardAvoidingView, Platform, ScrollView, Keyboard, StyleSheet } from 'react-native';
import { Text, IconButton, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function ItemEditorModal({ title, children, onChange }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const close = () => {
    Keyboard.dismiss();
    onChange?.(-1);
  };
  return (
    <Modal transparent visible animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={StyleSheet.absoluteFillObject} onPress={close} accessibilityRole="button" accessibilityLabel="Close item editor" />
        <View style={[styles.panel, { backgroundColor: theme.colors.surface }]} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text variant="titleLarge" style={{ flex: 1 }}>{title}</Text>
            <IconButton icon="close" accessibilityLabel="Close item editor" onPress={close} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flexShrink: 1 }} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: { maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 8, paddingVertical: 8 },
});
