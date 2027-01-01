import { deliveryAddressOf } from '../../utils/customerDelivery';
import { TourTarget } from '../../components/TourTarget';
import { View, ScrollView, StyleSheet, TouchableOpacity, ActivityIndicator, Modal, KeyboardAvoidingView, Platform } from 'react-native';
import React, { useCallback, useState } from 'react';
import { Text, TextInput, Button, useTheme } from 'react-native-paper';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import MCIcon from 'react-native-vector-icons/MaterialCommunityIcons';
import Toast from 'react-native-toast-message';
import api from '../../utils/api';
import { SafeAreaView } from 'react-native-safe-area-context';
import { buildDeliveryPayload } from '../../utils/orderDelivery';

const STATUS_META = {
  order_taken: { label: 'Order Taken', color: '#FF9800' },
  approved: { label: 'Approved', color: '#0984E3' },
  invoiced: { label: 'Invoiced', color: '#8E24AA' },
  delivered: { label: 'Delivered', color: '#00B894' },
};

const formatDate = d =>
  d
    ? new Date(d).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '-';

const OrderDetails = () => {
  const theme = useTheme();
  const navigation = useNavigation();
  const route = useRoute();
  const orderId = route.params?.id;

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [deliveryError, setDeliveryError] = useState('');
  const [delivery, setDelivery] = useState({ deliveredBy: '', challanNo: '', challanDate: '', lorryNumber: '', deliveryAddress: '' });

  const openDelivery = () => {
    setDeliveryError('');
    const today = new Date();
    const localDate = [today.getFullYear(), String(today.getMonth() + 1).padStart(2, '0'), String(today.getDate()).padStart(2, '0')].join('-');
    setDelivery({ deliveredBy: '', challanNo: '', challanDate: localDate, lorryNumber: '', deliveryAddress: order.deliveryAddress || order.customerAddress || '' });
    setDeliveryOpen(true);
  };

  const saveDelivery = async () => {
    if (busy) return;
    setDeliveryError('');
    try {
      const payload = buildDeliveryPayload(order, delivery);
      setBusy(true);
      const response = await api.put(`/order/status/${orderId}`, payload);
      if (!response?.success) throw new Error(response?.message || 'Failed to mark order delivered');
      setOrder(previous => ({ ...previous, ...payload, ...response.data }));
      setDeliveryOpen(false);
      Toast.show({ type: 'success', text1: 'Order marked delivered' });
    } catch (error) {
      setDeliveryError(error.message || 'Failed to mark order delivered');
    } finally {
      setBusy(false);
    }
  };

  const fetchOrder = useCallback(async () => {
    try {
      const res = await api.get(`/order/id/${orderId}`);
      setOrder(res?.data || null);
    } catch (e) {
      Toast.show({ type: 'error', text1: e?.message || 'Failed to load order' });
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useFocusEffect(
    useCallback(() => {
      fetchOrder();
    }, [fetchOrder]),
  );

  const createInvoice = () => navigation.navigate('NewSale', { sourceOrder: order });

  const changeStatus = async status => {
    setBusy(true);
    try {
      const response = await api.put(`/order/status/${orderId}`, { status });
      if (!response?.success) throw new Error(response?.message || 'Unable to update order');
      await fetchOrder();
      Toast.show({ type: 'success', text1: 'Order updated' });
    } catch (e) {
      Toast.show({ type: 'error', text1: e?.message || 'Failed to update order' });
    } finally { setBusy(false); }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors.background }]}>
        <Text style={{ color: theme.colors.onSurfaceVariant }}>Order not found</Text>
      </View>
    );
  }

  const meta = STATUS_META[order.status] || { label: order.status, color: '#636E72' };
  const isOrderTaken = order.status === 'order_taken';
  const isApproved = order.status === 'approved';
  const canCreateInvoice = isApproved && !order.isInvoiceCreated;
  const total = (order.items || []).reduce((s, i) => s + (i.total || 0), 0);

  const border = { borderColor: theme.colors.outlineVariant };
  const card = [styles.card, border, { backgroundColor: theme.colors.elevation.level1 }];

  const ActionBtn = ({ icon, label, color, onPress, disabled, filled }) => (
    <TouchableOpacity
      activeOpacity={0.8}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        styles.actionBtn,
        {
          borderColor: color,
          backgroundColor: filled ? color : 'transparent',
          opacity: disabled || busy ? 0.45 : 1,
        },
      ]}
    >
      <MCIcon name={icon} size={16} color={filled ? '#fff' : color} />
      <Text style={{ color: filled ? '#fff' : color, fontWeight: '600', fontSize: 13 }}>
        {label}
      </Text>
    </TouchableOpacity>
  );

  const Info = ({ label, value }) => (
    <View style={styles.infoCell}>
      <Text style={[styles.infoLabel, { color: theme.colors.onSurfaceVariant }]}>
        {label}
      </Text>
      <Text style={[styles.infoValue, { color: theme.colors.onSurface }]}>
        {value || '-'}
      </Text>
    </View>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right', 'bottom']} style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backBtn, border]}>
            <MCIcon name="arrow-left" size={20} color={theme.colors.onSurface} />
          </TouchableOpacity>
          <Text style={[styles.title, { color: theme.colors.onSurface }]}>
            Order <Text style={{ fontWeight: '400' }}>#{order.orderNumber}</Text>
          </Text>
          <TourTarget hint="Check the current order status before taking action." style={[styles.statusPill, { backgroundColor: meta.color }]}>
            <Text style={styles.statusText}>{meta.label}</Text>
          </TourTarget>
        </View>

        {/* Actions */}
        <TourTarget hint="Available actions depend on the order status. Review the order before approving or invoicing." style={styles.actions}>
          <ActionBtn
            icon="pencil-outline"
            label="Edit"
            color={theme.colors.onSurface}
            disabled={!isOrderTaken}
            onPress={() => navigation.navigate('NewOrder', { orderId })}
          />
          <ActionBtn
            icon="check-circle-outline"
            label="Approve"
            color="#00B894"
            disabled={!isOrderTaken}
            onPress={() => changeStatus('approved')}
          />
          {order.status === 'invoiced' && (
            <ActionBtn icon="truck-check-outline" label="Deliver"
              color={theme.colors.primary} onPress={() => navigation.navigate('OrderLoadingSheet', { orderId, deliveryAddress: deliveryAddressOf(order) })} />
          )}
          <ActionBtn
            icon="file-document-outline"
            label="Create Invoice"
            color={theme.colors.primary}
            filled
            disabled={!canCreateInvoice}
            onPress={createInvoice}
          />
        </TourTarget>

        {!isApproved && !order.isInvoiceCreated && (
          <Text style={styles.hint}>Invoice is possible only after the order is approved</Text>
        )}

        {/* After approval: go to the invoice section */}
        {canCreateInvoice && (
          <View
            style={[
              styles.approvedCard,
              { borderColor: '#00B894', backgroundColor: '#00B89414' },
            ]}
          >
            <MCIcon name="check-circle" size={22} color="#00B894" />
            <Text style={{ flex: 1, color: theme.colors.onSurface, fontSize: 13 }}>
              Order approved. You can create its invoice now.
            </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('PendingOrders')}
              style={[styles.goBtn, { backgroundColor: theme.colors.primary }]}
            >
              <Text style={{ color: theme.colors.onPrimary, fontWeight: '700', fontSize: 12 }}>
                Go to Invoices
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Customer info */}
        <View style={card}>
          <TourTarget hint="Verify the customer and order dates." style={styles.infoGrid}>
            <Info label="CUSTOMER" value={order.customerName} />
            <Info label="MOBILE" value={order.customerMobile} />
            <Info label="ORDER DATE" value={formatDate(order.orderDate)} />
            <Info label="DELIVERY DATE" value={formatDate(order.deliveryDate)} />
            <Info label="CREATED BY" value={order.createdBy?.name} />
            <Info label="CREATED AT" value={formatDate(order.createdAt)} />
          </TourTarget>
          <Text>Address: {order.customerAddress || order.customer?.address || order.customerDetails?.address || '-'}</Text>
          <Text>Delivery Address: {deliveryAddressOf(order) || '-'}</Text>
        </View>

        {/* Items */}
        <View style={card}>
          {(order.items || []).map((i, idx) => (
            <TourTarget hint="Check each product and quantity."
              key={`${i.product}-${idx}`}
              style={[
                styles.itemRow,
                idx > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.outlineVariant },
              ]}
            >
              <Text style={{ color: theme.colors.onSurfaceVariant, width: 22 }}>{idx + 1}</Text>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}>
                  <Text style={{ color: theme.colors.onSurface, fontWeight: '700', flexShrink: 1 }}>{i.name}</Text>
                  {i.addedInInvoice === true && (
                    <View style={{ backgroundColor: theme.colors.secondaryContainer, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 3 }}>
                      <Text style={{ color: theme.colors.onSecondaryContainer, fontSize: 11, fontWeight: '600' }}>Added at invoice</Text>
                    </View>
                  )}
                </View>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12 }}>
                  Ordered {i.quantity} · Invoiced {i.invoicedQty || 0} · Delivered {i.deliveredQty || 0}
                </Text>
                <Text style={{ color: theme.colors.onSurfaceVariant, fontSize: 12 }}>
                  Product price ₹{Number(i.productPrice ?? i.sellingPrice).toFixed(2)} · Order price ₹
                  {Number(i.sellingPrice).toFixed(2)}
                </Text>
              </View>
              <Text style={{ color: theme.colors.primary, fontWeight: '800' }}>
                ₹{Number(i.total || 0).toFixed(2)}
              </Text>
            </TourTarget>
          ))}
          <TourTarget hint="Compare the order total with the agreed amount." style={[styles.totalRow, { borderTopColor: theme.colors.outlineVariant }]}>
            <Text style={{ color: theme.colors.onSurface, fontWeight: '700' }}>TOTAL</Text>
            <Text style={{ color: theme.colors.onSurface, fontWeight: '800', fontSize: 17 }}>
              ₹{total.toFixed(2)}
            </Text>
          </TourTarget>
        </View>
        {order.status === 'delivered' && (
          <View style={card}>
            <Text style={{ fontWeight: '700', marginBottom: 12 }}>Delivery Details</Text>
            <View style={styles.infoGrid}>
              <Info label="DELIVERED BY" value={order.deliveredBy} />
              <Info label="DELIVERED AT" value={formatDate(order.actualDeliveryDate)} />
              <Info label="CHALLAN NO" value={order.challanNo} />
              <Info label="CHALLAN DATE" value={formatDate(order.challanDate)} />
              <Info label="LORRY NUMBER" value={order.lorryNumber} />
            </View>
            <Text style={[styles.infoLabel, { marginTop: 14 }]}>DELIVERY ADDRESS</Text>
            <Text style={styles.infoValue}>{order.deliveryAddress || '-'}</Text>
          </View>
        )}
      </ScrollView>
      <Modal visible={deliveryOpen} animationType="slide" onRequestClose={() => !busy && setDeliveryOpen(false)}>
        <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
          <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <Text style={[styles.title, { flex: 0, marginBottom: 16 }]}>Deliver #{order.orderNumber}</Text>
              {[
                ['deliveredBy', 'Delivered By *'], ['challanNo', 'Challan No'],
                ['challanDate', 'Challan Date (YYYY-MM-DD)'], ['lorryNumber', 'Lorry Number'],
                ['deliveryAddress', 'Delivery Address'],
              ].map(([field, label]) => (
                <TextInput key={field} mode="outlined" label={label} value={delivery[field]}
                  editable={!busy} multiline={field === 'deliveryAddress'}
                  style={{ marginBottom: 12 }}
                  onChangeText={value => setDelivery(previous => ({ ...previous, [field]: value }))} />
              ))}
              {!!deliveryError && <Text accessibilityRole="alert" style={{ color: theme.colors.error, marginBottom: 12 }}>{deliveryError}</Text>}
              <TourTarget hint="Choose the next action for this order." style={styles.actions}>
                <Button mode="outlined" disabled={busy} onPress={() => setDeliveryOpen(false)}>Cancel</Button>
                <Button mode="contained" loading={busy} disabled={busy} onPress={saveDelivery}>Mark Delivered</Button>
              </TourTarget>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 24 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 20, fontWeight: '800', flex: 1 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, flexShrink: 0 },
  statusText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
  },
  hint: { color: '#E67E22', fontSize: 12, marginTop: 8 },
  approvedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  goBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, marginTop: 14 },
  infoGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  infoCell: { width: '50%' },
  infoLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.4 },
  infoValue: { fontSize: 15, fontWeight: '700', marginTop: 2 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 10 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 4,
  },
});

export default OrderDetails;
