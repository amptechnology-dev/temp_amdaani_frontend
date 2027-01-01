import { FlashList } from '@shopify/flash-list';
import BillActions from '../../components/BillActions';
import { openInvoice } from '../../hooks/useInvoiceDocument';
import { TourTarget } from '../../components/TourTarget';
import { VoiceSearchbar } from '../../components/VoiceSearch';
import PaymentHistoryButton from '../../components/PaymentHistoryButton';
import React, { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { View, StyleSheet, FlatList, ActivityIndicator, Pressable } from 'react-native';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import {
  Text,
  Icon,
  useTheme,
  Chip,
  FAB,
  Button,
} from 'react-native-paper';
import {
  format,
  isToday,
  isYesterday,
  isThisWeek,
  isThisMonth,
} from 'date-fns';
import api from '../../utils/api';
import {
  useFocusEffect,
  useNavigation,
  useRoute,
} from '@react-navigation/native';
import Navbar from '../../components/Navbar';
import CarouselSlider from '../../components/CarouselSlider';
import { TextSkeleton, TransactionsSkeleton } from '../../components/Skeletons';
import Fuse from 'fuse.js';
import LottieView from 'lottie-react-native';
import { useAuth, permissions } from '../../context/AuthContext';
import NoPermission from '../../components/NoPermission';
import { productHasBarcode } from '../../utils/barcode';

const appendUniqueById = (prev, next) => {
  const seen = new Set(prev.map(i => i._id));
  const filtered = next.filter(i => !seen.has(i._id));
  return [...prev, ...filtered];
};
const FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Today', value: 'today' },
  { label: 'Yesterday', value: 'yesterday' },
  { label: 'This Week', value: 'thisWeek' },
  { label: 'This Month', value: 'thisMonth' },
];

const PAYMENT_STATUS_FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Paid', value: 'paid' },
  { label: 'Partial', value: 'partial' },
  { label: 'Unpaid', value: 'unpaid' },
];

const getLocalDate = d => {
  const date = new Date(d);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
};

// Date filtering function
const filterTransactionsByDate = (transactions, filter, purchase) => {
  if (filter === 'all') return transactions;

  return transactions.filter(t => {
    const rawDate = purchase ? t.date : t.invoiceDate;
    if (!rawDate) return false;

    const localDate = getLocalDate(rawDate);

    switch (filter) {
      case 'today':
        return isToday(localDate);
      case 'yesterday':
        return isYesterday(localDate);
      case 'thisWeek':
        return isThisWeek(localDate);
      case 'thisMonth':
        return isThisMonth(localDate);
      default:
        return true;
    }
  });
};

// Payment status filtering function
const filterTransactionsByPaymentStatus = (
  transactions,
  paymentStatusFilter,
) => {
  if (paymentStatusFilter === 'all') return transactions;

  return transactions.filter(transaction => {
    return transaction.paymentStatus === paymentStatusFilter;
  });
};

// Search filtering function
const filterTransactionsBySearch = (transactions, searchQuery) => {
  if (!searchQuery.trim()) return transactions;

  const query = searchQuery.toLowerCase().trim();
  return transactions.filter(transaction => {
    const customerName = (transaction.customerName || '').toLowerCase();
    const customerMobile = (transaction.customerMobile || '').toLowerCase();
    const invoiceNumber = (transaction.invoiceNumber || '').toLowerCase();

    return (
      customerName.includes(query) ||
      customerMobile.includes(query) ||
      invoiceNumber.includes(query)
    );
  });
};

const transactionKey = item => item._id;
const scrollPosition = { disabled: true };

