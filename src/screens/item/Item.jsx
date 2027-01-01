import {catalogueKey} from '../../utils/itemCatalogue';
import { itemTypeOf, isService } from '../../utils/itemType';
import BillActions from '../../components/BillActions';
import { openItemEditor } from '../../utils/itemEditor';
import { TourTarget } from '../../components/TourTarget';
import api from '../../utils/api';
import { VoiceSearchbar } from '../../components/VoiceSearch';
import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import {
  Platform,
  Text as RNText,
  View,
  StyleSheet,
  FlatList,
  RefreshControl,
  Pressable,
  TouchableOpacity,
} from 'react-native';
import {
  Text,
  Portal,
  useTheme,
  Chip,
  ActivityIndicator,
  FAB,
  Icon,
  Surface,
} from 'react-native-paper';
import LottieView from 'lottie-react-native';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { useItemPages } from '../../hooks/useItemPages';
import { useAuth, permissions } from '../../context/AuthContext';
import Toast from 'react-native-toast-message';
import CarouselSlider from '../../components/CarouselSlider';
import { ProductListSkeleton } from '../../components/Skeletons';
import Navbar from '../../components/Navbar';
import BarcodeScannerModal from '../../components/BarcodeScannerModal';
import { normalizeBarcode, productHasBarcode, productMatchesSearch } from '../../utils/barcode';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import AdjustStockBottomSheet from '../../components/BottomSheet/AdjustStocksBottmSheet';
import SelectStockReasonBottomSheet from '../../components/BottomSheet/SelectStockReasonBottomSheet';

const SORT_MODES = {
  DEFAULT: 'default',
  RECENT: 'recent',
  TOP_SELLING: 'top_selling',
  SERVICES: 'services',
  LOW: 'low',
  OUT: 'out',
  IN: 'in',
};

// Fixed sort chips that always appear first
const SORT_CHIPS = [
  { kind: 'sort', mode: SORT_MODES.SERVICES, label: 'Services', icon: 'briefcase-outline' },
  { kind: 'sort', mode: SORT_MODES.LOW, label: 'Low Stock', icon: 'alert-outline' },
  { kind: 'sort', mode: SORT_MODES.OUT, label: 'Not in Stock', icon: 'package-variant' },
  { kind: 'sort', mode: SORT_MODES.IN, label: 'In Stock', icon: 'check-circle-outline' },
  {
    kind: 'sort',
    mode: SORT_MODES.RECENT,
    label: 'Recent',
    icon: 'clock-outline',
  },
  {
    kind: 'sort',
    mode: SORT_MODES.TOP_SELLING,
    label: 'Top Selling',
    icon: 'fire',
  },
];

const RealTourTarget = TourTarget;

// Cheap stand-in for TourTarget on list rows
const PlainTarget = ({ as: As = View, hint, children, ...props }) => (
  <As {...props}>{children}</As>
);

