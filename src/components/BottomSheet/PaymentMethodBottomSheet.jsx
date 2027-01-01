import React, {
  forwardRef,
  useState,
  useEffect,
  useRef,
  useCallback,
  useImperativeHandle,
} from 'react';
import {
  View,
  Keyboard,
  Modal,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableWithoutFeedback,
} from 'react-native';
import {
  Text,
  TextInput,
  Button,
  Icon,
  IconButton,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const PaymentMethodBottomSheet = forwardRef(
  (
    {
      paymentMethod,
      setPaymentMethod,
      paymentNote,
      setPaymentNote,
      onDone,
      onCancel, // optional external callback
    },
    ref,
  ) => {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const [visible, setVisible] = useState(false);
    const scrollRef = useRef(null);
    const referenceRef = useRef(null);
    const referenceFocused = useRef(false);
    const close = useCallback(() => {
      referenceFocused.current = false;
      referenceRef.current?.blur();
      Keyboard.dismiss();
      setVisible(false);
    }, []);

    const paymentOptions = [
      { label: 'Cash', value: 'cash', icon: 'cash' },
      { label: 'UPI', value: 'upi', icon: 'qrcode-scan' },
      { label: 'Card', value: 'card', icon: 'credit-card' },
      { label: 'Bank Transfer', value: 'bank_transfer', icon: 'bank' },
      { label: 'Cheque', value: 'cheque', icon: 'checkbook' },
    ];

    const [localMethod, setLocalMethod] = useState(paymentMethod || 'cash');
    const [localNote, setLocalNote] = useState(paymentNote || '');

    const open = useCallback(() => {
      Keyboard.dismiss();
      setLocalMethod(paymentMethod || 'cash');
      setLocalNote(paymentNote || '');
      setVisible(true);
    }, [paymentMethod, paymentNote]);

    useImperativeHandle(
      ref,
      () => ({
        present: open,
        expand: open,
        close,
        dismiss: close,
        forceClose: close,
      }),
      [open, close],
    );

    const revealReference = useCallback(() => {
      if (referenceFocused.current)
        scrollRef.current?.scrollToEnd({ animated: true });
    }, []);

    useEffect(() => {
      if (!visible) return;
      const subscription = Keyboard.addListener(
        'keyboardDidShow',
        revealReference,
      );
      return () => subscription.remove();
    }, [visible, revealReference]);

    const getInputLabel = () => {
      switch (localMethod) {
        case 'upi':
          return 'UPI ID / Transaction Reference';
        case 'card':
          return 'Card Last 4 Digits / Transaction ID';
        case 'bank_transfer':
          return 'Bank Transaction / Reference No.';
        case 'cheque':
          return 'Cheque Number';
        default:
          return 'Reference / Transaction ID';
      }
    };

    const getInputPlaceholder = () => {
      switch (localMethod) {
        case 'upi':
          return 'e.g., user@upi or TXN123456';
        case 'card':
          return 'e.g., 9876 or POS1234';
        case 'bank_transfer':
          return 'e.g., NEFT123456 or IMPS987654';
        case 'cheque':
          return 'e.g., CHQ123456';
        default:
          return 'Enter reference number';
      }
    };

    const handleDone = () => {
      Keyboard.dismiss();
      setPaymentMethod(localMethod);
      setPaymentNote(localMethod === 'cash' ? '' : localNote.trim());
      close();
      onDone?.();
    };

    const handleCancel = () => {
      Keyboard.dismiss();
      onCancel?.();
      close();
    };

    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={close}
        onDismiss={() => {
          referenceFocused.current = false;
        }}
      >
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            style={StyleSheet.absoluteFillObject}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close payment method"
            testID="payment-backdrop"
          />
          <View
            style={[styles.panel, { backgroundColor: theme.colors.surface }]}
            accessibilityViewIsModal
          >
            <TouchableWithoutFeedback
              onPress={Keyboard.dismiss}
              accessible={false}
            >
              <View style={styles.header}>
                <Text variant="titleLarge" style={{ flex: 1 }}>
                  Select Payment Method
                </Text>
                <IconButton
                  icon="close"
                  accessibilityLabel="Close payment method"
                  onPress={close}
                />
              </View>
            </TouchableWithoutFeedback>
            <ScrollView
              ref={scrollRef}
              style={{ flexShrink: 1 }}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              onLayout={revealReference}
              contentContainerStyle={{ paddingBottom: 16 }}
            >
              <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
                {paymentOptions.map(item => {
                  const selected = localMethod === item.value;
                  return (
                    <TouchableRipple
                      key={item.value}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={item.label}
                      onPress={() => {
                        Keyboard.dismiss();
                        setLocalMethod(item.value);
                        if (item.value === 'cash') setLocalNote('');
                      }}
                      rippleColor={theme.colors.primary + '20'}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          minHeight: 48,
                          paddingVertical: 12,
                          borderBottomWidth: 0.5,
                          borderBottomColor: theme.colors.outlineVariant,
                        }}
                      >
                        <Icon
                          source={item.icon}
                          size={18}
                          color={
                            selected
                              ? theme.colors.primary
                              : theme.colors.onSurfaceVariant
                          }
                        />
                        <Text
                          style={{
                            flex: 1,
                            marginLeft: 12,
                            color: selected
                              ? theme.colors.primary
                              : theme.colors.onSurface,
                            fontWeight: selected ? '600' : '400',
                          }}
                        >
                          {item.label}
                        </Text>
                        {selected && (
                          <Icon
                            source="check"
                            size={18}
                            color={theme.colors.primary}
                          />
                        )}
                      </View>
                    </TouchableRipple>
                  );
                })}

                {localMethod !== 'cash' && (
                  <View style={{ marginTop: 20 }}>
                    <TextInput
                      ref={referenceRef}
                      onFocus={() => {
                        referenceFocused.current = true;
                        revealReference();
                      }}
                      onBlur={() => {
                        referenceFocused.current = false;
                      }}
                      mode="outlined"
                      label={getInputLabel()}
                      placeholder={getInputPlaceholder()}
                      value={localNote}
                      onChangeText={setLocalNote}
                      style={{ backgroundColor: theme.colors.surface }}
                      theme={{ roundness: 12 }}
                      autoCapitalize="none"
                      autoCorrect={false}
                      returnKeyType="done"
                      onSubmitEditing={handleDone}
                    />
                  </View>
                )}
              </View>
            </ScrollView>
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'flex-end',
                padding: 16,
                paddingBottom: Math.max(16, insets.bottom),
                gap: 8,
                backgroundColor: theme.colors.surface,
              }}
            >
              <Button
                mode="outlined"
                onPress={handleCancel}
                style={{ flex: 1, borderRadius: 10 }}
              >
                Cancel
              </Button>

              <Button
                mode="contained"
                onPress={handleDone}
                style={{ flex: 1, borderRadius: 10 }}
              >
                Done
              </Button>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    );
  },
);

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  panel: {
    height: '90%',
    maxHeight: '90%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 8,
  },
});

export default PaymentMethodBottomSheet;
