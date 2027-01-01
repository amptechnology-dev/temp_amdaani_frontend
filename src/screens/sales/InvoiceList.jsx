import { openInvoice } from '../../hooks/useInvoiceDocument';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { InteractionManager, View, Text as RNText, StyleSheet, ActivityIndicator, Pressable } from 'react-native';
import {
  Text,
  Card,
  Divider,
  Icon,
  IconButton,
  useTheme,
} from 'react-native-paper';
import CarouselSlider from '../../components/CarouselSlider';
import api from '../../utils/api';
import { format } from 'date-fns';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import { FlashList } from '@shopify/flash-list';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons'; 

// Helper to dedupe by _id
const appendUniqueById = (prev, next) => {
  const seen = new Set(prev.map(i => i._id));
  const filtered = next.filter(i => !seen.has(i._id));
  return [...prev, ...filtered];
};

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const formatDate = value => {
  const d = new Date(value);
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

const InvoiceRow = React.memo(({ t, colors, onOpen }) => {
  const name = t.customerName?.trim();
  const sub = colors.onSurfaceVariant;
  return (
    <View
      style={[
        styles.transactionCard,
        { backgroundColor: colors.surface, borderColor: colors.outlineVariant, borderWidth: 1 },
      ]}
    >
      <Pressable
        style={{ paddingHorizontal: 12, paddingVertical: 12, minHeight: 94, justifyContent: 'center' }}
        accessibilityRole="button"
        accessibilityLabel={'Open invoice ' + (t.invoiceNumber || '')}
        onPress={() => onOpen(t)}
      >
        <View style={styles.transactionHeader}>
          <View style={{ flex: 1 }}>
            <RNText style={{ fontSize: 16, fontWeight: '500', color: colors.onSurface }}>
              {name || t.customerMobile}
            </RNText>
            {name ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                <MaterialCommunityIcons name="phone" size={14} color={sub} />
                <RNText style={{ marginLeft: 4, fontSize: 11, color: colors.onSurface }}>
                  {t.customerMobile}
                </RNText>
              </View>
            ) : null}
          </View>
          <RNText style={[styles.transactionId, { color: colors.onSurface }]}>#{t.invoiceNumber}</RNText>
        </View>

        <View style={styles.transactionDatesale}>
          <View style={[styles.tag, { backgroundColor: colors.primaryContainer }]}>
            <RNText style={[styles.tagText, { color: colors.primary, fontSize: 12 }]}>
              {String(t.type || '').toUpperCase()}
            </RNText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <MaterialCommunityIcons name="calendar" size={12} color={sub} />
            <RNText style={[styles.date, { fontSize: 11, color: colors.onSurface }]}>
              {formatDate(t.invoiceDate)}
            </RNText>
          </View>
        </View>

        <View style={styles.transactionDetails}>
          <View style={styles.transactionAmount}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <MaterialCommunityIcons name="currency-inr" size={16} color={sub} />
              <RNText style={{ fontSize: 14, fontWeight: '500', color: colors.onSurface }}>Total</RNText>
            </View>
            <RNText style={{ fontSize: 14, fontWeight: '500', color: colors.onSurface }}>
              {Number(t.grandTotal || 0).toFixed(2)}
            </RNText>
          </View>
          <View style={styles.transactionAmount}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <MaterialCommunityIcons name="credit-card-outline" size={16} color={sub} />
              <RNText style={{ marginLeft: 4, fontSize: 14, fontWeight: '500', color: colors.onSurface }}>
                Status
              </RNText>
            </View>
            <RNText
              style={{
                fontSize: 14,
                fontWeight: '500',
                color: t.paymentStatus === 'paid' ? 'green' : colors.error,
                textTransform: 'capitalize',
              }}
            >
              {t.paymentStatus}
            </RNText>
          </View>
        </View>
      </Pressable>
    </View>
  );
});

