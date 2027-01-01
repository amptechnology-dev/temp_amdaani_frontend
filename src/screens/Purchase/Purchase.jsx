import {BatchLink} from './PurchaseBatchPicker';
import {checkPurchaseStock, priceError, purchaseIdentity, isRenamedLine, purchasePickerItems, rememberPurchaseLine} from '../../utils/purchaseReplacement';
import {blankPurchaseLine, purchaseBatchNumber, purchaseEditorFields, purchaseLineFields} from '../../utils/purchaseFields';
import { DeviceEventEmitter } from 'react-native';
import { DraftCaptureButton } from '../sales/DraftCapture';
import { isService } from '../../utils/itemType';
import { BillDraftEditor, InvoiceParty } from '../sales/BillDraft';
import { TourTarget } from '../../components/TourTarget';
import BarcodeScannerModal from '../../components/BarcodeScannerModal';
import { normalizeBarcode, productHasBarcode } from '../../utils/barcode';
import { VoiceSearchInput } from '../../components/VoiceSearch';
import * as React from 'react';
import {
  View,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Dimensions,
  BackHandler,
  Vibration,
  Keyboard,
  TouchableWithoutFeedback,
    TextInput as RNTextInput,
  Modal,
} from 'react-native';
import {
  Text,
  useTheme,
  TextInput,
  Surface,
  ActivityIndicator,
  TouchableRipple,
  Icon,
  Switch,
  FAB,
  Button,
  Divider,
  Chip,
  IconButton,
} from 'react-native-paper';
import { TextSkeleton } from '../../components/Skeletons';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import { WebView } from 'react-native-webview';
import { generatePurchaseHTML } from '../../utils/purchaseTemplate';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { useState, useEffect, useMemo } from 'react';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import { useAuth, permissions } from '../../context/AuthContext';
import PurchaseRateInfo from '../../components/PurchaseRateInfo';
import { useRefreshStoreSettings } from '../../hooks/useRefreshStoreSettings';
import api from '../../utils/api';
import Toast from 'react-native-toast-message';
import { FlatList, TouchableOpacity, ScrollView, Pressable } from 'react-native';
import debounce from 'lodash.debounce';
import { format, set, sub } from 'date-fns';
import CustomAlert from '../../components/CustomAlert';
import Sound from 'react-native-sound';
import BaseBottomSheet from '../../components/BottomSheet/BaseBottomSheet';
import DiscountBottomSheet from '../../components/BottomSheet/DiscountBottomSheet';
import { Dropdown } from 'react-native-element-dropdown';
import PaymentMenu from '../sales/PaymentMenu';
import { BlurView } from '@react-native-community/blur';
import InvoiceItemCard from '../../components/InvoiceItemCard';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import InvoiceSummaryBox from '../../components/InvoiceSummaryBox';
import PurchaseInviceItemCard from '../../components/purchaseInviceItemCard';
import PurchaseSummaryBox from '../../components/purchaseSummaryBox';

import { usePrintMode } from '../../hooks/usePrintMode';
import { useInvoiceCatalogue } from '../../hooks/useInvoiceCatalogue';
import { useBottomSheet } from '../../hook/useBottomSheet';
import PurchaseCartItemBottomSheet from '../../components/BottomSheet/PurchaseCartItemBottomSheet';
import { useChromeInsets } from '../../hooks/useScrollChrome';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

Sound.setCategory('Ambient', true);
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

const validationSchema = Yup.object().shape({
  gstin: Yup.string()
    .nullable()
    .test(
      'valid-gstin',
      'Invalid GSTIN format',
      value =>
        !value ||
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(value),
    )
    .uppercase(),
  vendorName: Yup.string()
    .min(2, 'Party name must be at least 2 characters')
    .max(30, 'Party name must be less than 30 characters'),
  vendorNumber: Yup.string()
    .matches(/^[0-9+\-\s()]+$/, 'Invalid contact number format')
    .min(10, 'Contact number must be at least 10 digits'),
});

// ───────── Inline purchase item picker ─────────
const round3 = n => Math.round((n + Number.EPSILON) * 1000) / 1000;
const pKey = i => isRenamedLine(i) ? "draft:" + (i._lineId ?? i.name) : String(i?._id ?? i?.productId ?? i?.product ?? i?.name ?? '');
const samePItem = (a, b) => a?._lineId && b?._lineId ? a._lineId === b._lineId : pKey(a) === pKey(b) || (!isRenamedLine(a) && !isRenamedLine(b) && a?.name === b?.name);
const purchaseRate = p =>
  Number(
    p?.costPrice > 0
      ? p.costPrice
      : p?.lastPurchasePrice > 0
      ? p.lastPurchasePrice
      : 0,
  );

const buildPurchaseItem = (product, qty, startBlank) => {
  if (isRenamedLine(product)) return {...product, qty, quantity: qty};
  const rate = purchaseRate(product);
  const line = {
    ...product,
    productId: product._id,
    product: product._id,
    qty,
    quantity: qty,
    price: rate,
    costPrice: rate,
    rate,
    purchaseDiscount: Number(product.purchaseDiscount ?? 0),
    purchaseDiscountType: product.purchaseDiscountType ?? 'amount',
    purchaseDiscountPercentage: Number(product.purchaseDiscountPercentage ?? 0),
    purchaseGstRate: Number(product.purchaseGstRate ?? 0),
    isPurchaseTaxInclusive: Boolean(product.isPurchaseTaxInclusive),
    sellingPrice: Number(product.sellingPrice ?? 0),
    mrp: Number(product.mrp) > 0 ? Number(product.mrp) : 0,
    hsn: product.hsn || '',
    previousQty: 0,
    _lineId: `${product._id}-${Date.now()}`,
  };
  return startBlank && !isService(product) ? blankPurchaseLine(line) : line;
};

const pStyles = StyleSheet.create({
  searchWrap: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 6 },
  searchAction: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 4,
  },
  list: { flexGrow: 1, paddingBottom: 20 },
  itemContainer: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
  },
  itemMain: { flex: 1, paddingHorizontal: 16, paddingVertical: 6 },
  productName: {
    width: '50%',
    lineHeight: 16,
    marginRight: 8,
    marginBottom: 6,
    textTransform: 'capitalize',
  },
  priceRow: { flexDirection: 'row', alignItems: 'center' },
  original: {
    fontSize: 13,
    color: '#888',
    textDecorationLine: 'line-through',
    marginRight: 4,
  },
  perUnit: { fontSize: 13, color: '#666' },
  stockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  qtySection: {
    position: 'absolute',
    right: 12,
    alignItems: 'center',
    flexDirection: 'row',
  },
  qtyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 2,
  },
  stepBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyDisplay: { alignItems: 'center', marginHorizontal: 8, minWidth: 32 },
  qtyText: { fontSize: 16, fontWeight: '600' },
  qtyInput: {
    minWidth: 48,
    textAlign: 'center',
    paddingVertical: 0,
    paddingHorizontal: 0,
  },
  deleteBtn: {
    marginLeft: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  empty: { alignItems: 'center', padding: 40 },
});

// ───────── Line summary: discount, taxable, GST, stock ─────────
const money = n => '₹' + Number(n || 0).toFixed(2);

const LineSummary = ({ item, line }) => {
  const theme = useTheme();
  if (!line) return null;

  const qty = Number(line.qty || 0);
  const discount = Number(line.purchaseDiscount || 0) * qty;
  const percent =
    item.purchaseDiscountType === 'percentage'
      ? Number(item.purchaseDiscountPercentage || 0)
      : 0;
  const stock = item.currentStock;

  const green = theme.dark ? '#81c784' : '#2e7d32';
  const stockColor =
    stock <= 5
      ? theme.colors.error
      : stock <= 20
      ? theme.dark ? '#ffcc80' : '#b45309'
      : green;
  const muted = { color: theme.colors.onSurfaceVariant };
  const strong = { color: theme.colors.onSurface, fontWeight: '700' };

  return (
    <View style={summaryStyles.row}>
      {discount > 0 && (
        <Text style={[summaryStyles.text, { color: green, fontWeight: '700' }]}>
          −{money(discount)}{percent ? ` (${percent}%)` : ''} off
        </Text>
      )}
      <Text style={[summaryStyles.text, muted]}>
        Taxable <Text style={[summaryStyles.text, strong]}>{money(line.taxableValue)}</Text>
      </Text>
      <Text style={[summaryStyles.text, muted]}>
        GST <Text style={[summaryStyles.text, strong]}>{money(line.gstAmount)}</Text>
        {line.isPurchaseTaxInclusive ? ' incl.' : ' excl.'}
      </Text>
      {stock != null && (
        <Text style={[summaryStyles.text, { color: stockColor, fontWeight: '600' }]}>
          {stock} in stock
        </Text>
      )}
    </View>
  );
};

const summaryStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: 10,
    rowGap: 2,
  },
  text: { fontSize: 11.5, lineHeight: 16 },
});


