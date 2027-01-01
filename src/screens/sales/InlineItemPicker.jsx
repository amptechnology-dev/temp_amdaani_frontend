import { isService } from '../../utils/itemType';
import { TourTarget } from '../../components/TourTarget';
import { useChromeInsets } from '../../hooks/useScrollChrome';
import { VoiceSearchInput } from '../../components/VoiceSearch';
import * as React from 'react';
import { View, StyleSheet, TextInput as RNTextInput } from 'react-native';
import { Text, useTheme, TextInput, Surface, ActivityIndicator, Icon, Button } from 'react-native-paper';
import { useState, useEffect, useMemo } from 'react';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useAuth, permissions } from '../../context/AuthContext';
import {loadSaleTax, saleTaxKey, withSaleTaxDefault} from './saleTaxPreference';
import PurchaseRateInfo from '../../components/PurchaseRateInfo';
import Toast from 'react-native-toast-message';
import { FlatList, TouchableOpacity, Pressable } from 'react-native';
import SalesBatchSelector from '../../components/SalesBatchSelector';
import BarcodeScannerModal from '../../components/BarcodeScannerModal';
import { productHasBarcode } from '../../utils/barcode';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// ───────── Inline item picker ─────────
const productRef = i => {
  const p = i?.product;
  return String((p && typeof p === 'object' ? p._id : p) ?? '');
};
const itemKey = i =>
  productRef(i) || String(i?._id ?? i?.productId ?? i?.name ?? '');
const unitPrice = i => Number(i?.sellingPrice ?? i?.price ?? 0);
const lineSubtotal = (i, qty) =>
  Math.max(0, unitPrice(i) - Number(i?.discountPrice ?? i?.discount ?? 0)) *
  qty;

