import {linkedQuotationIds, convertQuotation, nextProforma, proformaInvoiceParams, proformaPayload, proformaStatus} from '../../utils/proforma';
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Alert, FlatList, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  IconButton,
  Surface,
  Text,
  TextInput,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused } from '@react-navigation/native';
import DatePicker from 'react-native-modal-datetime-picker';
import { format, parseISO } from 'date-fns';
import Navbar from '../../components/Navbar';
import { VoiceSearchbar } from '../../components/VoiceSearch';
import NewOrder from './NewOrder';
import api from '../../utils/api';
import {
  quoteStatus,
  quotationInvoiceParams,
  approveQuotation,
  quoteDate,
  money,
  nextQuote,
  matchQuotes,
  lineAmount,
  quotePayload,
} from '../../utils/quotation';

const day = date => format(date, 'yyyy-MM-dd');
const labels = { all: 'All', pending: 'Pending', approved: 'Approved', invoiced: 'Invoiced' };
const shades = { pending: '#A36200', approved: '#195CE2', invoiced: '#087A59' };
function useRows(path) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) return;
    let active = true;
    setLoading(true);
    setError('');
    api
      .get(path)
      .then(res => {
        const list = res.data?.docs ?? res.data;
        if (!res.success || !Array.isArray(list)) throw Error('Unable to load records.');
        if (active) setRows(list);
      })
      .catch(e => {
        if (active) setError(e.message || 'Could not load records.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [focused, path, attempt]);
  return { rows, setRows, loading, error, retry: () => setAttempt(n => n + 1) };
}
function Retry({ error, retry }) {
  return error ? (
    <Button icon="refresh" onPress={retry} textColor="#C44949">
      {error} Retry
    </Button>
  ) : null;
}
function QuoteCard({ canConvert, q, onApprove, approving, navigation }) {
  const { colors } = useTheme();
  const status = quoteStatus(q);
  const [converting, setConverting] = useState(false);
  const conversion = useRef(false);
  async function createProforma() {
    if (conversion.current) return;
    conversion.current = true;
    setConverting(true);
    try {
      const row = await convertQuotation(api, q);
      navigation.navigate('Proformas', {highlight:row._id});
    } catch (e) {
      Alert.alert('Could not create proforma', e.response?.data?.message || e.message);
    } finally {
      conversion.current = false;
      setConverting(false);
    }
  }
  const openPreview = () =>
    navigation.navigate('QuotationPreview', { id: q._id, number: q.quotationNumber });
  return (
    <Surface style={s.quoteCard} elevation={1}>
      <TouchableRipple
        onPress={openPreview}
        accessibilityRole="button"
        accessibilityLabel={'Open quotation ' + q.quotationNumber}
      >
        <View style={s.row}>
          <View style={s.customer}>
            <Text numberOfLines={2} variant="titleSmall">
              {q.customerName}
            </Text>
            <Text variant="bodySmall" style={{ color: colors.onSurfaceVariant }}>
              {q.customerMobile}
            </Text>
          </View>
          <View style={s.reference}>
            <Text variant="labelLarge" style={{ color: colors.primary }}>
              #{q.quotationNumber}
            </Text>
            <Text variant="bodySmall">{quoteDate(q.quotationDate)}</Text>
          </View>
          <View style={s.amount}>
            <Text variant="titleMedium" style={{ color: colors.primary, fontWeight: '700' }}>
              {money(q.grandTotal)}
            </Text>
            <Text style={[s.badge, { color: shades[status] || '#334155' }]}>
              {labels[status] || status}
            </Text>
          </View>
        </View>
      </TouchableRipple>
      <View style={[s.row, s.quoteActions]}>
        <TouchableRipple
          style={s.grow}
          accessibilityRole="button"
          accessibilityLabel="Open quotation"
          onPress={openPreview}
        >
          <View style={s.row}>
            <View style={s.customer}>
              <Text variant="bodySmall" numberOfLines={1}>
                {q.userId?.name || '—'}
              </Text>
              <Text variant="labelMedium" style={{ color: colors.primary }}>
                {q.items.length} {q.items.length === 1 ? 'item' : 'items'} ›
              </Text>
            </View>
            <View style={s.validity}>
              <Text variant="labelSmall" style={{ color: colors.onSurfaceVariant }}>
                Valid till
              </Text>
              <Text variant="bodySmall">{quoteDate(q.validTill)}</Text>
            </View>
          </View>
        </TouchableRipple>
        {status === 'approved' && (
          <Button
            mode="contained"
            icon="file-document-plus-outline"
            compact
            labelStyle={s.actionLabel}
            onPress={() => {
              try {
                navigation.push('NewSale', quotationInvoiceParams(q));
              } catch (e) {
                Alert.alert('Cannot open invoice', e.message);
              }
            }}
          >
            Create Invoice
          </Button>
        )}
        {status === 'pending' && (
          <Button
            mode="outlined"
            icon="check-circle-outline"
            textColor={shades.invoiced}
            compact
            labelStyle={s.actionLabel}
            style={{ borderColor: '#59BD95' }}
            loading={approving}
            disabled={approving}
            accessibilityLabel={'Approve ' + q.quotationNumber}
            onPress={() => onApprove(q)}
          >
            Approve
          </Button>
        )}
      </View>
      {status === 'approved' && canConvert && (
        <Button mode="outlined" compact icon="file-document-outline" textColor={colors.primary} style={{marginTop:8}}
          loading={converting} disabled={converting} onPress={createProforma}>
          Proforma
        </Button>
      )}
    </Surface>
  );
}

export function Proformas({navigation, route}) {
  const {colors} = useTheme();
  const {rows, loading, error, retry} = useRows('/proforma');
  const [query, setQuery] = useState('');
  const results = useMemo(() => {
    const term = query.trim().replace(/^#/, '').toLowerCase();
    const filtered = rows.filter(row => [row.proformaNumber, row.customerName,
      row.customerMobile, row.sourceQuotationNumber].some(v => String(v ?? '').toLowerCase().includes(term)));
    const highlight = route.params?.highlight;
    return highlight ? filtered.sort((a,b) => Number(b._id === highlight) - Number(a._id === highlight)) : filtered;
  }, [rows, query, route.params?.highlight]);
  const edit = quote => navigation.push('QuotationEditor', {proforma:true, quote,
    number:quote?.proformaNumber || nextProforma(rows)});
  function invoice(row) {
    try { navigation.push('NewSale', proformaInvoiceParams(row)); }
    catch (e) { Alert.alert('Cannot open invoice', e.message); }
  }
  return (
    <SafeAreaView style={[s.grow, {backgroundColor:colors.background}]}>
      <Navbar title="Proforma Invoice" rightComponent={
        <IconButton icon="refresh" accessibilityLabel="Refresh proformas" onPress={retry} />} />
      <View style={s.piHeader}>
        <VoiceSearchbar value={query} onChangeText={setQuery} placeholder="Number, customer or phone" />
        <View style={s.row}>
          <Text variant="labelMedium" style={{color:colors.onSurfaceVariant}}>{results.length} of {rows.length}</Text>
          <Button compact mode="contained" icon="plus" style={s.piButton} labelStyle={s.actionLabel} disabled={loading || !!error}
            onPress={() => edit(null)}>New Proforma</Button>
        </View>
        <Retry error={error} retry={retry} />
      </View>
      <FlatList data={results} keyExtractor={row => row._id} refreshing={loading} onRefresh={retry}
        keyboardShouldPersistTaps="handled" contentContainerStyle={[s.quoteList, s.piList]}
        ListEmptyComponent={!loading && !error ? <Text style={{textAlign:'center'}}>
          {rows.length ? 'No matching proformas' : 'No proformas yet'}</Text> : null}
        renderItem={({item:row}) => {
          const status = proformaStatus(row);
          const preview = () => navigation.push('QuotationPreview', {id:row._id, number:row.proformaNumber, proforma:true});
          return (
            <Surface style={[s.piCard, {backgroundColor:colors.surface,borderColor:colors.outlineVariant}]} elevation={0}>
              <TouchableRipple onPress={preview} accessibilityLabel={'Open ' + row.proformaNumber}>
                <View style={s.piBody}>
                  <View style={s.row}>
                    <Text variant="titleSmall" style={{fontWeight:'700'}}>{row.proformaNumber}</Text>
                    <Text variant="bodySmall" style={[s.grow,{color:colors.onSurfaceVariant}]}>{quoteDate(row.proformaDate)}</Text>
                    <Text style={[s.badge, {color:status === 'open' ? '#087A59' : '#195CE2', backgroundColor:status === 'open' ? '#dcf7ef' : '#e8f1ff'}]}>
                      {status.charAt(0).toUpperCase() + status.slice(1)}
                    </Text>
                  </View>
                  <View style={s.row}>
                    <Text variant="titleSmall" numberOfLines={2} style={s.grow}>
                      {row.customerName || 'Walk-in customer'}
                    </Text>
                    <Text variant="titleMedium" style={{color:colors.primary,fontWeight:'700'}}>{money(row.grandTotal)}</Text>
                  </View>
                </View>
              </TouchableRipple>
              <View style={[s.piActions, {borderTopColor:colors.outlineVariant}]}>
                <View style={s.grow}>
                  {!!row.customerMobile && <Text variant="bodySmall" selectable style={{color:colors.onSurfaceVariant}}>{row.customerMobile}</Text>}
                  {!!row.sourceQuotationNumber && <Text variant="bodySmall" style={{color:colors.primary}}>Ref · {row.sourceQuotationNumber}</Text>}
                </View>
                {status === 'open' && <>
                  <Button mode="contained" compact style={s.piButton} labelStyle={s.actionLabel} icon="file-document-outline" onPress={() => invoice(row)}>Invoice</Button>
                  <IconButton size={18} style={s.piIcon} iconColor={colors.primary} icon="pencil-outline"
                    accessibilityLabel={'Edit ' + row.proformaNumber} onPress={() => edit(row)} />
                </>}
                <IconButton size={19} style={s.piIcon} icon="printer-outline" accessibilityLabel={'Print preview ' + row.proformaNumber} onPress={preview} />
              </View>
            </Surface>
          );
        }} />
    </SafeAreaView>
  );
}

export default function Quotations({ navigation }) {
  const { colors } = useTheme();
  const { rows, setRows, loading, error, retry } = useRows('/quotation?limit=200');
  const proformas = useRows('/proforma');
  const linked = useMemo(() => linkedQuotationIds(proformas.rows), [proformas.rows]);
  const refresh = () => { retry(); proformas.retry(); };
  const pending = useRef(new Set());
  const [approving, setApproving] = useState([]);
  async function approve(quote) {
    const id = quote._id;
    if (pending.current.has(id)) return;
    pending.current.add(id);
    setApproving([...pending.current]);
    try {
      const updated = await approveQuotation(api, quote);
      setFilter(current => current === 'pending' ? 'approved' : current);
      setRows(current => current.map(row => (row._id === id ? updated : row)));
      retry();
    } catch (e) {
      Alert.alert('Could not approve quotation', e.response?.data?.message || e.message);
    } finally {
      pending.current.delete(id);
      setApproving([...pending.current]);
    }
  }
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('all');
  const results = useMemo(() => matchQuotes(rows, query, filter), [rows, query, filter]);
  return (
    <SafeAreaView style={[s.grow, { backgroundColor: colors.background }]}>
      <Navbar
        title="Quotations"
        rightComponent={
          <IconButton icon="refresh" accessibilityLabel="Refresh quotations" onPress={refresh} />
        }
      />
      <View style={s.pad}>
        <VoiceSearchbar
          value={query}
          onChangeText={setQuery}
          placeholder="Number, customer, phone or staff"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.row}>
          {Object.entries(labels).map(([id, label]) => (
            <Chip
              key={id}
              mode={filter === id ? 'flat' : 'outlined'}
              selected={filter === id}
              onPress={() => setFilter(id)}
            >
              {label}
            </Chip>
          ))}
        </ScrollView>
        <Retry error={error} retry={retry} />
        <Retry error={proformas.error && 'Could not check linked proformas.'} retry={proformas.retry} />
        <View style={s.row}>
          <Text variant="bodySmall">
            Showing {results.length} of {rows.length}
          </Text>
          <Button
            icon="plus"
            mode="contained"
            onPress={() => navigation.navigate('QuotationEditor', { number: nextQuote(rows) })}
          >
            New Quotation
          </Button>
        </View>
      </View>
      <FlatList
        data={results}
        keyExtractor={q => q._id}
        contentContainerStyle={s.quoteList}
        refreshing={loading}
        onRefresh={refresh}
        renderItem={({ item }) => (
          <QuoteCard
            canConvert={!proformas.loading && !proformas.error && !linked.has(item._id) && !item.isProformaCreated}
            q={item}
            navigation={navigation}
            onApprove={approve}
            approving={approving.includes(item._id)}
          />
        )}
        ListEmptyComponent={
          !loading && !error ? (
            <Text style={s.empty}>
              {rows.length ? 'No matching quotations' : 'No quotations yet'}
            </Text>
          ) : null
        }
      />
    </SafeAreaView>
  );
}

export function QuotationEditor({ navigation, route }) {
  const { colors } = useTheme();
  const customers = useRows('/customer?limit=500');
  const quote = route.params?.quote;
  const proforma = !!route.params?.proforma;
  const title = proforma ? 'Proforma Invoice' : 'Quotation';
  const [number, setNumber] = useState(quote?.quotationNumber || route.params?.number || '');
  const [date, setDate] = useState((quote?.proformaDate || quote?.quotationDate)?.slice(0, 10) || day(new Date()));
  const [until, setUntil] = useState(quote?.validTill?.slice(0, 10) || '');
  const [picker, setPicker] = useState('');
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  async function save(customer, items) {
    if (lock.current) return;
    try {
      const payload = proforma ? proformaPayload({customer, number, date, until, items}) : quotePayload({
        customer,
        quotationNumber: number,
        quotationDate: date,
        validTill: until,
        items,
      });
      lock.current = true;
      setSaving(true);
      const res = proforma && quote?._id
        ? await api.put('/proforma/' + encodeURIComponent(quote._id), payload)
        : await api.post(proforma ? '/proforma' : '/quotation', payload);
      if (!res.success) throw Error(res.message || 'Unable to save ' + title.toLowerCase() + '.');
      navigation.goBack();
    } catch (e) {
      Alert.alert('Check ' + title.toLowerCase(), e.response?.data?.message || e.message);
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  const details = (
    <View style={s.stack}>
      <TextInput
        mode="outlined"
        outlineStyle={{ borderRadius: 14 }}
        label={title + ' number'}
        value={number}
        onChangeText={setNumber}
      />
      <View style={s.row}>
        {[title + ' date', 'Valid till'].map((label, index) => (
          <TouchableRipple key={label} style={s.grow} onPress={() => setPicker(label)}>
            <View style={s.date}>
              <Text variant="labelMedium">{label}</Text>
              <Text style={{ color: colors.primary }}>
                {index && !until ? 'Select date' : quoteDate(index ? until : date)}
              </Text>
            </View>
          </TouchableRipple>
        ))}
      </View>
      {!!until && (
        <Button compact onPress={() => setUntil('')}>
          Clear validity date
        </Button>
      )}
    </View>
  );
  return (
    <>
      <NewOrder quotation={{ proforma, number, details, save, saving, customers, quote, lineAmount }} />
      <DatePicker
        isVisible={!!picker}
        mode="date"
        date={parseISO(picker === 'Valid till' && until && until >= date ? until : date)}
        minimumDate={picker === 'Valid till' ? parseISO(date) : undefined}
        onCancel={() => setPicker('')}
        onConfirm={v => {
          setPicker('');
          if (picker === 'Valid till') setUntil(day(v));
          else setDate(day(v));
        }}
      />
    </>
  );
}
const s = StyleSheet.create({
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  piHeader: { paddingHorizontal: 14, paddingVertical: 8, gap: 8 },
  piList: { paddingHorizontal: 14, paddingTop: 0, gap: 8 },
  piCard: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  piBody: { paddingHorizontal: 12, paddingTop: 9, paddingBottom: 7, gap: 4 },
  piActions: { flexDirection: 'row', alignItems: 'center', gap: 4,
    marginHorizontal: 10, paddingVertical: 2, borderTopWidth: StyleSheet.hairlineWidth },
  piButton: { borderRadius: 10 },
  piIcon: { margin: 0, width: 40, height: 40, borderRadius: 10, backgroundColor: '#408AFF0D' },
  stack: { gap: 9 },
  pad: { padding: 12, gap: 12 },
  quoteList: { paddingHorizontal: 10, paddingTop: 3, paddingBottom: 16, gap: 9 },
  customer: { flex: 1, gap: 2 },
  reference: {
    width: '30%',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#408AFF0D',
    borderRadius: 10,
    paddingVertical: 6,
  },
  amount: { alignItems: 'flex-end', gap: 3, width: '32%' },
  validity: { alignItems: 'center', width: '46%' },
  quoteCard: { borderRadius: 15, paddingHorizontal: 13, paddingVertical: 11, minHeight: 94, justifyContent: 'center' },
  quoteActions: {
    marginTop: 6,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#8798B566',
  },
  actionLabel: { fontSize: 12, lineHeight: 17, marginVertical: 7, marginHorizontal: 10 },
  badge: {
    fontSize: 12,
    fontWeight: '600',
    paddingVertical: 2,
    paddingHorizontal: 10,
    backgroundColor: '#EFF4FF',
    borderRadius: 14,
  },
  empty: { textAlign: 'center', paddingVertical: 25, opacity: 0.7 },
  date: { padding: 11, borderRadius: 12, backgroundColor: '#4A87FF12', gap: 5 },
});
