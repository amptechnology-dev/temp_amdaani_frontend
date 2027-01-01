import { TourTarget } from '../../components/TourTarget';
import { View, FlatList, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import React, { useCallback, useState } from 'react';
import { Text, useTheme } from 'react-native-paper';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import MCIcon from 'react-native-vector-icons/MaterialCommunityIcons';
import Toast from 'react-native-toast-message';
import api from '../../utils/api';
import { SafeAreaView } from 'react-native-safe-area-context';

const formatDate = d =>
  d
    ? new Date(d).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '-';

const getAmount = o => (o.items || []).reduce((s, i) => s + (i.total || 0), 0);

const PendingOrders = () => {
  const theme = useTheme();
  const navigation = useNavigation();

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const creatingId = null;

  const fetchOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await api.get('/order', {
        params: { limit: 200, sort: '-createdAt' },
      });
      const docs = res?.data?.docs || [];
      setOrders(docs.filter(o => o.status === 'approved' && !o.isInvoiceCreated));
    } catch (e) {
      Toast.show({ type: 'error', text1: e?.message || 'Failed to load orders' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchOrders();
    }, [fetchOrders]),
  );

  const createInvoice = order => navigation.navigate('NewSale', { sourceOrder: order });

  const renderOrder = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.85}
      onPress={() => navigation.navigate('OrderDetails', { id: item._id })}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.outlineVariant,
        },
      ]}
    >
      <TourTarget hint="Check the order number and customer." style={styles.topRow}>
        <Text numberOfLines={1} style={[styles.customer, { color: theme.colors.onSurface }]}>{item.customerName || 'Customer'}</Text>
        <Text numberOfLines={1} style={[styles.orderNo, { color: theme.colors.onSurface }]}>#{item.orderNumber}</Text>
      </TourTarget>
      <View style={styles.topRow}>
        <View style={[styles.metaLine, { flex: 1 }]}>
          <MCIcon name="phone" size={12} color={theme.colors.onSurfaceVariant} />
          <Text style={[styles.metaText, { color: theme.colors.onSurfaceVariant }]}>{item.customerMobile || '-'}</Text>
        </View>
        <View style={styles.statusPill}><Text style={styles.statusText}>APPROVED</Text></View>
      </View>
      <View style={[styles.topRow, { marginTop: 2 }]}>
        <View style={[styles.metaLine, { flex: 1 }]}>
          <MCIcon name="calendar-outline" size={12} color={theme.colors.onSurfaceVariant} />
          <Text numberOfLines={1} style={[styles.metaText, { color: theme.colors.onSurfaceVariant, flexShrink: 1 }]}>{formatDate(item.orderDate)} · {(item.items || []).length} item(s)</Text>
        </View>
        <Text style={[styles.amount, { color: theme.colors.primary }]}>₹{getAmount(item).toFixed(2)}</Text>
      </View>
      <TourTarget as={TouchableOpacity} hint="Open the invoice editor to check quantities before saving."
        activeOpacity={0.85}
        disabled={creatingId === item._id}
        onPress={() => createInvoice(item)}
        style={[
          styles.createBtn,
          {
            backgroundColor: theme.colors.primary,
            opacity: creatingId === item._id ? 0.6 : 1,
          },
        ]}
      >
        <MCIcon name="file-document-outline" size={18} color={theme.colors.onPrimary} />
        <Text style={{ color: theme.colors.onPrimary, fontWeight: '700' }}>
          {creatingId === item._id ? 'Creating...' : 'Create Invoice'}
        </Text>
      </TourTarget>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <TourTarget hint="Approved orders that are ready for invoicing appear here." style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.backBtn, { borderColor: theme.colors.outlineVariant }]}
        >
          <MCIcon name="arrow-left" size={20} color={theme.colors.onSurface} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: theme.colors.onSurface }]}>
            Approved Orders
          </Text>
          <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12 }}>
            Ready to be invoiced
          </Text>
        </View>
      </TourTarget>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={theme.colors.primary} />
      ) : (
        <FlatList
          data={orders}
          keyExtractor={o => o._id}
          renderItem={renderOrder}
          refreshing={refreshing}
          onRefresh={() => fetchOrders(true)}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <TourTarget hint="Approved orders will appear here when ready for invoicing." style={styles.empty}>
              <MCIcon
                name="clipboard-check-outline"
                size={44}
                color={theme.colors.onSurfaceVariant}
              />
              <Text style={{ color: theme.colors.onSurfaceVariant, marginTop: 8 }}>
                No approved orders waiting for an invoice
              </Text>
            </TourTarget>
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '800' },
  list: { paddingHorizontal: 16, paddingBottom: 100 },
  card: { borderRadius: 14, borderWidth: 1, padding: 12, marginBottom: 10 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 },
  orderNo: { fontSize: 13, fontWeight: '600', fontStyle: 'italic', maxWidth: '45%' },
  amount: { fontSize: 14, fontWeight: '700' },
  customer: { fontSize: 15, fontWeight: '600', flex: 1 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 11 },
  statusPill: { backgroundColor: '#0984E3', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 5 },
  statusText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 12,
    marginTop: 12,
  },
  empty: { alignItems: 'center', paddingVertical: 60 },
});

export default PendingOrders;
