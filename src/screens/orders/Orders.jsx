import { TourTarget } from '../../components/TourTarget';
import { VoiceSearchInput } from '../../components/VoiceSearch';
import { View, FlatList, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Button, Checkbox, Text, TextInput, Menu, useTheme } from 'react-native-paper';
import { pendingDelivery } from '../../utils/orderLoadingSheet';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import api from '../../utils/api';
import MCIcon from 'react-native-vector-icons/MaterialCommunityIcons';
import { SafeAreaView } from 'react-native-safe-area-context';

// TODO: replace with API data (GET /api/order?limit=200&sort=-createdAt -> data.docs)
const SAMPLE_ORDERS = [
  {
    _id: '1',
    orderNumber: 'ORD-3',
    customerName: 'Tanmoy',
    customerMobile: '9007124512',
    createdBy: { name: 'Mousom Store' },
    orderDate: '2026-11-26T00:00:00.000Z',
    deliveryDate: null,
    status: 'invoiced',
    items: [{ total: 300 }],
  },
  {
    _id: '2',
    orderNumber: 'ORD-2',
    customerName: 'Tanmoy',
    customerMobile: '9007124512',
    createdBy: { name: 'Mousom Store' },
    orderDate: '2026-11-26T00:00:00.000Z',
    deliveryDate: null,
    status: 'invoiced',
    items: [{ total: 300 }, { total: 600 }, { total: 400 }, { total: 500 }, { total: 60 }],
  },
  {
    _id: '3',
    orderNumber: 'ORD-1',
    customerName: 'Sujan Bose',
    customerMobile: '8420462178',
    createdBy: { name: 'Anusree' },
    orderDate: '2026-10-23T00:00:00.000Z',
    deliveryDate: null,
    status: 'order_taken',
    items: [{ total: 150 }, { total: 3000 }],
  },
];

const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'order_taken', label: 'Order Taken' },
  { key: 'approved', label: 'Approved' },
  { key: 'invoiced', label: 'Invoiced' },
  { key: 'delivered', label: 'Delivered' },
];

const STATUS_META = {
  order_taken: { label: 'Order Taken', color: '#FF9800' },
  approved: { label: 'Approved', color: '#0984E3' },
  invoiced: { label: 'Invoiced', color: '#8E24AA' },
  delivered: { label: 'Delivered', color: '#00B894' },
};

const PAGE_SIZES = [10, 20, 50];

const formatDate = d =>
  d
    ? new Date(d).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '-';

const getAmount = order =>
  (order.items || []).reduce((sum, i) => sum + (i.total || 0), 0);

