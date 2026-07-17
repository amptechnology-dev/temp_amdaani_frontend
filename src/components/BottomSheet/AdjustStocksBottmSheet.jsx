import React, { useState, useCallback, useEffect, useRef } from 'react';

import {
  View,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TouchableOpacity,
} from 'react-native';
import {
  TextInput,
  Button,
  Text,
  SegmentedButtons,
  useTheme,
  HelperText,
  Divider,
  IconButton,
} from 'react-native-paper';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { parseISO, format, isValid } from 'date-fns';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BaseBottomSheet from './BaseBottomSheet';
import api from '../../utils/api';
import Toast from 'react-native-toast-message';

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
    .integer('Quantity must be an integer')
    .required('Quantity is required'),
  rate: Yup.number()
    .typeError('Cost Price must be a number')
    .positive('Cost Price must be greater than 0')
    .required('Cost Price is required'),
  reason: Yup.string().nullable().required('Reason is required'),
  remarks: Yup.string()
    .max(200, 'Remarks can be up to 200 characters')
    .nullable(),
});

const SyncReasonWithFormik = ({ selectedReason, setFieldValue }) => {
  useEffect(() => {
    if (selectedReason?.id) {
      setFieldValue('reason', selectedReason.id); // ✅ passing id string
    }
  }, [selectedReason, setFieldValue]);
  return null;
};

const AdjustStockBottomSheet = React.forwardRef(
  (
    {
      productId,
      costPrice,
      onStockAdjusted,
      title = 'Adjust Stock',
      snapPoints = ['70%', '90%'],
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
    const insets = useSafeAreaInsets();
    const [isDatePickerVisible, setDatePickerVisible] = useState(false);
    const [reason, setReason] = useState('');
    const formikRef = useRef(null);

    const buildInitialValues = useCallback(
      () => ({
        actionType: initialActionType,
        adjustmentDate: new Date(),
        quantity: '',
        rate: costPrice?.toString() || '',
        reason: null,
        remarks: '',
      }),
      [initialActionType, costPrice],
    );

    const initialValues = buildInitialValues();

    // Re-runs every time openStockSheet() fires, even for the same product —
    // this is what gives each open a clean form, now that the sheet itself
    // is never unmounted.
    useEffect(() => {
      if (openSignal > 0) {
        formikRef.current?.resetForm({ values: buildInitialValues() });
      }
    }, [openSignal, buildInitialValues]);

    useEffect(() => {
      setReason(selectedReason?.id || '');
    }, [selectedReason]);

    const handleClose = useCallback(() => {
      if (ref?.current) ref.current.close();
    }, [ref]);

    const formatDate = date =>
      isValid(date) ? format(date, 'dd/MM/yyyy') : '';

    const handleSubmit = async (values, { resetForm, setSubmitting }) => {
      try {
        const formattedDate = format(values.adjustmentDate, 'yyyy-MM-dd');

        console.log('Submitting with values:', values);
        const finalQuantity =
          values.actionType === 'reduce'
            ? -Math.abs(values.quantity)
            : Math.abs(values.quantity);

        const body = {
          productId,
          quantity: finalQuantity,
          rate: Number(values.rate),
          remarks: values.remarks || '',
          transactionType: reason,
          date: formattedDate,
        };

        console.log('Submitting stock adjustment with body:', body);

        const res = await api.post('/product/adjust-stock', body);

        if (res.success) {
          Toast.show({
            type: 'success',
            text1: 'Success',
            text2: res.message || 'Stock adjusted successfully!',
          });
          await onStockAdjusted?.(res, body);
          resetForm();
          handleClose();
        } else {
          throw new Error(res.message || 'Failed to adjust stock');
        }
      } catch (error) {
        Alert.alert('Error', error.message || 'Something went wrong');
      } finally {
        setSubmitting(false);
      }
    };

    const renderHeader = (
      <View style={styles.customHeader}>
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
      </View>
    );

    return (
      <BaseBottomSheet
        ref={ref}
        title={title}
        contentType="scroll"
        headerComponent={renderHeader}
        initialSnapIndex={initialSnapIndex}
        snapPoints={snapPoints}
        keyboardBehavior="interactive"
        enablePanDownToClose={true}
        enableDismissOnClose={true}
        {...props}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <Formik
            innerRef={formikRef}
            initialValues={initialValues}
            validationSchema={validationSchema}
            onSubmit={handleSubmit}
          >
            {({
              values,
              errors,
              touched,
              setFieldValue,
              setFieldTouched,
              handleChange,
              handleBlur,
              handleSubmit: formikSubmit,
              isSubmitting,
            }) => (
              <>
                <SyncReasonWithFormik
                  selectedReason={selectedReason}
                  setFieldValue={setFieldValue}
                  setFieldTouched={setFieldTouched}
                />
                <ScrollView
                  style={styles.container}
                  contentContainerStyle={{
                    paddingBottom: insets.bottom,
                  }}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  {/* Action Type */}
                  <Text style={styles.label}>Select Action</Text>
                  <SegmentedButtons
                    value={values.actionType}
                    onValueChange={val => {
                      setFieldValue('actionType', val);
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
                        onPress={() => setDatePickerVisible(true)}
                      />
                    }
                    theme={{ roundness: 12 }}
                  />
                  {errors.adjustmentDate && touched.adjustmentDate && (
                    <HelperText type="error" visible={true}>
                      {errors.adjustmentDate}
                    </HelperText>
                  )}

                  <DateTimePickerModal
                    isVisible={isDatePickerVisible}
                    mode="date"
                    date={values.adjustmentDate || new Date()}
                    onConfirm={date => {
                      setDatePickerVisible(false);
                      setFieldValue('adjustmentDate', date);
                    }}
                    onCancel={() => setDatePickerVisible(false)}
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
                    label="Cost Price"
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
                  <TouchableOpacity activeOpacity={0.7} onPress={onOpenReason}>
                    <TextInput
                      label="Select Reason *"
                      mode="outlined"
                      value={selectedReason?.name || ''}
                      editable={false}
                      left={<TextInput.Icon icon="file-document-outline" />}
                      right={<TextInput.Icon icon="chevron-down" />}
                      pointerEvents="none"
                      style={styles.input}
                      error={touched.reason && !reason}
                      theme={{ roundness: 12 }}
                    />
                  </TouchableOpacity>
                  {touched.reason && !reason && (
                    <HelperText type="error">Reason is required</HelperText>
                  )}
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
                  <View
                    style={[
                      styles.actions,
                      { paddingBottom: insets.bottom + 16 },
                    ]}
                  >
                    <Button
                      mode="contained"
                      onPress={formikSubmit}
                      loading={isSubmitting}
                      disabled={isSubmitting}
                      style={styles.submitButton}
                      labelStyle={styles.buttonLabel}
                    >
                      {values.actionType === 'add'
                        ? 'Add Stock'
                        : 'Reduce Stock'}
                    </Button>
                  </View>
                </ScrollView>
              </>
            )}
          </Formik>
        </KeyboardAvoidingView>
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
    flex: 1,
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
