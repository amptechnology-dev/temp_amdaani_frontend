import { deliveryAddressOf } from '../../utils/customerDelivery';
import { TourTarget } from '../../components/TourTarget';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View, StyleSheet } from 'react-native';
import { Button, Card, Checkbox, Surface, Text, TextInput, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import Navbar from '../../components/Navbar';
import GraphLoader from '../../components/GraphLoader';
import api from '../../utils/api';
import { localChallanDate } from '../../utils/challan';
import { buildOrderLoadingSheet, deliveryProductId, pendingDelivery } from '../../utils/orderLoadingSheet';

export default function OrderLoadingSheet({ route, navigation }) {
  const theme = useTheme();
  const orderId = route.params?.orderId;
  const orderIds = route.params?.orderIds;
  const [orders, setOrders] = useState([]);
  const [selected, setSelected] = useState({});
  const [quantities, setQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [dateOpen, setDateOpen] = useState(false);
  const [fields, setFields] = useState({ deliveredBy: '', deliveredByPhone: '', lorryNumber: '', challanNo: '', challanDate: localChallanDate() });
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api.get('/order', { params: { limit: 200, sort: '-createdAt' } }).then(response => {
      if (!active) return;
      if (!response?.success || !Array.isArray(response.data?.docs)) throw new Error(response?.message || 'Unable to load orders.');
      const eligible = response.data.docs.filter(order => order.status === 'invoiced' && (!orderId || order._id === orderId) && (!orderIds || orderIds.includes(order._id)) && order.items?.some(item => pendingDelivery(item) > 0));
      setOrders(eligible);
      setSelected(orderId || orderIds ? Object.fromEntries(eligible.map(order => [order._id, true])) : {});
      setQuantities(Object.fromEntries(eligible.flatMap(order => order.items.map(item => [`${order._id}:${deliveryProductId(item)}`, String(pendingDelivery(item))]))));
    }).catch(e => { if (active) setError(e.response?.data?.message || e.message); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [orderId, orderIds, retry]);
  const chosen = orders.filter(order => selected[order._id]);
  const [addresses, setAddresses] = useState({});
  const single = chosen.length === 1 ? chosen[0] : null;
  const deliveryAddress = single
    ? addresses[single._id] ?? (deliveryAddressOf(single) || route.params?.deliveryAddress || '')
    : '';
  const total = chosen.reduce((sum, order) => sum + order.items.reduce((count, item) => count + (Number(quantities[`${order._id}:${deliveryProductId(item)}`]) || 0), 0), 0);
  const save = async () => {
    if (lock.current) return;
    setError('');
    try {
      const payload = buildOrderLoadingSheet(chosen, quantities, { ...fields, deliveryAddress });
      lock.current = true; setBusy(true);
      const response = await api.post('/order/deliver', payload);
      if (!response?.success || !response.data?._id) throw new Error(response?.message || 'Unable to record delivery.');
      navigation.replace('DeliveryDocument', { loadingSheetId: response.data._id });
    } catch (e) { setError(e.response?.data?.message || e.message); }
    finally { lock.current = false; setBusy(false); }
  };
  return <SafeAreaView style={[styles.screen, { backgroundColor: theme.colors.background }]}>
    <Navbar title="Create Loading Sheet" />
    {loading ? <GraphLoader /> : <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Card mode="outlined"><Card.Content style={styles.content}>
        <TourTarget hint="Enter the delivery contact and phone number." style={styles.row}>{[['deliveredBy', 'Delivered By *'], ['deliveredByPhone', 'Phone Number *']].map(([key, label]) => <TextInput style={styles.field} key={key} mode="outlined" dense label={label} disabled={busy} value={fields[key]} onChangeText={value => setFields(old => ({ ...old, [key]: value }))} keyboardType={key === 'deliveredByPhone' ? 'phone-pad' : 'default'} maxLength={key === 'deliveredByPhone' ? 10 : undefined} />)}</TourTarget>
        <TourTarget hint="Record the vehicle and check the challan number." style={styles.row}>{[['lorryNumber', 'Vehicle Number'], ['challanNo', chosen.length > 1 ? 'Challan No (auto)' : 'Challan No (optional)']].map(([key, label]) => <TextInput style={styles.field} key={key} mode="outlined" dense label={label} disabled={busy || (key === 'challanNo' && chosen.length > 1)} value={key === 'challanNo' && chosen.length > 1 ? '' : fields[key]} onChangeText={value => setFields(old => ({ ...old, [key]: value }))} />)}</TourTarget>
        <Button compact icon="calendar" disabled={busy} onPress={() => setDateOpen(true)}>Challan Date: {fields.challanDate}</Button>
        {single && <TextInput mode="outlined" label="Delivery Address (optional)" multiline
          disabled={busy} value={deliveryAddress}
          onChangeText={value => setAddresses(old => ({ ...old, [single._id]: value }))} />}
      </Card.Content></Card>
      {!orders.length && <Text>No invoiced orders with pending deliveries.</Text>}
      {orders.map(order => <Card key={order._id} mode="outlined"><Card.Content style={styles.content}>
        <Checkbox.Item label={`${order.orderNumber} · ${order.customerName}`} status={selected[order._id] ? 'checked' : 'unchecked'} disabled={busy} onPress={() => setSelected(old => ({ ...old, [order._id]: !old[order._id] }))} />
        {!!selected[order._id] && order.items.filter(item => Number(item.invoicedQty) > 0).map(item => {
          const key = `${order._id}:${deliveryProductId(item)}`;
          return <View key={key} style={styles.row}>
            <TourTarget hint="Compare invoiced, delivered and pending units." style={styles.field}><Text variant="titleSmall">{item.name}</Text>
              {item.addedInInvoice && <Text variant="labelSmall" style={{ color: theme.colors.primary }}>Added at invoice</Text>}
              <Text variant="bodySmall">Invoiced {item.invoicedQty} · Delivered {item.deliveredQty || 0}</Text>
              <Text variant="labelSmall">Pending {pendingDelivery(item)} {item.unit}</Text>
            </TourTarget>
            <TourTarget hint="Enter only the units leaving now."><TextInput style={styles.qty} mode="outlined" dense label="Deliver now" keyboardType="decimal-pad" disabled={busy || !pendingDelivery(item)} value={quantities[key]} onChangeText={value => setQuantities(old => ({ ...old, [key]: value }))} /></TourTarget>
          </View>;
        })}
      </Card.Content></Card>)}
    </ScrollView>}
    <Surface elevation={8} style={[styles.content, { backgroundColor: theme.colors.surface }]}>
      {!!error && <><Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text>{!orders.length && <Button onPress={() => setRetry(value => value + 1)}>Retry</Button>}</>}
      <Text>Total delivering: {total}</Text>
      <Button mode="contained" icon="truck-delivery-outline" loading={busy} disabled={loading || busy || !chosen.length} onPress={save}>Deliver & Generate Loading Sheet</Button>
    </Surface>
    <DateTimePickerModal isVisible={dateOpen} mode="date" date={new Date(`${fields.challanDate}T12:00:00`)} onCancel={() => setDateOpen(false)} onConfirm={date => { setFields(old => ({ ...old, challanDate: localChallanDate(date) })); setDateOpen(false); }} />
  </SafeAreaView>;
}
const styles = StyleSheet.create({ screen: { flex: 1 }, content: { padding: 12, gap: 8 }, row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, field: { flex: 1, minWidth: 0 }, qty: { width: 100 } });