const Orders = () => {
  const rowPressReady = useRef(false);
  const pressedOrder = useRef(null);
  useFocusEffect(useCallback(() => {
    rowPressReady.current = false;
    pressedOrder.current = null;
    // Let the opening tap and the 220ms stack animation finish first.
    const timer = setTimeout(() => { rowPressReady.current = true; }, 350);
    return () => {
      clearTimeout(timer);
      rowPressReady.current = false;
      pressedOrder.current = null;
    };
  }, []));
  const theme = useTheme();
  const navigation = useNavigation();

  const [orders, setOrders] = useState([]);
  const [selectedOrders, setSelectedOrders] = useState({});
  const eligibleForDelivery = order => order.status === 'invoiced' && order.items?.some(item => pendingDelivery(item) > 0);
  const selectedIds = orders.filter(order => selectedOrders[order._id] && eligibleForDelivery(order)).map(order => order._id);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const fetchOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    setError('');
    try {
      const res = await api.get('/order', {
        params: { limit: 200, sort: '-createdAt' },
      });
      setOrders(res?.data?.docs || []);
    } catch (e) {
      setError(e?.message || 'Failed to load orders');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // refetch whenever the screen comes into focus (e.g. after creating an order)
  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [fetchOrders]),
  );
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [sizeMenuVisible, setSizeMenuVisible] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter(o => {
      if (status !== 'all' && o.status !== status) return false;
      if (!q) return true;
      return (
        o.customerName?.toLowerCase().includes(q) ||
        o.customerMobile?.includes(q) ||
        o.orderNumber?.toLowerCase().includes(q) ||
        o.createdBy?.name?.toLowerCase().includes(q)
      );
    });
  }, [orders, search, status]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageData = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );

  const handleRefresh = () => fetchOrders(true);

  // ── Header ──
  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <MCIcon name="clipboard-list-outline" size={26} color={theme.colors.primary} />
        <Text style={[styles.title, { color: theme.colors.onSurface, marginLeft: 10 }]}>Orders</Text>
      </View>
      <TourTarget hint="Start a new order or open delivery tools here." style={styles.headerActions}>
        {!!selectedIds.length && <Button compact mode="contained" icon="truck-delivery-outline" onPress={() => navigation.navigate('OrderLoadingSheet', { orderIds: selectedIds })}>Deliver Selected ({selectedIds.length})</Button>}
        <Button compact mode="outlined" icon="truck-outline" onPress={() => navigation.navigate('OrderLoadingSheet')}>Deliver</Button>

        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigation.navigate('NewOrder')}
          style={[styles.newBtn, { backgroundColor: theme.colors.primary }]}
        >
          <MCIcon name="plus" size={18} color={theme.colors.onPrimary} />
          <Text style={[styles.newBtnText, { color: theme.colors.onPrimary }]}>
            New Order
          </Text>
        </TouchableOpacity>
      </TourTarget>
    </View>
  );

  // ── Search + per page ──
  const renderSearchRow = () => (
    <TourTarget hint="Search for an order to review or fulfil." style={styles.searchRow}>
      <VoiceSearchInput
        searchBar
        mode="outlined"
        dense
        value={search}
        onChangeText={t => {
          setSearch(t);
          setPage(1);
        }}
        placeholder="Search customer, phone, order no..."
        left={<TextInput.Icon icon="magnify" />}
        style={styles.searchInput}
        outlineStyle={{ borderRadius: 12 }}
      />
      <Menu
        visible={sizeMenuVisible}
        onDismiss={() => setSizeMenuVisible(false)}
        anchor={
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setSizeMenuVisible(true)}
            style={[styles.sizeBtn, { borderColor: theme.colors.outline }]}
          >
            <Text style={{ color: theme.colors.onSurface }}>{pageSize} / page</Text>
            <MCIcon name="chevron-down" size={18} color={theme.colors.onSurface} />
          </TouchableOpacity>
        }
      >
        {PAGE_SIZES.map(size => (
          <Menu.Item
            key={size}
            title={`${size} / page`}
            onPress={() => {
              setPageSize(size);
              setPage(1);
              setSizeMenuVisible(false);
            }}
          />
        ))}
      </Menu>
    </TourTarget>
  );

  // ── Status chips ──
  const renderChips = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipRow}
    >
      {STATUS_FILTERS.map(f => {
        const active = status === f.key;
        return (
          <TouchableOpacity
            key={f.key}
            activeOpacity={0.8}
            onPress={() => {
              setStatus(f.key);
              setPage(1);
            }}
            style={[
              styles.chip,
              {
                borderColor: active ? theme.colors.primary : theme.colors.outlineVariant,
                backgroundColor: active ? `${theme.colors.primary}1A` : 'transparent',
              },
            ]}
          >
            {active ? (
              <MCIcon name="check" size={14} color={theme.colors.primary} />
            ) : null}
            <Text
              style={{
                color: active ? theme.colors.primary : theme.colors.onSurface,
                fontWeight: '600',
                fontSize: 13,
              }}
            >
              {f.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  // ── Order card ──
  const renderOrder = ({ item, index }) => {
    const meta = STATUS_META[item.status] || { label: item.status, color: '#636E72' };
    const canEdit = item.status === 'order_taken';
    const serial = (currentPage - 1) * pageSize + index + 1;

    return (
      <TouchableOpacity
        activeOpacity={0.85}
        onPressIn={() => {
          pressedOrder.current = rowPressReady.current && navigation.isFocused() ? item._id : null;
        }}
        onPress={() => {
          if (!rowPressReady.current || !navigation.isFocused() || pressedOrder.current !== item._id) return;
          rowPressReady.current = false;
          pressedOrder.current = null;
          navigation.navigate('OrderDetails', { id: item._id });
        }}
        style={[
          styles.card,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
          },
        ]}
      >
        <TourTarget hint="Open an order to check its items and status." style={[styles.cardTop, { minHeight: 36 }]}>
          {item.status === 'invoiced' && (
            <Checkbox
              status={selectedIds.includes(item._id) ? 'checked' : 'unchecked'}
              disabled={!eligibleForDelivery(item)}
              accessibilityLabel={`Select ${item.orderNumber} for delivery`}
              onPress={() => {
                pressedOrder.current = null;
                setSelectedOrders(previous => ({ ...previous, [item._id]: !previous[item._id] }));
              }}
            />
          )}
          <Text numberOfLines={1} style={[styles.customer, { color: theme.colors.onSurface, flex: 1, marginRight: 8 }]}>{item.customerName || 'Customer'}</Text>
          <Text numberOfLines={1} style={[styles.orderNo, { color: theme.colors.onSurface, maxWidth: '45%' }]}>#{item.orderNumber}</Text>
        </TourTarget>
        <View style={styles.cardTop}>
          <View style={[styles.metaLine, { flex: 1 }]}>
            <MCIcon name="phone" size={12} color={theme.colors.onSurfaceVariant} />
            <Text style={[styles.metaText, { color: theme.colors.onSurfaceVariant }]}>{item.customerMobile || '-'}</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: meta.color }]}><Text style={styles.statusText}>{meta.label.toUpperCase()}</Text></View>
        </View>
        <View style={styles.cardBottom}>
          <View style={[styles.metaLine, { flex: 1 }]}>
            <MCIcon name="calendar-outline" size={12} color={theme.colors.onSurfaceVariant} />
            <Text style={[styles.metaText, { color: theme.colors.onSurfaceVariant }]}>{formatDate(item.orderDate)}</Text>
          </View>
          {canEdit && <TouchableOpacity accessibilityLabel={'Edit order ' + item.orderNumber} hitSlop={8} onPress={() => navigation.navigate('NewOrder', { orderId: item._id })} style={{ marginHorizontal: 12 }}><MCIcon name="pencil-outline" size={16} color={theme.colors.primary} /></TouchableOpacity>}
          <Text style={[styles.amount, { color: theme.colors.primary }]}>₹{getAmount(item).toFixed(2)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  // ── List header: "Orders - Showing x of y" ──
  const renderListTitle = () => (
    <View style={styles.listTitleRow}>
      {pageData.some(order => order.status === 'invoiced') ? (
        <Checkbox
          accessibilityLabel="Select deliverable orders on this page"
          disabled={!pageData.some(eligibleForDelivery)}
          status={pageData.filter(eligibleForDelivery).length && pageData.filter(eligibleForDelivery).every(order => selectedIds.includes(order._id)) ? 'checked' : pageData.some(order => selectedIds.includes(order._id)) ? 'indeterminate' : 'unchecked'}
          onPress={() => {
            const eligible = pageData.filter(eligibleForDelivery);
            const select = !eligible.every(order => selectedIds.includes(order._id));
            setSelectedOrders(previous => ({ ...previous, ...Object.fromEntries(eligible.map(order => [order._id, select])) }));
          }}
        />
      ) : (
        <View style={{ width: 36, height: 36 }} />
      )}
      <Text style={[styles.listTitle, { color: theme.colors.onSurface }]}>Orders</Text>
      <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 13 }}>
        Showing {pageData.length} of {filtered.length}
      </Text>
    </View>
  );

  // ── Pagination ──
  const renderPagination = () => (
    <TourTarget hint="Move between pages of orders." style={styles.pagination}>
      <TouchableOpacity
        disabled={currentPage <= 1}
        onPress={() => setPage(currentPage - 1)}
        style={[
          styles.pageBtn,
          { borderColor: theme.colors.outlineVariant, opacity: currentPage <= 1 ? 0.4 : 1 },
        ]}
      >
        <Text style={{ color: theme.colors.onSurface }}>Previous</Text>
      </TouchableOpacity>
      <Text style={{ color: theme.colors.onSurfaceVariant }}>
        Page {currentPage} of {totalPages}
      </Text>
      <TouchableOpacity
        disabled={currentPage >= totalPages}
        onPress={() => setPage(currentPage + 1)}
        style={[
          styles.pageBtn,
          {
            borderColor: theme.colors.outlineVariant,
            opacity: currentPage >= totalPages ? 0.4 : 1,
          },
        ]}
      >
        <Text style={{ color: theme.colors.onSurface }}>Next</Text>
      </TouchableOpacity>
    </TourTarget>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <FlatList
        data={pageData}
        keyExtractor={item => item._id}
        renderItem={renderOrder}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            {renderHeader()}
            {renderSearchRow()}
            {renderChips()}
            {renderListTitle()}
          </>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <MCIcon name="clipboard-text-off-outline" size={44} color={theme.colors.onSurfaceVariant} />
            <Text style={{ color: theme.colors.onSurfaceVariant, marginTop: 8 }}>
              {loading ? 'Loading orders...' : error || 'No orders found'}
            </Text>
          </View>
        }
        ListFooterComponent={renderPagination}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 110 },

  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 10,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '800' },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 10,
    marginLeft: 'auto',
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  newBtnText: { fontWeight: '700', fontSize: 14 },

  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchInput: { flex: 1, fontSize: 14 },
  sizeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
  },

  chipRow: { gap: 8, paddingVertical: 12 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },

  listTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  listTitle: { fontSize: 16, fontWeight: '700' },

  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginBottom: 10,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  orderNo: { fontSize: 13, fontWeight: '600', fontStyle: 'italic' },
  statusPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 },
  statusText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  customer: { fontSize: 15, fontWeight: '600' },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 14,
    rowGap: 4,
    marginTop: 4,
  },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11 },
  cardBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingTop: 0,
    borderTopWidth: 0,
  },
  serial: { fontSize: 13 },
  amount: { fontSize: 14, fontWeight: '700' },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },

  pagination: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  pageBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  empty: { alignItems: 'center', paddingVertical: 40 },
});

export default Orders;
