import ItemHsnPicker from '../../components/BottomSheet/ItemHsnPicker';
import React, { useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Text, useTheme } from 'react-native-paper';
import { units } from '../../assets/data/units.json';
import { calculateSale } from '../../utils/calculateSale';
import {useAuth} from '../../context/AuthContext';
import {rememberSaleTax, saleTaxKey} from './saleTaxPreference';

const money = n => '₹' + n.toFixed(2);
const decimal = v => /^\d*\.?\d*$/.test(v);
const rounded = n => String(Number(n.toFixed(2)));
const unitNames = units.map(u => u.name);
const rates = [0, 0.25, 1, 1.5, 3, 5, 6, 12, 18, 28, 40];

export default function BillLineSheet({
  item,
  gst,
  onSave,
  onRemove,
  onClose,
  t,
}) {
  const { colors, dark } = useTheme();
  const blue = dark ? '#94c4ff' : '#1766d6';
  const [qty, setQty] = useState(String(item?.qty ?? 1));
  const [rate, setRate] = useState(String(item?.sellingPrice ?? ''));
  const [unit, setUnit] = useState(item?.unit || 'Piece');
  const [hsn, setHsn] = useState(item?.hsn || '');
  const [showHsn, setShowHsn] = useState(!!item?.hsn);
  const [inclusive, setInclusive] = useState(item ? !!item.isTaxInclusive : true);
  const {authState} = useAuth();
  const [taxChosen, setTaxChosen] = useState(false);
  const [tax, setTax] = useState(Number(item?.gstRate || 0));
  const [choice, setChoice] = useState('');
  const [discount, setDiscount] = useState({
    kind: 'unit',
    value: item?.discountPrice ?? item?.discount ?? 0,
  });
  // The sheet shows the pre-tax line discount. The sale stores it per unit in the entered rate.
  const factor = gst && inclusive ? 1 + tax / 100 : 1;
  const quantity = Number(qty) || 0;
  const price = Number(rate) || 0;
  const subtotal = (quantity * price) / factor;
  const value = Number(discount.value) || 0;
  const perUnit =
    discount.kind === 'percent'
      ? (price * value) / 100
      : discount.kind === 'amount'
      ? (value * factor) / (quantity || 1)
      : value;
  const line = {
    ...item,
    unit,
    hsn: hsn.trim(),
    qty: quantity,
    quantity,
    sellingPrice: price,
    price,
    gstRate: tax,
    isTaxInclusive: inclusive,
    discountPrice: Math.min(price, perUnit),
    discount: Math.min(price, perUnit),
    discountType: 'amount',
  };
  const result = calculateSale([line], gst, null, false);
  const invalid =
    perUnit > price + 1e-8 || (discount.kind === 'percent' && value > 100);
  const valid =
    item &&
    quantity > 0 &&
    rate !== '' &&
    Number.isFinite(Number(rate)) &&
    !invalid &&
    Number.isFinite(result.subtotal);
  const surface = {
    backgroundColor: colors.surface || 'white',
    borderColor: colors.outlineVariant || '#dae4f1',
  };
  const tint = { backgroundColor: dark ? '#1b3657' : '#eaf3ff' };
  const focus = () => setChoice('');
  function field(label, text, change, number = false, props = {}) {
    return (
      <View style={[s.field, surface]}>
        <Text style={s.label}>{label}</Text>
        <TextInput
          accessibilityLabel={label}
          style={[s.input, { color: colors.onSurface }]}
          value={text}
          keyboardType={number ? 'decimal-pad' : 'default'}
          selectTextOnFocus={number}
          onFocus={focus}
          onChangeText={v => {
            if (!number || decimal(v)) change(v);
          }}
          {...props}
        />
      </View>
    );
  }
  function toggle(key) {
    Keyboard.dismiss();
    setChoice(choice === key ? '' : key);
  }
  function select(label, text, key) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => toggle(key)}
        style={[s.field, surface]}
      >
        <Text style={s.label}>{label}</Text>
        <Text style={s.input}>{text} ▾</Text>
      </Pressable>
    );
  }
  function choices(values, change, label = String) {
    return (
      <View style={s.options}>
        {values.map(v => (
          <Pressable
            key={String(v)}
            accessibilityRole="button"
            onPress={() => {
              change(v);
              focus();
            }}
            style={[s.option, tint]}
          >
            <Text style={{ color: blue }}>{label(v)}</Text>
          </Pressable>
        ))}
      </View>
    );
  }
  function discountInput(kind, label, symbol, calculated) {
    return (
      <View style={[s.discount, surface]}>
        <Text>{symbol}</Text>
        <TextInput
          accessibilityLabel={label}
          style={[s.num, { color: colors.onSurface }]}
          keyboardType="decimal-pad"
          selectTextOnFocus
          onFocus={focus}
          value={
            discount.kind === kind
              ? discount.value
              : calculated
              ? rounded(calculated)
              : ''
          }
          onChangeText={v => {
            if (decimal(v)) setDiscount({ kind, value: v });
          }}
        />
      </View>
    );
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close item editor"
        />
        <SafeAreaView
          edges={['bottom']}
          style={[s.sheet, { backgroundColor: dark ? '#111d30' : '#f4f7fc' }]}
        >
          <View style={s.handle} />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={s.body}
          >
            <View style={s.row}>
              <Text variant="titleMedium" style={s.flex}>{item.name}</Text>
              {!showHsn && (
                <Button
                  compact
                  textColor={blue}
                  onPress={() => {
                    focus();
                    setShowHsn(true);
                  }}
                >
                  + Add HSN
                </Button>
              )}
            </View>
            {showHsn && (
              <View style={s.row}>
              {field('HSN / SAC code', hsn, setHsn, false, {
                placeholder: 'For GST invoices',
                placeholderTextColor: '#8492a7',
              })}
              <ItemHsnPicker onSelect={row => { setHsn(row.code); setTax(Number(row.gstRate)); }} />
              </View>
            )}
            <View style={s.row}>
              {field('Quantity', qty, setQty, true)}
              {select('Unit', unit, 'unit')}
            </View>
            {choice === 'unit' && choices(unitNames, setUnit)}
            <View style={s.row}>
              {field('Rate (price/unit)', rate, setRate, true)}
              {gst &&
                select(t('Tax'), inclusive ? 'With tax' : 'Without tax', 'tax')}
            </View>
            {choice === 'tax' &&
              choices([true, false], value => {
                setInclusive(value);
                setTaxChosen(true);
              }, v =>
                v ? 'With tax' : 'Without tax',
              )}
            {rate !== '' && (
              <>
                <Text style={s.label}>Totals &amp; taxes</Text>
                <View style={[s.box, surface]}>
                  <View style={s.row}>
                    <Text>Subtotal</Text>
                    <Text>{money(subtotal)}</Text>
                  </View>
                  <View style={s.row}>
                    <Text style={s.flex}>{t('Discount')}</Text>
                    {discountInput(
                      'percent',
                      'Discount percent',
                      '%',
                      price ? (perUnit / price) * 100 : 0,
                    )}
                    {discountInput(
                      'amount',
                      'Discount amount',
                      '₹',
                      (perUnit * quantity) / factor,
                    )}
                  </View>
                  {invalid && (
                    <Text style={{ color: colors.error }}>
                      Discount exceeds the item value.
                    </Text>
                  )}
                  {gst && (
                    <View style={s.row}>
                      <Text style={s.flex}>Tax %</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Tax rate"
                        style={[s.option, s.flex, tint]}
                        onPress={() => toggle('rate')}
                      >
                        <Text style={{ color: blue }}>
                          {tax ? tax + '%' : 'None'} ▾
                        </Text>
                      </Pressable>
                      <View style={[s.option, s.flex, tint]}>
                        <Text>{money(result.totalTax)}</Text>
                      </View>
                    </View>
                  )}
                  {choice === 'rate' &&
                    choices(rates, setTax, v => (v ? v + '%' : 'None'))}
                  <View style={[s.row, s.total, surface]}>
                    <Text style={s.bold}>Total amount</Text>
                    <Text style={[s.bold, { color: blue }]}>
                      {money(result.subtotal)}
                    </Text>
                  </View>
                </View>
              </>
            )}
          </ScrollView>
          <View style={s.footer}>
            <Button
              mode="contained"
              buttonColor="#1a73e8"
              contentStyle={{ height: 46 }}
              disabled={!valid}
              onPress={() => {
                if (!valid) return;
                if (gst && taxChosen) rememberSaleTax(saleTaxKey(authState?.user), inclusive);
                onSave({ ...line, total: result.subtotal });
              }}
            >
              {t('Save')}
            </Button>
            <Button
              textColor={item ? colors.error : blue}
              onPress={item ? onRemove : onClose}
            >
              {item ? 'Remove line' : 'Cancel'}
            </Button>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const s = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#08132877',
  },
  sheet: {
    maxHeight: '94%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 4,
    backgroundColor: '#b9c6d8',
    marginVertical: 11,
    alignSelf: 'center',
  },
  body: { paddingHorizontal: 16, paddingBottom: 10, gap: 9 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  field: {
    flexGrow: 1,
    flexBasis: 0,
    minHeight: 64,
    borderWidth: 1,
    borderRadius: 15,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: 'center',
  },
  input: {
    fontSize: 16,
    padding: 0,
    minHeight: 26,
    textAlignVertical: 'center',
  },
  label: {
    fontWeight: '600',
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    opacity: 0.75,
    marginBottom: 3,
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: {
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 12,
    alignItems: 'center',
  },
  flex: { flex: 1 },
  box: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
  discount: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    gap: 3,
  },
  num: { flex: 1, textAlign: 'right', fontSize: 15, minHeight: 40, padding: 0 },
  total: { borderTopWidth: 1, paddingTop: 12 },
  bold: { fontSize: 16, fontWeight: '700' },
  footer: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
});
