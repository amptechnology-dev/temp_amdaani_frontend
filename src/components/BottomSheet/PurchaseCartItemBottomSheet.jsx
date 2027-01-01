import Segmented from '../ItemSegmented';
import PurchaseBatchPicker from '../../screens/Purchase/PurchaseBatchPicker';
import {batchDetailDraft, batchDetailPatch} from '../../utils/purchaseFields';
import BatchDatesField from '../BatchDatesField';
import BarcodePreview from '../../screens/item/BarcodePreview';
import { generateBatchNumber } from '../../utils/batchNumber';
import { isService } from '../../utils/itemType';
import React, {
  forwardRef,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import { View, StyleSheet, TouchableOpacity, Keyboard, TextInput as NativeInput } from 'react-native';
import {
  TextInput,
  Button,
  useTheme,
  Text,
  Icon,
  IconButton,
} from 'react-native-paper';
import { Modal, Pressable, KeyboardAvoidingView, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import KeyboardSheetScroll from './KeyboardSheetScroll';
import PurchaseBarcodeField from '../PurchaseBarcodeField';
import { useAuth } from '../../context/AuthContext';
import HsnCodeSelectorBottomSheet from './HsnCodeSelectorBottomSheet';
import AddHsnCodeBottomSheet from './HsnCodeCreateBottomSheet';
import { useBottomSheet } from '../../hook/useBottomSheet';

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Always return a clean 2-decimal string from any number */
const toFixed2 = (val) => parseFloat(Number(val || 0).toFixed(2)).toString();

/** Clamp input text to max 2 decimal digits, digits + single dot only */
const clampDecimal = (txt) => {
  const digits = txt.replace(/[^0-9.]/g, '');
  const parts = digits.split('.');
  return parts.length > 1 ? parts[0] + '.' + parts[1].slice(0, 2) : parts[0];
};

function ItemField({label, children, containerStyle, ...props}) {
  const input = useRef(null);
  const {colors} = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <Pressable accessible={false} onPress={() => input.current?.focus()} style={[styles.field, containerStyle, {backgroundColor: colors.surface,
      borderColor: focused ? colors.primary : colors.outlineVariant}]}>
      <Text style={[styles.caption, {color: colors.onSurfaceVariant}]}>{label}</Text>
      {children || <NativeInput ref={input} {...props} accessibilityLabel={label}
        selectTextOnFocus style={[styles.value, {color: colors.onSurface}]}
        onFocus={() => setFocused(true)}
        onBlur={event => {setFocused(false); props.onBlur?.(event);}} />}
    </Pressable>
  );
}

function PricingInput({label, symbol, value, onChange}) {
  const {colors} = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.pricingInput, {
      borderColor: focused ? colors.primary : colors.outlineVariant,
    }]}>
      <Text style={{color: focused ? colors.primary : colors.onSurfaceVariant}}>{symbol}</Text>
      <NativeInput accessibilityLabel={label} keyboardType="decimal-pad"
        selectTextOnFocus value={value} placeholder="0" placeholderTextColor={colors.onSurfaceVariant}
        style={[styles.pricingValue, {color:colors.onSurface}]}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onChangeText={text => {
          const clean = clampDecimal(text);
          const next = clean === '.' ? '0.' : clean;
          if (symbol !== '%' || Number(next) <= 100) onChange(next);
        }} />
    </View>
  );
}

function PriceCard({title, rate, setRate, text, setText, editable = true,
  tax, setTax, gst, setGst, kind, setKind, discount, setDiscount, net}) {
  const {colors} = useTheme();
  const included = tax?.id === 'with_tax';
  const percentage = kind === 'percent';
  const amountText = percentage && discount !== '' ? toFixed2(rate * Number(discount) / 100) : discount;
  const percentText = percentage ? discount
    : rate > 0 && discount !== '' ? toFixed2(Number(discount) * 100 / rate) : '';
  const changeDiscount = (type, value) => {
    setKind(type);
    setDiscount(value);
  };
  return (
    <View style={styles.group}>
      <Text style={[styles.caption, {color:colors.onSurfaceVariant}]}>{title} pricing</Text>
      <View style={[styles.priceRow, styles.rateRow]}>
        <ItemField containerStyle={styles.rateField} label={title + ' price'} value={text} editable={editable} placeholder="0.00" placeholderTextColor={colors.onSurface}
          keyboardType="decimal-pad" onChangeText={value => {
            const clean = clampDecimal(value);
            setText(clean);
            setRate(parseFloat(clean) || 0);
          }} onBlur={() => {
            setRate(Number(rate.toFixed(2)));
            setText(rate.toFixed(2));
          }} />
        <View style={styles.taxToggle}>
          <Segmented
            compact
            options={[
              {label: 'With GST', value: true},
              {label: 'Without GST', value: false},
            ]}
            value={included}
            onChange={next => setTax(next ? withTaxOption : defaultTaxOption)}
          />
        </View>
      </View>
      <View style={[styles.panel,{backgroundColor:colors.surface,borderColor:colors.outlineVariant}]}>
        <View style={styles.priceRow}>
          <Text style={styles.column}>Discount</Text>
          <PricingInput label={title + ' discount in rupees'} symbol={'\u20b9'}
            value={amountText} onChange={v => changeDiscount('amount', v)} />
          <PricingInput label={title + ' discount percentage'} symbol="%"
            value={percentText} onChange={v => changeDiscount('percent', v)} />
        </View>
        <View style={styles.priceRow}>
          <Text style={styles.column}>GST</Text>
          <View style={styles.column} />
          <PricingInput label={title + ' GST percentage'} symbol="%"
            value={gst?.input ?? String(gst?.rate ?? '')}
            onChange={input => setGst(input ? {input, rate:Number(input), label:input + '% GST'} : null)} />
        </View>
        <View style={[styles.netRow,{borderTopColor:colors.outlineVariant}]}>
          <Text style={styles.net}>Net price per unit</Text>
          <Text style={[styles.net,{color:colors.primary}]}>₹{net.toFixed(2)}</Text>
        </View>
      </View>
    </View>
  );
}