const TransactionCard = React.memo(function TransactionCard({ item: t, purchase, navigation }) {
  const theme = useTheme();
  const renderHighlightedText = (text, key, matches = []) => {
    if (!text) return null;
    const matchObj = (matches || []).find(m => m.key === key);
    if (
      !matchObj ||
      !Array.isArray(matchObj.indices) ||
      matchObj.indices.length === 0
    ) {
      return text;
    }

    const parts = [];
    let lastIndex = 0;
    matchObj.indices.forEach((range, idx) => {
      const [start, end] = range; // end is inclusive in Fuse
      if (lastIndex < start) {
        parts.push(text.slice(lastIndex, start));
      }
      const matchedText = text.slice(start, end + 1);
      parts.push(
        <Text key={`${key}-hl-${idx}`} style={{ color: theme.colors.primary }}>
          {matchedText}
        </Text>,
      );
      lastIndex = end + 1;
    });
    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex));
    }
    return parts;
  };

  const { colors } = theme;
  const nameKey = purchase ? 'vendorName' : 'customerName';
  const mobileKey = purchase ? 'vendorMobile' : 'customerMobile';
  const name = t[nameKey]?.trim();
  const mobile = t[mobileKey]?.trim();
  const fallback = purchase ? 'No Vendor Found' : 'No Customer Found';
  const payment = String(t.paymentStatus || '').toLowerCase();
  const badge = payment === 'paid' ? styles.paid : payment === 'unpaid' ? styles.unpaid : styles.partial;
  const date = new Date(t.updatedAt || t.invoiceDate);
  const inactive = t.status && t.status !== 'active';

  return (
    <View
      style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.outlineVariant }]}
    >
      <Pressable
        style={styles.cardBody}
        accessibilityRole="button"
        accessibilityLabel={(purchase ? 'Open purchase ' : 'Open invoice ') + (t.invoiceNumber || '')}
        android_ripple={{ color: colors.primaryContainer }}
        onPress={() => {
          if (purchase) {
            if (t._id && navigation.isFocused()) navigation.navigate('PurchaseDetail', { purchaseId: t._id });
          } else {
            openInvoice(navigation, t);
          }
        }}
      >
        <View style={styles.cardRow}>
          <View style={styles.sideColumn}>
            <Text style={[styles.partyName, { color: colors.onSurface }]}>
              {renderHighlightedText(name || mobile || fallback, name ? nameKey : mobileKey, t._matches)}
            </Text>
            {!!name && !!mobile && (
              <View style={styles.inline}>
                <Icon source="phone" size={12} color={colors.onSurfaceVariant} />
                <Text style={[styles.detailText, { color: colors.onSurfaceVariant }]}>
                  {renderHighlightedText(mobile, mobileKey, t._matches)}
                </Text>
              </View>
            )}
          </View>
          <View style={styles.numberColumn}>
            <Text style={[styles.invoiceId, { color: colors.onSurface }]}>
              #{renderHighlightedText(String(t.invoiceNumber || ''), 'invoiceNumber', t._matches)}
            </Text>
            {!!t.edited && (
              <Text style={[styles.tag, { color: colors.onSecondaryContainer, backgroundColor: colors.secondaryContainer }]}>Edited</Text>
            )}
          </View>
          <Text style={[styles.sideColumn, styles.total, { color: colors.primary }]}>
            ₹{Number(t.grandTotal || 0).toFixed(2)}
          </Text>
        </View>
        <View style={[styles.metaRow, { borderTopColor: colors.outlineVariant }]}>
          {!!payment && <Text style={[styles.tag, badge]}>{payment.toUpperCase()}</Text>}
          {!Number.isNaN(date.getTime()) && (
            <View style={styles.inline}>
              <Icon source="calendar" size={13} color={colors.onSurfaceVariant} />
              <Text style={[styles.detailText, { color: colors.onSurfaceVariant }]}>
                {format(date, 'dd MMM yyyy, hh:mm a')}
              </Text>
            </View>
          )}
          {!purchase && !!t.type && (
            <Text style={[styles.tag, { color: colors.onSurfaceVariant, backgroundColor: colors.surfaceVariant }]}>
              {String(t.type).toUpperCase()}
            </Text>
          )}
          {!!inactive && (
            <Text style={[styles.tag, styles.unpaid]}>{String(t.status).toUpperCase()}</Text>
          )}
        </View>
      </Pressable>
      {purchase && (
        <View style={[styles.history, { backgroundColor: colors.primaryContainer }]}>
          <PaymentHistoryButton navigation={navigation} documentId={t._id} invoiceNumber={t.invoiceNumber} purchase />
        </View>
      )}
    </View>
  );
});