const pickerStyles = StyleSheet.create({
  searchWrap: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 6 },
  searchRow: { flexDirection: 'row', alignItems: 'center' },
  scanIconButton: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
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
  discounted: { fontSize: 15, fontWeight: '700', marginRight: 6 },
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
  qtyDisplay: { alignItems: 'center', marginHorizontal: 8, minWidth: 32 },
  qtyText: { fontSize: 16, fontWeight: '600' },
  qtyInput: {
    minWidth: 48,
    textAlign: 'center',
    paddingVertical: 0,
    paddingHorizontal: 0,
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

const sameItem = (a, b) => itemKey(a) === itemKey(b) || a?.name === b?.name;
const discountOf = i => Number(i?.discountPrice ?? i?.discount ?? 0);

const buildItem = (product, qty) => {
  const price = unitPrice(product);
  const base = {
    ...product,
    qty,
    price,
    sellingPrice: price,
    mrp: Number(product.mrp) > 0 ? Number(product.mrp) : 0,
    hsn: product.hsn || '',
  };
  return { ...base, subtotal: lineSubtotal(base, qty) };
};

const rowStyles = StyleSheet.create({
  stepBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    marginLeft: 6,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
});

const round3 = n => Math.round((n + Number.EPSILON) * 1000) / 1000;

// Memoized row: re-renders only when ITS product / cart entry changes
const ItemRow = React.memo(function ItemRow({
  product,
  cartItem,
  showStock,
  onOpen,
  onSetQty,
  onQuantityFocus,
}) {
  const theme = useTheme();
  const inCart = !!cartItem;
  const qty = inCart ? Number(cartItem.qty || 0) : 0;
  const src = inCart ? cartItem : product;
  const price = unitPrice(src);
  const disc = discountOf(src);
  const stock = product.currentStock;
  const [qtyDraft, setQtyDraft] = React.useState(null);

  const stockColors =
    stock <= 5
      ? { bg: '#ffebee', border: '#f44336', text: '#c62828' }
      : stock <= 20
      ? { bg: '#fff3e0', border: '#ff9800', text: '#e65100' }
      : { bg: '#e8f5e9', border: '#4caf50', text: '#2e7d32' };

  const fg = inCart ? theme.colors.surface : theme.colors.primary;

  return (
    <View
      style={[
        pickerStyles.itemContainer,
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
          pickerStyles.itemMain,
          inCart && { backgroundColor: theme.colors.surface },
        ]}
      >
        <Text
          style={[
            pickerStyles.productName,
            inCart && { color: theme.colors.primary, fontWeight: '600' },
          ]}
          numberOfLines={2}
          ellipsizeMode="tail"
        >
          {product.name}{isService(product) ? ' · Service' : ''}
        </Text>

        <View style={pickerStyles.priceRow}>
          {disc > 0 ? (
            <>
              <Text
                style={[
                  pickerStyles.discounted,
                  { color: theme.colors.primary },
                ]}
              >
                ₹{(price - disc).toFixed(2)}
              </Text>
              <Text style={pickerStyles.original}>₹{price.toFixed(2)}</Text>
              <Text style={pickerStyles.perUnit}> per {src.unit || 'pcs'}</Text>
            </>
          ) : (
            <Text
              style={{
                color: theme.colors.primary,
                fontWeight: '700',
                fontSize: 15,
              }}
            >
              ₹{price.toFixed(2)}
              <Text style={pickerStyles.perUnit}> per {src.unit || 'pcs'}</Text>
            </Text>
          )}
        </View>

        <PurchaseRateInfo product={product} context="sale" />
        {showStock && stock !== undefined && (
          <View
            style={[
              pickerStyles.stockBadge,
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

      <TourTarget hint="Adjust the number of units to bill." style={pickerStyles.qtySection}>
        {inCart && (
          <TouchableOpacity
            style={rowStyles.closeBtn}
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
            pickerStyles.qtyControls,
            {
              backgroundColor: inCart
                ? theme.colors.primary
                : theme.colors.surfaceVariant,
            },
          ]}
        >
          <TouchableOpacity
            style={rowStyles.stepBtn}
            disabled={qty <= 0}
            onPress={() => onSetQty(product, round3(qty - 1))}
          >
            <MaterialCommunityIcons
              name="minus"
              size={20}
              color={qty <= 0 ? theme.colors.onSurfaceDisabled : fg}
            />
          </TouchableOpacity>

          {/* tap the number -> type the quantity directly */}
          <View style={pickerStyles.qtyDisplay}>
            <RNTextInput
              style={[
                pickerStyles.qtyText,
                pickerStyles.qtyInput,
                { color: fg },
              ]}
              value={qtyDraft ?? String(qty)}
              keyboardType="decimal-pad"
              selectTextOnFocus
              maxLength={10}
              onFocus={() => {
                setQtyDraft(qty === 0 ? '' : String(qty));
                onQuantityFocus();
              }}
              onChangeText={txt => {
                let v = txt.replace(/,/g, '.').replace(/[^0-9.]/g, '');
                const [i, d] = v.split('.');
                v = d === undefined ? i : `${i}.${d.slice(0, 3)}`; // max 3 decimals
                setQtyDraft(v);
                const n = parseFloat(v);
                if (!isNaN(n) && n > 0) onSetQty(product, round3(n));
              }}
              onBlur={() => {
                const n = parseFloat(qtyDraft);
                setQtyDraft(null);
                if (!isNaN(n) && n <= 0) onSetQty(product, 0); // typed 0 -> remove
              }}
            />
          </View>

          <TouchableOpacity
            style={rowStyles.stepBtn}
            onPress={() => onSetQty(product, round3(qty + 1))}
          >
            <MaterialCommunityIcons name="plus" size={20} color={fg} />
          </TouchableOpacity>
        </View>
      </TourTarget>
    </View>
  );
});

const InlineItemPicker = React.memo(function InlineItemPicker({
  cartItems,
  setCartItems,
  onCartChanged,
  onReview,
  onEditItem,
  totalAmount,
  catalogue,
  hideReviewBar,
  scrollHandlers,
  chromeShown,
  voiceItems,
}) {
  const theme = useTheme();
  const chromeInset = useChromeInsets();
  const listRef = React.useRef(null);
  const offset = React.useRef(0);
  const quantityInput = React.useRef(null);
  const revealQuantity = React.useCallback(() => {
    requestAnimationFrame(() => {
      const input = quantityInput.current;
      if (!input || input !== RNTextInput.State.currentlyFocusedInput()) return;
      listRef.current?.getNativeScrollRef()?.measureInWindow((x, top, width, height) => {
        if (!height) return;
        input.measureInWindow((ix, y, iw, h) => {
          if (!h || input !== RNTextInput.State.currentlyFocusedInput()) return;
          // The list extends under the translated customer and payment panels.
          const bottom = top + height - (chromeShown?.current ? chromeInset : 0);
          const shift = y < top ? y - top - 8 : Math.max(0, y + h + 8 - bottom);
          if (shift) listRef.current?.scrollToOffset({
            offset: Math.max(0, offset.current + shift), animated: false,
          });
        });
      });
    });
  }, [chromeInset, chromeShown]);
  const onQuantityFocus = React.useCallback(() => {
    quantityInput.current = RNTextInput.State.currentlyFocusedInput();
    revealQuantity();
  }, [revealQuantity]);
  const { isStockEnabled, isBatchTrackingEnabled, hasPermission, authState } = useAuth();
  const taxKey = saleTaxKey(authState?.user);
  React.useEffect(() => { void loadSaleTax(taxKey); }, [taxKey]);
  const showBatchSelector = isBatchTrackingEnabled || authState?.user?.store?.settings?.batchNumberTracking === true;
  useEffect(() => {
    if (quantityInput.current) revealQuantity();
  }, [revealQuantity]);
  const [scannerVisible, setScannerVisible] = useState(false);
  const scanRoute = useRoute();
  const [scannedBarcode, setScannedBarcode] = useState(() => scanRoute.params?.scannedBarcode || '');
  const navigation = useNavigation();
  const [createdProducts, setCreatedProducts] = useState([]);

  const {
    records: products,
    loading,
    loadingMore,
    error: catalogueError,
    retry,
    hasNextPage,
    loadMore,
    loadAll,
  } = catalogue;
  const [query, setQuery] = useState(() => scanRoute.params?.scannedBarcode || '');
  useEffect(() => {
    if (scanRoute.params?.scannedBarcode) {
      loadAll();
      navigation.setParams({ scannedBarcode: undefined });
    }
  }, [scanRoute.params?.scannedBarcode, navigation, loadAll]);
  const deferredQuery = React.useDeferredValue(query);
  useEffect(() => {
    if (deferredQuery.trim()) loadAll();
  }, [deferredQuery, loadAll]);

  const available = useMemo(
    () => [
      ...createdProducts,
      ...products.filter(
        p => !createdProducts.some(created => created._id === p._id),
      ),
    ],
    [products, createdProducts],
  );

  const filtered = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return available;
    return available.filter(p =>
      [p.name, p.sku, p.hsn, p.category?.name, ...(p.barcodes || [])].some(v =>
        String(v || '')
          .toLowerCase()
          .includes(q),
      ),
    );
  }, [available, deferredQuery]);

  // Invoice lines the catalogue can't match (renamed/deleted product, or not
  // loaded yet) still need to be visible so they can be edited or removed.
  const extraLines = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    return (cartItems || []).filter(
      c =>
        !available.some(p => sameItem(c, p)) &&
        (!q || String(c.name || '').toLowerCase().includes(q)),
    );
  }, [cartItems, available, deferredQuery]);

  const listData = useMemo(
    () => {
      const rows = [...extraLines, ...filtered];
      if (!voiceItems) return rows;
      const ids = new Set(voiceItems.map(itemKey));
      return [...rows.filter(row => ids.has(itemKey(row))), ...rows.filter(row => !ids.has(itemKey(row)))];
    },
    [extraLines, filtered, voiceItems],
  );

  const totalQty = (cartItems || []).reduce(
    (s, i) => s + Number(i.qty || 0),
    0,
  );

  const cartMap = useMemo(() => {
    const m = new Map();
    (cartItems || []).forEach(c => {
      m.set(itemKey(c), c);
      if (c?.name) m.set('n:' + c.name, c);
    });
    return m;
  }, [cartItems]);

  const setQty = React.useCallback(
    (product, qty) => {
      setCartItems(prev => {
        const idx = prev.findIndex(i => sameItem(i, product));
        if (qty <= 0) return idx >= 0 ? prev.filter((_, n) => n !== idx) : prev;
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = {
            ...next[idx],
            qty,
            subtotal: lineSubtotal(next[idx], qty),
          };
          return next;
        }
        return [...prev, buildItem(withSaleTaxDefault(product, taxKey), qty)];
      });
      onCartChanged?.();
    },
    [setCartItems, onCartChanged, taxKey],
  );

  const handleOpen = React.useCallback(
    (product, cartItem) => {
      if (cartItem) {
        onEditItem?.(cartItem);
        return;
      }
      const item = buildItem(withSaleTaxDefault(product, taxKey), 1);
      setCartItems(prev =>
        prev.some(i => sameItem(i, product)) ? prev : [...prev, item],
      );
      onCartChanged?.();
      onEditItem?.(item);
    },
    [setCartItems, onCartChanged, onEditItem, taxKey],
  );

  useEffect(() => {
    if (!scannedBarcode) return;
    const product = [...createdProducts, ...products].find(record =>
      productHasBarcode(record, scannedBarcode),
    );
    if (product) {
      setScannedBarcode('');
      handleOpen(
        product,
        cartMap.get(itemKey(product)) ?? cartMap.get('n:' + product.name),
      );
    } else if (!loading && !loadingMore && catalogueError) {
      setScannedBarcode('');
      Toast.show({
        type: 'error',
        text1: 'Could not complete barcode lookup',
        text2: 'Retry loading items, then scan again.',
      });
    } else if (!loading && !loadingMore && !hasNextPage) {
      setScannedBarcode('');
      if (hasPermission(permissions.CAN_MANAGE_PRODUCTS)) {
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
      } else {
        Toast.show({
          type: 'info',
          text1: 'No item found for this barcode',
          text2: 'You do not have permission to add items.',
        });
      }
    }
  }, [
    scannedBarcode,
    createdProducts,
    products,
    cartMap,
    handleOpen,
    loading,
    loadingMore,
    hasNextPage,
    catalogueError,
    hasPermission,
    navigation,
    setQty,
  ]);

  const linkVoiceProduct = React.useCallback((line, product) => {
    setCartItems(previous => previous.map(entry => {
      if (entry !== line) return entry;
      const price = unitPrice(entry) || unitPrice(product);
      return buildItem({ ...product, product: product._id, productId: product._id,
        isNewProduct: false, sellingPrice: price }, entry.qty);
    }));
    onCartChanged?.();
  }, [onCartChanged, setCartItems]);

  const renderItem = React.useCallback(
    ({ item: product }) => {
      const selected =
        cartMap.get(itemKey(product)) ?? cartMap.get('n:' + product.name);
      const unlinked = selected?.isNewProduct && !selected.product && !selected.productId;
      const existing = unlinked && available.find(candidate =>
        candidate.name?.toLowerCase().replace(/[\s-]/g, '') === selected.name.toLowerCase().replace(/[\s-]/g, ''));
      return (
        <View>
          <ItemRow
            product={product}
            cartItem={selected}
            showStock={isStockEnabled && !isService(product) && !isService(selected)}
            onOpen={handleOpen}
            onSetQty={setQty}
            onQuantityFocus={onQuantityFocus}
          />
          {unlinked && (
            <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
              {existing ? (
                <Button compact mode="outlined" onPress={() => linkVoiceProduct(selected, existing)}>
                  Use {existing.name} from catalogue
                </Button>
              ) : hasPermission(permissions.CAN_MANAGE_PRODUCTS) ? (
                <Button compact mode="outlined" icon="plus" onPress={() => navigation.push('AddItem', {
                  name: selected.name,
                  voicePrice: selected.price,
                  onItemCreated: created => {
                    setCreatedProducts(prev => [created, ...prev.filter(p => p._id !== created._id)]);
                    linkVoiceProduct(selected, created);
                  },
                })}>Add to catalogue</Button>
              ) : <Text>Ask a store manager to add this item or remove it from the bill.</Text>}
            </View>
          )}
          {selected && !isService(selected) && !isService(product) && !unlinked && showBatchSelector && (
            <SalesBatchSelector
              item={selected}
              onSelect={batch => {
                setCartItems(prev =>
                  prev.map(line =>
                    sameItem(line, selected) ? { ...line, ...batch } : line,
                  ),
                );
                onCartChanged?.();
              }}
            />
          )}
        </View>
      );
    },
    [
      cartMap,
      available,
      hasPermission,
      navigation,
      linkVoiceProduct,
      isStockEnabled,
      showBatchSelector,
      handleOpen,
      onQuantityFocus,
      setQty,
      setCartItems,
      onCartChanged,
    ],
  );

  const keyExtractor = React.useCallback(
    (p, i) => String(p._id ?? p.name ?? i),
    [],
  );

  return (
    <View style={{ flex: 1 }}>
      {scannerVisible && (<BarcodeScannerModal
          visible={scannerVisible}
          onClose={() => setScannerVisible(false)}
          onScanned={code => {
            setScannerVisible(false);
            const value = String(code).trim();
            setQuery(value);
            setScannedBarcode(value);
            loadAll();
          }}
        />)}

      {/* Search + scanner icon on the right */}
      <TourTarget hint="Search by product name, SKU or HSN, or use the icons beside the search box." style={[pickerStyles.searchWrap, pickerStyles.searchRow]}>
        <View style={{ flex: 1 }}>
          <VoiceSearchInput
            searchBar
            mode="outlined"
            dense
            placeholder="Search items by name, SKU or HSN"
            value={query}
            onChangeText={setQuery}
            left={<TextInput.Icon icon="magnify" />}
            right={
              query ? (
                <TextInput.Icon icon="close" onPress={() => setQuery('')} />
              ) : null
            }
            theme={{ roundness: 12 }}
          />
        </View>
        {hasPermission(permissions.CAN_MANAGE_PRODUCTS) && (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Create item"
            onPress={() => navigation.push('AddItem', {
              name: query,
              onItemCreated: newItem => {
                setCreatedProducts(prev => [newItem, ...prev.filter(p => p._id !== newItem._id)]);
                setQuery('');
                setQty(newItem, 1);
              },
            })}
            style={[pickerStyles.scanIconButton, { backgroundColor: theme.colors.primary }]}>
            <Icon source="plus" size={24} color={theme.colors.onPrimary} />
          </TouchableOpacity>
        )}
        <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Scan barcode"
            activeOpacity={0.8}
            onPress={() => setScannerVisible(true)}
            style={[
              pickerStyles.scanIconButton,
              { backgroundColor: theme.colors.primaryContainer },
            ]}
          >
            <Icon
              source="barcode-scan"
              size={22}
              color={theme.colors.primary}
            />
          </TouchableOpacity>
      </TourTarget>

      <View style={pickerStyles.headerRow}>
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
          {...scrollHandlers}
          ref={listRef}
          onLayout={revealQuantity}
          onScroll={event => {
            offset.current = event.nativeEvent.contentOffset.y;
            scrollHandlers?.onScroll?.(event);
          }}
          scrollEventThrottle={16}
          data={listData}
          onEndReached={() => {
            if (hasNextPage && !loadingMore && !catalogueError) loadMore();
          }}
          onEndReachedThreshold={0.3}
          ListFooterComponent={
            catalogueError ? (
              <Button onPress={retry}>{catalogueError} Retry</Button>
            ) : loadingMore ? (
              <Text style={{ padding: 16 }}>
                Loading more items… Search results will update.
              </Text>
            ) : null
          }
          extraData={cartMap}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          initialNumToRender={9}
          maxToRenderPerBatch={5}
          updateCellsBatchingPeriod={16}
          windowSize={7}
          removeClippedSubviews={false}
          contentContainerStyle={[
            pickerStyles.list,
            { paddingBottom: 20 + chromeInset },
          ]}
          ListEmptyComponent={
            <View style={pickerStyles.empty}>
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

      {cartItems.length > 0 && !hideReviewBar && (
        <Surface
          elevation={6}
          style={[
            pickerStyles.bar,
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

export { InlineItemPicker, sameItem, lineSubtotal };