const Item = ({ navigation }) => {
  const theme = useTheme();
  const { authState, isStockEnabled, isBatchTrackingEnabled, hasPermission } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [sortMode, setSortMode] = useState(SORT_MODES.DEFAULT);
  const route = useRoute();
  const fromMenu = route.params?.fromMenu;
  const StockLayer = route.name === 'Item' && !fromMenu ? Portal : React.Fragment;
  const openItem = useCallback(item => openItemEditor(navigation, item), [navigation]);


  const adjustSheetRef = useRef(null);
  const reasonSheetRef = useRef(null);
  const [selectedReason, setSelectedReason] = useState(null);
  const [actionType, setActionType] = useState('add');
  const [selectedProductForStock, setSelectedProductForStock] = useState(null);
  const [openToken, setOpenToken] = useState(0);
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [scannerVisible, setScannerVisible] = useState(false);
  useEffect(() => {
    if (!isBatchTrackingEnabled) setScannerVisible(false);
  }, [isBatchTrackingEnabled]);
  const [scannedCode, setScannedCode] = useState('');
  const closeScanner = useCallback(() => setScannerVisible(false), []);

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedQuery(searchQuery), 300);
    return () => clearTimeout(handle);
  }, [searchQuery]);

  const { bottom } = useSafeAreaInsets();

  // ─── Transform ──────────────────────────────────────────────────────────────
  const transformItem = useCallback(
    item => ({
      id: item._id,
      type: itemTypeOf(item),
      name: item.name,
      category: item.category ? item.category : null,
      price: item.sellingPrice,
      sellingPrice: item.sellingPrice,
      discountPrice: item.discountPrice || 0,
      discountType: item.discountType || 'amount',
      discountPercentage: item.discountPercentage || 0,
      purchaseDiscountType: item.purchaseDiscountType || 'amount',
      purchaseDiscountPercentage: item.purchaseDiscountPercentage || 0,
      purchaseDiscountPrice: item.purchaseDiscount ?? item.purchaseDiscountPrice ?? 0,
      isTaxInclusive: item.isTaxInclusive ?? false,
      isPurchaseTaxInclusive: item.isPurchaseTaxInclusive ?? false,
      gstRate: item.gstRate || 0,
      purchaseGstRate: item.purchaseGstRate ?? item.gstRate ?? 0,
      sellCount: item.sellCount || 0,
      currentStock: item.currentStock || 0,
      costPrice: item.costPrice || 0,
      mrp: item.mrp || 0,
      lastPurchasePrice: item.lastPurchasePrice || 0,
      status: item.status,
      unit: item.unit,
      sku: item.sku || '',
      barcodes: item.barcodes || [],
      barcode: item.barcode,
      batchNo: item.batchNo,
      batches: item.batches,
      hsn: item.hsn || '',
      brand: item.brand || '',
      weight: item.weight || 0,
      tags: item.tags || [],
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      sales: 0,
      revenue: 0,
    }),
    [],
  );

  const { items, loading, loadingMore, currentPage, hasNextPage, fetchItems } = useItemPages(transformItem, true, catalogueKey(authState?.user));

  const loadMoreItems = useCallback(() => {
    if (hasNextPage && !loadingMore && !loading) {
      fetchItems(currentPage + 1, true);
    }
  }, [hasNextPage, loadingMore, loading, currentPage, fetchItems]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchItems(1, false, true);
    setRefreshing(false);
  }, [fetchItems]);

  useFocusEffect(
    useCallback(() => {
      fetchItems();
    }, [fetchItems]),
  );

  // ─── Top-selling product (from ALL items) ────────────────────────────────────
  const topSellingProduct = useMemo(() => {
    if (items.length === 0) return null;
    return items.reduce((top, current) => {
      const topSell = top.sellCount || 0;
      const currentSell = current.sellCount || 0;
      if (currentSell > topSell) return current;
      if (currentSell === topSell)
        return current.price > top.price ? current : top;
      return top;
    });
  }, [items]);

  // Categories have their own row below the sorting filters.
  const allChips = useMemo(() => [{ kind: 'all', label: 'All' }, ...SORT_CHIPS], []);
  const categoryCards = useMemo(() => {
    const counts = new Map();
    items.forEach(item => {
      const name = item.category?.name || 'Uncategorised';
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return [
      { name: 'all', label: 'All', count: items.length },
      ...Array.from(counts, ([name, count]) => ({ name, label: name, count }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    ];
  }, [items]);

  // A chip is "active" if:
  // - kind === 'all' → sortMode is DEFAULT AND selectedCategory is 'all'
  // - kind === 'sort' → sortMode === chip.mode
  // - kind === 'category' → selectedCategory === chip.label
  const isChipActive = useCallback(
    chip => {
      if (chip.kind === 'all')
        return sortMode === SORT_MODES.DEFAULT && selectedCategory === 'all';
      if (chip.kind === 'sort') return sortMode === chip.mode;
      if (chip.kind === 'category') return selectedCategory === chip.label;
      return false;
    },
    [sortMode, selectedCategory],
  );

  const handleChipPress = useCallback(chip => {
    if (chip.kind === 'all') {
      setSortMode(SORT_MODES.DEFAULT);
      setSelectedCategory('all');
      return;
    }
    if (chip.kind === 'sort') {
      // Toggle: pressing active sort chip deactivates it (back to DEFAULT)
      setSortMode(prev =>
        prev === chip.mode ? SORT_MODES.DEFAULT : chip.mode,
      );
      return;
    }
    if (chip.kind === 'category') {
      // Toggle: pressing active category chip deactivates it (back to 'all')
      setSelectedCategory(prev => (prev === chip.label ? 'all' : chip.label));
    }
  }, []);

  // ─── Filter + sort pipeline ──────────────────────────────────────────────────
  const storeId = authState?.user?.store?._id;
  const searchBatches = Boolean(storeId && debouncedQuery.trim() &&
    (isBatchTrackingEnabled || authState.user.store.settings?.batchNumberTracking));
  const [batchIndex, setBatchIndex] = useState(null);
  useEffect(() => {
    if (!searchBatches || batchIndex?.items === items) return;
    const controller = new AbortController();
    api.get('/batch/stock-report', {
      params: { stock: 'all', expiry: 'all', days: 30 },
      signal: controller.signal,
    }).then(response => {
      if (controller.signal.aborted || !response?.success) return;
      const index = new Map();
      for (const product of response.data.products) {
        index.set(String(product.productId), [product.barcode, ...product.batches.map(batch => batch.batchNo)]);
      }
      setBatchIndex({ storeId, index, items });
    }).catch(() => {
      if (!controller.signal.aborted) Toast.show({ type: 'info', text1: 'Batch search unavailable' });
    });
    return () => controller.abort();
  }, [searchBatches, storeId, items, batchIndex]);

  const searchFiltered = useMemo(() => {
    const q = debouncedQuery.trim().toLowerCase();
    if (!q) return items;
    const index = searchBatches && batchIndex?.storeId === storeId ? batchIndex.index : null;
    const matches = value => String(value ?? '').toLowerCase().includes(q);
    return items.filter(item => productMatchesSearch(item, q) ||
      matches(item.category?.name || 'Uncategorised') || matches(item.barcode) ||
      matches(item.batchNo) || item.batches?.some(batch => matches(batch.batchNo)) ||
      index?.get(String(item.id))?.some(matches));
  }, [items, debouncedQuery, batchIndex, searchBatches, storeId]);

  const categoryFiltered = useMemo(() => {
    if (selectedCategory === 'all') return searchFiltered;
    return searchFiltered.filter(
      item => (item.category?.name || 'Uncategorised') === selectedCategory,
    );
  }, [searchFiltered, selectedCategory]);

  const orderedItems = useMemo(() => {
    let result = [...categoryFiltered];

    switch (sortMode) {
      case SORT_MODES.RECENT:
        result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        break;
      case SORT_MODES.TOP_SELLING:
        result.sort((a, b) => (b.sellCount || 0) - (a.sellCount || 0));
        break;
      case SORT_MODES.SERVICES:
        return result.filter(isService);
      case SORT_MODES.LOW:
        return result.filter(item => !isService(item) && item.currentStock > 0 && item.currentStock <= 5);
      case SORT_MODES.OUT:
        return result.filter(item => !isService(item) && item.currentStock <= 0);
      case SORT_MODES.IN:
        return result.filter(item => !isService(item) && item.currentStock > 0);
      case SORT_MODES.DEFAULT:
      default:
        result.sort((a, b) => (b.sellCount || 0) - (a.sellCount || 0));
        if (
          topSellingProduct &&
          !searchQuery.trim() &&
          selectedCategory === 'all'
        ) {
          const rest = result.filter(i => i.id !== topSellingProduct.id);
          result = [topSellingProduct, ...rest];
        }
        break;
    }

    return result;
  }, [
    categoryFiltered,
    sortMode,
    topSellingProduct,
    searchQuery,
    selectedCategory,
  ]);

  // ─── Helpers ─────────────────────────────────────────────────────────────────
  const currencyFormatter = useMemo(() => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR',
  }), []);
  const formatCurrency = useCallback(amount => currencyFormatter.format(amount), [currencyFormatter]);

  const openStockSheet = useCallback((item, type) => {
    setSelectedProductForStock(item);
    setActionType(type);
    setSelectedReason(null);
    setOpenToken(t => t + 1); // forces the effect below to re-run every time
  }, []);

  useEffect(() => {
    if (openToken > 0) {
      adjustSheetRef.current?.present();
    }
  }, [openToken]);

  // ─── Renderers ───────────────────────────────────────────────────────────────
  const renderFooter = () => {
    if (!loadingMore) return null;
    return (
      <View style={styles.footerContainer}>
        <ActivityIndicator size="small" />
        <Text
          style={[styles.footerText, { color: theme.colors.onSurfaceVariant }]}
        >
          Loading more items...
        </Text>
      </View>
    );
  };

  const canAdjustStock = isStockEnabled && hasPermission(permissions.CAN_MANAGE_STOCKS);

  const renderItemCard = useCallback(
    ({ item, index }) => {
      const TourTarget = index === 0 ? RealTourTarget : PlainTarget;
      const Text = RNText; // lighter Text for rows
      const isTopSelling =
        topSellingProduct &&
        item.id === topSellingProduct.id &&
        (item.sellCount || 0) > 0;

      const categoryName = item.category?.name?.trim();
      const hasCategory = !!categoryName && !/^no category$/i.test(categoryName);
      const displayPrice =
        item.discountPrice > 0 ? item.price - item.discountPrice : item.price;

      const showStockButton = canAdjustStock && !isService(item);

      return (
        <Surface
          style={[
            styles.itemCard,
            {
              backgroundColor: theme.colors.surface,
              borderColor: isTopSelling
                ? theme.colors.primary
                : theme.colors.outlineVariant,
            },
          ]}
          elevation={1}
        >
          {isTopSelling && (
            <View
              style={[
                styles.topSellingTag,
                { backgroundColor: theme.colors.primary },
              ]}
            >
              <Icon source="trophy" size={10} color={theme.colors.onPrimary} />
              <Text
                style={[
                  styles.topSellingTagText,
                  { color: theme.colors.onPrimary },
                ]}
              >
                Top selling Product
              </Text>
            </View>
          )}

          <Pressable
            android_ripple={{ color: theme.colors.primaryContainer }}
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.name}`}
            style={styles.cardPressArea}
            onPress={() => openItem(item)}
          >
            <View>
              <TourTarget hint="Check the product name, unit and selling price here." style={styles.cardMainRow}>
                <View style={hasCategory ? styles.equalColumn : styles.itemInfo}>
                  <Text style={[styles.itemName, { color: theme.colors.onSurface }]}>
                    {item.name}
                    {isService(item) && <Text style={[styles.unit, {color: theme.colors.primary}]}> · Service</Text>}
                    {!!item.unit && (
                      <Text style={[styles.unit, { color: theme.colors.onSurfaceVariant }]}>
                        {' · '}{item.unit}
                      </Text>
                    )}
                  </Text>
                </View>
                {hasCategory && (
                  <Text style={[styles.category, { color: theme.colors.onSurfaceVariant }]}>
                    {categoryName}
                  </Text>
                )}
                <View style={[styles.priceBlock, hasCategory && styles.equalColumn]}>
                  <Text
                    style={[styles.price, { color: theme.colors.primary }]}
                  >
                    {formatCurrency(displayPrice)}
                  </Text>
                  {item.discountPrice > 0 && (
                    <Text
                      style={[
                        styles.originalPrice,
                        { color: theme.colors.onSurfaceVariant },
                      ]}
                    >
                      {formatCurrency(item.price)}
                    </Text>
                  )}
                </View>
              </TourTarget>

              <View style={[styles.metaRow, { borderTopColor: theme.colors.outlineVariant }]}>
                {isStockEnabled && !isService(item) && item.currentStock !== undefined && (
                  <View
                    style={[
                      styles.stockBadge,
                      {
                        backgroundColor:
                          item.currentStock <= 5
                            ? '#ffebee'
                            : item.currentStock <= 20
                            ? '#fff3e0'
                            : '#e8f5e9',
                        borderWidth: 1,
                        borderColor:
                          item.currentStock <= 5
                            ? '#f44336'
                            : item.currentStock <= 20
                            ? '#ff9800'
                            : '#4caf50',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 10,
                        fontWeight: '600',
                        color:
                          item.currentStock <= 5
                            ? '#c62828'
                            : item.currentStock <= 20
                            ? '#e65100'
                            : '#2e7d32',
                      }}
                    >
                      {item.currentStock} in stock
                    </Text>
                  </View>
                )}
                <View style={styles.soldRow}>
                  <Icon
                    source="cart-outline"
                    size={15}
                    color={theme.colors.onSurfaceVariant}
                  />
                  <Text
                    style={[
                      styles.soldText,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                  >
                    {item.sellCount} sold
                  </Text>
                </View>
                {showStockButton && (
                  <TourTarget as={TouchableOpacity} hint="Open stock adjustment to record a quantity change."
                    activeOpacity={0.85}
                    hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    accessibilityLabel={`Adjust stock for ${item.name}`}
                    onPress={event => {
                      event.stopPropagation();
                      openStockSheet(item, 'add');
                    }}
                    style={[
                      styles.stockButton,
                      { backgroundColor: theme.colors.primaryContainer },
                    ]}
                  >
                    <Icon
                      source="tune"
                      size={18}
                      color={theme.colors.primary}
                    />
                    <Text
                      style={[
                        styles.stockButtonLabel,
                        { color: theme.colors.primary },
                      ]}
                    >
                      Adjust Stock
                    </Text>
                  </TourTarget>
                )}
              </View>
            </View>
          </Pressable>
        </Surface>
      );
    },
    [
      topSellingProduct,
      isStockEnabled,
      canAdjustStock,
      theme.colors,
      formatCurrency,
      openItem,
      openStockSheet,
    ],
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <LottieView
        source={require('../../assets/animations/Emptybox.json')}
        autoPlay
        loop
        style={styles.animation}
      />
      <Text variant="headlineSmall" style={styles.emptyTitle}>
        No Items Found
      </Text>
      <Text
        variant="bodyMedium"
        style={[styles.emptySubtitle, { color: theme.colors.onSurfaceVariant }]}
      >
        {searchQuery
          ? 'Try adjusting your search or filters'
          : 'Start by adding your first item to track sales'}
      </Text>
    </View>
  );

  const renderFixedHeader = () => (
    <View
      style={[styles.fixedHeader, { backgroundColor: theme.colors.background }]}
    >


      <TourTarget hint="Find stock by item, category, batch or barcode." style={styles.searchRow}>
        <VoiceSearchbar
          placeholder="Item, category, batch, barcode"
          rightMicColor="#1565C0"
          iconColor="#475569"
          placeholderTextColor="#64748B"
          onChangeText={setSearchQuery}
          value={searchQuery}
          style={styles.searchbar}
          inputStyle={styles.searchInput}
        />
        {isBatchTrackingEnabled && <TourTarget as={TouchableOpacity} hint="Scan a barcode to look up a product."
          accessibilityRole="button"
          accessibilityLabel="Scan barcode"
          activeOpacity={0.8}
          onPress={() => setScannerVisible(true)}
          style={[styles.scanIconButton, { backgroundColor: theme.colors.primaryContainer }]}
        >
          <Icon source="barcode-scan" size={22} color={theme.colors.primary} />
        </TourTarget>}
      </TourTarget>

      <Text variant="titleSmall" style={styles.categoryHeading}>Categories</Text>
      {!loading && <FlatList
        horizontal
        data={categoryCards}
        keyExtractor={category => category.name}
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.categoryList}
        renderItem={({ item: category }) => {
          const active = selectedCategory === category.name;
          return (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={category.label + ', ' + category.count + ' items'}
              activeOpacity={0.8}
              onPress={() => setSelectedCategory(previous => previous === category.name ? 'all' : category.name)}
              style={[styles.categoryCard, {
                backgroundColor: active ? '#1565C0' : theme.dark ? '#152E4D' : '#E8F1FF',
                borderColor: active ? '#1565C0' : theme.dark ? '#315580' : '#C6DCFF',
              }]}
            >
              <Text
                numberOfLines={2}
                style={[styles.categoryName, {
                  color: active ? '#FFFFFF' : theme.dark ? '#B9D9FF' : '#1459AD',
                }]}
              >
                {category.label}
              </Text>
            </TouchableOpacity>
          );
        }}
      />}

      {/* ── Single unified filter row ── */}
      <TourTarget hint="Filter the list by category." style={styles.filterContainer}>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={allChips}
          keyExtractor={(chip, index) =>
            chip.kind === 'category'
              ? `cat-${chip.label}`
              : `${chip.kind}-${chip.label}-${index}`
          }
          renderItem={({ item: chip }) => {
            const active = isChipActive(chip);
            const isSortChip = chip.kind === 'sort';
            return (
              <Chip
                selected={active}
                onPress={() => handleChipPress(chip)}
                style={styles.filterChip}
                mode={active ? 'flat' : 'outlined'}
                compact
                icon={isSortChip ? chip.icon : undefined}
              >
                {chip.label}
              </Chip>
            );
          }}
          contentContainerStyle={styles.filterChipList}
        />
      </TourTarget>
    </View>
  );

  // ─── Main render ──────────────────────────────────────────────────────────────
  return (
    <SafeAreaView
      edges={fromMenu ? ['top', 'left', 'right'] : ['left', 'right']}
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      {fromMenu && <Navbar title={'Items'} showSettings />}

      {renderFixedHeader()}

      <BarcodeScannerModal
        visible={isBatchTrackingEnabled && scannerVisible}
        onClose={closeScanner}
        onScanned={async code => {
          const value = normalizeBarcode(code);
          setScannedCode(value);
          setSearchQuery(value);
          setDebouncedQuery(value);
          setSelectedCategory('all');
          setSortMode(SORT_MODES.DEFAULT);
          // Confirm against a complete, freshly loaded catalogue before creating.
          const catalogue = await fetchItems(1, false, true);
          if (!catalogue || !navigation.isFocused() || catalogue.some(item => productHasBarcode(item, value))) return;
          if (!hasPermission(permissions.CAN_MANAGE_PRODUCTS)) {
            Toast.show({ type: 'info', text1: 'No item found', text2: 'You do not have permission to add items.' });
            return;
          }
          navigation.navigate('AddItem', {
            barcode: value,
            onItemCreated: () => fetchItems(),
          });
        }}
      />

      {loading ? <ProductListSkeleton count={6} style={{ paddingTop: 16 }} /> : <FlatList
        key={selectedCategory}
        data={orderedItems}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        renderItem={renderItemCard}
        keyExtractor={item => item.id}
        ListEmptyComponent={renderEmptyState}
        ListFooterComponent={renderFooter}
        contentContainerStyle={[
          styles.listContainer,
          orderedItems.length === 0 && styles.emptyListContainer,
          { paddingBottom: fromMenu ? 100 + bottom : 164 + Math.max(bottom, 12) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
          />
        }
        onEndReached={loadMoreItems}
        onEndReachedThreshold={0.5}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={Platform.OS === 'android'}
        initialNumToRender={8}
        maxToRenderPerBatch={6}
        updateCellsBatchingPeriod={50}
        windowSize={5}
      />}

      {hasPermission(permissions.CAN_MANAGE_PRODUCTS) && (
        <BillActions
          navigation={navigation}
          itemMode
          offset={fromMenu ? 20 + bottom : 84 + Math.max(bottom, 12)}
        >
          <FAB
            variant="primary"
            style={{ backgroundColor: theme.colors.primary }}
            icon="package-variant-plus"
            accessibilityLabel="New item"
            color="white"
            onPress={() => navigation.navigate('AddItem')}
          />
        </BillActions>
      )}

      {isStockEnabled && (
        <StockLayer>
          <AdjustStockBottomSheet
            ref={adjustSheetRef}
            productId={selectedProductForStock?.id}
            costPrice={selectedProductForStock?.costPrice || 0}
            selectedReason={selectedReason}
            initialActionType={actionType}
            openSignal={openToken}
            onActionTypeChange={value => { setActionType(value); setSelectedReason(null); }}
            onOpenReason={() => reasonSheetRef.current?.present()}
            onStockAdjusted={() => {
              return fetchItems(1, false);
            }}
          />
          <SelectStockReasonBottomSheet
            ref={reasonSheetRef}
            actionType={actionType}
            selectedReason={selectedReason}
            onSelect={setSelectedReason}
          />
        </StockLayer>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  searchRow: { flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 6 },
  scanIconButton: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  categoryHeading: { marginTop: 6, marginBottom: 6, fontWeight: '700' },
  categoryList: { paddingRight: 8, paddingBottom: 10 },
  categoryCard: {
    minWidth: 48,
    maxWidth: 160,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginRight: 6,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryName: { fontSize: 12, lineHeight: 15, fontWeight: '600', textAlign: 'center' },
  container: { flex: 1 },
  fixedHeader: {
    paddingHorizontal: 16,
    paddingTop: 0,
  },
  searchbar: {
    backgroundColor: '#FFFFFF',
    flex: 1,
    marginTop: 0,
    marginBottom: 0,
    elevation: 0,
    borderRadius: 12,
    height: 44,
  },
  searchInput: { color: '#182230', fontSize: 14, minHeight: 0, alignSelf: 'center' },

  // ── Unified filter row ──
  filterContainer: {
    marginBottom: 12,
  },
  filterChipList: {
    paddingRight: 8,
  },
  filterChip: {
    marginRight: 8,
  },

  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  emptyListContainer: { flexGrow: 1 },

  // ── Card ──
  itemCard: {
    marginBottom: 10,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  topSellingTag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderBottomRightRadius: 10,
    zIndex: 1,
  },
  topSellingTagText: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  cardPressArea: {
    minHeight: 84,
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 10,
  },
  cardMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
  },
  itemName: {
    fontWeight: '700',
    fontSize: 14,
    lineHeight: 18,
    textTransform: 'capitalize',
  },
  unit: {
    fontWeight: '400',
    fontSize: 11,
    lineHeight: 14,
    textTransform: 'capitalize',
  },
  category: {
    flex: 1,
    alignSelf: 'center',
    textAlign: 'center',
    fontSize: 11,
    lineHeight: 14,
    textTransform: 'capitalize',
  },
  equalColumn: { width: '35%' },
  priceBlock: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    alignItems: 'center',
    columnGap: 5,
    maxWidth: '48%',
  },
  price: {
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '700',
    textAlign: 'right',
  },
  originalPrice: {
    fontSize: 11,
    textDecorationLine: 'line-through',
    textAlign: 'right',
    lineHeight: 14,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  soldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '100%',
  },
  soldText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '500',
  },
  stockButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 9,
    paddingVertical: 2,
    minHeight: 28,
    borderRadius: 20,
  },
  stockButtonLabel: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: '700',
    marginLeft: 4,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  animation: { width: 200, height: 200 },
  emptyTitle: {
    marginTop: 16,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptySubtitle: {
    textAlign: 'center',
    lineHeight: 20,
  },
  footerContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  footerText: {
    marginLeft: 8,
    fontSize: 14,
  },
  stockBadge: {
    maxWidth: '100%',
    alignItems: 'center',
    borderRadius: 20,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
});

export default Item;
