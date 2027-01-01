import React, { useEffect, useRef, useState} from 'react';
import {View, FlatList, ScrollView, Modal, KeyboardAvoidingView, Platform, Alert, StyleSheet} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ActivityIndicator, Button, Card, Chip, Text, TextInput, useTheme} from 'react-native-paper';
import {WebView} from 'react-native-webview';
import Navbar from '../../components/Navbar';
import {useAuth, permissions} from '../../context/AuthContext';
import api from '../../utils/api';
import {printInvoicePaper} from '../../utils/printInvoicePaper';
import {cancelReturn, calculateReturn, returnNote, getSaleBills, getPurchaseBills, matchesReturn, money, stamp} from '../../utils/purchaseReturn';

const message = error => error.response?.data?.message || error.message || 'Please try again.';
const Row = ({label, value}) => <View style={s.row}><Text>{label}</Text><Text variant="titleMedium">{money(value)}</Text></View>;

export default function PurchaseReturn({route}) {
  const sale = route?.name === 'SalesReturn';
  const type = sale ? 'sale' : 'purchase';
  const title = sale ? 'Sales Return' : 'Purchase Return';
  const party = sale ? 'customer' : 'vendor';
  const {authState, hasPermission, isPurchaseOrderEnabled} = useAuth();
  const view = sale ? hasPermission(permissions.CAN_VIEW_INVOICES) : isPurchaseOrderEnabled && hasPermission(permissions.CAN_VIEW_PURCHASES);
  const create = view && hasPermission(sale ? permissions.CAN_CREATE_INVOICES : permissions.CAN_CREATE_PURCHASES);
  const {colors} = useTheme();
  const canCancel = view && hasPermission(sale ? permissions.CAN_CANCEL_INVOICES : permissions.CAN_CANCEL_PURCHASES);
  const [cancelling, setCancelling] = useState(null);
  const [screen, setScreen] = useState('history');
  const [history, setHistory] = useState([]);
  const [bills, setBills] = useState([]);
  const [selected, select] = useState(null);
  const [bill, setBill] = useState(null);
  const [note, setNote] = useState(null);
  const [search, setSearch] = useState('');
  const [billSearch, setBillSearch] = useState('');
  const [period, setPeriod] = useState('All');
  const [qty, setQty] = useState({});
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const [revision, refresh] = React.useReducer(n => n + 1, 0);
  const picking = screen === 'bills';
  const saleQuery = sale && picking ? billSearch : '';
  const back = () => {
    if (!lock.current) setScreen(screen === 'form' ? 'bills' : 'history');
  };

  useEffect(() => {
    if (!view || screen === 'note') return;
    const controller = new AbortController();
    const {signal} = controller;
    setLoading(true);
    setError('');
    async function load() {
      if (picking) {
        const rows = sale ? await getSaleBills(api, saleQuery, signal) : await getPurchaseBills(api, signal);
        if (!signal.aborted) setBills(rows);
        return;
      }
      const editing = screen === 'form';
      const path = editing ? '/returns/bills/' + encodeURIComponent(selected._id) + '?type=' + type : '/returns?type=' + type;
      const result = await api.get(path, {signal});
      if (signal.aborted) return;
      if (!result.success || !(editing ? Array.isArray(result.data?.lines) && result.data._id === selected._id : Array.isArray(result.data)))
        throw new Error(result.message || 'Unable to load returns.');
      if (editing) setBill(result.data);
      else setHistory(result.data);
    }
    const timer = setTimeout(() => load().catch(e => { if (!signal.aborted) setError(message(e)); })
      .finally(() => { if (!signal.aborted) setLoading(false); }), saleQuery ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [screen, selected, revision, view, picking, saleQuery, sale, type]);

  async function cancel(row) {
    if (lock.current || !canCancel || row.status !== 'active') return;
    lock.current = true;
    setCancelling(row._id);
    try {
      await cancelReturn(api, row, type);
      setHistory(rows => rows.map(item => item._id === row._id
        ? {...item, status: 'cancelled'} : item));
      refresh();
    } catch (e) {
      Alert.alert('Could not confirm cancellation', message(e));
      refresh();
    } finally {
      lock.current = false;
      setCancelling(null);
    }
  }

  function confirmCancel(row) {
    Alert.alert('Cancel return ' + row.returnNumber + '?',
      'Bill #' + row.refNumber + ' · ' + row.partyName + '\nReturn amount: ' + money(row.totalAmount),
      [{text: 'Keep return', style: 'cancel'},
       {text: 'Cancel return', style: 'destructive', onPress: () => cancel(row)}]);
  }

  const openNote = row => {setNote(row); setScreen('note');};
  const save = async payload => {
    if (!payload || lock.current || !create) return;
    lock.current = true;
    setSaving(true);
    try {
      const result = await api.post('/returns', payload);
      if (!result.success) throw new Error(result.message || 'Return could not be saved.');
      setBill(null);
      setSearch('');
      setPeriod('All');
      if (result.data?._id) openNote(result.data);
      else setScreen('history');
    } catch (e) {
      Alert.alert('Could not confirm return', message(e));
    } finally {
      lock.current = false;
      setSaving(false);
    }
  };

  const list = isPicker => {
    const query = isPicker ? billSearch : search;
    const rows = sale && isPicker ? (loading ? [] : bills) : (isPicker ? bills : history).filter(row => matchesReturn(row, query, isPicker ? 'All' : period));
    return <View style={s.fill}>
      <View style={s.tools}>
        {!isPicker && create && <Button disabled={!!cancelling} mode="contained" icon="plus" onPress={() => {
          setBillSearch(''); setScreen('bills');
        }}>New Return</Button>}
        <TextInput dense mode="outlined" left={<TextInput.Icon icon="magnify" />}
          placeholder={isPicker ? 'Bill number or ' + party : 'Return number, bill or ' + party}
          value={query} onChangeText={isPicker ? setBillSearch : setSearch}
          right={query ? <TextInput.Icon icon="close" onPress={() => isPicker ? setBillSearch('') : setSearch('')} /> : null} />
        {!isPicker && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.filters}>
          {['All','Today','Yesterday','This week'].map(p => <Chip key={p} selected={period === p} onPress={() => setPeriod(p)}>{p}</Chip>)}
        </ScrollView>}
      </View>
      <FlatList data={rows} keyExtractor={row => row._id} refreshing={loading} onRefresh={refresh}
        keyboardShouldPersistTaps="handled" contentContainerStyle={s.tools}
        ListEmptyComponent={!loading && <Text style={s.center}>{query ? 'No matching records' : isPicker ? 'No bills available' : 'No returns for this period'}</Text>}
        renderItem={({item}) => <Card mode="outlined" onPress={() => {
          if (cancelling) return;
          if (!isPicker) return openNote(item);
          select(item); setBill(null); setQty({}); setReason(''); setLoading(true); setScreen('form');
        }}>
          <Card.Content style={s.gap}>
            <View style={s.row}><Text variant="titleMedium" style={s.fill}>{isPicker ? 'Bill #' + item.invoiceNumber : item.returnNumber + '  ·  Bill #' + item.refNumber}</Text>
              <Text variant="titleMedium" style={{color:colors.primary}}>{money(isPicker ? item.grandTotal : item.totalAmount)}</Text></View>
            <Text variant="bodyLarge">{isPicker && !sale ? item.vendorName : item.partyName}</Text>
            {!isPicker && <View style={s.row}><Text style={{backgroundColor:item.status === 'active' ? '#14804a' : '#586980', color:'#fff', fontWeight:'700', borderRadius:10, paddingHorizontal:10, paddingVertical:4}}>{item.status === 'active' ? 'Active' : item.status === 'cancelled' ? 'Cancelled' : item.status}</Text><Text>Refund {money(item.refundAmount)}</Text></View>}
            <Text variant="bodySmall">{stamp(item.createdAt || item.date)}</Text>
          </Card.Content>
          {!isPicker && canCancel && item.status === 'active' && (
            <View style={{alignItems:'flex-end', paddingHorizontal:8, paddingBottom:6}}>
              <Button mode="text" icon="cancel" textColor={colors.error}
                accessibilityLabel={'Cancel return ' + item.returnNumber}
                disabled={loading || !!cancelling || item.status !== 'active'}
                loading={cancelling === item._id}
                onPress={() => confirmCancel(item)}>Cancel Return</Button>
            </View>
          )}
        </Card>} />
    </View>;
  };

  function form() {
    if (!bill || loading) return <ActivityIndicator style={s.center} />;
    const summary = calculateReturn(bill, qty, reason, type);
    return <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.tools}>
        <View style={s.row}><Text variant="titleMedium" style={s.fill}>#{selected.invoiceNumber} · {sale ? selected.partyName : selected.vendorName}</Text>
          <Button disabled={saving} onPress={back}>Change bill</Button></View>
        {bill.gstExpired && <Text style={{color:colors.error}}>GST adjustment period has expired.</Text>}
        {!bill.lines.some(line => line.returnable > 0) && <Text>No items remain available to return.</Text>}
        {bill.lines.map(line => <Card key={line.itemId} mode="outlined"><Card.Content style={s.gap}>
          <Text variant="titleMedium">{line.name}</Text>
          <Text>{sale ? 'Sold' : 'Purchased'} {line.soldQty}  ·  Returnable {line.returnable}</Text>
          <Text>{money(line.unitValue)} per unit  ·  GST {line.gstRate || 0}%</Text>
          <View style={s.row}>
            <TextInput mode="outlined" dense style={s.fill} keyboardType="decimal-pad" label="Return qty"
              disabled={saving || !(line.returnable > 0)} value={qty[line.itemId] || ''}
              error={!!summary.errors[line.itemId]} onChangeText={v => setQty(old => ({...old,[line.itemId]:v}))} />
            <Text variant="titleMedium">{money(summary.errors[line.itemId] ? 0 : (qty[line.itemId] || 0) * line.unitValue)}</Text>
          </View>
          {!!summary.errors[line.itemId] && <Text style={{color:colors.error}}>{summary.errors[line.itemId]}</Text>}
        </Card.Content></Card>)}
        <TextInput label="Reason *" mode="outlined" multiline disabled={saving} value={reason} onChangeText={setReason} />
        <Card mode="contained"><Card.Content style={s.gap}>
          <Row label="Return value" value={summary.total} />
          <Row label="Adjusted in due" value={summary.adjusted} />
          <Row label="Cash refund" value={summary.refund} />
        </Card.Content></Card>
        <Button mode="contained" loading={saving} disabled={!summary.payload || saving || !create}
          onPress={() => save(summary.payload)}>Save Return</Button>
      </ScrollView>
    </KeyboardAvoidingView>;
  }

  const failure = <View style={s.tools}><Text style={{color:colors.error}}>{error}</Text><Button onPress={refresh}>Retry</Button></View>;
  const html = note ? returnNote(note, authState?.user?.store) : '';
  const page = {flex:1, backgroundColor:colors.background};
  return <SafeAreaView style={page}>
    <Navbar title={title} />
    {!view ? <Text style={s.center}>{title} access required</Text> : error && screen === 'history' ? failure : list(false)}
    <Modal visible={view && screen !== 'history'} onRequestClose={back} animationType="slide">
      <SafeAreaView style={page}>
        <Navbar title={screen === 'note' ? note?.returnNumber : 'New ' + title} onBackPress={back} />
        {screen === 'note' ? <>
          <Button icon="printer" onPress={() => printInvoicePaper({html,fileName:sale ? 'SalesReturn' : 'PurchaseReturn',directory:'Documents'},'a4')
            .catch(e => Alert.alert('Print failed',message(e)))}>Print {sale ? 'credit' : 'debit'} note</Button>
          <WebView originWhitelist={['*']} source={{html}} javaScriptEnabled={false} style={s.fill} />
        </> : error ? failure : picking ? list(true) : form()}
      </SafeAreaView>
    </Modal>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  fill:{flex:1}, tools:{padding:14,gap:12}, filters:{gap:7}, gap:{gap:7},
  center:{textAlign:'center',margin:24},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:12},
});