const InvoiceList = () => {
  const theme = useTheme();
  const navigation = useNavigation();
  const [invoices, setInvoices] = useState([]);
  const [hasNextPage, setHasNextPage] = useState(true);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const pageRef = useRef(1);
  const isFetchingRef = useRef(false);
  const momentumLockRef = useRef(true); // locked until user scrolls
  const mountedRef = useRef(false);

  const fetchPage = useCallback(
    async (pageToLoad = 1, { reset = false } = {}) => {
      if (isFetchingRef.current) return;
      isFetchingRef.current = true;
      setLoading(true);
      setError(null);

      try {
        const res = await api.get(`/invoice?page=${pageToLoad}&limit=30`); // only page param
        // api instance returns response.data directly; structure: { success, data, ... }

        if (res?.success && res.data?.docs) {
          setInvoices(prev =>
            reset ? res.data.docs : appendUniqueById(prev, res.data.docs),
          );
          setHasNextPage(Boolean(res.data?.hasNextPage));
          pageRef.current = Number(res.data?.page) || pageToLoad; // keep in sync with backend

          // console.log(`Fetched page ${pageToLoad}`, res.data);
        }
      } catch (e) {
        setError(e?.message || 'Failed to load invoices');
      } finally {
        isFetchingRef.current = false;
        setLoading(false);
        setRefreshing(false);
      }
    },
    [],
  );

  // Initial load: run ONCE
  useFocusEffect(
    useCallback(() => {
      pageRef.current = 1;
      const task = InteractionManager.runAfterInteractions(() =>
        fetchPage(1, { reset: true }),
      );
      return () => task.cancel();
    }, [fetchPage]),
  );

  const onRefresh = () => {
    setRefreshing(true);
    // Hard reset to page 1
    pageRef.current = 1;
    fetchPage(1, { reset: true });
  };

  const onEndReached = () => {
    // One call per momentum & only if we truly have more
    if (momentumLockRef.current) return;
    if (!hasNextPage || isFetchingRef.current) return;

    const nextPage = pageRef.current + 1;
    fetchPage(nextPage, { reset: false });
  };

    const openRow = useCallback(t => openInvoice(navigation, t), [navigation]);
  const renderInvoiceCard = useCallback(
    ({ item }) => <InvoiceRow t={item} colors={theme.colors} onOpen={openRow} />,
    [theme.colors, openRow],
  );

  const EmptyInvoiceList = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconContainer}>
        <Icon source="receipt-outline" size={80} color={theme.colors.outline} />
      </View>
      <Text
        variant="headlineSmall"
        style={[styles.emptyTitle, { color: theme.colors.onSurface }]}
      >
        No Invoices Found
      </Text>
      <Text
        variant="bodyLarge"
        style={[styles.emptySubtitle, { color: theme.colors.onSurfaceVariant }]}
      >
        Your invoices will appear here once you create them
      </Text>
      {/* <View style={styles.emptyActions}>
        <IconButton
          icon="plus-circle"
          size={48}
          iconColor={theme.colors.primary}
          onPress={() => navigation.navigate('NewSale')} // Adjust navigation route as needed
        />
        <Text variant="labelLarge" style={[styles.createInvoiceText, { color: theme.colors.primary }]}>
          Create Your First Invoice
        </Text>
      </View> */}
    </View>
  );

  return (
    <View style={styles.container}>
      <CarouselSlider />

      <View style={{ flex: 1 }}>
      <FlashList
        estimatedItemSize={106}
        data={invoices}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        keyExtractor={(item, index) =>
          item?._id ? String(item._id) : `invoice-${index}`
        }
        renderItem={renderInvoiceCard}
        contentContainerStyle={styles.transactionsList}
        showsVerticalScrollIndicator={false}
        // Pagination
        onEndReached={onEndReached}
        onEndReachedThreshold={0.5}
        onScrollBeginDrag={() => {
          momentumLockRef.current = false;
        }}
        onMomentumScrollBegin={() => {
          momentumLockRef.current = false; // unlock on new user scroll
        }}
        ListEmptyComponent={!loading && !refreshing ? EmptyInvoiceList : null}
        // Refresh
        refreshing={refreshing}
        onRefresh={onRefresh}
        // Footer
        ListFooterComponent={
          loading &&
          !refreshing && (
            <ActivityIndicator
              size="small"
              color={theme.colors.primary}
              style={{ marginVertical: 16 }}
            />
          )
        }
        // ListFooterComponentStyle={{ paddingBottom: 20 }}

      />
      </View>

      {error ? (
        <Text
          style={{
            textAlign: 'center',
            color: theme.colors.error,
            paddingVertical: 8,
          }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  transactionsList: { padding: 12 },
  transactionCard: { marginBottom: 4, borderRadius: 12 },
  transactionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  transactionDatesale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  tagText: { fontWeight: '500' },
  transactionId: { letterSpacing: 0.4, fontWeight: '700', fontSize: 14 },
  transactionDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  transactionAmount: { flex: 1 },
  date: { letterSpacing: 0.4, marginLeft: 4 },
  transactionActions: { flexDirection: 'row', justifyContent: 'flex-end' },
  divider: { marginTop: 8, marginBottom: 6 },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    paddingVertical: 64,
    minHeight: 400,
  },
  emptyIconContainer: {
    marginBottom: 24,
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
    marginBottom: 32,
  },
  emptyActions: {
    alignItems: 'center',
  },
  createInvoiceText: {
    fontWeight: '500',
    marginTop: 8,
  },
});

export default InvoiceList;