/** Read-only info row */
const InfoRow = ({ label, value, theme }) => (
  <View
    style={[styles.infoRow, { backgroundColor: theme.colors.surfaceVariant }]}
  >
    <Text style={[styles.infoLabel, { color: theme.colors.onSurfaceVariant }]}>
      {label}
    </Text>
    <Text style={[styles.infoValue, { color: theme.colors.onSurface }]}>
      {value}
    </Text>
  </View>
);

// ─── Component ───────────────────────────────────────────────────────────────

const defaultTaxOption = { id: 'without_tax', label: 'Exclude Tax' };
const withTaxOption = { id: 'with_tax', label: 'Include Tax' };

function DetailsRow({title, icon, expanded, toggle, summary, children}) {
  const {colors} = useTheme();
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{expanded}}
        onPress={toggle} style={styles.detailHeader}>
        <Icon source={icon} size={19} color={colors.primary} />
        <Text variant="labelLarge">{title}</Text>
        <Text numberOfLines={1} style={{flex:1,textAlign:'right',fontSize:12,color:colors.onSurfaceVariant}}>{summary}</Text>
        <Icon source={expanded ? 'minus' : 'plus'} size={20} color={colors.primary} />
      </Pressable>
      {expanded && <View style={styles.detailBody}>{children}</View>}
    </View>
  );
}

