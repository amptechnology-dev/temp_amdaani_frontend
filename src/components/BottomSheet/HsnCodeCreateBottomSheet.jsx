// components/BottomSheet/AddHsnCodeBottomSheet.jsx
import React, { useState, useCallback, useMemo, useEffect } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import {
  Text,
  useTheme,
  Button,
  TextInput,
  HelperText,
  IconButton,

} from 'react-native-paper';
import BaseBottomSheet from './BaseBottomSheet';
import api from '../../utils/api';


const AddHsnCodeBottomSheet = React.forwardRef(
  (
    {
      inlineClose,
      onCreateHsnCode,
      onUpdateHsnCode,
      hsnCode = null,
      title = 'Add HSN Code',
      snapPoints = ['60%', '80%'],
      initialSnapIndex = -1,
      ...props
    },
    ref,
  ) => {
    const theme = useTheme();

    const [code, setCode] = useState('');
    const [description, setDescription] = useState('');
    const [gstRate, setGstRate] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [errors, setErrors] = useState({});

    // Common GST rates for quick selection
    const commonGstRates = useMemo(() => [0, 5, 12, 18, 28], []);

    //  If hsnCode is passed (Update mode), pre-fill fields
    useEffect(() => {
      if (hsnCode) {
        setCode(hsnCode.code || '');
        setDescription(hsnCode.description || '');
        setGstRate(hsnCode.gstRate?.toString() || '');
      } else {
        setCode('');
        setDescription('');
        setGstRate('');
      }
      setErrors({});
    }, [hsnCode]);

    // Handle close with form reset
    const handleClose = useCallback(() => {
      setCode('');
      setDescription('');
      setGstRate('');
      setErrors({});
      setIsSubmitting(false);

      inlineClose?.();
      if (ref?.current) {
        ref.current.close();
      }
    }, [ref, inlineClose]);

    // Validation
    const validateForm = useCallback(() => {
      const newErrors = {};

      // Code validation
      if (!code.trim()) {
        newErrors.code = 'HSN code is required';
      } else if (!/^\d+$/.test(code.trim())) {
        newErrors.code = 'HSN code must contain only numbers';
      }

      // GST Rate validation
      if (gstRate.trim() === '') {
        newErrors.gstRate = 'GST rate is required';
      } else {
        const rate = Number(gstRate);
        if (isNaN(rate)) {
          newErrors.gstRate = 'GST rate must be a valid number';
        } else if (rate < 0 || rate > 100) {
          newErrors.gstRate = 'GST rate must be between 0 and 100';
        }
      }

      setErrors(newErrors);
      return Object.keys(newErrors).length === 0;
    }, [code, gstRate]);

    //  Handle Submit (Add or Update)
    const handleSubmit = useCallback(async () => {
      if (!validateForm()) {
        return;
      }

      setIsSubmitting(true);

      try {
        const payload = {
          code: code.trim(),
          description: description.trim(),
          gstRate: Number(gstRate),
        };

        const res = hsnCode
          ? await api.put('/hsncode/id/' + hsnCode._id, payload)
          : await api.post('/hsncode', payload);
        if (!res?.success || !res.data?.code) {
          throw new Error(res?.message || 'Unable to save HSN code.');
        }
        const apply = hsnCode ? onUpdateHsnCode : onCreateHsnCode;
        await apply?.(res.data);
        handleClose();
      } catch (error) {
        setErrors({ submit: error?.response?.data?.message || error?.message || 'Unable to save HSN code.' });
      } finally {
        setIsSubmitting(false);
      }
    }, [
      hsnCode,
      code,
      description,
      gstRate,
      validateForm,
      onCreateHsnCode,
      onUpdateHsnCode,
      handleClose,
    ]);

    // Handle GST rate chip selection
    const handleGstRateSelect = useCallback(rate => {
      setGstRate(rate.toString());
    }, []);

    // Form validation state
    const isFormValid =
      code.trim().length >= 4 &&
      gstRate.trim() !== '';

    // Header component
    const renderHeader = useMemo(
      () => (
        <View style={styles.customHeader}>
          <View style={styles.titleHeader}>
            <Text style={[styles.title, { color: theme.colors.onSurface }]}>
              {hsnCode ? 'Edit HSN Code' : title}
            </Text>
            <IconButton
              accessibilityLabel="Close" icon="close" disabled={isSubmitting}
              size={24}
              iconColor={theme.colors.onSurface}
              onPress={handleClose}
              style={styles.closeButton}
            />
          </View>


        </View>
      ),
      [theme, title, handleClose, hsnCode, isSubmitting],
    );

    // Form content component
    const FormContent = useMemo(
      () => (
        <View style={styles.form}>
            <TextInput
              label="HSN Code *"
              mode="outlined"
              value={code}
              onChangeText={setCode}
              maxLength={30}
              style={[styles.input, {backgroundColor: theme.colors.surface}]}
              theme={{ roundness: 12 }}
              contentStyle={styles.inputContent}
              dense
              placeholder="Enter HSN code"
              keyboardType="numeric"
              error={!!errors.code}
              disabled={isSubmitting}
            />
            {!!errors.code && <HelperText type="error">{errors.code}</HelperText>}

            <TextInput
              label="Description (optional)"
              mode="outlined"
              value={description}
              onChangeText={setDescription}
              style={[styles.input, {backgroundColor: theme.colors.surface}]}
              theme={{ roundness: 12 }}
              contentStyle={styles.inputContent}
              dense
              placeholder="Enter product description"
              multiline
              numberOfLines={2}
              maxLength={200}
              error={!!errors.description}
              disabled={isSubmitting}
            />
            {!!errors.description && <HelperText type="error">{errors.description}</HelperText>}



            <TextInput
              label="GST Rate (%) *"
              mode="outlined"
              value={gstRate}
              onChangeText={setGstRate}
              style={[styles.input, {backgroundColor: theme.colors.surface}]}
              theme={{ roundness: 12 }}
              contentStyle={styles.inputContent}
              dense
              placeholder="Enter GST rate"
              keyboardType="decimal-pad"
              error={!!errors.gstRate}
              disabled={isSubmitting}
            />
            {!!errors.gstRate && <HelperText type="error">{errors.gstRate}</HelperText>}

            <View style={styles.chipsRow}>
              {commonGstRates.map(rate => {
                const selected = gstRate === String(rate);
                return (
                  <Pressable
                    key={rate}
                    accessibilityRole="button"
                    accessibilityState={{selected}}
                    disabled={isSubmitting}
                    onPress={() => handleGstRateSelect(rate)}
                    style={({pressed}) => [
                      styles.rate,
                      {
                        borderColor: selected ? theme.colors.primary : theme.colors.outlineVariant,
                        backgroundColor: selected ? theme.colors.primary : theme.colors.surface,
                        opacity: pressed ? 0.7 : 1,
                      },
                    ]}>
                    <Text variant="labelMedium" style={{color: selected ? theme.colors.onPrimary : theme.colors.onSurface}}>
                      {rate}%
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {hsnCode && <Text variant="bodySmall">This updates the saved HSN code for your store.</Text>}
            {errors.submit && <HelperText type="error">{errors.submit}</HelperText>}
            <View style={styles.actions}>
              <Button
                mode="contained"
                onPress={handleSubmit}
                disabled={!isFormValid || isSubmitting}
                loading={isSubmitting}
                style={styles.createButton}
                contentStyle={styles.buttonContent}
              >
                {isSubmitting
                  ? hsnCode
                    ? 'Updating...'
                    : 'Creating...'
                  : hsnCode
                  ? 'Update HSN Code'
                  : 'Create HSN Code'}
              </Button>
            </View>
        </View>
      ),
      [
        hsnCode,
        code,
        description,
        gstRate,
        errors,
        isSubmitting,
        isFormValid,
        handleSubmit,
        theme,
        commonGstRates,
        handleGstRateSelect,
      ],
    );

    if (inlineClose) {
      return (
        <>
          {renderHeader}
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {FormContent}
          </ScrollView>
        </>
      );
    }

    return (
      <BaseBottomSheet
        ref={ref}
        title={title}
        contentType="scroll"
        keepKeyboardOnScroll
        headerComponent={renderHeader}
        initialSnapIndex={initialSnapIndex}
        snapPoints={snapPoints}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        enablePanDownToClose={true}
        enableDismissOnClose={true}
        {...props}
      >
        {FormContent}
      </BaseBottomSheet>
    );
  },
);

const styles = StyleSheet.create({
  customHeader: {paddingTop: 8},
  titleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 8,
  },
  title: {flex: 1, fontSize: 16, fontWeight: '600'},
  closeButton: {margin: 0},
  form: {paddingHorizontal: 16, paddingTop: 4, paddingBottom: 16, gap: 10},
  input: {minHeight: 44},
  inputContent: {fontSize: 14},
  chipsRow: {flexDirection: 'row', gap: 6},
  rate: {flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 20, borderWidth: 1},
  actions: {marginTop: 4},
  createButton: {borderRadius: 24},
  buttonContent: {minHeight: 44},
});

AddHsnCodeBottomSheet.displayName = 'AddHsnCodeBottomSheet';

export default AddHsnCodeBottomSheet;
