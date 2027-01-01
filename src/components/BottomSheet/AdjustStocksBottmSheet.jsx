import { managesBatches } from '../../utils/batchStockPolicy';
import SheetTextInput from './SheetTextInput';
import React, { useState, useCallback, useEffect, useRef } from 'react';

import {
  View,
  StyleSheet,
  Alert,
  Keyboard,
  Platform,
  TouchableOpacity,
} from 'react-native';
import {
  Button,
  Text,
  SegmentedButtons,
  TextInput as PaperInput,
  useTheme,
  HelperText,
  Divider,
  IconButton,
} from 'react-native-paper';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { parseISO, format, isValid } from 'date-fns';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import BaseBottomSheet from './BaseBottomSheet';
import api from '../../utils/api';
import Toast from 'react-native-toast-message';
import { useAuth } from '../../context/AuthContext';
import { adjustmentBatches, adjustmentBatchId, canAdjustBatch, stockAdjustmentPayload } from '../../utils/stockAdjustment';

// Android keyboard overlap is handled by KeyboardSheetScroll. A nested
// gesture-handler TextInput otherwise captures the sheet's vertical swipe.
const TextInput = Platform.OS === 'android' ? PaperInput : SheetTextInput;

const validationSchema = Yup.object().shape({
  actionType: Yup.string().required('Please select an action'),
  adjustmentDate: Yup.date()
    .transform((value, originalValue) => {
      if (originalValue instanceof Date && isValid(originalValue))
        return originalValue;
      const parsed = parseISO(originalValue);
      return isValid(parsed) ? parsed : undefined;
    })
    .typeError('Invalid date format')
    .required('Date is required'),
  quantity: Yup.number()
    .typeError('Quantity must be a number')
    .positive('Quantity must be greater than 0')
    .required('Quantity is required'),
  rate: Yup.number()
    .transform((value, original) => original === '' || original == null ? 0 : value)
    .typeError('Cost Price must be a number')
    .min(0, 'Cost Price cannot be negative'),
  reason: Yup.string().nullable().required('Reason is required'),
  remarks: Yup.string()
    .max(200, 'Remarks can be up to 200 characters')
    .nullable(),
});

const SyncReasonWithFormik = ({ selectedReason, setFieldValue }) => {
  useEffect(() => {
    if (selectedReason?.id) {
      setFieldValue('reason', selectedReason.id, true); // ✅ passing id string
    }
  }, [selectedReason, setFieldValue]);
  return null;
};

