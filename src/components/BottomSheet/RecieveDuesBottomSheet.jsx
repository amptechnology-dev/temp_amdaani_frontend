import React, { forwardRef, useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
} from 'react-native';
import {
  TextInput,
  Button,
  Text,
  useTheme,
  Portal,
  Snackbar,
  Card,
  Divider,
  Icon,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BaseBottomSheet from './BaseBottomSheet';
import * as Yup from 'yup';
import api from '../../utils/api';
import Toast from 'react-native-toast-message';
import CustomAlert from '../CustomAlert';

const ReceivePaymentBottomSheet = forwardRef(
  ({ invoiceData = {}, onPaymentSuccess }, ref) => {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const [loading, setLoading] = useState(false);
    const [snackbar, setSnackbar] = useState({ visible: false, message: '' });
    const [alert, setAlert] = useState({
      visible: false,
      title: '',
      message: '',
      type: 'error',
    });

    const [form, setForm] = useState({
      amount: '',
      paymentMethod: 'cash',
      note: '',
    });

    const [errors, setErrors] = useState({});
    const [touched, setTouched] = useState({});

    const submitting = useRef(false);
    const dueAmount = Number(invoiceData?.amountDue) || 0;

    useEffect(() => {
      if (invoiceData && dueAmount > 0) {
        setForm({ amount: String(dueAmount), paymentMethod: 'cash', note: '' });
        setErrors({});
        setTouched({});
      }
    }, [invoiceData, dueAmount]);

    const validationSchema = Yup.object().shape({
      amount: Yup.number()
        .typeError('Amount must be a number')
        .positive('Amount must be positive')
        .required('Amount is required')
        .max(dueAmount, `Amount cannot exceed due amount (₹${dueAmount})`)
        .min(0.01, 'Amount must be at least ₹0.01'),
      paymentMethod: Yup.string()
        .oneOf(
          ['cash', 'card', 'upi', 'bank_transfer'], // ✅ underscore
          'Invalid payment method',
        )
        .required('Payment method is required'),
      note: Yup.string().max(100, 'Note cannot exceed 100 characters'),
    });

    const handleChange = (field, value) => {
      setForm(prev => ({ ...prev, [field]: value }));
      if (errors[field]) {
        setErrors(prev => ({ ...prev, [field]: '' }));
      }
    };

    const handleBlur = field => {
      setTouched(prev => ({ ...prev, [field]: true }));
      validateField(field, form[field]);
    };

    const validateField = async (field, value) => {
      try {
        await validationSchema.validateAt(field, { [field]: value });
        setErrors(prev => ({ ...prev, [field]: '' }));
        return true;
      } catch (error) {
        setErrors(prev => ({ ...prev, [field]: error.message }));
        return false;
      }
    };

    const validateForm = async () => {
      try {
        await validationSchema.validate(form, { abortEarly: false });
        setErrors({});
        return true;
      } catch (error) {
        const newErrors = {};
        error.inner.forEach(err => {
          newErrors[err.path] = err.message;
        });
        setErrors(newErrors);
        setTouched({ amount: true, paymentMethod: true, note: true });
        return false;
      }
    };

    const showAlert = (title, message, type = 'error') => {
      setAlert({ visible: true, title, message, type });
    };

    const hideAlert = () => {
      setAlert({ visible: false, title: '', message: '', type: 'error' });
    };

    const handlePayment = async () => {
      if (submitting.current || !invoiceData?._id) return;
      submitting.current = true;
      const isValid = await validateForm();
      if (!isValid) {
        submitting.current = false;
        return;
      }

      setLoading(true);
      try {
        const response = await api.post(
          `/invoice/add-payment/${invoiceData._id}`,
          {
            amount: parseFloat(form.amount),
            paymentMethod: form.paymentMethod,
            note: form.note,
          },
        );

        if (response.success) {
          Toast.show({
            type: 'success',
            text1: 'Payment received successfully!',
          });
          ref.current?.close();
          resetForm();
          onPaymentSuccess?.(response.data);
        } else {
          showAlert('Payment Failed', response.message || 'Unable to record payment. Please try again.', 'error');
        }
      } catch (error) {
        console.log('Payment error:', error);
        if (error.response?.data?.success === false) {
          const errorMessage = error.response.data.message || 'Payment failed';
          const detailedError = error.response.data.errors?.[0]?.message;
          showAlert('Payment Failed', detailedError || errorMessage, 'error');
        } else {
          showAlert(
            'Network Error',
            'Unable to process payment. Please check your connection.',
            'error',
          );
        }
      } finally {
        submitting.current = false;
        setLoading(false);
      }
    };

    const resetForm = () => {
      setForm({ amount: '', paymentMethod: 'cash', note: '' });
      setErrors({});
      setTouched({});
    };

    const handleClose = () => {
      resetForm();
      ref.current?.close();
    };

    const setFullAmount = () => {
      handleChange('amount', dueAmount.toString());
    };

    const paymentMethods = [
      { value: 'cash', label: 'Cash', icon: 'cash' },
      { value: 'card', label: 'Card', icon: 'credit-card' },
      { value: 'upi', label: 'UPI', icon: 'cellphone' },
      { value: 'bank_transfer', label: 'Bank Transfer', icon: 'bank' }, // ✅ underscore
    ];

    const formatCurrency = amount =>
      new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
      }).format(amount);

    return (
      <>
        <BaseBottomSheet
          ref={ref}
          title="Receive Payment"
          snapPoints={['90%']}
          subtitle="Record a payment received against this invoice."
          showHeader
          initialSnapIndex={-1}
          contentType="scroll"
          keyboardBehavior="interactive"
          keyboardBlurBehavior="restore"
          android_keyboardInputMode="adjustResize"
          contentContainerStyle={{ backgroundColor: theme.colors.surface }}
          footerComponent={
            <View
              style={[
                styles.footer,
                {
                  backgroundColor: theme.colors.surface,
                  borderTopColor: theme.colors.outline,
                  paddingBottom: insets.bottom + 16,
                },
              ]}
            >
              <Button
                mode="outlined"
                onPress={handleClose}
                style={styles.cancelButton}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button
                mode="contained"
                icon="check-circle"
                onPress={handlePayment}
                style={styles.payButton}
                loading={loading}
                disabled={loading || !form.amount || dueAmount <= 0}
              >
                Receive Payment
              </Button>
            </View>
          }
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.container}
          >
            {/* ── Invoice Summary ── */}
            <Card
              style={[
                styles.summaryCard,
                { backgroundColor: theme.colors.surface },
              ]}
            >
              <Card.Content>
                <View style={styles.summaryRow}>
                  <Text
                    variant="bodyMedium"
                    style={{ color: theme.colors.onSurfaceVariant }}
                  >
                    Invoice Number
                  </Text>
                  <Text
                    variant="bodyMedium"
                    style={{ color: theme.colors.onSurface, fontWeight: '500' }}
                  >
                    {invoiceData?.invoiceNumber || 'N/A'}
                  </Text>
                </View>

                <View style={styles.summaryRow}>
                  <Text
                    variant="bodyMedium"
                    style={{ color: theme.colors.onSurfaceVariant }}
                  >
                    Grand Total
                  </Text>
                  <Text
                    variant="bodyMedium"
                    style={{ color: theme.colors.onSurface, fontWeight: '500' }}
                  >
                    {formatCurrency(invoiceData?.grandTotal || 0)}
                  </Text>
                </View>

                <View style={styles.summaryRow}>
                  <Text
                    variant="bodyMedium"
                    style={{ color: theme.colors.onSurfaceVariant }}
                  >
                    Already Paid
                  </Text>
                  <Text
                    variant="bodyMedium"
                    style={{ color: theme.colors.primary, fontWeight: '500' }}
                  >
                    {formatCurrency(invoiceData?.amountPaid || 0)}
                  </Text>
                </View>

                <Divider style={{ marginVertical: 8 }} />

                <View style={styles.summaryRow}>
                  <Text
                    variant="titleSmall"
                    style={{ color: theme.colors.error, fontWeight: '600' }}
                  >
                    Due Amount
                  </Text>
                  <Text
                    variant="titleMedium"
                    style={{ color: theme.colors.error, fontWeight: '700' }}
                  >
                    {formatCurrency(dueAmount)}
                  </Text>
                </View>
              </Card.Content>
            </Card>

            {/* ── Amount Input ── */}
            <View style={styles.inputContainer}>
              <TextInput
                label="Payment Amount"
                mode="outlined"
                value={form.amount}
                onChangeText={text =>
                  /^\d*(\.\d{0,2})?$/.test(text) && handleChange('amount', text)
                }
                onBlur={() => handleBlur('amount')}
                style={styles.input}
                left={<TextInput.Icon icon="currency-inr" />}
                right={
                  dueAmount > 0 ? (
                    <TextInput.Affix text="Full" onPress={setFullAmount} />
                  ) : null
                }
                keyboardType="decimal-pad"
                error={touched.amount && !!errors.amount}
                disabled={loading || dueAmount <= 0}
                outlineColor={theme.colors.outline}
                activeOutlineColor={theme.colors.primary}
                theme={{ roundness: 12 }}
              />
              {touched.amount && errors.amount && (
                <Text style={[styles.errorText, { color: theme.colors.error }]}>
                  {errors.amount}
                </Text>
              )}
              {dueAmount <= 0 && (
                <Text
                  style={[
                    styles.infoText,
                    { color: theme.colors.onSurfaceVariant },
                  ]}
                >
                  This invoice is already fully paid.
                </Text>
              )}
            </View>

            {/* ── Payment Method ── */}
            <View style={styles.paymentMethodSection}>
              <Text
                variant="titleSmall"
                style={[styles.sectionTitle, { color: theme.colors.onSurface }]}
              >
                Payment Method
              </Text>

              {/* ✅ Custom chip row — replaces SegmentedButtons */}
              <View style={styles.paymentMethodRow}>
                {paymentMethods.map(method => {
                  const isSelected = form.paymentMethod === method.value;
                  return (
                    <TouchableOpacity
                      key={method.value}
                      disabled={loading}
                      onPress={() =>
                        handleChange('paymentMethod', method.value)
                      }
                      style={[
                        styles.paymentChip,
                        {
                          backgroundColor: isSelected
                            ? theme.colors.primaryContainer
                            : theme.colors.surfaceVariant,
                          borderColor: isSelected
                            ? theme.colors.primary
                            : 'transparent',
                          borderWidth: 1.5,
                        },
                      ]}
                    >
                      <Icon
                        source={method.icon}
                        size={18}
                        color={
                          isSelected
                            ? theme.colors.primary
                            : theme.colors.onSurfaceVariant
                        }
                      />
                      <Text
                        style={{
                          fontSize: 11,
                          fontWeight: '600',
                          marginTop: 4,
                          color: isSelected
                            ? theme.colors.primary
                            : theme.colors.onSurfaceVariant,
                        }}
                      >
                        {method.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {/* Payment Reference / Note */}
              <TextInput
                label="Payment Reference / Note"
                placeholder="Optional note (max 100 characters)"
                maxLength={100}
                multiline
                disabled={loading}
                mode="outlined"
                value={form.note}
                onChangeText={text => handleChange('note', text)}
                onBlur={() => handleBlur('note')}
                style={styles.input}
                theme={{ roundness: 12 }}
                error={touched.note && !!errors.note}
              />
              {touched.note && errors.note && (
                <Text style={[styles.errorText, { color: theme.colors.error }]}>
                  {errors.note}
                </Text>
              )}

              {/* short breathing room below the note field */}
              <View style={styles.noteSpacer} />
            </View>

            {/* extra scroll room so the note field clears the keyboard
                instead of being hidden behind it */}
            <View style={styles.keyboardSpacer} />
          </KeyboardAvoidingView>
        </BaseBottomSheet>

        {/* Success Snackbar */}
        <Portal>
          <Snackbar
            visible={snackbar.visible}
            onDismiss={() => setSnackbar({ visible: false, message: '' })}
            duration={3000}
            style={{ backgroundColor: theme.colors.primary }}
            action={{
              label: 'OK',
              onPress: () => setSnackbar({ visible: false, message: '' }),
            }}
          >
            {snackbar.message}
          </Snackbar>
        </Portal>

        {/* Custom Alert */}
        <CustomAlert
          visible={alert.visible}
          onDismiss={hideAlert}
          title={alert.title}
          message={alert.message}
          type={alert.type}
          actions={[{ label: 'OK', onPress: hideAlert, mode: 'contained' }]}
        />
      </>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  summaryCard: {
    marginBottom: 16,
    borderRadius: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  inputContainer: {
    marginBottom: 16,
  },
  input: {
    marginBottom: 4,
  },
  errorText: {
    fontSize: 12,
    marginBottom: 12,
    marginLeft: 4,
  },
  infoText: {
    fontSize: 12,
    marginBottom: 12,
    marginLeft: 4,
    fontStyle: 'italic',
  },
  paymentMethodSection: {
    marginTop: 8,
  },
  sectionTitle: {
    marginBottom: 12,
    fontWeight: '600',
  },
  // ✅ New chip styles
  paymentMethodRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  paymentChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  noteSpacer: {
    height: 12,
  },
  keyboardSpacer: {
    height: Platform.OS === 'ios' ? 140 : 100,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    gap: 12,
  },
  cancelButton: {
    flex: 1,
  },
  payButton: {
    flex: 2,
  },
});

export default ReceivePaymentBottomSheet;