const PurchaseItemRow = React.memo(function PurchaseItemRow({
  product,
  cartItem,
  showStock,
  onOpen,
  onSetQty,
}) {
  const theme = useTheme();
  const inCart = !!cartItem;
  const qty = inCart ? Number(cartItem.qty || 0) : 0;
  const [qtyDraft, setQtyDraft] = React.useState(null);
  const rate = inCart
    ? Number(cartItem.costPrice ?? cartItem.price ?? 0)
    : purchaseRate(product);
  const disc = Number((inCart ? cartItem : product).purchaseDiscount ?? 0);
  const stock = product.currentStock;
  const fg = inCart ? theme.colors.surface : theme.colors.primary;

  const stockColors =
    stock <= 5
      ? { bg: '#ffebee', border: '#f44336', text: '#c62828' }
      : stock <= 20
      ? { bg: '#fff3e0', border: '#ff9800', text: '#e65100' }
      : { bg: '#e8f5e9', border: '#4caf50', text: '#2e7d32' };

  return (
    <View
      style={[
        pStyles.itemContainer,
        inCart && {
          backgroundColor: theme.colors.primary + '10',
          borderLeftWidth: 4,
          borderLeftColor: theme.colors.primary,
        },
        { borderBottomColor: theme.colors.outline },
      ]}
    >
      <Pressable
        onPress={() => onOpen(product, cartItem)}
        android_ripple={{ color: theme.colors.primary + '20' }}
        style={[
          pStyles.itemMain,
          inCart && { backgroundColor: theme.colors.surface },
        ]}
      >
        <Text
          style={[
            pStyles.productName,
            inCart && { color: theme.colors.primary, fontWeight: '600' },
          ]}
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {product.name}{isRenamedLine(product) ? ' · New product' : isService(product) ? ' · Service' : ''}
        </Text>
        <View style={pStyles.priceRow}>
          <Text
            style={{
              color: theme.colors.primary,
              fontWeight: '700',
              fontSize: 15,
              marginRight: 6,
            }}
          >
            ₹{Math.max(0, rate - disc).toFixed(2)}
          </Text>
          {disc > 0 && <Text style={pStyles.original}>₹{rate.toFixed(2)}</Text>}
          <Text style={pStyles.perUnit}> per {product.unit || 'pcs'}</Text>
        </View>
        <PurchaseRateInfo product={product} context="purchase" />
        {showStock && stock !== undefined && (
          <View
            style={[
              pStyles.stockBadge,
              {
                backgroundColor: stockColors.bg,
                borderColor: stockColors.border,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 10,
                fontWeight: '600',
                color: stockColors.text,
              }}
            >
              {stock} in stock
            </Text>
          </View>
        )}
      </Pressable>

      <TourTarget hint="Adjust the quantity received for this item." style={pStyles.qtySection}>
        {inCart && (
          <TouchableOpacity
            style={pStyles.deleteBtn}
            onPress={() => onSetQty(product, 0)}
            hitSlop={8}
          >
            <MaterialCommunityIcons
              name="trash-can-outline"
              size={16}
              color={theme.colors.error}
            />
          </TouchableOpacity>
        )}
        <View
          style={[
            pStyles.qtyControls,
            {
              backgroundColor: inCart
                ? theme.colors.primary
                : theme.colors.surfaceVariant,
            },
          ]}
        >
          <TouchableOpacity
            style={pStyles.stepBtn}
            disabled={qty <= 0}
            onPress={() => onSetQty(product, round3(qty - 1))}
          >
            <MaterialCommunityIcons
              name="minus"
              size={20}
              color={qty <= 0 ? theme.colors.onSurfaceDisabled : fg}
            />
          </TouchableOpacity>

          <View style={pStyles.qtyDisplay}>
            <RNTextInput
              style={[pStyles.qtyText, pStyles.qtyInput, { color: fg }]}
              value={qtyDraft ?? String(qty)}
              keyboardType="decimal-pad"
              selectTextOnFocus
              maxLength={10}
              onFocus={() => setQtyDraft(qty === 0 ? '' : String(qty))}
              onChangeText={txt => {
                let v = txt.replace(/,/g, '.').replace(/[^0-9.]/g, '');
                const [i, d] = v.split('.');
                v = d === undefined ? i : `${i}.${d.slice(0, 3)}`;
                setQtyDraft(v);
                const n = parseFloat(v);
                if (!isNaN(n) && n > 0) onSetQty(product, round3(n));
              }}
              onBlur={() => {
                const n = parseFloat(qtyDraft);
                setQtyDraft(null);
                if (!isNaN(n) && n <= 0) onSetQty(product, 0);
              }}
            />
          </View>

          <TouchableOpacity
            style={pStyles.stepBtn}
            onPress={() => onSetQty(product, round3(qty + 1))}
          >
            <MaterialCommunityIcons name="plus" size={20} color={fg} />
          </TouchableOpacity>
        </View>
      </TourTarget>
    </View>
  );
});

const PurchaseInlinePicker = React.memo(function PurchaseInlinePicker({
  isEditMode,
  cartItems,
  rememberedLines,
  setCartItems,
  onCartChanged,
  onReview,
  onEditItem,
  totalAmount,
  catalogue,
  hideReviewBar,

}) {
  const theme = useTheme();
  const chromeInset = useChromeInsets();
  const { isStockEnabled, isBatchTrackingEnabled, hasPermission, authState } =
    useAuth();
  const isBatchNumberEnabled =
    authState?.user?.store?.settings?.batchNumberTracking === true;
  const navigation = useNavigation();
  const scanRoute = useRoute();
  const [scannerVisible, setScannerVisible] = useState(false);

  const [scannedBarcode, setScannedBarcode] = useState(
    () => scanRoute.params?.scannedBarcode || '',
  );
  const [createdProducts, setCreatedProducts] = useState([]);
  const {
    records: products,
    loading,
    loadingMore,
    error: catalogueError,
    retry,
    hasNextPage,
    loadAll,
  } = catalogue;
  const [query, setQuery] = useState(
    () => scanRoute.params?.scannedBarcode || '',
  );
  useEffect(() => {
    if (scanRoute.params?.scannedBarcode) {
      loadAll();
      navigation.setParams({ scannedBarcode: undefined });
    }
  }, [scanRoute.params?.scannedBarcode, navigation, loadAll]);
  const deferredQuery = React.useDeferredValue(query);

  const filtered = useMemo(
    () => purchasePickerItems(cartItems, createdProducts, products, deferredQuery, rememberedLines),
    [cartItems, createdProducts, products, deferredQuery, rememberedLines],
  );

  const totalQty = (cartItems || []).reduce(
    (s, i) => s + Number(i.qty || 0),
    0,
  );

  const cartMap = useMemo(() => {
    const m = new Map();
    (cartItems || []).forEach(c => {
      m.set(pKey(c), c);
      if (c?.name && !isRenamedLine(c)) m.set('n:' + c.name, c);
    });
    return m;
  }, [cartItems]);

  const startBlank = !isEditMode && (isBatchNumberEnabled || isBatchTrackingEnabled);
  const setQty = React.useCallback(
    (product, qty) => {
      setCartItems(prev => {
        const idx = prev.findIndex(i => samePItem(i, product));
        if (qty <= 0) return idx >= 0 ? prev.filter((_, n) => n !== idx) : prev;
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...next[idx], qty, quantity: qty };
          return next;
        }
        return [...prev, buildPurchaseItem(product, qty, startBlank)];
      });
      onCartChanged?.();
    },
    [setCartItems, onCartChanged, startBlank],
  );

  const handleOpen = React.useCallback(
    (product, cartItem) => {
      if (cartItem) {
        onEditItem?.(cartItem);
        return;
      }
      const item = buildPurchaseItem(product, 1, startBlank);
      setCartItems(prev =>
        prev.some(i => samePItem(i, product)) ? prev : [...prev, item],
      );
      onCartChanged?.();
      onEditItem?.(item);
    },
    [setCartItems, onCartChanged, onEditItem, startBlank],
  );

  useEffect(() => {
    if (!scannedBarcode) return;
    const product = [...createdProducts, ...products].find(item =>
      productHasBarcode(item, scannedBarcode),
    );
    if (product) {
      setScannedBarcode('');
      handleOpen(product, cartMap.get(pKey(product)));
    } else if (!loading && !loadingMore && catalogueError) {
      setScannedBarcode('');
      Toast.show({
        type: 'error',
        text1: 'Could not complete barcode lookup',
        text2: 'Retry loading items, then scan again.',
      });
    } else if (!loading && !loadingMore && !hasNextPage) {
      setScannedBarcode('');
      if (!hasPermission(permissions.CAN_MANAGE_PRODUCTS)) {
        Toast.show({
          type: 'info',
          text1: 'No item found',
          text2: 'You do not have permission to add items.',
        });
        return;
      }
      navigation.push('AddItem', {
        barcode: scannedBarcode,
        onItemCreated: newItem => {
          setCreatedProducts(prev => [
            newItem,
            ...prev.filter(p => p._id !== newItem._id),
          ]);
          setQuery('');
          setQty(newItem, 1);
        },
      });
    }
  }, [
    scannedBarcode,
    createdProducts,
    products,
    cartMap,
    handleOpen,
    loading,
    loadingMore,
    catalogueError,
    hasNextPage,
    hasPermission,
    navigation,
    setQty,
  ]);

  const renderItem = React.useCallback(
    ({ item: product }) => {
      const selected =
        cartMap.get(pKey(product)) ?? (isRenamedLine(product) ? undefined : cartMap.get('n:' + product.name));

      return (
        <View>
          <PurchaseItemRow
            product={product}
            cartItem={selected}
            showStock={isStockEnabled && !isRenamedLine(product) && !isService(product) && !isService(selected)}
            onOpen={handleOpen}
            onSetQty={setQty}
          />
          {selected && !isService(selected) && !isService(product) && (isBatchNumberEnabled || isBatchTrackingEnabled) && (
            <BatchLink item={selected} onEdit={onEditItem} />
          )}

        </View>
      );
    },
    [
      cartMap,
      onEditItem,
      isStockEnabled,
      isBatchTrackingEnabled,
      isBatchNumberEnabled,
      handleOpen,
      setQty,
    ],
  );

  const keyExtractor = React.useCallback(
    (p, i) => pKey(p) || String(i),
    [],
  );

  return (
    <View style={{ flex: 1 }}>
      <BarcodeScannerModal
        visible={scannerVisible}
        onClose={() => setScannerVisible(false)}
        onScanned={code => {
          const value = normalizeBarcode(code);
          setScannerVisible(false);
          setQuery(value);
          setScannedBarcode(value);
          loadAll();
        }}
      />

      <TourTarget hint="Find the products you received by name, SKU or HSN."
        style={[
          pStyles.searchWrap,
          { flexDirection: 'row', alignItems: 'center', gap: 8 },
        ]}
      >
        <VoiceSearchInput
          searchBar
          mode="outlined"
          dense
          style={{ flex: 1 }}
          placeholder="Search items by name, SKU or HSN"
          value={query}
          onChangeText={setQuery}
          right={
            query ? (
              <TextInput.Icon icon="close" onPress={() => setQuery('')} />
            ) : null
          }
          theme={{ roundness: 12 }}
        />

        {hasPermission(permissions.CAN_MANAGE_PRODUCTS) && (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Create item"
            style={[
              pStyles.searchAction,
              { backgroundColor: theme.colors.primary },
            ]}
            onPress={() =>
              navigation.push('AddPurchaseItem', {
                name: query,
                onItemCreated: newItem => {
                  setCreatedProducts(prev => [
                    newItem,
                    ...prev.filter(p => p._id !== newItem._id),
                  ]);
                  setQuery('');
                  setQty(newItem, 1);
                },
              })
            }
          >
            <Icon source="plus" size={24} color={theme.colors.onPrimary} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Scan barcode"
          style={[
            pStyles.searchAction,
            { backgroundColor: theme.colors.primaryContainer },
          ]}
          onPress={() => setScannerVisible(true)}
        >
          <Icon source="barcode-scan" size={22} color={theme.colors.primary} />
        </TouchableOpacity>
      </TourTarget>

      <View style={pStyles.headerRow}>
        <Text variant="labelLarge">Items</Text>
        {cartItems.length > 0 && (
          <Text variant="labelMedium" style={{ color: theme.colors.primary }}>
            {cartItems.length} added
          </Text>
        )}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 32 }} />
      ) : (
        <FlatList

          data={filtered}
          ListFooterComponent={
            catalogueError ? (
              <Button onPress={retry}>{catalogueError} Retry</Button>
            ) : loadingMore ? (
              <Text style={{ padding: 16 }}>Loading more items…</Text>
            ) : null
          }
          extraData={cartMap}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          updateCellsBatchingPeriod={50}
          windowSize={5}
          removeClippedSubviews
          contentContainerStyle={[
            pStyles.list,
            { paddingBottom: 20 + chromeInset },
          ]}
          ListEmptyComponent={
            <View style={pStyles.empty}>
              <Icon
                source="package-variant"
                size={48}
                color={theme.colors.onSurfaceVariant}
              />
              <Text
                variant="bodyLarge"
                style={{ marginTop: 8, color: theme.colors.onSurfaceVariant }}
              >
                {query ? 'No matching items' : 'No items found'}
              </Text>
            </View>
          }
        />
      )}

      {!hideReviewBar && cartItems.length > 0 && (
        <Surface
          elevation={6}
          style={[
            pStyles.bar,
            { backgroundColor: theme.colors.surfaceVariant },
          ]}
        >
          <View>
            <Text variant="labelMedium">{totalQty} items</Text>
            <Text
              variant="titleMedium"
              style={{ color: theme.colors.primary, fontWeight: 'bold' }}
            >
              ₹{Number(totalAmount || 0).toFixed(2)}
            </Text>
          </View>
          <Button
            mode="contained"
            icon="arrow-right"
            contentStyle={{ flexDirection: 'row-reverse' }}
            onPress={onReview}
          >
            Review Invoice
          </Button>
        </Surface>
      )}
    </View>
  );
});

