import { TourTarget } from '../../components/TourTarget';
import { VoiceSearchbar } from '../../components/VoiceSearch';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Chip, Text, useTheme } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import RNFS from 'react-native-fs';
import FileViewer from 'react-native-file-viewer';
import XLSX from 'xlsx';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { ReportScreen, ReportFilters, DateRangeFilter } from '../../components/ReportLayout';
import { escapeReportText } from '../../utils/cancelledReport';
import { expiryPresets, expiryParams, expiryDay, filterExpiryRows, summarizeExpiryRows } from '../../utils/expiryReport';

const money = value => `₹${(Number(value) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dateLabel = value => {
  const day = expiryDay(value);
  if (!day) return '—';
  const [year, month, dayNumber] = day.split('-');
  return `${dayNumber}-${month}-${year}`;
};

export default function ExpiryReport() {
  const theme = useTheme();
  const { authState } = useAuth();
  const storeId = authState?.user?.store?._id;
  const [presetIndex, setPresetIndex] = useState(2);
  const preset = expiryPresets[presetIndex];
  const [start, setStart] = useState(null);
  const [end, setEnd] = useState(null);
  const [picker, setPicker] = useState(null);
  const [search, setSearch] = useState('');
  const [report, setReport] = useState({ rows: [], summary: null });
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
    setReport({ rows: [], summary: null });
    try {
      if (!storeId) throw new Error('Select a store to view the expiry report.');
      const response = await api.get('/batch/expiry-report', { params: expiryParams(preset), signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!response?.success || !Array.isArray(response.data?.rows)) throw new Error(response?.message || 'Unable to load expiry report');
      setReport(response.data);
    } catch (err) {
      if (!controller.signal.aborted) setError(err.response?.data?.message || err.message || 'Unable to load report. Please retry.');
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [preset, storeId]);
  useFocusEffect(useCallback(() => {
    fetchReport();
    return () => request.current?.abort();
  }, [fetchReport]));

  const rows = useMemo(() => filterExpiryRows(report.rows, search, start, end), [report.rows, search, start, end]);
  const totals = useMemo(() => summarizeExpiryRows(rows), [rows]);
  const summary = !search.trim() && !start && !end && report.summary ? report.summary : totals;
  const filterLabel = `${preset.label}${start || end ? ` · Expiry: ${dateLabel(start)} to ${dateLabel(end)}` : ''}${search.trim() ? ` · Search: ${search.trim()}` : ''}`;

  const exportReport = async type => {
    if (exportLock.current || loading || error || !rows.length) return;
    exportLock.current = true;
    setExporting(true);
    try {
      const records = rows.map(row => ({
        Product: row.productName, Barcode: row.barcode || '', Batch: row.batchNo,
        'Manufacture date': dateLabel(row.mfgDate), 'Expiry date': dateLabel(row.expiryDate),
        'Days left': row.daysLeft ?? '', Status: row.severity || 'ok', Quantity: Number(row.quantity) || 0,
        Unit: row.unit || '', 'Cost / unit (INR)': Number(row.purchaseRate) || 0, 'Stock value (INR)': Number(row.stockValue) || 0,
      }));
      const name = `Expiry_Report_${Date.now()}`;
      let path;
      if (type === 'excel') {
        const workbook = XLSX.utils.book_new();
        const sheet = XLSX.utils.json_to_sheet(records);
        XLSX.utils.sheet_add_json(sheet, [{ Product: 'Total', Quantity: totals.qty, 'Stock value (INR)': totals.totalValue }], { skipHeader: true, origin: -1, header: Object.keys(records[0]) });
        XLSX.utils.book_append_sheet(workbook, sheet, 'Expiry Report');
        XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet([{ Filters: filterLabel, Batches: summary.totalBatches, 'Expired value': summary.expired?.value || 0, 'Expiring value': summary.expiring?.value || 0, 'Total value': summary.totalValue }]), 'Summary');
        path = `${RNFS.DocumentDirectoryPath}/${name}.xlsx`;
        await RNFS.writeFile(path, XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' }), 'base64');
      } else {
        const esc = escapeReportText;
        const html = `<html><head><meta charset="utf-8"><style>@page{margin:12mm}body{font-family:Arial;font-size:9px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:4px;overflow-wrap:anywhere}th{background:#eef2ff}thead{display:table-header-group}tr{page-break-inside:avoid}</style></head><body><h2>Expiry Report</h2><p>${esc(filterLabel)}</p><p>Batches: ${esc(summary.totalBatches)} · Expired value: ${esc(money(summary.expired?.value))} · Expiring value: ${esc(money(summary.expiring?.value))} · Total stock value: ${esc(money(summary.totalValue))}</p><table><thead><tr>${Object.keys(records[0]).map(key => `<th>${esc(key)}</th>`).join('')}</tr></thead><tbody>${records.map(record => `<tr>${Object.values(record).map(value => `<td>${esc(value)}</td>`).join('')}</tr>`).join('')}</tbody></table><p>Total quantity: ${esc(totals.qty)} · Stock value: ${esc(money(totals.totalValue))}</p></body></html>`;
        const result = await RNHTMLtoPDF.convert({ html, fileName: name, directory: 'Documents', width: 842, height: 595, base64: false });
        path = result.filePath;
      }
      await FileViewer.open(path, { showOpenWithDialog: true });
    } catch (err) {
      Alert.alert('Export failed', err.message || 'Please try again.');
    } finally { exportLock.current = false; setExporting(false); }
  };

  return (
    <ReportScreen title="Expiry Report" onExportPDF={() => exportReport('pdf')} onExportExcel={() => exportReport('excel')} exportDisabled={loading || !!error || !rows.length} busy={exporting}>
      <FlatList
        data={rows}
        keyExtractor={(row, index) => row._id || `${row.productId}-${row.batchNo}-${index}`}
        refreshing={loading}
        onRefresh={fetchReport}
        contentContainerStyle={styles.content}
        ListHeaderComponent={<>
          <Text style={styles.subtitle}>Batch-wise stock that is expired or about to expire</Text>
          <ReportFilters>
            <TourTarget hint="Select an expiry window to find batches approaching expiry." style={styles.wrap}>{expiryPresets.map((option, index) => <Chip key={option.label} selected={presetIndex === index} onPress={() => setPresetIndex(index)}>{option.label}</Chip>)}</TourTarget>
            <Text>Expiry date range</Text>
            <DateRangeFilter startDate={start} endDate={end} formatDate={dateLabel} onPressStart={() => setPicker('start')} onPressEnd={() => setPicker('end')} onClear={() => { setStart(null); setEnd(null); setSearch(''); }} />
            <VoiceSearchbar placeholder="Product, batch or barcode" value={search} onChangeText={setSearch} />
            <TourTarget hint="Refresh the results after changing the search or dates."><Button icon="refresh" onPress={fetchReport} disabled={loading}>Refresh</Button></TourTarget>
          </ReportFilters>
          {!loading && !error && <TourTarget hint="Review the matching stock totals." style={styles.wrap}>
            {[
              ['Batches', summary.totalBatches || 0],
              [`Expired · ${summary.expired?.batches || 0} batches`, money(summary.expired?.value)],
              [`Expiring soon · ${summary.expiring?.batches || 0} batches`, money(summary.expiring?.value)],
              ['Total stock value', money(summary.totalValue)],
            ].map(([label, value]) => <Card key={label} style={styles.stat}><Card.Content><Text variant="labelSmall">{label}</Text><Text variant="titleMedium">{value}</Text></Card.Content></Card>)}
          </TourTarget>}
        </>}
        ListEmptyComponent={<View style={styles.empty}>{loading ? <ActivityIndicator /> : error ? <><Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text><Button onPress={fetchReport}>Retry</Button></> : <><Text variant="titleMedium">No Data</Text><Text>No batches found for the selected filters.</Text></>}</View>}
        renderItem={({ item }) => <Card style={styles.card}><Card.Content>
          <Text variant="titleMedium">{item.productName}</Text>
          {!!item.barcode && <Text selectable>{item.barcode}</Text>}
          <Text>Batch: {item.batchNo}</Text>
          <Text>Manufactured: {dateLabel(item.mfgDate)}</Text>
          <Text>Expiry: {dateLabel(item.expiryDate)}{item.daysLeft != null ? ` · ${item.daysLeft} days` : ''}</Text>
          <Text style={{ color: item.severity === 'expired' ? theme.colors.error : theme.colors.primary }}>Status: {String(item.severity || 'ok').toUpperCase()}</Text>
          <Text>Quantity: {item.quantity} {item.unit}</Text>
          <Text>Cost / unit: {money(item.purchaseRate)}</Text>
          <Text variant="titleMedium">Stock value: {money(item.stockValue)}</Text>
        </Card.Content></Card>}
        ListFooterComponent={rows.length ? <View style={styles.footer}><Text>Total quantity: {totals.qty}</Text><Text variant="titleMedium">Total stock value: {money(totals.totalValue)}</Text></View> : null}
      />
      <DateTimePickerModal isVisible={!!picker} mode="date" date={(picker === 'start' ? start : end) || new Date()} minimumDate={picker === 'end' ? start || undefined : undefined} maximumDate={picker === 'start' ? end || undefined : undefined} onCancel={() => setPicker(null)} onConfirm={date => { if (picker === 'start') setStart(date); else setEnd(date); setPicker(null); }} />
    </ReportScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 32 }, subtitle: { marginBottom: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  stat: { width: '48%' }, card: { marginVertical: 5 },
  empty: { padding: 36, alignItems: 'center', gap: 8 }, footer: { padding: 16, gap: 6 },
});
