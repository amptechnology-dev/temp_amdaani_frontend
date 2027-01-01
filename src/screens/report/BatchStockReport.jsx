import { TourTarget } from '../../components/TourTarget';
import { VoiceSearchbar } from '../../components/VoiceSearch';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Checkbox, Divider, IconButton, Text, useTheme } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import RNFS from 'react-native-fs';
import FileViewer from 'react-native-file-viewer';
import XLSX from 'xlsx';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { ReportScreen } from '../../components/ReportLayout';
import { escapeReportText } from '../../utils/cancelledReport';
import { expiryDay } from '../../utils/expiryReport';

const EXPIRING_DAYS = 30;
const expiryOptions = [
  { label: 'Expired', value: 'expired' },
  { label: 'Expiring in 30 days', value: 'expiring' },
  { label: 'Valid', value: 'ok' },
  { label: 'No expiry', value: 'none' },
];

const STATUS_COLORS = { expired: '#DC2626', expiring: '#F59E0B', ok: '#16A34A', none: '#6B7280' };

const money = value => `₹${(Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qtyText = value => String(Math.round((Number(value) || 0) * 1000) / 1000);
const dateLabel = value => {
  const day = expiryDay(value);
  if (!day) return '—';
  const [year, month, dayNumber] = day.split('-');
  return `${dayNumber}-${month}-${year}`;
};

const statusOf = batch => {
  if (!batch.expiryDate) return 'none';
  if (batch.severity === 'expired' || Number(batch.daysLeft) < 0) return 'expired';
  if (batch.daysLeft != null && Number(batch.daysLeft) <= EXPIRING_DAYS) return 'expiring';
  return 'ok';
};
const statusLabel = { none: 'No expiry', expired: 'Expired', expiring: 'Expiring soon', ok: 'OK' };

const sum = (list, key) => list.reduce((total, item) => total + (Number(item[key]) || 0), 0);

const worstStatus = batches => {
  const all = batches.map(statusOf);
  if (all.includes('expired')) return 'expired';
  if (all.includes('expiring')) return 'expiring';
  return null;
};

const DetailRow = ({ label, value, color }) => (
  <View style={styles.detailRow}>
    <Text variant="bodySmall" style={styles.detailLabel}>{label}</Text>
    <Text variant="bodyMedium" style={[styles.detailValue, color && { color }]}>{value}</Text>
  </View>
);

export default function BatchStockReport({tabs}) {
  const theme = useTheme();
  const { authState } = useAuth();
  const storeId = authState?.user?.store?._id;

  // applied filters
  const [stock, setStock] = useState('instock');
  const [expiry, setExpiry] = useState([]);
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [search, setSearch] = useState('');

  // draft filters (inside the filter sheet)
  const [filterOpen, setFilterOpen] = useState(false);
  const [dStock, setDStock] = useState('instock');
  const [dExpiry, setDExpiry] = useState([]);
  const [dStart, setDStart] = useState(null);
  const [dEnd, setDEnd] = useState(null);
  const [picker, setPicker] = useState(null);

  const [selected, setSelected] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const exportLock = useRef(false);
  const request = useRef(null);

  const fetchReport = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setError('');
    setProducts([]);
    try {
      if (!storeId) throw new Error('Select a store to view the batch wise stock report.');
      const response = await api.get('/batch/stock-report', {
        params: { stock, expiry: 'all', days: EXPIRING_DAYS },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (!response?.success || !Array.isArray(response.data?.products)) {
        throw new Error(response?.message || 'Unable to load batch wise stock report');
      }
      setProducts(response.data.products);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.response?.data?.message || err.message || 'Unable to load report. Please retry.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [stock, storeId]);

  useFocusEffect(useCallback(() => {
    fetchReport();
    return () => request.current?.abort();
  }, [fetchReport]));

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const from = start ? expiryDay(start) : null;
    const to = end ? expiryDay(end) : null;
    const matches = value => String(value || '').toLowerCase().includes(query);

    return products.map(product => {
      const productMatches = !query || matches(product.productName) || matches(product.barcode);
      const batches = (product.batches || []).filter(batch => {
        if (!productMatches && !matches(batch.batchNo)) return false;
        if (expiry.length && !expiry.includes(statusOf(batch))) return false;
        if (from || to) {
          const day = batch.expiryDate ? expiryDay(batch.expiryDate) : null;
          if (!day || (from && day < from) || (to && day > to)) return false;
        }
        return true;
      });
      return { ...product, batches, qty: sum(batches, 'quantity'), value: sum(batches, 'stockValue') };
    }).filter(product => product.batches.length);
  }, [products, search, expiry, start, end]);

  const totals = useMemo(() => {
    const batches = rows.flatMap(product => product.batches);
    const expired = batches.filter(batch => statusOf(batch) === 'expired');
    return {
      items: rows.length,
      batches: batches.length,
      qty: sum(rows, 'qty'),
      value: sum(rows, 'value'),
      expiredBatches: expired.length,
      expiredValue: sum(expired, 'stockValue'),
    };
  }, [rows]);

  const filterCount = (stock === 'all' ? 1 : 0) + expiry.length + (start || end ? 1 : 0);

  const filterLabel = [
    stock === 'all' ? 'All Stock' : 'In Stock',
    expiry.length && expiryOptions.filter(o => expiry.includes(o.value)).map(o => o.label).join(', '),
    (start || end) && `Expiry: ${dateLabel(start)} to ${dateLabel(end)}`,
    search.trim() && `Search: ${search.trim()}`,
  ].filter(Boolean).join(' · ');

  const openFilters = () => {
    setDStock(stock);
    setDExpiry(expiry);
    setDStart(start);
    setDEnd(end);
    setFilterOpen(true);
  };

  const applyFilters = () => {
    setStock(dStock);
    setExpiry(dExpiry);
    setStart(dStart);
    setEnd(dEnd);
    setFilterOpen(false);
  };

  const resetDraft = () => {
    setDStock('instock');
    setDExpiry([]);
    setDStart(null);
    setDEnd(null);
  };

  const toggleExpiry = value => setDExpiry(list => (list.includes(value) ? list.filter(v => v !== value) : [...list, value]));

  const openPicker = which => {
    setFilterOpen(false); // avoid stacked modals
    setTimeout(() => setPicker(which), 250);
  };
  const closePicker = () => {
    setPicker(null);
    setTimeout(() => setFilterOpen(true), 250);
  };

  const exportReport = async type => {
    if (exportLock.current || loading || error || !rows.length) return;
    exportLock.current = true;
    setExporting(true);
    try {
      const records = rows.flatMap(product => product.batches.map(batch => ({
        Product: product.productName,
        Barcode: product.barcode || '',
        Batch: batch.batchNo,
        'Manufacture date': dateLabel(batch.mfgDate),
        'Expiry date': dateLabel(batch.expiryDate),
        Status: statusLabel[statusOf(batch)],
        'Added on': dateLabel(batch.createdAt),
        Quantity: Number(batch.quantity) || 0,
        Unit: product.unit || '',
        'Cost / unit (INR)': Number(batch.purchaseRate) || 0,
        'Stock value (INR)': Number(batch.stockValue) || 0,
      })));
      const name = `Batch_Stock_Report_${Date.now()}`;
      let path;
      if (type === 'excel') {
        const workbook = XLSX.utils.book_new();
        const sheet = XLSX.utils.json_to_sheet(records);
        XLSX.utils.sheet_add_json(sheet, [{ Product: 'Total', Quantity: totals.qty, 'Stock value (INR)': totals.value }], { skipHeader: true, origin: -1, header: Object.keys(records[0]) });
        XLSX.utils.book_append_sheet(workbook, sheet, 'Batch Stock');
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{ Filters: filterLabel, Items: totals.items, Batches: totals.batches, 'Total quantity': totals.qty, 'Stock value': totals.value, 'Expired value': totals.expiredValue }]), 'Summary');
        path = `${RNFS.DocumentDirectoryPath}/${name}.xlsx`;
        await RNFS.writeFile(path, XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' }), 'base64');
      } else {
        const esc = escapeReportText;
        const html = `<html><head><meta charset="utf-8"><style>@page{margin:12mm}body{font-family:Arial;font-size:9px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef2ff}thead{display:table-header-group}tr{page-break-inside:avoid}</style></head><body><h2>Batch Wise Stock Report</h2><p>${esc(filterLabel)}</p><p>Items: ${esc(totals.items)} · Batches: ${esc(totals.batches)} · Expired value: ${esc(money(totals.expiredValue))}</p><table><thead><tr>${Object.keys(records[0]).map(key => `<th>${esc(key)}</th>`).join('')}</tr></thead><tbody>${records.map(record => `<tr>${Object.values(record).map(value => `<td>${esc(value)}</td>`).join('')}</tr>`).join('')}</tbody></table><p>Total quantity: ${esc(qtyText(totals.qty))} · Stock value: ${esc(money(totals.value))}</p></body></html>`;
        const result = await RNHTMLtoPDF.convert({ html, fileName: name, directory: 'Documents', width: 842, height: 595, base64: false });
        path = result.filePath;
      }
      await FileViewer.open(path, { showOpenWithDialog: true });
    } catch (err) {
      Alert.alert('Export failed', err.message || 'Please try again.');
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  };

  const outline = theme.colors.outlineVariant || '#E5E7EB';
  const primary = theme.colors.primary;

  const stats = [
    ['Items', totals.items],
    ['Batches', totals.batches],
    ['Qty', qtyText(totals.qty)],
    ['Value', money(totals.value)],
  ];

  const renderItem = ({ item }) => {
    const flag = worstStatus(item.batches);
    return (
      <Pressable
        onPress={() => setSelected(item)}
        style={({ pressed }) => [styles.card, { backgroundColor: theme.colors.surface, borderColor: outline }, pressed && { opacity: 0.7 }]}
      >
        <TourTarget hint="Identify the product and batch." style={styles.cardLeft}>
          <Text variant="titleSmall" numberOfLines={1}>{item.productName}</Text>
          <Text variant="bodySmall" style={styles.muted}>
            {item.batches.length} {item.batches.length === 1 ? 'batch' : 'batches'} · {qtyText(item.qty)} {item.unit}
          </Text>
          {flag && (
            <View style={[styles.badge, { backgroundColor: `${STATUS_COLORS[flag]}1A` }]}>
              <Text style={[styles.badgeText, { color: STATUS_COLORS[flag] }]}>{statusLabel[flag]}</Text>
            </View>
          )}
        </TourTarget>
        <TourTarget hint="Review the remaining stock for this batch." style={styles.cardRight}>
          <Text variant="titleSmall" style={{ color: primary }}>{money(item.value)}</Text>
          <IconButton icon="chevron-right" size={18} style={styles.chevron} />
        </TourTarget>
      </Pressable>
    );
  };

  return (
    <ReportScreen title={tabs ? "Stock Report" : "Batch Wise Stock"} onExportPDF={() => exportReport('pdf')} onExportExcel={() => exportReport('excel')} exportDisabled={loading || !!error || !rows.length} busy={exporting}>
      {tabs}
      {/* Top bar: search + filter */}
      <View style={styles.topBar}>
        <TourTarget hint="Search by product, batch number or barcode." style={styles.searchWrap}>
          <VoiceSearchbar placeholder="Product, batch no or barcode" value={search} onChangeText={setSearch} />
        </TourTarget>
        <TourTarget as={Pressable} hint="Open filters for expiry and out-of-stock batches." onPress={openFilters} style={[styles.filterBtn, { borderColor: filterCount ? primary : outline, backgroundColor: theme.colors.surface }]}>
          <IconButton icon="filter-variant" size={22} iconColor={filterCount ? primary : undefined} style={styles.filterIcon} />
          {filterCount > 0 && (
            <View style={[styles.filterBadge, { backgroundColor: primary }]}>
              <Text style={styles.filterBadgeText}>{filterCount}</Text>
            </View>
          )}
        </TourTarget>
      </View>

      <FlatList
        data={rows}
        keyExtractor={(product, index) => String(product.productId || index)}
        refreshing={loading}
        onRefresh={fetchReport}
        contentContainerStyle={styles.content}
        ListHeaderComponent={!loading && !error ? (
          <TourTarget hint="Check the totals for the matching batches." style={[styles.statsBar, { backgroundColor: theme.colors.surface, borderColor: outline }]}>
            {stats.map(([label, value]) => (
              <View key={label} style={styles.statItem}>
                <Text style={styles.statLabel}>{label}</Text>
                <Text variant="labelLarge" numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
              </View>
            ))}
            {totals.expiredBatches > 0 && (
              <View style={styles.statItem}>
                <Text style={styles.statLabel}>Expired</Text>
                <Text variant="labelLarge" style={{ color: STATUS_COLORS.expired }} numberOfLines={1} adjustsFontSizeToFit>{money(totals.expiredValue)}</Text>
              </View>
            )}
          </TourTarget>
        ) : null}
        ListEmptyComponent={<View style={styles.empty}>{loading ? <ActivityIndicator /> : error ? <><Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text><Button onPress={fetchReport}>Retry</Button></> : <><Text variant="titleMedium">No Data</Text><Text>No batches found for the selected filters.</Text></>}</View>}
        renderItem={renderItem}
      />

      {/* Filter sheet */}
      <Modal visible={filterOpen} transparent animationType="slide" onRequestClose={() => setFilterOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setFilterOpen(false)} />
        <View style={[styles.sheet, { backgroundColor: theme.colors.surface }]}>
          <View style={styles.sheetHeader}>
            <Text variant="titleMedium">Filters</Text>
            <Button compact onPress={resetDraft}>Reset</Button>
          </View>
          <Divider />

          <Text style={styles.sectionTitle}>Stock</Text>
          <Checkbox.Item
            label="Include out-of-stock batches"
            position="leading"
            labelStyle={styles.checkLabel}
            style={styles.checkRow}
            status={dStock === 'all' ? 'checked' : 'unchecked'}
            onPress={() => setDStock(dStock === 'all' ? 'instock' : 'all')}
          />

          <Text style={styles.sectionTitle}>Expiry status</Text>
          <View style={styles.checkGrid}>
            {expiryOptions.map(option => (
              <Checkbox.Item
                key={option.value}
                label={option.label}
                position="leading"
                labelStyle={styles.checkLabel}
                style={styles.checkHalf}
                status={dExpiry.includes(option.value) ? 'checked' : 'unchecked'}
                onPress={() => toggleExpiry(option.value)}
              />
            ))}
          </View>

          <Text style={styles.sectionTitle}>Expiry date range</Text>
          <View style={styles.dateRow}>
            <Pressable onPress={() => openPicker('start')} style={[styles.dateBox, { borderColor: outline }]}>
              <Text style={styles.dateCaption}>From</Text>
              <Text variant="bodyMedium">{dStart ? dateLabel(dStart) : 'Select date'}</Text>
            </Pressable>
            <Pressable onPress={() => openPicker('end')} style={[styles.dateBox, { borderColor: outline }]}>
              <Text style={styles.dateCaption}>To</Text>
              <Text variant="bodyMedium">{dEnd ? dateLabel(dEnd) : 'Select date'}</Text>
            </Pressable>
            {(dStart || dEnd) && <IconButton icon="close-circle-outline" size={20} onPress={() => { setDStart(null); setDEnd(null); }} />}
          </View>

          <Button mode="contained" onPress={applyFilters} style={styles.applyBtn}>Apply filters</Button>
        </View>
      </Modal>

      {/* Details modal */}
      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelected(null)} />
        <View style={[styles.sheet, styles.detailSheet, { backgroundColor: theme.colors.surface }]}>
          {selected && (
            <>
              <View style={styles.sheetHeader}>
                <View style={{ flex: 1 }}>
                  <Text variant="titleMedium" numberOfLines={2}>{selected.productName}</Text>
                  {!!selected.barcode && <Text variant="bodySmall" style={styles.muted} selectable>{selected.barcode}</Text>}
                </View>
                <IconButton icon="close" onPress={() => setSelected(null)} />
              </View>
              <View style={[styles.statsBar, { backgroundColor: theme.colors.surfaceVariant || '#F3F4F6', borderColor: 'transparent', marginBottom: 8 }]}>
                <View style={styles.statItem}><Text style={styles.statLabel}>Batches</Text><Text variant="labelLarge">{selected.batches.length}</Text></View>
                <View style={styles.statItem}><Text style={styles.statLabel}>Qty</Text><Text variant="labelLarge">{qtyText(selected.qty)} {selected.unit}</Text></View>
                <View style={styles.statItem}><Text style={styles.statLabel}>Value</Text><Text variant="labelLarge" style={{ color: primary }}>{money(selected.value)}</Text></View>
              </View>
              {Number(selected.unbatchedQty) > 0 && (
                <Text style={{ color: theme.colors.error, marginBottom: 8 }}>Without batch: {qtyText(selected.unbatchedQty)} {selected.unit}</Text>
              )}
              <ScrollView showsVerticalScrollIndicator={false}>
                {selected.batches.map(batch => {
                  const status = statusOf(batch);
                  return (
                    <View key={batch._id} style={[styles.batchCard, { borderColor: outline }]}>
                      <View style={styles.batchHeader}>
                        <Text variant="titleSmall">{batch.batchNo}{batch.isOpening ? ' · Opening' : ''}</Text>
                        <View style={[styles.badge, { backgroundColor: `${STATUS_COLORS[status]}1A` }]}>
                          <Text style={[styles.badgeText, { color: STATUS_COLORS[status] }]}>{statusLabel[status]}</Text>
                        </View>
                      </View>
                      <DetailRow label="Manufactured" value={dateLabel(batch.mfgDate)} />
                      <DetailRow label="Expiry" value={`${dateLabel(batch.expiryDate)}${batch.daysLeft != null ? ` · ${batch.daysLeft} days` : ''}`} color={status === 'expired' ? STATUS_COLORS.expired : undefined} />
                      <DetailRow label="Added on" value={dateLabel(batch.createdAt)} />
                      <DetailRow label="Quantity" value={`${qtyText(batch.quantity)} ${selected.unit || ''}`} />
                      <DetailRow label="Cost / unit" value={money(batch.purchaseRate)} />
                      <DetailRow label="Stock value" value={money(batch.stockValue)} />
                    </View>
                  );
                })}
              </ScrollView>
            </>
          )}
        </View>
      </Modal>

      <DateTimePickerModal
        isVisible={!!picker}
        mode="date"
        date={(picker === 'start' ? dStart : dEnd) || new Date()}
        minimumDate={picker === 'end' ? dStart || undefined : undefined}
        maximumDate={picker === 'start' ? dEnd || undefined : undefined}
        onCancel={closePicker}
        onConfirm={date => {
          if (picker === 'start') setDStart(date); else setDEnd(date);
          closePicker();
        }}
      />
    </ReportScreen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  searchWrap: { flex: 1 },
  filterBtn: { width: 48, height: 48, borderRadius: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  filterIcon: { margin: 0 },
  filterBadge: { position: 'absolute', top: -6, right: -6, minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  filterBadgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },

  content: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 32 },
  statsBar: { flexDirection: 'row', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 10, marginBottom: 8, gap: 6 },
  statItem: { flex: 1, alignItems: 'center' },
  statLabel: { fontSize: 11, opacity: 0.6, marginBottom: 2 },

  card: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingVertical: 10, paddingLeft: 14, paddingRight: 4, marginVertical: 4 },
  cardLeft: { flex: 1, gap: 2 },
  cardRight: { flexDirection: 'row', alignItems: 'center' },
  chevron: { margin: 0 },
  muted: { opacity: 0.6 },
  badge: { alignSelf: 'flex-start', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2, marginTop: 4 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  empty: { padding: 36, alignItems: 'center', gap: 8 },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, paddingBottom: 24 },
  detailSheet: { maxHeight: '80%' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  sectionTitle: { marginTop: 14, marginBottom: 2, fontWeight: '600', opacity: 0.7 },
  checkRow: { paddingVertical: 0, paddingHorizontal: 0 },
  checkGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  checkHalf: { width: '50%', paddingVertical: 0, paddingHorizontal: 0 },
  checkLabel: { textAlign: 'left', fontSize: 14 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  dateBox: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  dateCaption: { fontSize: 11, opacity: 0.6 },
  applyBtn: { marginTop: 18, borderRadius: 12 },

  batchCard: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 8 },
  batchHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  detailLabel: { opacity: 0.6 },
  detailValue: { fontWeight: '500' },
});