const Transactions = ({ isNavbar = true }) => {
  const route = useRoute();
  const { purchase = false } = route.params || {};
  // console.log(purchase)
  const theme = useTheme();
  const navigation = useNavigation();
  const { hasPermission } = useAuth();
  const { bottom } = useSafeAreaInsets();

  // Permission check
  const canView = hasPermission(purchase ? permissions.CAN_VIEW_PURCHASES : permissions.CAN_VIEW_INVOICES);

  if (!canView) {
    // return (
    //   <NoPermission
    //     title="Restricted Access"
    //     message="You do not have permission to view transactions."
    //   />
    // );
  }

  const [allTransactions, setAllTransactions] = useState([]);
  const [filteredTransactions, setFilteredTransactions] = useState([]);
  const [activeFilter, setActiveFilter] = useState(isNavbar ? 'all' : 'today');
  const [activePaymentStatusFilter, setActivePaymentStatusFilter] =
    useState('all');

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(searchQuery), 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [loading, setLoading] = useState(true); // Start with true to show skeleton immediately
  const [initialLoad, setInitialLoad] = useState(true); // New state to track initial load
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const pageRef = useRef(1);
  const isFetchingRef = useRef(false);
  const loadedType = useRef(null);
  const requestRef = useRef(0);
  const loadMoreAllowed = useRef(false);

  // Fuse options
  const fuseOptions = useMemo(() => ({
    includeScore: true,
    includeMatches: true,
    threshold: 0.45,
    minMatchCharLength: 1,
    keys: purchase
      ? [
          { name: 'vendorName', weight: 0.6 },
          { name: 'vendorMobile', weight: 0.4 },
          { name: 'invoiceNumber', weight: 0.5 },
        ]
      : [
          { name: 'customerName', weight: 0.6 },
          { name: 'customerMobile', weight: 0.4 },
          { name: 'invoiceNumber', weight: 0.5 },
        ],
  }), [purchase]);

  const fetchPage = useCallback(
    async (pageToLoad = 1, { reset = false, preservePages = false } = {}) => {
      if (!canView) return;
      if (isFetchingRef.current) return;
      const loadedPages = preservePages ? pageRef.current : 1;
      const request = ++requestRef.current;
      isFetchingRef.current = true;
      setLoading(true);
      setError(null);

      try {
        // Remove filter from API call - we'll filter on frontend
        const responses = await Promise.all(
          Array.from({ length: loadedPages }, (_, index) => api.get(
            `/${purchase ? 'purchase' : 'invoice'}?page=${preservePages ? index + 1 : pageToLoad}&limit=500`,
          )),
        );
        const last = responses[responses.length - 1];
        const res = responses.every(response => response?.success && response.data?.docs)
          ? { ...last, data: { ...last.data, docs: responses.flatMap(response => response.data.docs) } }
          : { success: false };
        if (request !== requestRef.current) return;
        // console.log('Response:', res);
        if (res?.success && res.data?.docs) {
          loadedType.current = purchase;
          setAllTransactions(previous => reset ? res.data.docs : appendUniqueById(previous, res.data.docs));

          // Apply current filter to all transactions
          // We now apply search & date filters in a debounced effect below

          setHasNextPage(Boolean(res.data?.hasNextPage) && res.data.docs.length > 0 && (reset || (Number(res.data?.page) || pageToLoad) > pageRef.current));
          pageRef.current = Number(res.data?.page) || pageToLoad;
        } else {
          setHasNextPage(false);
          setError('Unable to load transactions. Pull down to retry.');
        }
      } catch (e) {
        if (request !== requestRef.current) return;
        setHasNextPage(false);
        setError(e?.message || 'Failed to load transactions');
      } finally {
        if (request === requestRef.current) {
          isFetchingRef.current = false;
          setInitialLoad(false);
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [canView, purchase],
  );


  // Helper to build highlighted parts for matched text
  // Debounced filter application (date filter -> payment status filter -> fuse search)
  const applyFilters = useCallback(() => {
    const dateFiltered = filterTransactionsByDate(
      allTransactions,
      activeFilter,
      purchase,
    );

    const paymentStatusFiltered =
      filterTransactionsByPaymentStatus(
        dateFiltered,
        activePaymentStatusFilter,
      ) || [];

    const rawQuery = (debouncedSearch || '').trim();
    if (!rawQuery) {
      setFilteredTransactions(paymentStatusFiltered);
      return;
    }

    // If the query is purely numeric, perform strict substring matching against
    // invoiceNumber and customerMobile (so phone searches like "9874" work),
    // and build accurate indices for highlighting.
    const isNumeric = /^\d+$/.test(rawQuery);
    if (isNumeric) {
      const q = rawQuery.toLowerCase();

      const findIndices = (str, qstr) => {
        const indices = [];
        if (!str) return indices;
        const s = String(str).toLowerCase();
        let start = 0;
        while (true) {
          const idx = s.indexOf(qstr, start);
          if (idx === -1) break;
          indices.push([idx, idx + qstr.length - 1]);
          start = idx + qstr.length;
        }
        return indices;
      };

      const matched = paymentStatusFiltered
        .map(item => {
          const inv = String(item.invoiceNumber || '');
          const mob = String(item.customerMobile || '');
          const invIndices = findIndices(inv, q);
          const mobIndices = findIndices(mob, q);

          const matches = [];
          if (invIndices.length)
            matches.push({ key: 'invoiceNumber', indices: invIndices });
          if (mobIndices.length)
            matches.push({ key: 'customerMobile', indices: mobIndices });

          const hasScannedItem = (item.items || []).some(line =>
            productHasBarcode(line, rawQuery),
          );
          if (matches.length > 0 || hasScannedItem) {
            return { ...item, _matches: matches };
          }
          return null;
        })
        .filter(Boolean);

      setFilteredTransactions(matched);
      return;
    }

    // Otherwise use Fuse fuzzy search across fields
    const fuse = new Fuse(paymentStatusFiltered, fuseOptions);
    const results = fuse.search(rawQuery);
    const mapped = results.map(r => ({ ...r.item, _matches: r.matches || [] }));
    setFilteredTransactions(mapped);
  }, [allTransactions, activeFilter, activePaymentStatusFilter, debouncedSearch, purchase, fuseOptions]);

  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  const transactionTypeRef = useRef(purchase);
  const fetchPageRef = useRef(fetchPage);
  fetchPageRef.current = fetchPage;
  useFocusEffect(
    useCallback(() => {
      if (!canView) return;
      // Keep loaded pages on return; switching transaction type starts fresh.
      if (transactionTypeRef.current !== purchase) {
        transactionTypeRef.current = purchase;
        pageRef.current = 1;
      }
      // Keep existing cards interactive while the stack returns to the list.
      const refresh = () => fetchPageRef.current(1, { reset: true, preservePages: true });
      let timer;
      if (loadedType.current === purchase) timer = setTimeout(refresh, 750);
      else refresh();
      return () => {
        clearTimeout(timer);
        requestRef.current += 1;
        isFetchingRef.current = false;
        loadMoreAllowed.current = false;
      };
    }, [canView, purchase]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    pageRef.current = 1;
    fetchPage(1, { reset: true });
  };

  const onEndReached = () => {
    if (!loadMoreAllowed.current || !hasNextPage || isFetchingRef.current) return;
    fetchPage(pageRef.current + 1, { reset: false });
  };

  const renderTransactionCard = useCallback(({ item }) => (
    <TransactionCard item={item} navigation={navigation} purchase={purchase} />
  ), [navigation, purchase]);

  const renderEmptyState = () => {
    if (loading || refreshing) return null;

    const getEmptyMessage = () => {
      if (searchQuery.trim()) {
        return `No transactions found for "${searchQuery}"`;
      }

      const filterMessages = {
        today: isNavbar
          ? 'No transactions found for today'
          : 'No sales made today.',
        yesterday: isNavbar
          ? 'No transactions found for yesterday'
          : 'No sales made yesterday',
        thisWeek: isNavbar
          ? 'No transactions found this week'
          : 'No sales made this week',
        thisMonth: isNavbar
          ? 'No transactions found this month'
          : 'No sales made this month',
        all: isNavbar ? 'No transactions found' : 'No sales recorded yet.',
      };

      if (activePaymentStatusFilter !== 'all') {
        return `No ${activePaymentStatusFilter} transactions found`;
      }

      return filterMessages[activeFilter] || filterMessages.all;
    };

    const getTitle = () => {
      if (searchQuery.trim()) return 'No Results';
      if (activePaymentStatusFilter !== 'all')
        return `No ${activePaymentStatusFilter} transactions`;

      return isNavbar
        ? 'No Transactions Found'
        : activeFilter === 'today'
        ? 'No Sales Today'
        : 'No Sales Found';
    };

    const renderActionButton = () => {
      if (isNavbar) return null;

      return (
        <TourTarget hint="Start your first invoice here." style={styles.emptyActionContainer}>
          <Button
            mode="outlined"
            icon="invoice-plus"
            onPress={() => navigation.navigate('NewSale', { mode: 'create' })}
            iconColor="white"
            theme={{ roundness: 12 }}
            size={24}
          >
            Create Invoice
          </Button>
        </TourTarget>
      );
    };

    return (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconContainer}>
          <LottieView
            source={require('../../assets/animations/noinvoice.json')}
            style={{ width: 160, height: 160 }}
            autoPlay
            loop
          />
        </View>
        <Text variant="headlineSmall" style={styles.emptyTitle}>
          {getTitle()}
        </Text>
        <Text
          variant="bodyMedium"
          style={[styles.emptySubtitle, { color: theme.colors.outline }]}
        >
          {getEmptyMessage()}
        </Text>
        {renderActionButton()}
      </View>
    );
  };

  return (
    <>
      {isNavbar && (
        <SafeAreaView
          edges={['top']}
          style={{ backgroundColor: theme.colors.background }}
        />
      )}
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        {isNavbar && <Navbar title={purchase ? 'Purchases' : 'Invoices'} showSettings={!purchase} />}
        {!isNavbar && <CarouselSlider />}
        {!canView ? (
          <View style={{ flex: 1 }}>
            <NoPermission
              title="Restricted Access"
              message="You do not have permission to view transactions."
            />
          </View>
        ) : (
          <>
            {/* Search Bar */}
            <TourTarget hint="Find an invoice by customer name, phone or invoice number." style={[styles.searchContainer, !purchase && styles.invoiceSearch]}>
              <VoiceSearchbar
                placeholder="Search by name, phone, or invoice number..."
                onChangeText={setSearchQuery}
                value={searchQuery}
                style={styles.searchBar}
                inputStyle={{ fontSize: 14 }}
                iconColor={theme.colors.onSurfaceVariant}
                enablesReturnKeyAutomatically
              />
            </TourTarget>

            {/* Date Filters - Only show if there are transactions */}
            {allTransactions.length > 0 && (
              <TourTarget hint="Narrow the list to a time period." style={{}}>
                <FlatList
                  data={FILTERS}
                  keyExtractor={item => item.value}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filters}
                  renderItem={({ item: f }) => (
                    <Chip
                      mode={activeFilter === f.value ? 'flat' : 'outlined'}
                      selected={activeFilter === f.value}
                      style={{
                        marginRight: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      textStyle={{ fontSize: 12, fontWeight: '800' }}
                      onPress={() => setActiveFilter(f.value)}
                    >
                      {f.label}
                    </Chip>
                  )}
                />
              </TourTarget>
            )}

            {/* Payment Status Filters - Only show if there are transactions */}
            {allTransactions.length > 0 && (
              <TourTarget hint="Filter invoices by payment status." style={{}}>
                <FlatList
                  data={PAYMENT_STATUS_FILTERS}
                  keyExtractor={item => item.value}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filters}
                  renderItem={({ item: f }) => (
                    <Chip
                      mode={
                        activePaymentStatusFilter === f.value
                          ? 'flat'
                          : 'outlined'
                      }
                      selected={activePaymentStatusFilter === f.value}
                      style={{
                        marginRight: 8,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                      textStyle={{ fontSize: 12, fontWeight: '800' }}
                      onPress={() => setActivePaymentStatusFilter(f.value)}
                    >
                      {f.label}
                    </Chip>
                  )}
                />
              </TourTarget>
            )}

            {/* List */}
            {initialLoad ? (
              <TransactionsSkeleton count={5} />
            ) : (
              <FlashList
                data={filteredTransactions}
                drawDistance={480}
                maintainVisibleContentPosition={scrollPosition}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
                style={{ flex: 1 }}
                keyExtractor={transactionKey}
                renderItem={renderTransactionCard}
                contentContainerStyle={[
                  filteredTransactions.length === 0
                    ? styles.emptyListContainer
                    : styles.list,
                  { paddingBottom: isNavbar ? 96 + bottom : 164 + Math.max(bottom, 12) },
                ]}
                onEndReached={onEndReached}
                onScrollBeginDrag={() => { loadMoreAllowed.current = true; }}
                onEndReachedThreshold={0.25}
                refreshing={refreshing}
                onRefresh={onRefresh}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={renderEmptyState}
              />
            )}

            {error ? (
              <Text style={[styles.errorText, { color: theme.colors.error }]}>
                {error}
              </Text>
            ) : null}
          </>
        )}
      </View>
      <BillActions
        navigation={navigation}
        purchase={purchase}
        showAutomatic={canView && hasPermission(purchase ? permissions.CAN_CREATE_PURCHASES : permissions.CAN_CREATE_INVOICES)}
        offset={isNavbar ? bottom + 16 : 84 + Math.max(bottom, 12)}
      >
        <FAB
          style={{ backgroundColor: theme.colors.primary }}
          icon={purchase ? 'cart-plus' : 'invoice-plus'}
          accessibilityLabel={purchase ? 'New purchase' : 'New invoice'}
          color="white"
          onPress={() =>
            purchase
              ? navigation.navigate('Purchase')
              : navigation.navigate('NewSale', { mode: 'create' })
          }
        />
      </BillActions>
    </>
  );
};

const styles = StyleSheet.create({
  invoiceSearch: { marginTop: 8 },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 2,
    backgroundColor: 'transparent',
  },
  searchBar: {
    flex: 1,
    elevation: 0,
    borderRadius: 12,
  },
  filters: {
    flexDirection: 'row',
    padding: 5,
    paddingHorizontal: 12,
    paddingTop: 2,
  },
  list: {
    paddingHorizontal: 12,
  },
  emptyListContainer: {
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingTop: 4,
  },
  card: {
    elevation: 1,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  cardBody: {
    flex: 1,
    minHeight: 94,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  cardRow: {
    minHeight: 51,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sideColumn: { flex: 1, minWidth: 0 },
  partyName: { fontSize: 14, lineHeight: 18, fontWeight: '700' },
  numberColumn: { maxWidth: '38%', alignItems: 'center', gap: 2 },
  invoiceId: { fontSize: 13, lineHeight: 18, textAlign: 'center', fontWeight: '700' },
  total: { fontSize: 15, lineHeight: 18, fontWeight: '700', textAlign: 'right' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' },
  detailText: { flexShrink: 1, fontSize: 11, lineHeight: 15 },
  metaRow: {
    minHeight: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 4,
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tag: {
    fontSize: 10,
    fontWeight: '600',
    lineHeight: 14,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  paid: { color: '#206A33', backgroundColor: '#E8F5E9', borderColor: '#4CAF50' },
  unpaid: { color: '#B42318', backgroundColor: '#FFEBEE', borderColor: '#F44336' },
  partial: { color: '#92400E', backgroundColor: '#FFF3E0', borderColor: '#FF9800' },
  history: { marginRight: 8, borderRadius: 24 },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  emptyIconContainer: {
    opacity: 0.6,
  },
  emptyTitle: {
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 8,
  },
  emptySubtitle: {
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 8,
  },
  emptyActionContainer: {
    alignItems: 'center',
  },
  createButtonText: {
    fontWeight: '500',
    marginTop: 4,
  },
  errorText: {
    textAlign: 'center',
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
});

export default Transactions;