const stockSnapPoints = ['90%'];
const AdjustStockBottomSheet = React.forwardRef(
  (
    {
      productId,
      costPrice,
      onStockAdjusted,
      title = 'Adjust Stock',
      snapPoints = stockSnapPoints,
      initialQuantity = '',
      initialBatchId = '',
      selectedReason,
      onOpenReason,
      initialSnapIndex = -1,
      onActionTypeChange,
      initialActionType = 'add',
      openSignal = 0,
      ...props
    },
    ref,
  ) => {
    const theme = useTheme();
    const [dateField, setDateField] = useState(null);
    const { authState } = useAuth();
    const isBatchTrackingEnabled = managesBatches(authState?.user?.store?.settings);
    const [batchResult, setBatchResult] = useState(null);
    const batches = batchResult?.productId === productId && batchResult?.openSignal === openSignal ? batchResult.rows : null;
    const selectedId = values => adjustmentBatchId(batches, values.batchId);
    const [batchError, setBatchError] = useState('');
    const [batchAttempt, setBatchAttempt] = useState(0);
    const savingRef = useRef(false);
    useEffect(() => {
      if (!isBatchTrackingEnabled || !productId) {
        setBatchResult(null);
        setBatchError('');
        return;
      }
      const controller = new AbortController();
      setBatchError('');
      setBatchResult(null);
      api.get(`/batch/product/${productId}`, { params: { all: true }, signal: controller.signal })
        .then(response => {
          if (controller.signal.aborted) return;
          if (!response?.success) throw new Error(response?.message || 'Could not load batches');
          setBatchResult({productId, openSignal, rows: adjustmentBatches(response.data)});
        })
        .catch(error => { if (!controller.signal.aborted) setBatchError(error.message || 'Could not load batches'); });
      return () => controller.abort();
    }, [productId, isBatchTrackingEnabled, openSignal, batchAttempt]);

    const buildInitialValues = useCallback(
      () => ({
        actionType: initialActionType,
        adjustmentDate: new Date(),
        mfgDate: undefined,
        expiryDate: undefined,
        quantity: initialQuantity,
        rate: costPrice?.toString() || '',
        reason: null,
        remarks: '',
        batchId: initialBatchId,
      }),
      [initialActionType, costPrice, initialQuantity, initialBatchId],
    );

    const initialValues = buildInitialValues();

    const handleClose = useCallback(() => {
      if (ref?.current) ref.current.close();
    }, [ref]);

    const formatDate = date =>
      isValid(date) ? format(date, 'dd/MM/yyyy') : '';

    const stockDate = (values, field) => {
      if (field === 'adjustmentDate' || values[field] !== undefined) return values[field];
      const selected = batches?.find(b => b._id === (selectedId(values)));
      const date = parseISO(String(selected?.[field] || '').slice(0, 10));
      return isValid(date) ? date : null;
    };

    const handleSubmit = async (values, { setSubmitting, setFieldError }) => {
      if (savingRef.current) return;
      if (!canAdjustBatch(isBatchTrackingEnabled, batches, selectedId(values))) {
        setFieldError('batchId', 'Select a batch');
        setSubmitting(false);
        return;
      }
      const batch = isBatchTrackingEnabled && batches.find(row => row._id === selectedId(values));
      if (batch && values.actionType === 'reduce' && Number(values.quantity) > Number(batch.quantity)) {
        setFieldError('quantity', 'Only ' + Math.max(0, Number(batch.quantity)) + ' available in this batch.');
        setSubmitting(false);
        return;
      }
      const mfg = stockDate(values, 'mfgDate');
      const expiry = stockDate(values, 'expiryDate');
      if (mfg && expiry && format(expiry, 'yyyy-MM-dd') < format(mfg, 'yyyy-MM-dd')) {
        setFieldError('expiryDate', 'Expiry cannot be before manufacture');
        setSubmitting(false);
        return;
      }
      savingRef.current = true;
      try {
        const body = stockAdjustmentPayload(productId, { ...values, batchId: selectedId(values) }, isBatchTrackingEnabled && batches.length > 0);

        const res = await api.post('/product/adjust-stock', body);

        if (res.success) {
          Toast.show({
            type: 'success',
            text1: 'Success',
            text2: res.message || 'Stock adjusted successfully!',
          });
          handleClose();
          try {
            await onStockAdjusted?.(res, body);
          } catch {
            Toast.show({type: 'error', text1: 'Stock saved. Refresh to see the updated quantity.'});
          }
        } else {
          throw new Error(res.message || 'Failed to adjust stock');
        }
      } catch (error) {
          Alert.alert('Error', error.response?.data?.message || error.message || 'Something went wrong');
      } finally {
        savingRef.current = false;
        setSubmitting(false);
      }
    };

    const renderHeader = (
      <TouchableOpacity accessible={false} activeOpacity={1} onPress={Keyboard.dismiss} style={styles.customHeader}>
        <View style={styles.titleHeader}>
          <Text style={[styles.title, { color: theme.colors.onSurface }]}>
            {title}
          </Text>
          <IconButton
            icon="close"
            size={24}
            iconColor={theme.colors.onSurface}
            onPress={handleClose}
          />
        </View>
        <Divider bold />
      </TouchableOpacity>
    );

    return (
      <BaseBottomSheet
        ref={ref}
        title={title}
        contentType="scroll"
        keepKeyboardOnScroll
        enableContentPanningGesture={false}
        headerComponent={renderHeader}
        initialSnapIndex={initialSnapIndex}
        snapPoints={snapPoints}
        keyboardBehavior={Platform.OS === 'android' ? 'extend' : 'interactive'}
        keyboardBlurBehavior={Platform.OS === 'android' ? 'none' : 'restore'}
        android_keyboardInputMode="adjustResize"
        enablePanDownToClose={true}
        enableDismissOnClose={true}
        {...props}
      >
        <View>
          <Formik
            key={String(productId) + '-' + openSignal}
            initialValues={initialValues}
            validateOnChange={false}
            validationSchema={validationSchema}
            onSubmit={handleSubmit}
          >
            {({
              values,
              errors,
              touched,
              setFieldValue,
              setValues,
              handleChange,
              handleBlur,
              handleSubmit: formikSubmit,
              isSubmitting,
            }) => (
              <>
                <SyncReasonWithFormik
                  selectedReason={selectedReason}
                  setFieldValue={setFieldValue}
                />
                <View style={styles.container}>
                  {/* Action Type */}
                  <Text style={styles.label}>Select Action</Text>
                  <SegmentedButtons
                    value={values.actionType}
                    onValueChange={val => {
                      if (val === values.actionType) return;
                      setValues({...values, actionType: val, reason: null}, false);
                      onActionTypeChange?.(val);
                    }}
                    buttons={[
                      {
                        value: 'add',
                        label: 'Add Stock',
                        icon: 'plus-circle-outline',
                      },
                      {
                        value: 'reduce',
                        label: 'Reduce Stock',
                        icon: 'minus-circle-outline',
                      },
                    ]}
                  />
                  <HelperText
                    type="error"
                    visible={!!errors.actionType && touched.actionType}
                  >
                    {errors.actionType}
                  </HelperText>

                  {isBatchTrackingEnabled && batches?.length !== 0 && (
                    <View style={{ marginBottom: 12, gap: 6 }}>
                      <Text style={styles.label}>Batch *</Text>
                      {batchError ? <><Text style={{ color: theme.colors.error }}>{batchError}</Text><Button onPress={() => setBatchAttempt(attempt => attempt + 1)}>Retry batches</Button></> : !batches ? <Text>Loading batches…</Text> : batches.map(batch => (
                        <Button key={batch._id} mode={(selectedId(values)) === batch._id ? 'contained-tonal' : 'outlined'} onPress={() => {
                          if (batch._id === (selectedId(values))) return;
                          setValues({...values, batchId: batch._id, mfgDate: undefined, expiryDate: undefined}, false);
                        }}>
                          {batch.batchNo} · Stock: {batch.quantity}
                        </Button>
                      ))}
                      {!!errors.batchId && <HelperText type="error">{errors.batchId}</HelperText>}
                    </View>
                  )}
                  {/* Date Picker */}
                  <TextInput
                    label="Adjustment Date"
                    mode="outlined"
                    value={formatDate(values.adjustmentDate)}
                    style={styles.input}
                    editable={false}
                    right={
                      <TextInput.Icon
                        icon="calendar"
                        onPress={() => setDateField('adjustmentDate')}
                      />
                    }
                    theme={{ roundness: 12 }}
                  />
                  {errors.adjustmentDate && touched.adjustmentDate && (
                    <HelperText type="error" visible={true}>
                      {errors.adjustmentDate}
                    </HelperText>
                  )}

                  <View style={{flexDirection: 'row', gap: 8}}>
                    {['mfgDate', 'expiryDate'].map(field => {
                      const label = field === 'mfgDate' ? 'Manufacturing date' : 'Expiry date';
                      const date = stockDate(values, field);
                      return (
                        <View key={field} style={{flex: 1}}>
                          <Text variant="labelMedium">{label}</Text>
                          <View style={{flexDirection: 'row', alignItems: 'center'}}>
                            <Button mode="outlined" compact style={{flex: 1}}
                              accessibilityLabel={label + ', ' + (formatDate(date) || 'Set date')}
                              onPress={() => { Keyboard.dismiss(); setDateField(field); }}>
                              {formatDate(date) || 'Set date'}
                            </Button>
                            {!!date && <IconButton icon="close" size={16} style={{margin: 0}}
                              accessibilityLabel={'Clear ' + label}
                              onPress={() => setFieldValue(field, null, true)} />}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                  {!!errors.expiryDate && <HelperText type="error">{errors.expiryDate}</HelperText>}
                  <DateTimePickerModal
                    isVisible={!!dateField}
                    mode="date"
                    date={stockDate(values, dateField || 'adjustmentDate') || new Date()}
                    onConfirm={date => {
                      setDateField(null);
                      if (dateField) setFieldValue(dateField, date, true);
                    }}
                    onCancel={() => setDateField(null)}
                  />

                  {/* Quantity */}
                  <TextInput
                    label="Quantity"
                    mode="outlined"
                    value={values.quantity}
                    onChangeText={handleChange('quantity')}
                    onBlur={handleBlur('quantity')}
                    keyboardType="numeric"
                    style={styles.input}
                    placeholder="Enter quantity"
                    left={<TextInput.Icon icon="cube-outline" />}
                    theme={{ roundness: 12 }}
                  />
                  {errors.quantity && touched.quantity && (
                    <HelperText type="error" visible={true}>
                      {errors.quantity}
                    </HelperText>
                  )}

                  {/* Rate */}
                  <TextInput
                    label="Cost Price (optional)"
                    mode="outlined"
                    value={values.rate}
                    onChangeText={handleChange('rate')}
                    onBlur={handleBlur('rate')}
                    keyboardType="numeric"
                    style={styles.input}
                    placeholder="Enter cost price"
                    left={<TextInput.Icon icon="currency-inr" />}
                    theme={{ roundness: 12 }}
                  />
                  {errors.rate && touched.rate && (
                    <HelperText type="error" visible={true}>
                      {errors.rate}
                    </HelperText>
                  )}

                  {/* Reason */}
                  <TouchableOpacity activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Select Reason" onPress={() => { Keyboard.dismiss(); onOpenReason?.(); }}>
                    <View pointerEvents="none">
                    <TextInput
                      label="Select Reason *"
                      mode="outlined"
                      value={selectedReason?.name || ''}
                      editable={false}
                      left={<TextInput.Icon icon="file-document-outline" />}
                      right={<TextInput.Icon icon="chevron-down" />}
                      style={styles.input}
                      error={touched.reason && !!errors.reason}
                      theme={{ roundness: 12 }}
                    />
                    </View>
                  </TouchableOpacity>
                  {errors.reason && touched.reason && (
                    <HelperText type="error">{errors.reason}</HelperText>
                  )}

                  {/* Remarks */}
                  <TextInput
                    label="Remarks (Optional)"
                    mode="outlined"
                    value={values.remarks}
                    onChangeText={handleChange('remarks')}
                    onBlur={handleBlur('remarks')}
                    style={styles.input}
                    placeholder="Enter remarks"
                    multiline
                    scrollEnabled={false}
                    numberOfLines={3}
                    textAlignVertical="top"
                    left={<TextInput.Icon icon="note-text-outline" />}
                    theme={{ roundness: 12 }}
                  />
                  {errors.remarks && touched.remarks && (
                    <HelperText type="error" visible={true}>
                      {errors.remarks}
                    </HelperText>
                  )}

                  {/* Submit */}
                  <View style={styles.actions}>
                    <Button
                      mode="contained"
                      onPress={formikSubmit}
                      loading={isSubmitting}
                      disabled={isSubmitting || !canAdjustBatch(isBatchTrackingEnabled, batches, selectedId(values))}
                      style={styles.submitButton}
                      labelStyle={styles.buttonLabel}
                    >
                      {values.actionType === 'add'
                        ? 'Add Stock'
                        : 'Reduce Stock'}
                    </Button>
                  </View>
                </View>
              </>
            )}
          </Formik>
        </View>
      </BaseBottomSheet>
    );
  },
);

AdjustStockBottomSheet.displayName = 'AdjustStockBottomSheet';

export default AdjustStockBottomSheet;

const styles = StyleSheet.create({
  customHeader: {},
  titleHeader: {
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
  },
  title: {
    fontSize: 20,
    fontWeight: '600',
  },
  container: {
    // Let the form report its full height to the sheet's scroll view.
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 8,
  },
  input: {
    backgroundColor: 'transparent',
    marginBottom: 8,
  },
  actions: {
    paddingVertical: 16,
  },
  submitButton: {
    borderRadius: 10,
    height: 50,
    justifyContent: 'center',
  },
  buttonLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
});