export default function Purchase() {
  useRefreshStoreSettings();
  const navigation = useNavigation();
  const route = useRoute();
  const formikRef = React.useRef(null);

  const isEditMode = route?.params?.mode === 'edit';
  const purchaseDraft = !isEditMode ? route.params?.purchaseDraft : null;
  const originalLines = React.useRef([]);
  const existingPurchase = purchaseDraft || route?.params?.purchaseData;
  const catalogue = useInvoiceCatalogue();

  const {
    bottomSheetRef: itemSheetRef,
    expand: presentItemSheet,
    close: closeItemSheet,
  } = useBottomSheet();
  const [selectedCartItem, setSelectedCartItem] = useState(null);

  useEffect(() => {
    setTimeout(() => {
      console.log('isEditMode', isEditMode);
      console.log('existingPurchase', existingPurchase);
    }, 2000);
  }, [isEditMode, existingPurchase]);

  const theme = useTheme();
  const {
    authState,
    updateAuthState,
    subscription,
    canCreateInvoice,
    fetchSubscription,
    hasPermission,
    isNetRateEnabled,
    isBatchTrackingEnabled,
  } = useAuth();
  // AuthContext recreates this function when the subscription changes.
  const refreshSubscription = React.useRef(fetchSubscription);
  refreshSubscription.current = fetchSubscription;
  const storedata = authState?.user?.store;
  const printMode = usePrintMode(storedata);
    const [afterStoredata, setAfterStoredata] = useState({});
  const [pickingItems, setPickingItems] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [invoicePreviewWidth, setInvoicePreviewWidth] = useState(0);
  const [permissionDenied, setPermissionDenied] = useState(false);

  useEffect(() => {
    const checkPermission = () => {
      if (isEditMode) {
        if (!hasPermission(permissions.CAN_EDIT_PURCHASES)) {
          setPermissionDenied(true);
          setAlertConfig({
            visible: true,
            title: 'Permission Denied',
            message: 'You do not have permission to edit purchases.',
            actions: [{ label: 'Go Back', onPress: () => navigation.goBack() }],
            type: 'error',
          });
        }
      } else {
        if (!hasPermission(permissions.CAN_CREATE_PURCHASES)) {
          setPermissionDenied(true);
          setAlertConfig({
            visible: true,
            title: 'Permission Denied',
            message: 'You do not have permission to create purchases.',
            actions: [{ label: 'Go Back', onPress: () => navigation.goBack() }],
            type: 'error',
          });
        }
      }
    };

    checkPermission();
  }, [isEditMode, hasPermission, navigation]);

  const [vendors, setVendors] = useState([]);
  const [filteredCustomers, setFilteredCustomers] = useState([]);

  const discountSheetRef = React.useRef(null);
  const [discount, setDiscount] = useState({ type: 'flat', value: 0 });

  const [loadingCustomers, setLoadingCustomers] = useState(false);
  const [mobileQuery, setMobileQuery] = useState('');
  const [nameQuery, setNameQuery] = useState('');

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [invoiceLoaded, setInvoiceLoaded] = useState(!isEditMode);
  const [nextInvoiceNo, setNextInvoiceNo] = useState(null);
  const [nextPurchaseNo, setNextPurchaseNo] = useState(null);
  const [purchaseDate, setPurchaseDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isEditingPurchaseNo, setIsEditingPurchaseNo] = useState(true);
  const [manualPurchaseNo, setManualPurchaseNo] = useState('');
  const [loadingPurchaseNo, setLoadingPurchaseNo] = useState(false);


  const insets = useSafeAreaInsets();

  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [remarks, setRemarks] = useState('');
  const [showRemarks, setShowRemarks] = useState(false);
  const [paymentNote, setPaymentNote] = useState('');

  const [paidAmount, setPaidAmount] = React.useState(0);
  const [paidAmountText, setPaidAmountText] = React.useState('');

  const hasUserEditedPaid = React.useRef(false);



  React.useEffect(() => {
    if (!hasUserEditedPaid.current) {
      if (paidAmount === 0) {
        setPaidAmountText('');
      } else {
        setPaidAmountText(parseFloat(paidAmount.toFixed(2)).toString());
      }
    }
  }, [paidAmount]);

  const [showDropdown, setShowDropdown] = useState(false);
  const mobileInputRef = React.useRef(null);
  const nameInputRef = React.useRef(null);



  const handleCustomerSave = data => {
    setSelectedCustomer(data);
    setMobileQuery(data.mobile || '');
    setNameQuery(data.name || '');
    formikRef.current?.setValues({
      ...formikRef.current?.values,
      vendorName: data.name || '',
      vendorNumber: data.mobile || '',
      panNumber: data.panNumber || '',
      gstNumber: data.gstNumber || '',
      address: data.address || '',
      city: data.city || '',
      state: data.state || '',
      country: data.country || '',
      postalCode: data.postalCode || '',
    });
  };

  const shouldShowBackAlert = () => {
    const fv = formikRef.current?.values || {};
    const hasCustomerInfo =
      fv.vendorName?.trim()?.length > 0 ||
      fv.vendorNumber?.trim()?.length > 0 ||
      fv.address?.trim()?.length > 0 ||
      fv.gstNumber?.trim()?.length > 0;

    return invoiceLoaded || hasCustomerInfo;
  };

  const [cartItems, setCartItems] = useState([]);
  const [rememberedLines, setRememberedLines] = useState([]);

  const [showPreview, setShowPreview] = useState(true);

  const handleCartChanged = React.useCallback(() => {
    hasUserEditedPaid.current = false;
  }, []);

  const handleReview = React.useCallback(() => {
    const problem = priceError(cartItems);
    if (problem) return Toast.show({type: 'error', text1: 'Check item prices', text2: problem});
    const fv = formikRef.current?.values || {};
    if (cartItems.length === 0) {
      Toast.show({
        type: 'error',
        text1: 'No items added',
        text2: 'Please add items to the purchase.',
      });
      return;
    }
    if (!manualPurchaseNo.trim() && !isEditMode) {
      Toast.show({
        type: 'error',
        text1: 'Purchase Number Required',
        text2: 'Please enter the purchase invoice number.',
      });
      return;
    }
    if (!fv.vendorNumber || fv.vendorNumber.trim().length < 10) {
      Toast.show({
        type: 'error',
        text1: 'Vendor Mobile Required',
        text2: 'Please enter a valid vendor mobile number.',
      });
      return;
    }
    if (!fv.vendorName || fv.vendorName.trim().length < 2) {
      Toast.show({
        type: 'error',
        text1: 'Vendor Name Required',
        text2: 'Please enter vendor name.',
      });
      return;
    }
    Keyboard.dismiss();
    setShowReviewModal(true);
  }, [cartItems, manualPurchaseNo, isEditMode]);

  const [openBatch, setOpenBatch] = useState(false);
  const handleEditItem = React.useCallback(
    (item, batch = false) => {
      setOpenBatch(batch);
      Keyboard.dismiss();
      setSelectedCartItem({ ...item, previousQty: item.previousQty ?? 0 });
      presentItemSheet();
    },
    [presentItemSheet],
  );

  const onItemSheetUpdate = React.useCallback(
    async updated => {
      const qty = Number(updated.qty || 0);
      const price = Number(updated.price ?? updated.costPrice ?? 0);
      const next = {
        ...updated,
        price,
        costPrice: price,
        rate: price,
        qty,
        quantity: qty,
        _manualDiscountApplied:
          Number(updated.discountPrice) > 0 ||
          Number(updated.discountPercent) > 0,
      };
      if (isEditMode) {
        const source = originalLines.current.find(row => row._lineId === next._lineId);
        if (source) {
          await checkPurchaseStock([source], [next], api,
            isBatchTrackingEnabled || storedata?.settings?.batchNumberTracking, next._lineId);
        }
      }
      setRememberedLines(lines => rememberPurchaseLine(lines, next));
      setCartItems(prev =>
        qty <= 0
          ? prev.filter(i => !samePItem(i, next))
          : prev.map(i =>
              samePItem(i, next)
                ? { ...next, _saleTaxChanged: next._saleTaxChanged || i._saleTaxChanged || !!i.isTaxInclusive !== !!next.isTaxInclusive, previousQty: i.previousQty ?? 0 }
                : i,
            ),
      );
      hasUserEditedPaid.current = false;
      closeItemSheet();
    },
    [closeItemSheet, isEditMode, isBatchTrackingEnabled, storedata?.settings?.batchNumberTracking],
  );
  const [invoiceKind, setInvoiceKind] = useState(
    storedata?.gstNumber ? 'gst' : 'non-gst',
  );
  const vendorHasGst = !!(
    formikRef.current?.values?.gstNumber || selectedCustomer?.gstNumber
  );

  const isGstInvoice = vendorHasGst ? invoiceKind === 'gst' : false;

  const initialValues = useMemo(
    () =>
      existingPurchase
        ? {
            vendorName: existingPurchase.vendorName || '',
            vendorNumber: existingPurchase.vendorMobile || '',
            gstNumber: existingPurchase.vendorGstNumber || '',
            address: existingPurchase.vendorAddress || '',
            city: existingPurchase.vendorCity || '',
            state: existingPurchase.vendorState || '',
            country: 'India',
            postalCode: existingPurchase.vendorPostalCode || '',
            purchaseNumber: existingPurchase.invoiceNumber,
            panNumber: existingPurchase.vendorPanNumber || '',
          }
        : {
            vendorName: '',
            vendorNumber: '',
            gstNumber: '',
            address: '',
            city: '',
            state: '',
            country: 'India',
            postalCode: '',
            purchaseNumber: '',
          },
    [existingPurchase],
  );

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    actions: [],
  });

  const showAlert = (title, message, actions = [], type = 'info') => {
    setAlertConfig({
      visible: true,
      title,
      message,
      actions,
      type,
    });
  };

  useFocusEffect(
    React.useCallback(() => {
      const onBackPress = () => {
        if (pickingItems) {
          Keyboard.dismiss();
          setPickingItems(false);
          return true;
        }
        if (
          invoiceLoaded &&
          showPreview &&
          cartItems.length > 0
        ) {
          showAlert(
            'Cancel',
            'Are you sure you want to cancel? All changes will be lost.',
            [
              {
                label: 'No',
                mode: 'text',
                onPress: () =>
                  setAlertConfig(prev => ({ ...prev, visible: false })),
              },
              {
                label: 'Yes',
                mode: 'contained',
                color: theme.colors.error,
                onPress: () => navigation.goBack(),
              },
            ],
            'warning',
          );

          return true;
        } else {
          navigation.goBack();
          return true;
        }
      };
      const sub = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress,
      );
      return () => sub.remove();
    }, [invoiceLoaded, showPreview, cartItems, navigation, theme.colors.error, pickingItems]),
  );

  useFocusEffect(
    React.useCallback(() => {
      const onFocus = async () => {
        await refreshSubscription.current();
      };

      onFocus();
      if (isEditMode) {
        setLoadingPurchaseNo(true);

        setTimeout(() => {
          setLoadingPurchaseNo(false);
        }, 600);
      }
      fetchStoreSnapshotForPreview();
      fetchCustomers();

      return () => {};
    }, [isEditMode]),
  );

  const fetchStoreSnapshotForPreview = async () => {
    try {
      const res = await api.get('/invoice/last');
      if (res?.success && res?.data) {
        setAfterStoredata({
          address: res.data?.address,
          bankDetails: res.data?.bankDetails,
          name: res.data?.name,
          settings: res.data?.settings,
          contactNo: res.data?.contactNo,
          logoUrl: res.data?.logoUrl,
          gstNumber: res.data?.gstNumber,
          signatureUrl: res.data?.signatureUrl,
        });
      }
    } catch {
      // Preview falls back to auth `storedata`
    }
  };

  const fetchCustomers = async () => {
    try {
      setLoadingCustomers(true);
      const res = await api.get('/vendor?limit=20000');
      if (res.success && res.data.docs) {
        setVendors(res.data.docs);
        setFilteredCustomers(res.data.docs);
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: 'Failed to load vendors',
      });
    } finally {
      setLoadingCustomers(false);
    }
  };

  function getFinancialYear(date = new Date()) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    if (month >= 4) {
      return `${String(year).slice(-2)}${String(year + 1).slice(-2)}`;
    } else {
      return `${String(year - 1).slice(-2)}${String(year).slice(-2)}`;
    }
  }

  async function getNextPurchaseNumber() {
    try {
      const key = 'LAST_PURCHASE_NUMBER';
      let last = await AsyncStorage.getItem(key);

      if (!last) {
        const base = `PUR-${Date.now()}-1`;
        await AsyncStorage.setItem(key, base);
        return base;
      }

      const parts = last.split('-');
      const prefix = parts[0];
      const timestamp = parts[1];
      let count = parseInt(parts[2], 10);

      count++;

      const newNum = `${prefix}-${timestamp}-${count}`;
      await AsyncStorage.setItem(key, newNum);

      return newNum;
    } catch (e) {
      return `PUR-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
    }
  }

  const debouncedSearch = useMemo(
    () =>
      debounce((mobileQ, nameQ) => {
        const m = (mobileQ || '').trim();
        const n = (nameQ || '').trim().toLowerCase();

        if (!m && !n) {
          setFilteredCustomers(vendors);
          return;
        }

        setFilteredCustomers(
          vendors.filter(c => {
            const nameMatch = n
              ? (c.name || '').toLowerCase().includes(n)
              : true;
            const mobileMatch = m
              ? (c.mobile || '').includes(m) ||
                (c.mobile || '')
                  .replace(/\D/g, '')
                  .includes(m.replace(/\D/g, ''))
              : true;
            if (n && m) return nameMatch && mobileMatch;
            if (n) return nameMatch;
            return mobileMatch;
          }),
        );
      }, 200),
    [vendors],
  );

  const handleMobileChange = text => {
    setMobileQuery(text);
    formikRef.current?.setFieldValue?.('vendorNumber', text);
    if (selectedCustomer && text !== selectedCustomer.mobile && !(purchaseDraft && !selectedCustomer.mobile && selectedCustomer._id === purchaseDraft.vendor)) {
      setSelectedCustomer(null);
    }
    debouncedSearch(text, nameQuery);
  };

  const handleNameChange = text => {
    setNameQuery(text);
    formikRef.current?.setFieldValue?.('vendorName', text);
    if (selectedCustomer && text !== selectedCustomer.name) {
      setSelectedCustomer(null);
    }
    debouncedSearch(mobileQuery, text);
  };



  const handleAnyInputFocus = () => setShowDropdown(true);
  const handleAnyInputBlur = () => setShowDropdown(false);
  const closeDropdown = React.useCallback(() => {
    setShowDropdown(false);
    mobileInputRef.current?.blur();
    nameInputRef.current?.blur();
  }, []);

  const renderGstSwitch = (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Text variant="labelSmall" style={{ marginRight: 6 }}>
        {isGstInvoice ? 'GST' : 'Non-GST'}
      </Text>
      <Switch
        value={isGstInvoice}
        onValueChange={val => {
          if (storedata?.gstNumber) {
            setInvoiceKind(val ? 'gst' : 'non-gst');
          }
        }}
        disabled={!storedata?.gstNumber}
        thumbColor={isGstInvoice ? theme.colors.primary : theme.colors.outline}
        trackColor={{
          true: theme.colors.primary + '60',
          false: theme.colors.outline + '40',
        }}
      />
    </View>
  );

  const renderCustomerItem = React.useCallback(
    ({ item }, setFieldValue) => (
      <TouchableRipple
        onPress={() => {
          setSelectedCustomer(item);
          setMobileQuery(item.mobile || '');
          setNameQuery(item.name || '');
          setFieldValue('vendorNumber', item.mobile);
          setFieldValue('vendorName', item.name);
          setFieldValue('panNumber', item.panNumber || '');
          setFieldValue('gstNumber', item.gstNumber || '');
          setFieldValue('address', item.address || '');
          setFieldValue('city', item.city || '');
          setFieldValue('state', item.state || '');
          setFieldValue('country', item.country || '');
          setFieldValue('postalCode', item.postalCode || '');
          closeDropdown();
        }}
        style={styles.dropdownItemMain}
        rippleColor={theme.colors.primary + '20'}
        borderless
      >
        <View style={{ flex: 1, paddingHorizontal: 16 }}>
          <View style={styles.dropdownItemContent}>
            <View style={styles.iconContainer}>
              <TextInput.Icon
                icon="account-circle"
                size={28}
                color={theme.colors.primary}
              />
            </View>

            <View style={styles.customerInfo}>
              {item.name && (
                <Text variant="titleMedium" style={styles.customerName}>
                  {item.name}
                </Text>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon source={'phone'} size={12} />
                <Text variant="bodyMedium" style={styles.customerMobile}>
                  {item.mobile}
                </Text>
              </View>
            </View>
          </View>
          {!!item.address && (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icon source={'map-marker'} size={16} />
              <Text
                variant="bodySmall"
                style={styles.customerAddress}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {item.address}
              </Text>
            </View>
          )}
        </View>
      </TouchableRipple>
    ),
    [theme.colors, closeDropdown],
  );

  useEffect(() => {
    if (existingPurchase?.invoiceNumber) {
      setManualPurchaseNo(String(existingPurchase.invoiceNumber));
      setIsEditingPurchaseNo(true);
    }
  }, [isEditMode, existingPurchase]);

  useEffect(() => {
    const loadInvoiceDetails = async () => {
      if (purchaseDraft || (isEditMode && existingPurchase?._id)) {
        try {
          const res = purchaseDraft ? {success:true,data:purchaseDraft} : await api.get(`/purchase/id/${existingPurchase._id}`);


          if (res?.success && res?.data) {
            const fullInvoice = res.data;
            formikRef.current?.setValues(current => ({
              ...current,
              vendorName: fullInvoice.vendorName ?? current.vendorName ?? '',
              vendorNumber: fullInvoice.vendorMobile ?? current.vendorNumber ?? '',
              gstNumber: fullInvoice.vendorGstNumber ?? current.gstNumber ?? '',
              address: fullInvoice.vendorAddress ?? current.address ?? '',
              city: fullInvoice.vendorCity ?? current.city ?? '',
              state: fullInvoice.vendorState ?? current.state ?? '',
              postalCode: fullInvoice.vendorPostalCode ?? current.postalCode ?? '',
              panNumber: fullInvoice.vendorPanNumber ?? current.panNumber ?? '',
            }), false);

            const normalizedItems = (fullInvoice.items || []).map(item => ({
              ...item,

              // ── Identity ──────────────────────────────────────────────
              _id: item._id || item.product,
              _lineId: item._lineId || item._id,
              _originalName: isEditMode ? item.name : undefined,
              _originalRate: isEditMode ? item.rate : undefined,
              productId: item.product?._id || item.product,
              product: item.product?._id || item.product,

              // ── Price — exactly as stored in DB ──────────────────────
              costPrice: Number(item.costPrice ?? item.rate ?? 0),
              price: Number(item.costPrice ?? item.rate ?? 0),
              rate: Number(item.rate ?? 0),

              // ── Tax inclusive flag — DB field name ───────────────────
              isPurchaseTaxInclusive: Boolean(
                item.isPurchaseTaxInclusive ?? false,
              ),
              isTaxInclusive: Boolean(item.isTaxInclusive ?? false),

              // ── Purchase discount — exactly as stored ────────────────
              purchaseDiscount: Number(item.purchaseDiscount ?? 0),
              discount: Number(item.purchaseDiscount ?? 0),
              purchaseDiscountType:
                item.purchaseDiscountType === 'percentage'
                  ? 'percentage'
                  : 'amount',
              purchaseDiscountPercentage: Number(
                item.purchaseDiscountPercentage ?? 0,
              ),

              ...purchaseEditorFields(item),
              // ── Quantity ──────────────────────────────────────────────
              qty: Number(item.quantity ?? 0),
              quantity: Number(item.quantity ?? 0),
              previousQty: Number(item.quantity ?? 0),

              // ── Metadata ─────────────────────────────────────────────
              hsn: item.hsn ?? '',
              unit: item.unit ?? 'Piece',
              mrp: Number(item.mrp ?? 0),
              total: Number(item.total ?? 0),

              // ── Stored computed values — trust DB, no recalculation ──
              baseRate: Number(item.baseRate ?? item.rate ?? 0),
              taxableValue: Number(item.taxableValue ?? 0),
              gstAmount: Number(item.gstAmount ?? 0),
            }));

            originalLines.current = normalizedItems.map(row => ({...row}));
            setCartItems(normalizedItems);
            setShowPreview(true);
            if (purchaseDraft) {
              setMobileQuery(fullInvoice.vendorMobile || '');
              setNameQuery(fullInvoice.vendorName || '');

            }
            setSelectedCustomer({
              _id:fullInvoice.vendor,
              state:fullInvoice.vendorState,
              name: fullInvoice.vendorName,
              mobile: fullInvoice.vendorMobile,
              address: fullInvoice.vendorAddress,
              gstNumber: fullInvoice.vendorGstNumber || '',
            });

            if (fullInvoice.date) setPurchaseDate(new Date(fullInvoice.date));
            const loadedPaid = parseFloat(
              Number(fullInvoice.amountPaid ?? 0).toFixed(2),
            );
            setPaidAmount(loadedPaid);
            setPaidAmountText(loadedPaid === 0 ? '' : loadedPaid.toFixed(2));
            setPaymentMethod(fullInvoice.paymentMethod || 'cash');
            setRemarks(fullInvoice.remarks || '');
            setPaymentNote(fullInvoice.paymentNote || '');
            if (fullInvoice.discountTotal && fullInvoice.discountTotal > 0) {
              setDiscount({
                type: 'flat',
                value: Number(fullInvoice.discountTotal),
              });
            }
            hasUserEditedPaid.current = !purchaseDraft || fullInvoice.paymentStatus !== 'paid';

            setInvoiceLoaded(true);
          } else {
            console.warn('Invoice fetch failed or empty data');
          }
        } catch (err) {
          console.error('Failed to fetch invoice details:', err);
        }
      }
    };

    loadInvoiceDetails();
  }, [isEditMode, existingPurchase, purchaseDraft]);

  const customerData = {
      name: formikRef.current?.values?.vendorName || '',
      mobile: formikRef.current?.values?.vendorNumber || '',
      address: formikRef.current?.values?.address || '',
      gstNumber: formikRef.current?.values?.gstNumber || '',
      city: formikRef.current?.values?.city || '',
      state: formikRef.current?.values?.state || '',
      country: formikRef.current?.values?.country || '',
      postalCode: formikRef.current?.values?.postalCode || '',
  };

  const now = new Date();
  const invoiceDate = now;

  const customerGstFinal =
    customerData?.gstNumber || selectedCustomer?.gstNumber;
  const customerStateFinal = customerData?.state || selectedCustomer?.state;

  const isIgst = purchaseDraft && !customerGstFinal && !customerStateFinal ? !!purchaseDraft.isIgst : determineGstType(
    storedata?.gstNumber,
    customerGstFinal,
    storedata?.address?.state,
    customerStateFinal,
  );

  const invoiceCalculations = useMemo(() => {
    let subtotal = 0;
    let totalTax = 0;
    const gstBreakdown = {};

    const computedItems = (cartItems || []).map(item => {
      const qty = Number(item.qty ?? item.quantity ?? 0);

      const rawCostPrice = Number(item.costPrice ?? item.price ?? 0);
      const purchaseDiscount = Number(item.purchaseDiscount ?? 0);
      const netRate = Math.max(0, rawCostPrice - purchaseDiscount);
      const mrp = item.mrp;
      const sellingDiscount = Number(item.sellDiscount ?? 0);
      const gstRate = Number(item.purchaseGstRate ?? item.gstRate ?? 0);

      // ✅ FIX: read isPurchaseTaxInclusive first, fallback to isTaxInclusive
      const isPurchaseTaxInclusive = Boolean(
        item.isPurchaseTaxInclusive ?? false,
      );
      const isTaxInclusive = item.isTaxInclusive; // keep in sync for serialisation

      let baseRate = 0;
      let taxableValue = 0;
      let gstAmount = 0;
      let totalAmount = 0;

      if (isPurchaseTaxInclusive) {
        // GST already inside the cost price — extract it for reporting
        baseRate = gstRate > 0 ? netRate / (1 + gstRate / 100) : netRate;
        taxableValue = baseRate * qty;
        gstAmount = taxableValue * (gstRate / 100);
        totalAmount = netRate * qty;
      } else {
        // GST is added on top of the cost price
        baseRate = netRate;
        taxableValue = netRate * qty;
        gstAmount = taxableValue * (gstRate / 100);
        totalAmount = taxableValue + gstAmount;
      }

      subtotal += taxableValue;
      totalTax += gstAmount;

      if (isGstInvoice && gstRate > 0) {
        const cgstAmount = isIgst ? 0 : gstAmount / 2;
        const sgstAmount = isIgst ? 0 : gstAmount / 2;
        const igstAmount = isIgst ? gstAmount : 0;

        if (!gstBreakdown[gstRate]) {
          gstBreakdown[gstRate] = {
            taxableAmount: 0,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            totalGst: 0,
          };
        }
        gstBreakdown[gstRate].taxableAmount += taxableValue;
        gstBreakdown[gstRate].cgstAmount += cgstAmount;
        gstBreakdown[gstRate].sgstAmount += sgstAmount;
        gstBreakdown[gstRate].igstAmount += igstAmount;
        gstBreakdown[gstRate].totalGst += gstAmount;
      }

      return {
        ...item,
        price: rawCostPrice,
        costPrice: rawCostPrice,
        purchaseDiscount,
        sellingDiscount,
        gstRate,
        isTaxInclusive,
        isPurchaseTaxInclusive: isPurchaseTaxInclusive,
        baseRate,
        taxableValue,
        gstAmount,
        qty,
        total: Number(totalAmount.toFixed(4)),
        mrp,
        previousQty: item.previousQty ?? qty,
        product: item.product || item.productId,
      };
    });

    const grandTotalRaw = subtotal + totalTax;

    const invoiceDiscountTotal = (() => {
      if (discount?.type === 'flat') {
        return Number(discount?.value || 0);
      }
      if (discount?.type === 'percent') {
        return grandTotalRaw * (Number(discount?.value || 0) / 100);
      }
      return 0;
    })();

    const netTotal = grandTotalRaw - invoiceDiscountTotal;
    const roundedTotal = Math.round(netTotal);
    const roundOff = Number((roundedTotal - netTotal).toFixed(2));
    const netTotalExclusiveOnly = netTotal;

    const totalQuantity = computedItems.reduce(
      (sum, it) => sum + (it.qty || 0),
      0,
    );

    return {
      subtotal,
      netTotal,
      netTotalExclusiveOnly,
      roundOff,
      totalTax,
      grandTotal: grandTotalRaw,
      roundedTotal,
      grandTotalRaw,
      discountTotal: Number(invoiceDiscountTotal.toFixed(2)),
      totalQuantity,
      itemCount: computedItems.length,
      gstBreakdown: isGstInvoice ? gstBreakdown : {},
      computedItems,
    };
  }, [cartItems, isGstInvoice, discount, isIgst]);

  React.useEffect(() => {
    const gt = parseFloat(
      Number(
        invoiceCalculations?.roundedTotal ?? invoiceCalculations?.netTotal ?? 0,
      ).toFixed(2),
    );
    if (!hasUserEditedPaid.current) {
      setPaidAmount(gt);
      setPaidAmountText(gt === 0 ? '' : gt.toFixed(2));
    }
  }, [invoiceCalculations.roundedTotal, invoiceCalculations.netTotal, cartItems]);

  const payment = React.useMemo(() => {
    const grandTotal = Number(
      invoiceCalculations?.roundedTotal ?? invoiceCalculations?.netTotal ?? 0,
    );

    const paid = Math.max(0, Number.isFinite(paidAmount) ? paidAmount : 0);
    const normPaid = Math.min(paid, grandTotal);
    const due = Math.max(0, grandTotal - normPaid);

    let status = 'unpaid';
    if (normPaid === 0 && grandTotal > 0) status = 'unpaid';
    else if (due === 0 && grandTotal > 0) status = 'paid';
    else if (normPaid > 0 && normPaid < grandTotal) status = 'partial';

    return { grandTotal, paid: normPaid, due, status };
  }, [
    invoiceCalculations?.roundedTotal,
    invoiceCalculations?.netTotal,
    paidAmount,
  ]);

  const getStatusStyle = (status, theme) => {
    switch (status) {
      case 'paid':
        return {
          bg: theme.colors.primary,
          fg: theme.colors.onPrimary,
          label: 'Paid',
        };
      case 'partial':
        return {
          bg: theme.colors.tertiary ?? theme.colors.secondary,
          fg: theme.colors.onTertiary ?? theme.colors.onSecondary,
          label: 'Partially Paid',
        };
      default:
        return {
          bg: theme.colors.errorContainer ?? '#FFE5E5',
          fg: theme.colors.error ?? '#B00020',
          label: 'Unpaid',
        };
    }
  };

  const handleSubmit = async (values, formikHelpers) => {
    const problem = priceError(cartItems);
    if (problem) {
      formikHelpers.setSubmitting(false);
      Toast.show({type: 'error', text1: 'Check item prices', text2: problem});
      return;
    }
    if (cartItems.some(row => !isService(row) && row.expiryDate && row.mfgDate && row.expiryDate < row.mfgDate)) {
      Toast.show({type:'error', text1:'Expiry date cannot precede manufacture date'});
      formikHelpers.setSubmitting(false);
      return;
    }
    if (cartItems.some(item => item._barcodeGenerating)) {
      Toast.show({
        type: 'info',
        text1: 'Please wait for barcode generation to finish',
      });
      formikHelpers.setSubmitting(false);
      return;
    }
    formikHelpers.setSubmitting(true);

    try {
      await createPurchase(
        {
          ...values,
        },
        formikHelpers,
      );
    } catch (error) {
      console.error('❌ Error preparing purchase:', error);
      showAlert(
        'Error',
        'Failed to prepare purchase number. Please try again.',
      );
      formikHelpers.setSubmitting(false);
    }
  };

  function determineGstType(storeGst, customerGst, storeState, customerState) {
    const extractStateCode = gst => gst?.substring(0, 2);

    let isIgst = false;

    if (storeGst && customerGst) {
      const storeCode = extractStateCode(storeGst);
      const customerCode = extractStateCode(customerGst);
      if (storeCode && customerCode && storeCode !== customerCode) {
        isIgst = true;
      }
    } else if (storeState && customerState) {
      if (
        storeState.trim().toLowerCase() !== customerState.trim().toLowerCase()
      ) {
        isIgst = true;
      }
    }

    return isIgst;
  }

  const createPurchase = async (values, { setSubmitting, resetForm }) => {
    // console.log('====>purcsj', values);

    if (cartItems.length === 0) {
      showAlert('Error', 'Please add items to the purchase');
      setSubmitting(false);
      return;
    }

    if (!manualPurchaseNo.trim()) {
      Toast.show({
        type: 'error',
        text1: 'Purchase Number Required',
        text2: 'Please enter the purchase invoice number.',
      });
      setSubmitting(false);
      return;
    }

    if (!values.vendorNumber || values.vendorNumber.trim().length < 10) {
      Toast.show({
        type: 'error',
        text1: 'Vendor Mobile Required',
        text2: 'Please enter a valid vendor mobile number.',
      });
      setSubmitting(false);
      return;
    }

    if (!values.vendorName || values.vendorName.trim().length < 2) {
      Toast.show({
        type: 'error',
        text1: 'Vendor Name Required',
        text2: 'Please enter vendor name.',
      });
      setSubmitting(false);
      return;
    }

    const paymentStatus =
      payment.paid === 0 && payment.grandTotal > 0
        ? 'unpaid'
        : payment.due === 0 && payment.grandTotal > 0
        ? 'paid'
        : 'partial';

    const vendorGstFinal = values?.gstNumber || selectedCustomer?.gstNumber;
    const vendorStateFinal = values?.state || selectedCustomer?.state;

    const isIgst = purchaseDraft && !vendorGstFinal && !vendorStateFinal
      ? !!purchaseDraft.isIgst
      : determineGstType(
      storedata?.gstNumber,
      vendorGstFinal,
      storedata?.address?.state,
      vendorStateFinal,
    );

    const purchaseData = {
      vendor: isEditMode
        ? existingPurchase?.vendor
        : selectedCustomer?._id || null,
      vendorName: values.vendorName,
      vendorMobile: values.vendorNumber,
      vendorAddress: values.address || '',
      vendorCity: values.city || '',
      vendorState: values.state || '',
      vendorPostalCode: values.postalCode || '',
      vendorGstNumber: values.gstNumber || '',
      vendorPanNumber: values.panNumber || '',

      invoiceNumber: manualPurchaseNo.trim(),

      date: format(purchaseDate, 'yyyy-MM-dd'),

      items: cartItems.map((item, index) => {
        const rawPrice = Number(item.costPrice ?? item.price ?? 0);

        // ── Purchase discount ─────────────────────────────────────────────
        const discType = (item.purchaseDiscountType ?? '')
          .toLowerCase()
          .includes('percent')
          ? 'percentage'
          : 'amount';

        const discountPct =
          discType === 'percentage'
            ? Number(item.purchaseDiscountPercentage ?? 0)
            : rawPrice > 0
            ? Number(
                ((Number(item.purchaseDiscount ?? 0) / rawPrice) * 100).toFixed(
                  4,
                ),
              )
            : 0;

        const flatDiscount =
          discType === 'percentage'
            ? Number(((discountPct / 100) * rawPrice).toFixed(2))
            : Number(Number(item.purchaseDiscount ?? 0).toFixed(2));

        // ── Selling side discount ─────────────────────────────────────────
        const sellDiscType = (item.discountType ?? '')
          .toLowerCase()
          .includes('percent')
          ? 'percentage'
          : 'amount';

        const sellingPrice = Number(item.sellingPrice ?? 0);

        // If type is "percentage" → read discountPercentage as the % source
        // If type is "amount"     → read discountPrice as the ₹ source,
        //                           then back-calculate the %
        const sellDiscountPct =
          sellDiscType === 'percentage'
            ? Number(item.discountPercentage ?? item.discountPercent ?? 0)
            : sellingPrice > 0
            ? Number(
                (
                  (Number(item.discountPrice ?? 0) / sellingPrice) *
                  100
                ).toFixed(4),
              )
            : 0;

        const sellFlatDiscount =
          sellDiscType === 'percentage'
            ? Number(((sellDiscountPct / 100) * sellingPrice).toFixed(2))
            : Number(Number(item.discountPrice ?? 0).toFixed(2));

        const computed = invoiceCalculations.computedItems[index];

        return {
          name: item.name.trim(),
          hsn: item.hsn || '',
          unit: item.unit || 'Piece',
          ...(isService(item) ? { type: 'service' } : {
          barcode: String(item.barcode ?? item.barcodes?.[0] ?? '').trim(),
          batchNo: purchaseBatchNumber(item,
            isBatchTrackingEnabled || storedata?.settings?.batchNumberTracking),
          ...(item.mfgDate != null ? { mfgDate: item.mfgDate.slice(0,10) } : {}),
          ...(item.expiryDate != null ? { expiryDate: item.expiryDate.slice(0,10) } : {}),
          ...(item.barcodeAsBatch != null
            ? { barcodeAsBatch: item.barcodeAsBatch }
            : {}),
          }),
          mrp: Number(item.mrp ?? 0),

          rate: rawPrice,
          costPrice: rawPrice,

          // ── Purchase discount (always both values stored) ─────────────
          purchaseDiscount: flatDiscount, // always flat ₹
          purchaseDiscountType: discType, // normalized "percentage"/"amount"
          purchaseDiscountPercentage: discountPct, // always the % value

          // ── Selling side (always both values stored) ──────────────────
          sellingPrice,
          sellingDiscount: Number(
            item.sellingDiscount ?? item.sellDiscount ?? 0,
          ),
          discountType: sellDiscType, // normalized "percentage"/"amount"
          discountPrice: sellFlatDiscount, // always flat ₹   e.g. 25
          discountPercentage: sellDiscountPct, // always the %    e.g. 83.3333



          gstRate: Number(item.purchaseGstRate ?? item.gstRate ?? 0),
          isPurchaseTaxInclusive: Boolean(item.isPurchaseTaxInclusive ?? false),
          isTaxInclusive: Boolean(item.isTaxInclusive ?? false),

          quantity: Number(item.qty ?? item.quantity ?? 0),
          ...purchaseLineFields(item, computed, isEditMode),
          ...purchaseIdentity(item),
          total: Number(computed?.total ?? item.total ?? 0),
        };
      }),
      subTotal: Number(invoiceCalculations.subtotal.toFixed(2)),

      gstTotal: Number(invoiceCalculations.totalTax.toFixed(2)),
      isIgst: isIgst,

      discountTotal: Number(invoiceCalculations.discountTotal.toFixed(2)),
      roundOff: Number(invoiceCalculations.roundOff),

      grandTotal: Number(
        (
          invoiceCalculations.roundedTotal ?? invoiceCalculations.netTotal
        ).toFixed(2),
      ),

      paymentStatus,
      amountPaid: Number(payment.paid.toFixed(2)),
      amountDue: Number(payment.due.toFixed(2)),
      paymentMethod: paymentMethod,
      paymentNote: paymentNote || '',
      remarks,
    };

    try {
      let res;

      if (isEditMode && existingPurchase?._id) {
        console.log('Editing existing purchase:', existingPurchase._id);

        console.log('-->', purchaseData);
        await checkPurchaseStock(originalLines.current, cartItems, api,
          isBatchTrackingEnabled || storedata?.settings?.batchNumberTracking);
        res = await api.put(
          `/purchase/id/${existingPurchase._id}`,
          purchaseData,
        );
      } else {
        res = await api.post('/purchase', purchaseData);
      }

      if (res?.success) {
        Toast.show({
          type: 'success',
          text1: isEditMode ? 'Purchase Updated!' : 'Purchase Created!',
          text2: `Purchase #${manualPurchaseNo} ${
            isEditMode ? 'updated' : 'created'
          } successfully.`,
        });

        navigation.replace('PurchaseDetail', {
          purchaseId: res.data._id,
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Failed',
          text2: res?.message || 'Something went wrong',
        });
      }
    } catch (err) {
      console.error('Purchase save failed:', err);
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: err.response?.data?.message || err.message,
      });
    }

    setSubmitting(false);
  };

  const handleDiscard = () => {
    showAlert(
      isEditMode ? 'Discard changes?' : 'Discard purchase?',
      'Your unsaved changes will be lost.',
      [
        {
          label: 'Keep editing',
          mode: 'text',
          onPress: () => setAlertConfig({ ...alertConfig, visible: false }),
        },
        {
          label: 'Discard',
          mode: 'contained',
          color: theme.colors.error,
          onPress: () => navigation?.goBack(),
        },
      ],
      'warning',
    );
  };

  console.log('log', invoiceCalculations.computedItems);

  const handleAddItems = () => {
    const preparedCart = (cartItems || []).map((item, index) => ({
      ...item,
      _id: item._id || item.productId || `${item.name}-${index}`,
      sellingPrice: item.sellingPrice ?? 0,
      qty: item.qty ?? item.quantity ?? 0,
      subtotal: item.total ?? item.subtotal ?? 0,
      previousQty: item.previousQty ?? item.qty ?? item.quantity ?? 0,
    }));
    navigation.push('AddPurchaseItems', {
      isEditMode,
      purchase: true,
      existingCart: preparedCart,
      onItemsSelected: newCart => {
        setCartItems(newCart);

        hasUserEditedPaid.current = false;
        setShowPreview(true);
      },
    });
  };

  // The item picker and the payment panel always show together once loaded.
  const showInvoicePreview = invoiceLoaded;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 80 : 0}
    >
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.dark ? theme.colors.background : '#f4f7fc' }]}
      >
        <View style={{flexDirection: 'row', alignItems: 'center', paddingVertical: 4, paddingRight: 14, backgroundColor: theme.colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: theme.colors.outlineVariant}}>
  <Navbar
  title={isEditMode ? 'Edit Purchase' : 'New Purchase'}
  containerStyle={{marginHorizontal: 0, marginVertical: 0, backgroundColor: theme.colors.surface}}
  showBackButton={true}
  help="Billing"
  onBackPress={() => {
    if (pickingItems) {
      Keyboard.dismiss();
      setPickingItems(false);
      return;
    }
    if (showInvoicePreview && cartItems.length > 0) {
      showAlert(
        'Exit Purchase Invoice',
        'Are you sure you want to Exit? All changes will be lost.',
        [
          {label: 'No', mode: 'text', onPress: () => setAlertConfig(prev => ({...prev, visible: false}))},
          {label: 'Yes', mode: 'contained', color: theme.colors.error, onPress: () => navigation.goBack()},
        ],
        'warning',
      );
    } else {
      navigation.goBack();
    }
  }}
/>
  <Text style={{fontSize: 18, fontWeight: '700'}}>
    {isEditMode ? 'Edit Purchase' : 'New Purchase'}
  </Text>
</View>

        <View style={[styles.draftRow, {paddingHorizontal: 18, paddingVertical: 0}]}>
          <View style={{flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6}}>
            <Icon source={isEditMode ? 'lock-outline' : 'pencil-outline'} size={17} color={theme.colors.primary} />
            {isEditMode ? (
              loadingPurchaseNo ? (
                <TextSkeleton width={120} height={20} />
              ) : (
                <Text variant="titleSmall">
                  {'#'}
                  {existingPurchase.invoiceNumber || '0000'}
                </Text>
              )
            ) : isEditingPurchaseNo || manualPurchaseNo === '' ? (
              <TextInput
                accessibilityLabel="Purchase number"
                dense
                value={manualPurchaseNo}
                textColor={theme.colors.primary}
                underlineColor="transparent"
                contentStyle={{paddingHorizontal: 0}}
                onChangeText={setManualPurchaseNo}
                placeholder="Enter purchase number"
                style={{
                  height: 34, flex: 1, backgroundColor: 'transparent', fontSize: 14, fontWeight: '700',
                }}
                error={manualPurchaseNo === ''}
                maxLength={25}
                helperText={
                  manualPurchaseNo === '' ? 'Purchase number is required' : ''
                }
              />
            ) : (
              <TouchableOpacity onPress={() => setIsEditingPurchaseNo(true)}>
                <Text variant="titleSmall">
                  {'#'}
                  {manualPurchaseNo}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View>
            <TourTarget as={TouchableOpacity} hint="Choose the date on the vendor bill."
              style={{flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 42}}
              activeOpacity={0.8}
              onPress={() => setShowDatePicker(true)}
            >
              <Icon source="calendar-month-outline" size={17} color={theme.colors.primary} />
              <Text variant="bodyMedium" style={{color: theme.colors.onSurfaceVariant}}>
                {format(purchaseDate, 'dd/MM/yyyy')}
              </Text>
            </TourTarget>
          </View>
        </View>

        {showDatePicker && (
          <DateTimePicker
            mode="date"
            display="calendar"
            value={purchaseDate}
            maximumDate={new Date()}
            onChange={(event, selectedDate) => {
              setShowDatePicker(false);
              if (selectedDate) {
                setPurchaseDate(selectedDate);
              }
            }}
          />
        )}

        <Formik
          innerRef={formikRef}
          initialValues={initialValues}
          enableReinitialize={true}
          validationSchema={validationSchema}
          onSubmit={handleSubmit}
        >
          {({
            values,
            errors,
            touched,
            handleChange,
            handleBlur,
            handleSubmit,
            isSubmitting,
            setFieldValue,
          }) => {

            const party = (<>
              <InvoiceParty
                purchase
                values={values} setFieldValue={setFieldValue}
                nameRef={nameInputRef} phoneRef={mobileInputRef}
                onName={handleNameChange} onPhone={handleMobileChange}
                focus={handleAnyInputFocus} blur={handleAnyInputBlur}
                inlineSuggestions={showDropdown && (
                  <Surface style={styles.dropdownSurface} elevation={1}>
                    {loadingCustomers ? (
                      <ActivityIndicator style={{margin: 16}} />
                    ) : !filteredCustomers.length ? (
                      <Text style={{padding: 12, textAlign: 'center'}}>
                        {nameQuery || mobileQuery ? 'No vendors found' : 'No vendors available'}
                      </Text>
                    ) : (
                      <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled"
                        style={styles.dropdownList}>
                        {filteredCustomers.map(item => (
                          <React.Fragment key={item._id}>
                            {renderCustomerItem({item}, setFieldValue)}
                          </React.Fragment>
                        ))}
                      </ScrollView>
                    )}
                  </Surface>
                )}
                onTaxChange={(field, value) => setSelectedCustomer(prev => prev ? {...prev, [field]: value} : prev)}
                onContact={({name, number}) => {
                  closeDropdown();
                  Keyboard.dismiss();
                  const existing = filteredCustomers.find(row => row.mobile === number);
                  handleCustomerSave({...existing, mobile: number,
                    name: (name === number ? existing?.name || '' : name).slice(0,30)});
                }}
              />
            </>);
            const picker = (<>
              {showInvoicePreview ? (
                  <View
                    style={[
                      styles.previewContainer,
                      { backgroundColor: theme.colors.surface },
                    ]}
                  >
                    <PurchaseInlinePicker
                      isEditMode={isEditMode}
                      catalogue={catalogue}
                      cartItems={cartItems}
                      rememberedLines={rememberedLines}
                      setCartItems={setCartItems}
                      totalAmount={invoiceCalculations.roundedTotal}
                      onCartChanged={handleCartChanged}
                      onEditItem={handleEditItem}
                      onReview={handleReview}
                      hideReviewBar

                    />
                  </View>

              ) : (
                <ActivityIndicator style={{ marginTop: 32 }} />
              )}
            </>);
            const accent = theme.dark ? '#91c5ff' : '#1766d6';
            const tint = theme.dark ? '#17355c' : '#e7f1ff';
            const status = getStatusStyle(payment.status, theme);
            const paymentAction = (
              <PaymentMenu value={paymentMethod} onChange={value => {
                setPaymentMethod(value);
                if (value === 'cash') setPaymentNote('');
              }} />
            );
const locked =
  !isEditMode &&
  !selectedCustomer &&
  !(values.vendorNumber?.trim().length >= 10);
const full = payment.due === 0;
const needVendor = () =>
  Toast.show({type: 'error', text1: 'Please add vendor mobile number first'});
const label = {fontSize: 13, fontWeight: '700'};
const muted = {color: theme.colors.onSurfaceVariant};
const amountBox = {width: '38%', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, borderWidth: 1, borderColor: 'transparent', minHeight: 34};
const amountText = {flex: 1, textAlign: 'right', fontSize: 14, fontWeight: '700'};

const paymentPanel = showInvoicePreview ? payScroll => (
  <View style={{gap: 8}}>
    {paymentMethod !== 'cash' && <TextInput mode="outlined" dense label="Payment reference (optional)"
      value={paymentNote} onChangeText={setPaymentNote} />}
    <View style={[styles.draftRow, {flexWrap: 'wrap'}]}>
      <Button compact mode="outlined" labelStyle={styles.paymentActionLabel}
        style={{maxWidth: '100%', borderColor: theme.colors.outlineVariant}}
        onPress={() => {
          Keyboard.dismiss();
          discountSheetRef.current?.present?.();
        }}>
        {discount.value > 0
          ? 'Extra Discount · ' + (discount.type === 'percent' ? discount.value + '%' : '₹' + discount.value)
          : '+ Extra Discount'}
      </Button>
      <Button compact mode="outlined" labelStyle={styles.paymentActionLabel}
        style={{borderColor: theme.colors.outlineVariant}}
        onPress={() => setShowRemarks(open => !open)}>
        {showRemarks ? 'Hide remarks' : remarks ? 'Edit remarks' : '+ Remarks'}
      </Button>
    </View>
    {showRemarks && <TextInput dense multiline mode="outlined" label="Remarks"
      value={remarks} onChangeText={setRemarks} />}
    <View style={[styles.draftRow, {flexWrap: 'wrap'}]}>
      <Text variant="bodySmall" style={muted}>Total qty · {invoiceCalculations.totalQuantity}</Text>
      <Text style={{color: status.fg, backgroundColor: status.bg, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, fontSize: 12}}>
        {status.label}
      </Text>
    </View>
    <View style={styles.draftRow}>
      <Pressable
        style={{flexDirection: 'row', alignItems: 'center', gap: 6}}
        hitSlop={8}
        accessibilityRole="checkbox"
        accessibilityState={{checked: full}}
        onPress={() => {
          if (locked) return needVendor();
          hasUserEditedPaid.current = full;
          const next = full ? 0 : payment.grandTotal;
          setPaidAmount(next);
          setPaidAmountText(next ? next.toFixed(2) : '');
        }}
      >
        <MaterialCommunityIcons
          name={full ? 'checkbox-marked' : 'checkbox-blank-outline'}
          size={18}
          color={full ? accent : theme.colors.onSurfaceVariant}
        />
        <Text style={[label, muted]}>Amount paid</Text>
        {locked && <Icon source="lock" size={14} color={theme.colors.onSurfaceDisabled} />}
      </Pressable>
      <Pressable
  onPress={() => locked && needVendor()}
  style={[amountBox, {borderRadius: 9, borderColor: theme.colors.outlineVariant}]}
>
  <Text style={muted}>₹</Text>
  <View style={{flex: 1}} pointerEvents={locked ? 'none' : 'auto'}>
    <RNTextInput
      style={[amountText, {padding: 0, color: theme.colors.onSurface}]}
      keyboardType="decimal-pad"
      returnKeyType="done"
      selectTextOnFocus
      placeholder="0.00"
      placeholderTextColor={theme.colors.onSurfaceVariant}
      editable={!locked}
      value={paidAmountText}
      onFocus={payScroll.focus}
      onChangeText={text => {
        if (!/^\d*\.?\d{0,2}$/.test(text)) return;
        hasUserEditedPaid.current = true;
        const typed = Number(text) || 0;
        const next = Math.min(typed, payment.grandTotal);
        setPaidAmount(next);
        setPaidAmountText(typed > next ? next.toFixed(2) : text);
      }}
      onBlur={() => { payScroll.blur(); setPaidAmountText(paidAmount > 0 ? String(Number(paidAmount.toFixed(2))) : ''); }}
    />
  </View>
</Pressable>
    </View>

    <View style={[styles.draftRow, {backgroundColor: tint, borderRadius: 9, paddingVertical: 1}]}>
      <Text style={[label, {color: accent, marginLeft: 8}]}>Balance due</Text>
      <View style={amountBox}>
        <Text style={muted}>₹</Text>
        <Text style={[amountText, {color: accent}]}>{payment.due.toFixed(2)}</Text>
      </View>
    </View>
    <Button compact textColor={theme.colors.error} onPress={handleDiscard} disabled={isSubmitting}>Discard</Button>
  </View>
) : null;
            const footer = showInvoicePreview && (
              <View style={[styles.draftRow, {backgroundColor: theme.colors.surface, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 1, borderColor: theme.colors.outlineVariant}]}>
                <View style={{flex: 1}}>
                  <Text variant="bodySmall" style={{color: theme.colors.onSurfaceVariant}}>Total amount</Text>
                  <Text style={{fontSize: payment.grandTotal.toFixed(2).length > 9 ? 15 : 20, lineHeight: 26, fontWeight: '700', color: accent}}>₹{payment.grandTotal.toFixed(2)}</Text>
                </View>
                <Button mode="contained" icon={isEditMode ? 'check' : 'arrow-right'}
                  buttonColor="#1a73e8" textColor="white"
                  labelStyle={{fontSize: 15, fontWeight: '700', marginVertical: 0}}
                  contentStyle={{height: 42, flexDirection: 'row-reverse'}}
                  style={{flex: 1.45, borderRadius: 14}}
                  onPress={isEditMode ? handleSubmit : handleReview}
                  loading={isSubmitting} disabled={isSubmitting || (isEditMode && !cartItems.length)}>
                  {isEditMode ? 'Update Invoice' : 'Preview'}
                </Button>
              </View>
            );
            const extra = (<>
{/* ── REVIEW INVOICE MODAL ── */}
              <Modal
                visible={showReviewModal}
                animationType="slide"
                onRequestClose={() => setShowReviewModal(false)}
              >
                <SafeAreaView
                  style={{ flex: 1, backgroundColor: theme.colors.background }}
                >
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      paddingHorizontal: 16,
                      paddingVertical: 12,
                    }}
                  >
                    <TouchableOpacity
                      onPress={() => setShowReviewModal(false)}
                      hitSlop={8}
                    >
                      <MaterialCommunityIcons
                        name="arrow-left"
                        size={24}
                        color={theme.colors.onSurface}
                      />
                    </TouchableOpacity>
                    <Text variant="titleMedium" style={{ marginLeft: 16 }}>
                      Review Purchase
                    </Text>
                  </View>
                  <DraftCaptureButton purchase onDraft={result => {
                    setShowReviewModal(false);
                    DeviceEventEmitter.emit('draftItems:' + route.key, result);
                  }} />

                  <View
                    style={{
                      flex: 1,
                      marginHorizontal: 8,
                      borderRadius: 8,
                      overflow: 'hidden',
                      backgroundColor: theme.colors.surface,
                      elevation: 2,
                    }}
                    onLayout={({ nativeEvent }) =>
                      setInvoicePreviewWidth(nativeEvent.layout.width)
                    }
                  >
                    <WebView
                      showsVerticalScrollIndicator={false}
                      originWhitelist={['*']}
                      source={{
                        html: generatePurchaseHTML({
                          mainDetailsOnly: true,
                          preview: true,
                          pageFormat: printMode,
                          previewWidth: invoicePreviewWidth,
                          formValues: values,
                          cartItems: invoiceCalculations.computedItems?.length
                            ? invoiceCalculations.computedItems
                            : cartItems,
                          invoiceCalculations,
                          invoiceNumber: isEditMode
                            ? existingPurchase?.invoiceNumber
                            : manualPurchaseNo?.trim() || '—',
                          invoiceDate: isEditMode
                            ? new Date(
                                existingPurchase?.date ||
                                  existingPurchase?.invoiceDate ||
                                  purchaseDate,
                              )
                            : purchaseDate,
                          storedata:
                            Object.keys(afterStoredata).length > 0
                              ? afterStoredata
                              : storedata,
                          isGstInvoice,
                          isNetRateEnabled,
                          payment: {
                            paid: payment.paid,
                            due: payment.due,
                            status: payment.status,
                          },
                        }),
                      }}
                      style={{ flex: 1, backgroundColor: 'white' }}
                      scalesPageToFit={false}
                      scrollEnabled
                      nestedScrollEnabled
                      androidLayerType="software"
                      startInLoadingState
                      javaScriptEnabled
                      domStorageEnabled
                      mixedContentMode="compatibility"
                    />
                  </View>

                  <View
                    style={{
                      padding: 12,
                      backgroundColor: theme.colors.surfaceVariant,
                      borderTopLeftRadius: 16,
                      borderTopRightRadius: 16,
                    }}
                  >
                    <View
                      style={{
                        flexDirection: 'row',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        marginBottom: 10,
                        paddingHorizontal: 4,
                      }}
                    >
                      <Text variant="labelMedium">
                        {invoiceCalculations.totalQuantity} qty ·{' '}
                        {invoiceCalculations.itemCount} items
                      </Text>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text
                          variant="labelSmall"
                          style={{ opacity: 0.7, lineHeight: 12 }}
                        >
                          Net Total
                        </Text>
                        <Text variant="titleMedium">
                          ₹{payment.grandTotal.toFixed(2)}
                        </Text>
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 10 }}>
                      <Button
                        mode="outlined"
                        style={{ flex: 1, borderRadius: 16 }}
                        disabled={isSubmitting}
                        onPress={() => setShowReviewModal(false)}
                      >
                        Edit
                      </Button>
                      <Button
                        mode="contained"
                        icon="check"
                        style={{ flex: 1.5, borderRadius: 16 }}
                        loading={isSubmitting}
                        disabled={isSubmitting}
                        onPress={() => {
                          setShowReviewModal(false);
                          handleSubmit();
                        }}
                      >
                        {isEditMode ? 'Confirm Update' : 'Create Purchase'}
                      </Button>
                    </View>
                  </View>
                </SafeAreaView>
              </Modal>

              {/* ── ITEM PICKER + PAYMENT PANEL ── */}
</>);
            return (
              <BillDraftEditor previewOpen={showReviewModal}
                pickerState={[pickingItems, setPickingItems]}
                computedItems={invoiceCalculations.computedItems}
                loading={!invoiceLoaded}
                party={party} picker={picker} payment={paymentPanel}
                items={cartItems} setItems={setCartItems}
                onEdit={handleEditItem} onChange={handleCartChanged}
                purchase extra={extra} paymentAction={paymentAction} footer={footer}
                lineDetails={(item, index, {onDetailsLayout}) => {
                  if (isService(item)) return null;

                  const line = invoiceCalculations.computedItems[index];
                  return (
                    <View onLayout={onDetailsLayout} style={{gap:4}}>
                      <LineSummary item={item} line={line} />

                      {(isBatchTrackingEnabled || storedata?.settings?.batchNumberTracking) && (
                        <BatchLink item={item} onEdit={handleEditItem} />
                      )}
                    </View>
                  );
                }}
              />
            );

          }}
        </Formik>

        <CustomAlert
          visible={alertConfig.visible}
          title={alertConfig.title}
          message={alertConfig.message}
          type={alertConfig.type}
          actions={alertConfig.actions}
          onDismiss={() => setAlertConfig({ ...alertConfig, visible: false })}
        />
      </SafeAreaView>

      <PurchaseCartItemBottomSheet
        ref={itemSheetRef}
        purchase
        openBatch={openBatch}
        isEditMode={isEditMode}
        item={selectedCartItem}
        onUpdate={onItemSheetUpdate}
      />

      <DiscountBottomSheet
        ref={discountSheetRef}
        discount={discount}
        setDiscount={setDiscount}
        currentTotal={invoiceCalculations.grandTotalRaw || 0}
      />

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  paymentActionLabel: {fontSize: 12, marginHorizontal: 9, marginVertical: 7},
  draftRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  container: {
    flex: 1,
  },
  inputSection: {
    margin: 8,
    padding: 12,
    elevation: 2,
  },
  inputRow: {
    gap: 3,
  },
  input: {
    height: 36,
    fontSize: 14,
  },
  dropdownSurface: {marginTop: 6, borderRadius: 12, overflow: 'hidden'},
  dropdownItemMain: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  dropdownItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    marginHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customerInfo: {
    marginHorizontal: 12,
  },
  customerName: {},
  customerMobile: {
    color: '#444',
    marginLeft: 4,
  },
  customerAddress: {
    color: '#777',
    marginLeft: 4,
    fontStyle: 'italic',
  },
  dropdownOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 999,
    overflow: 'hidden',
  },
  dropdownItem: {
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  dropdownList: {
    maxHeight: Math.min(screenHeight * 0.24, 184),
  },
  errorText: {
    fontSize: 12,
    textAlign: 'left',
  },

  previewWrapper: {
    flex: 1,
    flexDirection: 'column',
  },

  previewContainer: {
    flex: 1,
    margin: 8,
    elevation: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: 'white',
  },



  footer: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelButton: {
    flex: 1,
    borderRadius: 16,
  },
  createButton: {
    flex: 1.5,
    borderRadius: 16,
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
  },
  emptyTitle: {
    marginBottom: 16,
    textAlign: 'center',
    fontWeight: '600',
  },
  emptySubtitle: {
    marginBottom: 32,
    textAlign: 'center',
    color: '#666',
  },
  addItemsButton: {
    paddingHorizontal: 32,
  },
  magnifierButton: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomControls: {
    position: 'absolute',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    zIndex: 10,
  },
  zoomButton: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});