const PurchaseCartItemBottomSheet = forwardRef(
  ({ item, onUpdate, purchase, openBatch = false, isEditMode = false }, ref) => {
    const theme = useTheme();
    const { isBatchTrackingEnabled, authState } = useAuth();
    const showBarcode = purchase && isBatchTrackingEnabled && !!item && !isService(item);
    const showBatch = showBarcode || (purchase && !!item && !isService(item) &&
      authState?.user?.store?.settings?.batchNumberTracking === true);
    const [visible, setVisible] = useState(false);
    const [batchExpanded, setBatchExpanded] = useState(false);
    const [barcodeExpanded, setBarcodeExpanded] = useState(false);
    const [existing, setExisting] = useState('');
    const [selectedSale, setSelectedSale] = useState(null);
    const [batchChanged, setBatchChanged] = useState(false);
    const [dates, setDates] = useState({});
    const [batchNo, setBatchNo] = useState('');
    const [barcode, setBarcode] = useState('');
    const [barcodeBusy, setBarcodeBusy] = useState(false);

    // ── HSN Code state ─────────────────────────────────────────────────────
    const [selectedHsnCode, setSelectedHsnCode] = useState(null);
    const [hsnCodeText, setHsnCodeText] = useState('');
    const [hsnCodeRefreshKey, setHsnCodeRefreshKey] = useState(0);

    const hsnSelectorSheet = useBottomSheet();
    const [addingHsn, setAddingHsn] = useState(false);
    const closeHsn = useCallback(() => setAddingHsn(false), []);
    const openHsn = () => {
      Keyboard.dismiss();
      setAddingHsn(true);
    };

    // ── Selling Price ──────────────────────────────────────────────────────
    const [sellingPrice, setSellingPrice] = useState(0);
    const [sellingPriceText, setSellingPriceText] = useState('0.00');

    // ── Purchase Price (raw costPrice, before discount) ────────────────────
    const [purchasePrice, setPurchasePrice] = useState(0);
    const [purchasePriceText, setPurchasePriceText] = useState('0.00');

    // ── MRP ───────────────────────────────────────────────────────────────
    const [mrp, setMrp] = useState('');

    // ── Tax options ────────────────────────────────────────────────────────
    const [taxOption, setTaxOption] = useState(defaultTaxOption);
    const [taxRate, setTaxRate] = useState(null);
    const [purchaseTaxOption, setPurchaseTaxOption] =
      useState(defaultTaxOption);
    const [purchaseTaxRate, setPurchaseTaxRate] = useState(null);

    // ── Selling discount ───────────────────────────────────────────────────
    // Internal format: 'amount' | 'percent'  (NOT 'percentage')
    const [sellDiscountType, setSellDiscountType] = useState('amount');
    const [sellDiscountValue, setSellDiscountValue] = useState('0');
    const [finalSellingPrice, setFinalSellingPrice] = useState(0);

    // ── Purchase discount ──────────────────────────────────────────────────
    // Internal format: 'amount' | 'percent'  (NOT 'percentage')
    const [discountType, setDiscountType] = useState('amount');
    const [discountValue, setDiscountValue] = useState('0');

    // ── Price after purchase discount (display only) ───────────────────────
    const [price, setPrice] = useState(0);

    // ── Quantity ───────────────────────────────────────────────────────────
    const [lineName, setLineName] = useState('');
    const canRename = purchase && !!item && !isService(item);
    const sourceName = item?._originalName ?? item?._catalogueName ?? item?.name ?? '';
    const replacing = canRename && lineName.trim() !== sourceName.trim();
    const needsPrice = purchase;
    const missingPrice = needsPrice && (!(sellingPrice > 0) ||
      (!(purchasePrice > 0) && !(item?._originalRate === 0 && purchasePrice === 0)));
    const [unit, setUnit] = useState('Piece');
    const [checkingStock, setCheckingStock] = useState(false);
    const [stockError, setStockError] = useState('');
    const [qtyInput, setQtyInput] = useState('1');
    const qtyNumber = Number(qtyInput) || 0;

    // ── Sync ALL fields when item changes ─────────────────────────────────
    useEffect(() => {
      if (!item || !visible) return;
      setBatchExpanded(openBatch);
      setBarcodeExpanded(false);
      setBatchChanged(false);
      setSelectedSale(null);
      setExisting(item._existingBatch ?? item.batchNo ?? item.batch?.batchNo ?? '');
      setLineName(item.name || '');
      setUnit(item.unit || 'Piece');
      setDates({mfgDate: item.mfgDate, expiryDate: item.expiryDate});
      setBatchNo(String(item.batchNo ?? item.batch?.batchNo ?? ''));
      setBarcode(item.barcode ?? item.barcodes?.[0] ?? '');

      // ── 1. Purchase price ─────────────────────────────────────────────────
      const pp = parseFloat(
        Number(
          item.costPrice > 0
            ? item.costPrice
            : item.price > 0
            ? item.price
            : item.lastPurchasePrice ?? 0,
        ).toFixed(2),
      );
      setPurchasePrice(pp);
      setPurchasePriceText(item.costPrice === '' ? '0.00' : toFixed2(pp));

      // ── 2. Selling price ──────────────────────────────────────────────────
      const sp = parseFloat(
        Number(
          item.productOriginalPrice > 0
            ? item.productOriginalPrice
            : item.sellingPrice > 0
            ? item.sellingPrice
            : !purchase && item.price > 0
            ? item.price
            : 0,
        ).toFixed(2),
      );
      setSellingPrice(sp);
      setSellingPriceText(item.sellingPrice === '' ? '0.00' : toFixed2(sp));
      setSellingPrice(sp);
      setSellingPriceText(item.sellingPrice === '' ? '0.00' : toFixed2(sp));

      // ── 3. MRP ────────────────────────────────────────────────────────────
      setMrp(String(item.mrp || ''));

      // ── 4. Quantity ───────────────────────────────────────────────────────
      setStockError('');
      setQtyInput(String(item.qty || 1));

      // ── 5. Purchase discount ──────────────────────────────────────────────
      // DB saves purchaseDiscountType as 'percentage' | 'amount'
      // Bottom sheet uses 'percent' | 'amount' internally — normalize here
      const rawPurchaseDiscType = item.purchaseDiscountType || 'amount';
      const normPurchaseDiscType =
        rawPurchaseDiscType === 'percentage' ? 'percent' : rawPurchaseDiscType;

      let pdRaw = 0;
      if (normPurchaseDiscType === 'percent') {
        // Read the % number — purchaseDiscountPercentage is the input value
        pdRaw = Number(
          item.purchaseDiscountPercentage ?? item.purchaseDiscountPercent ?? 0,
        );
      } else {
        // Read flat ₹ amount — purchaseDiscount is the calculated flat value
        pdRaw = Number(
          item.purchaseDiscount ?? item.purchaseDiscountAmount ?? 0,
        );
      }

      setDiscountType(normPurchaseDiscType);
      setDiscountValue(item.purchaseDiscount === '' ? '' : toFixed2(pdRaw));

      const pdAmt =
        normPurchaseDiscType === 'percent' ? (pp * pdRaw) / 100 : pdRaw;
      setPrice(parseFloat(Math.max(0, pp - pdAmt).toFixed(2)));

      // ── 6. Selling discount ───────────────────────────────────────────────────
      // Priority: discountType (DB field) > sellDiscountType (may be stale)
      const rawSellDiscType =
        item.discountType || item.sellDiscountType || 'amount';

      const normSellDiscType =
        rawSellDiscType === 'percentage' ? 'percent' : rawSellDiscType;

      let sdRaw = 0;

      if (normSellDiscType === 'percent') {
        sdRaw = Number(
          item.discountPercentage > 0
            ? item.discountPercentage
            : item.discountPercent > 0
            ? item.discountPercent
            : item.sellDiscountPercent > 0
            ? item.sellDiscountPercent
            : 0,
        );
      } else {
        // FIX: Read ALL possible flat amount fields, pick first non-zero
        // discountPrice from DB after refresh, sellDiscount from onUpdate after first add
        sdRaw = Number(
          item.sellDiscount > 0
            ? item.sellDiscount
            : item.discountPrice > 0
            ? item.discountPrice
            : item.purchaseDiscount > 0 && !purchase // fallback for sales-only mode
            ? 0
            : 0,
        );
      }

      setSellDiscountType(normSellDiscType);
      setSellDiscountValue(item.discountPrice === '' ? '' : toFixed2(sdRaw));

      const sdAmt = normSellDiscType === 'percent' ? (sp * sdRaw) / 100 : sdRaw;
      setFinalSellingPrice(parseFloat(Math.max(0, sp - sdAmt).toFixed(2)));

      // ── 7. HSN / GST ──────────────────────────────────────────────────────
      const purchaseGst = Number(item.purchaseGstRate ?? item.gstRate ?? 0);
      const sellingGst = Number(item.gstRate ?? item.purchaseGstRate ?? 0);

      if (item.hsn) {
        setHsnCodeText(item.hsn);
        setSelectedHsnCode({ code: item.hsn, gstRate: purchaseGst });
      } else {
        setHsnCodeText('');
        setSelectedHsnCode(null);
      }

      // ── 8. Purchase tax inclusive flag ────────────────────────────────────
      // ✅ FIX: ONLY read isPurchaseTaxInclusive — NEVER fall back to isTaxInclusive
      //         isTaxInclusive is the SELLING side flag and must not affect purchase
      const purchaseTaxInclusive = item.isPurchaseTaxInclusive === true;

      if (purchaseGst > 0) {
        setPurchaseTaxRate({ rate: purchaseGst, label: `${purchaseGst}% GST` });
      } else {
        setPurchaseTaxRate(null);
      }
      setPurchaseTaxOption(
        purchaseTaxInclusive ? withTaxOption : defaultTaxOption,
      );

      // ── 9. Selling tax inclusive flag ─────────────────────────────────────
      // isTaxInclusive is strictly the selling-side flag
      const sellingTaxInclusive = item.isTaxInclusive === true;

      if (sellingGst > 0) {
        setTaxRate({ rate: sellingGst, label: `${sellingGst}% GST` });
      } else {
        setTaxRate(null);
      }
      setTaxOption(sellingTaxInclusive ? withTaxOption : defaultTaxOption);
    }, [item, purchase, visible, openBatch]);

    // ── Recompute price after purchase discount whenever inputs change ─────
    useEffect(() => {
      const base = Number(purchasePrice || 0);
      const value = Number(discountValue) || 0;
      const disc = discountType === 'percent' ? (base * value) / 100 : value;
      setPrice(parseFloat(Math.max(0, base - disc).toFixed(2)));
    }, [discountValue, discountType, purchasePrice]);

    // ── Recompute final selling price ──────────────────────────────────────
    useEffect(() => {
      if (!purchase) return;
      const base = Number(sellingPrice || 0);
      const value = Number(sellDiscountValue) || 0;
      const disc =
        sellDiscountType === 'percent' ? (base * value) / 100 : value;
      setFinalSellingPrice(parseFloat(Math.max(0, base - disc).toFixed(2)));
    }, [sellDiscountValue, sellDiscountType, sellingPrice, purchase]);

    // ── HSN select handler ─────────────────────────────────────────────────
    const handleHsnCodeSelect = useCallback(
      (hsnCode) => {
        if (!hsnCode) {
          setSelectedHsnCode(null);
          setHsnCodeText('');
          setPurchaseTaxRate(null);
          setTaxRate(null);
          hsnSelectorSheet.close();
          return;
        }

        setSelectedHsnCode(hsnCode);
        setHsnCodeText(hsnCode.code);

        if (hsnCode.gstRate && Number(hsnCode.gstRate) > 0) {
          const rate = {
            rate: Number(hsnCode.gstRate),
            label: `${hsnCode.gstRate}% GST`,
          };
          setPurchaseTaxRate(rate);
          setPurchaseTaxOption(defaultTaxOption);
          setTaxRate(rate);
          setTaxOption(defaultTaxOption);
        } else {
          setPurchaseTaxRate(null);
          setPurchaseTaxOption(defaultTaxOption);
          setTaxRate(null);
          setTaxOption(defaultTaxOption);
        }

        hsnSelectorSheet.close();
      },
      [hsnSelectorSheet],
    );

    // ── HSN create handler ─────────────────────────────────────────────────
    const handleHsnCodeCreated = useCallback(
      (newHsn) => {

        setSelectedHsnCode(newHsn);
        setHsnCodeText(newHsn.code);

        if (newHsn.gstRate && Number(newHsn.gstRate) > 0) {
          const rate = {
            rate: Number(newHsn.gstRate),
            label: `${newHsn.gstRate}% GST`,
          };
          setPurchaseTaxRate(rate);
          setPurchaseTaxOption(defaultTaxOption);
          setTaxRate(rate);
          setTaxOption(defaultTaxOption);
        } else {
          setPurchaseTaxRate(null);
          setPurchaseTaxOption(defaultTaxOption);
          setTaxRate(null);
          setTaxOption(defaultTaxOption);
        }

        setHsnCodeRefreshKey(Date.now());
      },
      [],
    );

    const discountNumeric = Number(discountValue) || 0;
    const sheetColor = {backgroundColor: theme.dark ? theme.colors.background : '#F4F7FB'};

    const selectBatch = batch => {
      const next = batchDetailDraft({...item, barcode}, batch, isEditMode);
      setSelectedSale(batch ? next : null);
      setExisting(batch?.batchNo || '');
      setBatchChanged(true);
      setBatchNo(next.batchNo);
      setDates({mfgDate:next.mfgDate, expiryDate:next.expiryDate});
      setBarcode(next.barcode);
      setMrp(next.mrp);
      setSellingPrice(Number(next.sellingPrice));
      setSellingPriceText(next.sellingPrice);
      setSellDiscountValue(next.discount);
      setSellDiscountType(next.discountType === 'percentage' ? 'percent' : 'amount');
      setTaxRate(next.gstRate ? {rate:Number(next.gstRate),label:next.gstRate + '% GST'} : null);
      setTaxOption(next.isTaxInclusive ? withTaxOption : defaultTaxOption);
    };
    const insets = useSafeAreaInsets();
    const closeEditor = useCallback(() => {
      if (checkingStock) return;
      Keyboard.dismiss();
      setVisible(false);
    }, [checkingStock]);
    React.useImperativeHandle(ref, () => ({
      expand: () => setVisible(true),
      close: () => { Keyboard.dismiss(); setVisible(false); },
    }), [closeEditor]);

    const saveDisabled = Boolean(checkingStock || (canRename && !lineName.trim()) || missingPrice || qtyNumber <= 0 || barcodeBusy || (sellDiscountType === 'percent' && Number(sellDiscountValue) > 100));
    const missingBuy = !(purchasePrice > 0) && item?._originalRate !== 0;
    const priceHint = missingBuy && !(sellingPrice > 0)
      ? 'Enter purchase and selling prices above zero.'
      : missingBuy ? 'Enter a purchase price above zero.' : 'Enter a selling price above zero.';

    return (
      <Modal visible={visible} transparent animationType="slide" onRequestClose={closeEditor}>
        <GestureHandlerRootView style={{flex: 1}}>
          <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <Pressable style={StyleSheet.absoluteFill} onPress={closeEditor} accessibilityLabel="Dismiss item editor" />
            <View style={[styles.editor, sheetColor]}>
            <View style={[styles.header,sheetColor]}>
              <Text variant="titleMedium" numberOfLines={1} style={[styles.column, styles.editTitle]}>
                {purchase ? 'Edit Item' : item?.name}
              </Text>
              <IconButton icon="close" accessibilityLabel="Close" onPress={closeEditor} />
            </View>
            <KeyboardSheetScroll nativeFormScroll active={visible} style={styles.column} bottomInset={0}>
          <View style={styles.container}>
            {canRename && (
              <View style={styles.nameRow}>
                <ItemField
                  label="Item name *"
                  containerStyle={styles.nameField}
                  value={lineName}
                  onChangeText={setLineName}
                  placeholder="Enter item name"
                  returnKeyType="done"
                  autoCorrect={false}
                />
              </View>
            )}
            {canRename && !lineName.trim() && <Text style={{color: theme.colors.error}}>Item name is required.</Text>}
            {replacing && !!lineName.trim() && (
              <Text style={{color: theme.colors.primary}}>{lineName.trim()} will be added as a new product when you save this purchase.</Text>
            )}
            <View style={styles.priceRow}>
              <ItemField label="Quantity" value={qtyInput} keyboardType="numeric"
                onChangeText={val => { setStockError(''); setQtyInput(val.replace(/[^0-9]/g, '')); }} />
              <ItemField label="Unit" value={unit} onChangeText={setUnit}
                onBlur={() => { if (!unit.trim()) setUnit(item?.unit || 'Piece'); }} />
              <ItemField label="MRP" value={mrp} keyboardType="decimal-pad"
                onChangeText={val => setMrp(val.replace(/[^0-9.]/g, ''))} />
            </View>
            {item?.sku ? (
              <InfoRow label="SKU" value={item.sku} theme={theme} />
            ) : null}

            {/* ── HSN CODE ─────────────────────────────────────────────── */}

            <View style={styles.hsnRow}>
              <View style={{ flex: 1, position: 'relative' }}>
                <TextInput
                  dense
                  theme={{ roundness: 10 }}
                  label="HSN / SAC Code"
                  value={hsnCodeText}
                  onChangeText={(text) => {
                    setHsnCodeText(text);
                    if (!text) setSelectedHsnCode(null);
                  }}
                  mode="outlined"
                  style={[styles.input, {backgroundColor: theme.colors.surface}]}
                  right={
                    <TextInput.Icon
                      icon={hsnCodeText ? 'close' : 'chevron-down'}
                      onPress={() => {
                        if (hsnCodeText) {
                          setHsnCodeText('');
                          setSelectedHsnCode(null);
                          setPurchaseTaxRate(null);
                          setPurchaseTaxOption(defaultTaxOption);
                          setTaxRate(null);
                          setTaxOption(defaultTaxOption);
                        } else {
                          Keyboard.dismiss();
                          hsnSelectorSheet.expand();
                        }
                      }}
                    />
                  }
                  placeholder="Search or select HSN"
                />
                <TouchableOpacity
                  style={StyleSheet.absoluteFill}
                  activeOpacity={0.7}
                  onPress={() => {
                    Keyboard.dismiss();
                    hsnSelectorSheet.expand();
                  }}
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.hsnAddButton,
                  { backgroundColor: theme.colors.primaryContainer },
                ]}
                onPress={openHsn}
                activeOpacity={0.8}
              >
                <Icon
                  source="plus"
                  size={18}
                  color={theme.colors.onPrimaryContainer}
                />
                <Text
                  style={[
                    styles.hsnAddButtonText,
                    { color: theme.colors.onPrimaryContainer },
                  ]}
                >
                  New
                </Text>
              </TouchableOpacity>
            </View>

            {selectedHsnCode && selectedHsnCode.gstRate > 0 && (
              <Text
                style={[
                  styles.hsnHint,
                  { color: theme.colors.onSurfaceVariant },
                ]}
              >
                GST auto-set to {selectedHsnCode.gstRate}% from HSN
              </Text>
            )}

            {showBatch && (
              <View style={[styles.details,{backgroundColor:theme.colors.surface,borderColor:theme.colors.outlineVariant}]}>
                <DetailsRow title="Batch Details" icon="layers-outline" summary={batchNo}
                  expanded={batchExpanded} toggle={() => setBatchExpanded(v => !v)}>
                  <PurchaseBatchPicker item={item} value={batchNo}
                    onChange={setBatchNo} onSelect={selectBatch} />
                  <BatchDatesField item={dates} onChange={patch => setDates(prev => ({...prev, ...patch}))} />
                </DetailsRow>
                {showBarcode && <>
                  <View style={{height:StyleSheet.hairlineWidth,backgroundColor:theme.colors.outlineVariant}} />
                  <DetailsRow title="Barcode Details" icon="barcode-scan" summary={barcode}
                    expanded={barcodeExpanded} toggle={() => {if (!barcodeBusy) setBarcodeExpanded(v => !v);}}>
                    <PurchaseBarcodeField compact value={barcode} onChange={setBarcode} onBusyChange={setBarcodeBusy} />
                    <BarcodePreview compact value={barcode} />
                  </DetailsRow>
                </>}
              </View>
            )}
            {purchase && (
              <PriceCard title="Purchase" rate={purchasePrice} setRate={setPurchasePrice}
                text={purchasePriceText} setText={setPurchasePriceText}
                tax={purchaseTaxOption}
                setTax={option => {
                  setPurchaseTaxOption(option);
                  setTaxOption(option);
                }}
                gst={purchaseTaxRate} setGst={setPurchaseTaxRate}
                kind={discountType} setKind={setDiscountType}
                discount={discountValue} setDiscount={setDiscountValue} net={price} />
            )}
            <PriceCard title="Selling" rate={sellingPrice} setRate={setSellingPrice}
              text={sellingPriceText} setText={setSellingPriceText} editable={!!purchase}
              tax={taxOption} setTax={setTaxOption} gst={taxRate} setGst={setTaxRate}
              kind={purchase ? sellDiscountType : discountType}
              setKind={purchase ? setSellDiscountType : setDiscountType}
              discount={purchase ? sellDiscountValue : discountValue}
              setDiscount={purchase ? setSellDiscountValue : setDiscountValue}
              net={purchase ? finalSellingPrice : price} />
            {sellDiscountType === 'percent' && Number(sellDiscountValue) > 100 && (
              <Text style={{color:theme.colors.error}}>Sale discount cannot exceed 100%.</Text>
            )}
          </View>
            </KeyboardSheetScroll>
            <View style={[styles.saveFooter, {paddingBottom: insets.bottom}]}>
            {!!stockError && <Text accessibilityLiveRegion="polite" style={[styles.priceHint, {color: theme.colors.error}]}>{stockError}</Text>}
            {missingPrice && (
              <Text style={[styles.priceHint, {color: theme.colors.error}]}>{priceHint}</Text>
            )}
            <View style={styles.actions}>
              <Button
                mode="contained"
                loading={checkingStock}
                disabled={saveDisabled}
                accessibilityState={{disabled: saveDisabled}}
                labelStyle={saveDisabled ? styles.disabledLabel : undefined}
                style={[styles.updateButton, saveDisabled && styles.disabledButton]}
                contentStyle={styles.updateButtonContent}
                onPress={async () => {
                  // ── Purchase discount final amount ────────────────────────
                  const baseForDiscount = purchase
                    ? purchasePrice
                    : sellingPrice;
                  const discountAmount =
                    discountType === 'percent'
                      ? (baseForDiscount * discountNumeric) / 100
                      : discountNumeric;

                  // ── Sell discount final amount ─────────────────────────────
                  const sellDiscNum = Number(sellDiscountValue) || 0;
                  const sellDiscountAmt =
                    sellDiscountType === 'percent'
                      ? (sellingPrice * sellDiscNum) / 100
                      : sellDiscNum;

                  // Apply the editor values over the selected batch defaults.
                  const savedSale = selectedSale || batchDetailDraft(item);
                  const finalBatchNo = batchNo.trim() || (showBatch ? generateBatchNumber() : '');
                  const batchFields = showBatch && existing && !replacing && Number(item.sellingPrice) > 0 ? batchDetailPatch({
                    ...savedSale, batchNo: finalBatchNo, barcode, ...dates, mrp,
                    sellingPrice, gstRate: taxRate?.rate ?? 0,
                    isTaxInclusive: taxOption?.id === 'with_tax',
                    discount: sellDiscNum,
                    discountType: sellDiscountType === 'percent' ? 'percentage' : 'amount',
                  }, item) : null;
                  const updatedLine = {
                    ...item,
                    ...(canRename ? {name: lineName.trim(), _catalogueName: sourceName} : {}),
                    unit: unit.trim() || item.unit || 'Piece',
                    ...(purchase ? { barcode: barcode.trim() } : {}),
                    ...(showBatch ? {
                      ...dates,
                      batchNo: finalBatchNo,
                      _existingBatch: existing ? finalBatchNo : '',
                      _saleTaxChanged: item._saleTaxChanged || batchChanged,
                      sellingDiscount: Number(sellDiscountAmt.toFixed(2)),
                    } : {}),
                    hsn: hsnCodeText || item?.hsn || '',
                    mrp: Number(mrp) || 0,

                    // Purchase side
                    price: purchase ? Number(purchasePrice) : Number(price),
                    costPrice: purchase ? Number(purchasePrice) : undefined,

                    // Selling side
                    sellingPrice: Number(sellingPrice),
                    productOriginalPrice: Number(sellingPrice),

                    qty: qtyNumber,

                    // ── Purchase discount ─────────────────────────────────────
                    // purchaseDiscount = flat ₹ amount (always, regardless of input type)
                    // purchaseDiscountType saved as internal 'percent'/'amount' format
                    ...(purchase && {
                      purchaseDiscount: parseFloat(discountAmount.toFixed(2)),
                      purchaseDiscountType: discountType, // 'percent' | 'amount'
                      purchaseDiscountPercentage:
                        discountType === 'percent' ? discountNumeric : 0,
                    }),

                    // ── Selling discount ──────────────────────────────────────
                    // Store BOTH the flat amount AND the % value so prefill works
                    discountPrice: parseFloat(sellDiscountAmt.toFixed(2)),

                    discountType:
                      sellDiscountType === 'percent' ? 'percentage' : 'amount',

                    discountPercentage:
                      sellDiscountType === 'percent' ? sellDiscNum : 0,

                    discountPercent:
                      sellDiscountType === 'percent' ? sellDiscNum : 0,

                    sellDiscount: parseFloat(sellDiscountAmt.toFixed(2)),

                    sellDiscountType:
                      sellDiscountType === 'percent' ? 'percentage' : 'amount',

                    sellDiscountPercent:
                      sellDiscountType === 'percent' ? sellDiscNum : 0,

                    // ── Selling GST ───────────────────────────────────────────
                    gstRate: taxRate?.rate ?? 0,
                    isTaxInclusive: taxOption?.id === 'with_tax',

                    ...(batchFields || {}),
                    // ── Purchase GST ──────────────────────────────────────────
                    purchaseGstRate: purchaseTaxRate?.rate ?? 0,
                    isPurchaseTaxInclusive:
                      purchaseTaxOption?.id === 'with_tax',
                  };
                  setCheckingStock(true);
                  setStockError('');
                  try {
                    await onUpdate(updatedLine);
                  } catch (error) {
                    setStockError(error.message || 'Unable to verify stock. Please retry.');
                  } finally {
                    setCheckingStock(false);
                  }
                }}
              >
                Save
              </Button>
            </View>
            </View>
            </View>
          </KeyboardAvoidingView>

        <HsnCodeSelectorBottomSheet
          ref={hsnSelectorSheet.bottomSheetRef}
          selectedHsnCode={selectedHsnCode}
          onHsnCodeSelect={handleHsnCodeSelect}
          onAddNewHsnCode={() => {
            hsnSelectorSheet.close();
            openHsn();
          }}
          refreshKey={hsnCodeRefreshKey}
        />

        {addingHsn && (
          <Modal transparent visible animationType="fade" hardwareAccelerated onRequestClose={closeHsn}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
              style={styles.hsnBackdrop}>
              <View style={[styles.hsnCard, {backgroundColor: theme.colors.surface}]}>
                <AddHsnCodeBottomSheet inlineClose={closeHsn} onCreateHsnCode={handleHsnCodeCreated} />
              </View>
            </KeyboardAvoidingView>
          </Modal>
        )}
        </GestureHandlerRootView>
      </Modal>
    );
  },
);

