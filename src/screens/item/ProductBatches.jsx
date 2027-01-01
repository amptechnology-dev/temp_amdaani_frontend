import Reanimated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { generateBatchNumber } from '../../utils/batchNumber';
import React, { useState } from 'react';
import { Keyboard, StyleSheet, TouchableOpacity, View } from 'react-native';
import {
  Button,
  IconButton,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { taxRates } from '../../assets/data/gstRates.json';
import { batchErrors } from '../../utils/productBatches';

import { useBottomSheet } from '../../hook/useBottomSheet';
import TaxRateSelectorBottomSheet from '../../components/BottomSheet/TaxRateSelectorBottomSheet';

const withTax = { label: 'With tax', value: true };
const withoutTax = { label: 'Without tax', value: false };
const reveal = FadeIn.duration(200);
const shift = LinearTransition.duration(300);
const displayDate = value => value.split('-').reverse().join('/');
const dateKey = date =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0'))
    .join('-');

function BatchRow({
  row,
  index,
  errors,
  update,
  remove,
  requireMrp,
  Segmented,
  pricingStyles,
  openRate,
  quantityLabel = 'Opening Stock Qty',
  requiredLabel,
}) {
  const [picker, setPicker] = useState(null);
  const { colors } = useTheme();
  const field = (key, label, right, options, selection) => (
    <View style={key === 'quantity' ? s.qty : key === 'mrp' ? s.flex : s.fullField}>
      <TextInput
        mode="outlined"
        label={key === 'purchasePrice' ? undefined : label}
        accessibilityLabel={key === 'purchasePrice' ? label : undefined}
        placeholder={key === 'purchasePrice' ? '0.00' : undefined}
        style={pricingStyles.input}
        theme={{ roundness: 12 }}
        contentStyle={
          options ? { paddingRight: key === 'discount' ? 90 : 190 } : undefined
        }
        value={row[key]}
        keyboardType={key === 'batchNo' ? 'default' : 'decimal-pad'}
        onChangeText={value => update(key, value)}
        right={right}
        error={!!errors[key]}
      />
      {options && (
        <View style={[pricingStyles.inField, key === 'purchasePrice' && pricingStyles.noFloatingLabel]}>
          <Segmented inline
            options={options}
            value={row[selection]}
            onChange={value => update(selection, value)}
          />
        </View>
      )}
      {!!errors[key] && <Text style={s.error}>{errors[key]}</Text>}
    </View>
  );
  function rateField(key, label) {
    return (
      <View>
        <TextInput
          mode="outlined"
          editable={false}
          label={label}
          value={row[key] ? row[key] + '% GST' : 'None'}
          right={<TextInput.Icon icon="menu-down" />}
          style={pricingStyles.input}
          theme={{ roundness: 12 }}
        />
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          accessibilityRole="button"
          accessibilityLabel={'Select ' + label + ' for batch ' + (index + 1)}
          onPress={() => openRate(row, key)}
        />
      </View>
    );
  }
  return (
    <Reanimated.View entering={reveal} layout={shift} style={[s.batch, index > 0 && s.batchGap]}>
      <View style={s.row}>
        <Text variant="titleSmall" style={s.flex}>
          Batch {index + 1}
        </Text>
        {!row.existing && <IconButton
          icon="trash-can-outline"
          size={20}
          iconColor={colors.error}
          accessibilityLabel={'Remove batch ' + (index + 1)}
          onPress={remove}
          style={s.flush}
        />}
      </View>
      {field(
        'batchNo',
        'Batch no. (auto if blank)',
        <TextInput.Icon
          icon="auto-fix"
          accessibilityLabel="Generate batch number"
          onPress={() => update('batchNo', generateBatchNumber())}
        />,
      )}
      <View style={s.row}>
        {['mfgDate', 'expiryDate'].map(key => (
          <View style={s.flex} key={key}>
            <Text variant="labelMedium">
              {key === 'mfgDate' ? 'Manufactured' : 'Expiry date'}
            </Text>
            <Button
              compact
              mode="outlined"
              icon={row[key] ? undefined : 'calendar-outline'}
              onPress={() => {
                Keyboard.dismiss();
                setPicker(key);
              }}
            >
              {displayDate(row[key]) || 'Set date'}
            </Button>
          </View>
        ))}
      </View>
      {!!errors.expiryDate && <Text style={s.error}>{errors.expiryDate}</Text>}
      {picker && (
        <DateTimePickerModal
          isVisible
          mode="date"
          date={row[picker] ? new Date(row[picker] + 'T12:00:00') : new Date()}
          onCancel={() => setPicker(null)}
          onConfirm={date => {
            setPicker(null);
            update(picker, dateKey(date));
          }}
        />
      )}
      {!!(row.mfgDate || row.expiryDate) && (
        <Button
          compact
          onPress={() => {
            update('mfgDate', '');
            update('expiryDate', '');
          }}
        >
          Clear dates
        </Button>
      )}
      <View style={s.row}>
        {field('quantity', requiredLabel(quantityLabel))}
        {field('mrp', requireMrp ? requiredLabel('MRP') : 'MRP')}
      </View>
      <View style={s.price}>
        {field(
          'sellingPrice',
          requiredLabel('Sales Price'),
          undefined,
          [withTax, withoutTax],
          'isTaxInclusive',
        )}
        {rateField('gstRate', 'GST Rate')}
        {field(
          'discount',
          'Discount on Sale Price',
          undefined,
          [
            { label: '₹', value: 'amount' },
            { label: '%', value: 'percentage' },
          ],
          'discountType',
        )}
        <Text variant="labelMedium">
          Purchase Price <Text style={{color: colors.onSurfaceVariant}}>(Optional)</Text>
        </Text>
        {field(
          'purchasePrice',
          'Purchase Price (Optional)',
          undefined,
          [withTax, withoutTax],
          'isPurchaseTaxInclusive',
        )}
        {rateField('purchaseGstRate', 'Purchase GST Rate')}
      </View>
    </Reanimated.View>
  );
}

export default function ProductBatches({
  rows,
  setRows,
  requireMrp,
  submitted,
  Segmented,
  pricingStyles,
  quantityLabel = 'Opening Stock Qty',
  requiredLabel,
  dropdownGroup,
}) {
  const rateSheet = useBottomSheet();
  const [target, setTarget] = useState(null);
  function openRate(row, field) {
    Keyboard.dismiss();
    setTarget({ key: row.key, field, rate: row[field] });
    rateSheet.present();
  }
  const errors = submitted ? batchErrors(rows, requireMrp) : [];
  function add() {
    const last = rows[rows.length - 1];
    setRows([
      ...rows,
      {
        ...last,
        existing: false,
        _id: undefined,
        key: last.key + 1,
        batchNo: '',
        mfgDate: '',
        expiryDate: '',
        quantity: '',
      },
    ]);
  }
  return (
    <>
      {rows.map((row, index) => (
        <BatchRow
          Segmented={Segmented}
          pricingStyles={pricingStyles}
          quantityLabel={quantityLabel} requiredLabel={requiredLabel}
          openRate={openRate}
          key={row.key}
          row={row}
          index={index}
          errors={errors[index] || {}}
          requireMrp={requireMrp}
          remove={() => setRows(rows.filter(r => r.key !== row.key))}
          update={(key, value) =>
            setRows(prev =>
              prev.map(r => (r.key === row.key ? { ...r, [key]: value } : r)),
            )
          }
        />
      ))}
      <Button icon="plus" onPress={add}>
        Add another batch
      </Button>
      <TaxRateSelectorBottomSheet
        lazyMount
        unmountOnClose
        exclusiveGroup={dropdownGroup}
        ref={rateSheet.bottomSheetRef}
        selectedTaxRate={taxRates.find(
          rate => rate.id === 'gst_' + target?.rate,
        )}
        onTaxRateSelect={rate => {
          if (target)
            setRows(prev =>
              prev.map(row =>
                row.key === target.key
                  ? { ...row, [target.field]: Number(rate?.rate || 0) }
                  : row,
              ),
            );
          rateSheet.close();
        }}
      />
    </>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qty: { flex: 1.65, minWidth: 0 },
  flex: { flex: 1, minWidth: 0 },
  fullField: { alignSelf: 'stretch', flexShrink: 0 },
  flush: { margin: 0 },
  batchGap: { marginTop: 12 },
  batch: {
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#dce8fa',
    gap: 8,
  },
  price: { borderTopWidth: 1, borderColor: '#edf1f7', paddingTop: 6 },
  error: { color: '#bd2532', fontSize: 12 },
});
