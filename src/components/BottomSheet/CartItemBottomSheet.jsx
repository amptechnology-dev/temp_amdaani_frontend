import React, { forwardRef, useState, useEffect, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import {
  TextInput,
  Button,
  useTheme,
  ToggleButton,
  Text,
} from 'react-native-paper';
import BaseBottomSheet from './BaseBottomSheet';
import ItemEditorModal from './ItemEditorModal';

const SNAP_POINTS = ['50%', '95%'];

// "12,5" -> "12.5", strips junk, one dot, limited decimals
const cleanDecimal = (val, maxDecimals = 2) => {
  const s = String(val).replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const [int, ...rest] = s.split('.');
  return rest.length ? `${int}.${rest.join('').slice(0, maxDecimals)}` : int;
};

const toText = n => {
  const v = Number(n);
  return Number.isFinite(v) ? String(v) : '0';
};

const appendDot = t => (t.includes('.') ? t : `${t === '' ? '0' : t}.`);

const normaliseDiscountType = raw =>
  raw === 'percentage' || raw === 'percent' ? 'percent' : 'amount';

// Always-visible "." key: many Android numeric pads hide it
const DotKey = ({ onPress }) => {
  const theme = useTheme();
  return (
    <TextInput.Icon
      icon={() => (
        <Text style={[styles.dotKey, { color: theme.colors.primary }]}>.</Text>
      )}
      onPress={onPress}
    />
  );
};

const CartItemBottomSheet = forwardRef(
  (
    { item, onUpdate, purchase, isMrpEnabled, initialSnapIndex = -1, onClose, modal = false },
    ref,
  ) => {
    const theme = useTheme();

    const [sellingPriceText, setSellingPriceText] = useState('0');
    const [purchasePriceText, setPurchasePriceText] = useState('0');
    const [mrpText, setMrpText] = useState('0');
    const [discountType, setDiscountType] = useState('amount');
    const [discountValue, setDiscountValue] = useState('0');
    const [qtyInput, setQtyInput] = useState('1');

    // Load the form whenever a different item is opened
    useEffect(() => {
      if (!item) return;

      const sp = purchase
        ? Number(item.productOriginalPrice ?? item.sellingPrice ?? 0)
        : Number(item.sellingPrice ?? item.price ?? 0);
      setSellingPriceText(toText(sp));

      if (purchase) {
        setPurchasePriceText(
          toText(item.price ?? item.lastPurchasePrice ?? item.costPrice ?? 0),
        );
      }

      setMrpText(toText(Number(item.mrp) > 0 ? item.mrp : 0));
      setQtyInput(String(item.qty || 1));

      if (purchase) {
        setDiscountType('amount');
        setDiscountValue('0');
      } else {
        const type = normaliseDiscountType(item.discountType);
        const pct = Number(item.discountPercentage ?? item.discountPercent ?? 0);
        const flat = Number(item.discountPrice ?? item.discount ?? 0);
        setDiscountType(type);
        setDiscountValue(String(type === 'percent' ? pct : flat));
      }
    }, [item, purchase]);

    const sellingPrice = parseFloat(sellingPriceText) || 0;
    const purchasePrice = parseFloat(purchasePriceText) || 0;
    const mrp = parseFloat(mrpText) || 0;
    const discountNumeric = parseFloat(discountValue) || 0;
    const qtyNumber = parseFloat(qtyInput) || 0;

    // Price after discount - derived, no extra state/effect
    const price = useMemo(() => {
      const base = purchase ? purchasePrice : sellingPrice;
      const amt =
        discountType === 'percent'
          ? (base * discountNumeric) / 100
          : discountNumeric;
      return Math.max(0, base - amt);
    }, [purchase, purchasePrice, sellingPrice, discountType, discountNumeric]);

    const isDiscountApplied = discountNumeric > 0;

    const Container = modal ? ItemEditorModal : BaseBottomSheet;
    return (
      <Container
        {...(!modal ? { ref } : {})}
        initialSnapIndex={initialSnapIndex}
        onChange={index => {
          if (index === -1) onClose?.();
        }}
        contentType="scroll"
        snapPoints={SNAP_POINTS}
        enablePanDownToClose
        title={`Edit ${item?.name || ''}`}
      >
        <View style={styles.container}>
          {/* SELLING PRICE */}
          {!purchase && (
            <TextInput
              label="Selling Price"
              value={sellingPriceText}
              onChangeText={val => setSellingPriceText(cleanDecimal(val))}
              mode="outlined"
              keyboardType="decimal-pad"
              style={styles.input}
              right={
                <DotKey onPress={() => setSellingPriceText(appendDot)} />
              }
            />
          )}

          {isMrpEnabled && (
            <TextInput
              label="MRP"
              value={mrpText}
              onChangeText={val => setMrpText(cleanDecimal(val))}
              mode="outlined"
              keyboardType="decimal-pad"
              style={styles.input}
              right={<DotKey onPress={() => setMrpText(appendDot)} />}
            />
          )}

          {/* DISCOUNT */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ToggleButton.Row
              value={discountType}
              onValueChange={val => val && setDiscountType(val)}
            >
              <ToggleButton icon="currency-inr" value="amount" />
              <ToggleButton icon="percent" value="percent" />
            </ToggleButton.Row>

            <TextInput
              label={
                discountType === 'percent' ? 'Discount (%)' : 'Discount (₹)'
              }
              value={discountValue}
              onChangeText={val => setDiscountValue(cleanDecimal(val))}
              mode="outlined"
              keyboardType="decimal-pad"
              style={{ flex: 1 }}
              outlineColor={
                isDiscountApplied ? theme.colors.primary : undefined
              }
              right={<DotKey onPress={() => setDiscountValue(appendDot)} />}
            />
          </View>

          {/* PRICE AFTER DISCOUNT */}
          <View style={styles.readonlyBlock}>
            <Text>Selling Price (after discount)</Text>
            <Text>₹ {Number(price.toFixed(2))}</Text>
          </View>

          {/* QUANTITY */}
          <TextInput
            label="Quantity"
            value={qtyInput}
            onChangeText={val => setQtyInput(cleanDecimal(val, 3))}
            mode="outlined"
            keyboardType="decimal-pad"
            style={styles.input}
            right={<DotKey onPress={() => setQtyInput(appendDot)} />}
          />

          {/* UPDATE BUTTON */}
          <Button
            mode="contained"
            disabled={qtyNumber <= 0}
            onPress={() => {
              const isPercent = discountType === 'percent';
              onUpdate({
                ...item,
                price: Number(price),
                ...(isMrpEnabled ? { mrp: Number(mrp) } : {}),
                sellingPrice: Number(sellingPrice),
                qty: qtyNumber,
                discountPrice: isPercent
                  ? (sellingPrice * discountNumeric) / 100
                  : discountNumeric,
                discountPercent: isPercent ? discountNumeric : 0,
                discountPercentage: isPercent ? discountNumeric : 0,
                discountType: isPercent ? 'percentage' : 'amount',
              });
            }}
          >
            Update
          </Button>
        </View>
      </Container>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    padding: 16,
    gap: 12,
  },
  input: {
    marginBottom: 6,
    height: 42,
  },
  readonlyBlock: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 6,
  },
  dotKey: {
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 32,
  },
});

CartItemBottomSheet.displayName = 'CartItemBottomSheet';
export default CartItemBottomSheet;