export default PurchaseCartItemBottomSheet;

const styles = StyleSheet.create({
  details: {borderRadius:16, borderWidth:1, overflow:'hidden', marginVertical:4},
  detailHeader: {flexDirection:'row', alignItems:'center', gap:9, paddingHorizontal:12, minHeight:48},
  detailBody: {paddingHorizontal:12, paddingBottom:12, gap:10},
  hsnBackdrop: {flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.38)'},
  hsnCard: {width: '92%', maxWidth: 440, maxHeight: '86%', borderRadius: 20, overflow: 'hidden'},
  backdrop: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.32)'},
  editor: {height: '85%', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden', paddingTop: 8},
  container: {
    paddingHorizontal: 16,
    gap: 7,
  },
  column: { flex: 1, minWidth: 0 },
  header: {flexDirection:'row', alignItems:'center', paddingLeft:16, paddingRight:6, paddingTop:6, flexShrink:0},
  editTitle: {fontSize: 18, fontWeight: '700'},
  nameRow: {flexDirection: 'row', marginTop: 6, flexShrink: 0},
  nameField: {minHeight: 58},
  group: {gap:8, marginTop:4},
  field: {flex:1, minWidth:0, borderWidth:1, borderRadius:14, paddingHorizontal:11, paddingVertical:8, justifyContent:'center', gap:3},
  caption: {fontSize:11, letterSpacing:0.7, textTransform:'uppercase', fontWeight:'500'},
  value: {fontSize:16, padding:0, minHeight:23},
  panel: {padding:12, borderWidth:1, borderRadius:16, gap:8},
  pricingInput: {flex:1, minWidth:0, flexDirection:'row', alignItems:'center', gap:4,
    borderRadius:10, borderWidth:1, paddingHorizontal:9},
  pricingValue: {flex:1, minWidth:0, minHeight:40, padding:0, textAlign:'right', fontSize:15},
  netRow: {flexDirection:'row', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', borderTopWidth:1, paddingTop:9},
  net: {fontSize:15, fontWeight:'700'},
  actions: { paddingHorizontal: 16, paddingVertical: 10 },
  saveFooter: {backgroundColor: '#F7F4FF', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#E9E2FA'},
  priceHint: {textAlign: 'center', paddingHorizontal: 18, paddingTop: 12, fontSize: 13, lineHeight: 18},
  disabledButton: {backgroundColor: '#E2E5E9', elevation: 0},
  disabledLabel: {color: '#626973', fontWeight: '600'},
  input: {
    height: 38,
    fontSize: 14,
  },
  hsnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hsnAddButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    minWidth: 64,
    justifyContent: 'center',
    marginTop: 4,
  },
  hsnAddButtonText: {
    fontSize: 12,
    fontWeight: '600',
  },
  hsnHint: {
    fontSize: 11,
    marginTop: -4,
    marginLeft: 4,
  },
  rateRow: {flexWrap: 'wrap'},
  rateField: {flexBasis: 128, minWidth: 128},
  taxToggle: {width: 188, maxWidth: '100%'},
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
  },
  infoLabel: {
    fontSize: 13,
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '700',
  },
  updateButton: {
    borderRadius: 18,
  },
  updateButtonContent: {
    minHeight: 48,
  },
});
