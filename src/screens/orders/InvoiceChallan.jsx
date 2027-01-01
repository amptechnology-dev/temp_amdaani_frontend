import { deliveryAddressOf } from '../../utils/customerDelivery';
import { TourTarget } from '../../components/TourTarget';
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView, View, StyleSheet, useWindowDimensions } from 'react-native';
import { Button, Card, Surface, Text, TextInput, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import Navbar from '../../components/Navbar';
import GraphLoader from '../../components/GraphLoader';
import api from '../../utils/api';
import { useAuth, permissions } from '../../context/AuthContext';
import { buildChallanPayload, localChallanDate } from '../../utils/challan';

export default function InvoiceChallan({ route, navigation }) {
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stackedFields = width < 350 || fontScale > 1.3;
  const [showDetails, setShowDetails] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const { hasPermission } = useAuth();
  const { invoiceId } = route.params;
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [quantities, setQuantities] = useState({});
  const [fields, setFields] = useState({ deliveredBy: '', deliveredByPhone: '', lorryNumber: '', challanNo: '', challanDate: localChallanDate(), deliveryAddress: '', remarks: '' });
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const response = await api.get(`/challan/invoice/${invoiceId}`);
      if (!response?.success || !response.data?.invoice) throw new Error(response?.message || 'Unable to load challans.');
      setInfo(response.data);
      setShowHistory(!(response.data.items || []).some(item => Number(item.pendingQty) > 0));
      setQuantities(Object.fromEntries((response.data.items || []).map(item => [item.key, String(item.pendingQty || 0)])));
      setFields(old => ({ ...old, deliveryAddress: old.deliveryAddress || deliveryAddressOf(response.data.invoice) || response.data.invoice.customerAddress || '' }));
    } catch (e) { setInfo(null); setError(e.response?.data?.message || e.message); }
    finally { setLoading(false); }
  }, [invoiceId]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const canCreate = hasPermission(permissions.CAN_CREATE_INVOICES) && info?.invoice?.status === 'active';
  const pending = info?.items?.some(item => Number(item.pendingQty) > 0);
  const unavailableReason = info?.invoice?.status !== 'active'
    ? 'Challans can only be generated for active invoices.'
    : !hasPermission(permissions.CAN_CREATE_INVOICES)
      ? 'Your account does not have permission to create challans.'
      : !pending ? 'All invoiced quantities have been challaned.' : '';
  const save = async () => {
    if (saving.current || !canCreate) return;
    setError('');
    try {
      const payload = buildChallanPayload(info, fields, quantities);
      saving.current = true; setBusy(true);
      const response = await api.post(`/challan/invoice/${invoiceId}`, payload);
      if (!response?.success || !response.data?._id) throw new Error(response?.message || 'Could not create challan.');
      setFields(old => ({ ...old, challanNo: '' }));
      navigation.navigate('DeliveryDocument', { challan: response.data });
    } catch (e) { setError(e.response?.data?.message || e.message); }
    finally { saving.current = false; setBusy(false); }
  };
  const set = (key, value) => setFields(old => ({ ...old, [key]: value }));
  return <SafeAreaView style={[styles.screen, { backgroundColor: theme.colors.background }]}>
    <Navbar title="Delivery Challan" />
    {loading ? <GraphLoader /> : <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {!info && !!error && <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text>}
      {!info ? <Button onPress={load}>Retry</Button> : <>
        <TourTarget hint="Check the source invoice before recording delivery." style={styles.summary}>
          <Text variant="labelLarge">{info.invoice.invoiceNumber}</Text>
          <Text variant="bodySmall">{info.invoice.customerName} · {info.invoice.customerMobile}</Text>
        </TourTarget>
        {canCreate && pending && <>
          <Card mode="outlined"><Card.Content style={styles.section}>
            <TourTarget hint="Enter the delivery contact and phone number." style={[styles.row, stackedFields && styles.stacked]}>{[
              ['deliveredBy', 'Delivered By *'], ['deliveredByPhone', 'Phone Number *'],
            ].map(([key, label]) => <TextInput key={key} style={styles.field} mode="outlined" dense label={label} value={fields[key]} onChangeText={value => set(key, value)} disabled={busy} keyboardType={key === 'deliveredByPhone' ? 'phone-pad' : 'default'} maxLength={key === 'deliveredByPhone' ? 10 : undefined} />)}</TourTarget>
            <TourTarget hint="Check the challan number and dispatch date." style={[styles.row, stackedFields && styles.stacked]}>
              <TextInput style={styles.field} mode="outlined" dense label="Challan No (auto)" value={fields.challanNo} onChangeText={value => set('challanNo', value)} disabled={busy} />
              <Button style={styles.field} compact mode="outlined" icon="calendar" disabled={busy} onPress={() => setDateOpen(true)} accessibilityLabel={`Challan date ${fields.challanDate}`}>{fields.challanDate}</Button>
            </TourTarget>
            <Button compact icon={showDetails ? 'chevron-up' : 'chevron-down'} onPress={() => setShowDetails(value => !value)} accessibilityState={{ expanded: showDetails }}>
              {showDetails ? 'Hide delivery details' : 'Address, vehicle & remarks'}
            </Button>
            {!showDetails && !!fields.deliveryAddress && <Text variant="bodySmall" numberOfLines={1}>Deliver to: {fields.deliveryAddress}</Text>}
            {showDetails && <>
              {[
                ['deliveryAddress', 'Delivery Address'], ['lorryNumber', 'Vehicle Number'], ['remarks', 'Remarks'],
              ].map(([key, label]) => <TextInput key={key} mode="outlined" dense label={label} value={fields[key]} onChangeText={value => set(key, value)} disabled={busy} multiline={key !== 'lorryNumber'} />)}
            </>}
          </Card.Content></Card>
          <Text variant="titleMedium">Items to deliver</Text>
          <Card mode="outlined"><View style={styles.itemList}>
          {(info.items || []).map(item => <View key={item.key} style={[styles.itemRow, { borderBottomColor: theme.colors.outlineVariant }, stackedFields && styles.stacked]}>
            <TourTarget hint="Check the remaining quantity before entering units to deliver." style={styles.field}>
              <Text variant="titleSmall">{item.name} · {item.unit}</Text>
              <Text variant="bodySmall">Invoiced {item.invoicedQty} · Challaned {item.challanedQty}</Text>
              <Text variant="labelSmall" style={{ color: theme.colors.primary }}>Pending {item.pendingQty}</Text>
            </TourTarget>
            <TextInput style={stackedFields ? undefined : styles.quantity} mode="outlined" dense label="Deliver now" accessibilityLabel={`Deliver now: ${item.name}`} keyboardType="decimal-pad" disabled={busy || Number(item.pendingQty) <= 0} value={quantities[item.key]} onChangeText={value => setQuantities(old => ({ ...old, [item.key]: value }))} />
          </View>)}
          </View></Card>
        </>}
        {!!info.challans?.length && <Button compact icon={showHistory ? 'chevron-up' : 'chevron-down'} onPress={() => setShowHistory(value => !value)}>Existing challans ({info.challans.length})</Button>}
        {(showHistory ? info.challans || [] : []).map(challan => <Card key={challan._id} mode="outlined" onPress={() => navigation.navigate('DeliveryDocument', { challan })}><Card.Content style={styles.section}>
          <Text variant="titleMedium">Challan #{challan.challanNumber}</Text>
          <Text>{challan.challanDate?.slice(0, 10)} · Quantity: {challan.totalQty} · {challan.status}</Text>
          <Button onPress={() => navigation.navigate('DeliveryDocument', { challan })}>View Challan</Button>
          {!!challan.loadingSheet && <Button onPress={() => navigation.navigate('DeliveryDocument', { loadingSheetId: challan.loadingSheet?._id || challan.loadingSheet })}>View Loading Sheet</Button>}
        </Card.Content></Card>)}
      </>}
    </ScrollView>}
    {!loading && !!info && <Surface elevation={8} style={[styles.footer, { backgroundColor: theme.colors.surface }]}>
      {!!error && <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text>}
      {!!unavailableReason && <Text>{unavailableReason}</Text>}
      <Button mode="contained" icon="truck-delivery-outline" loading={busy} disabled={busy || !canCreate || !pending} onPress={save} contentStyle={styles.generateButton}>
        Generate Challan & Loading Sheet
      </Button>
    </Surface>}
    <DateTimePickerModal isVisible={dateOpen} mode="date" date={new Date(`${fields.challanDate}T12:00:00`)} onCancel={() => setDateOpen(false)} onConfirm={date => { set('challanDate', localChallanDate(date)); setDateOpen(false); }} />
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  screen: { flex: 1 }, content: { padding: 12, gap: 8, paddingBottom: 16 },
  summary: { gap: 2, paddingHorizontal: 4 }, section: { gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 }, stacked: { flexDirection: 'column', alignItems: 'stretch' },
  field: { flex: 1, minWidth: 0 }, quantity: { width: 100 }, itemList: { paddingHorizontal: 10 },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  footer: { padding: 10, gap: 6 }, generateButton: { minHeight: 48 },
});
