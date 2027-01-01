import { TourTarget } from '../../components/TourTarget';
import { VoiceSearchbar } from '../../components/VoiceSearch';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { Button, Card, Text, useTheme } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import {
  format,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
  endOfMonth,
} from 'date-fns';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import RNFS from 'react-native-fs';
import FileViewer from 'react-native-file-viewer';
import XLSX from 'xlsx';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import {
  ReportScreen,
  ReportFilters,
  DateRangeFilter,
} from '../../components/ReportLayout';
import {
  cancelledReportRows,
  cancelledReportRange,
  escapeReportText,
} from '../../utils/cancelledReport';

const displayDate = value => {
  const date = new Date(value);
  return value && Number.isFinite(+date) ? format(date, 'dd-MMM-yyyy') : '-';
};
const currency = value =>
  value.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export default function CancelledReport({ route }) {
  const purchase = route.name === 'CancelledPurchaseReport';
  const title = purchase
    ? 'Cancelled Purchase Report'
    : 'Cancelled Sales Report';
  const endpoint = purchase
    ? '/purchase/cancelled-report'
    : '/invoice/cancelled-report';
  const theme = useTheme();
  const { authState } = useAuth();
  const storeId = authState?.user?.store?._id || authState?.store?._id;
  const [start, setStart] = useState(() => startOfMonth(new Date()));
  const [end, setEnd] = useState(() => new Date());
  const [picker, setPicker] = useState(null);
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const requestContext = useMemo(
    () => ({ endpoint, storeId }),
    [endpoint, storeId],
  );
  const requestId = useRef(0);
  useEffect(
    () => () => {
      requestId.current += 1;
    },
    [],
  );
  const fetchReport = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError('');
    setRows([]);
    try {
      const params = cancelledReportRange(start, end);
      const response = await api.get(requestContext.endpoint, { params });
      const next = cancelledReportRows(response, purchase);
      if (id === requestId.current) setRows(next);
    } catch (e) {
      if (id === requestId.current)
        setError(e?.message || 'Unable to load report. Please retry.');
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [start, end, requestContext, purchase]);
  useFocusEffect(
    useCallback(() => {
      fetchReport();
      return () => {
        requestId.current += 1;
      };
    }, [fetchReport]),
  );
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter(row =>
      `${row.invoice} ${row.party} ${row.phone}`.toLowerCase().includes(query),
    );
  }, [rows, search]);
  const presets = [
    ['Today', () => [new Date(), new Date()]],
    [
      'This Week',
      () => [startOfWeek(new Date(), { weekStartsOn: 1 }), new Date()],
    ],
    ['This Month', () => [startOfMonth(new Date()), new Date()]],
    [
      'Prev Month',
      () => {
        const d = subMonths(new Date(), 1);
        return [startOfMonth(d), endOfMonth(d)];
      },
    ],
    ['This Year', () => [startOfYear(new Date()), new Date()]],
  ];
  const exportReport = async type => {
    if (!filtered.length || loading || exporting || error) return;
    setExporting(true);
    try {
      const records = filtered.map(row => ({
        'Invoice No': row.invoice,
        [purchase ? 'Vendor' : 'Customer']: row.party,
        Phone: row.phone,
        'Invoice Date': displayDate(row.date),
        'Cancelled On': displayDate(row.cancelledAt),
        'Amount (INR)': row.amount,
        Reason: row.reason,
      }));
      const fileName = `${
        purchase ? 'Cancelled_Purchases' : 'Cancelled_Sales'
      }_${Date.now()}`;
      let path;
      if (type === 'excel') {
        const book = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(
          book,
          XLSX.utils.json_to_sheet(records),
          'Cancelled Report',
        );
        path = `${RNFS.DocumentDirectoryPath}/${fileName}.xlsx`;
        await RNFS.writeFile(
          path,
          XLSX.write(book, { type: 'base64', bookType: 'xlsx' }),
          'base64',
        );
      } else {
        const esc = escapeReportText;
        const html = `<html><head><meta charset="utf-8"><style>@page{margin:12mm}body{font-family:Arial;font-size:10px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #bbb;padding:5px;overflow-wrap:anywhere}th{background:#eef2ff}thead{display:table-header-group}tr{page-break-inside:avoid}</style></head><body><h2>${title}</h2><p>${displayDate(
          start,
        )} to ${displayDate(end)}</p><table><thead><tr>${Object.keys(records[0])
          .map(key => `<th>${esc(key)}</th>`)
          .join('')}</tr></thead><tbody>${records
          .map(
            record =>
              `<tr>${Object.values(record)
                .map(value => `<td>${esc(value)}</td>`)
                .join('')}</tr>`,
          )
          .join('')}</tbody></table></body></html>`;
        const result = await RNHTMLtoPDF.convert({
          html,
          fileName,
          directory: 'Documents',
          base64: false,
        });
        path = result.filePath;
      }
      await FileViewer.open(path, { showOpenWithDialog: true });
    } catch (e) {
      Alert.alert('Export failed', e?.message || 'Please try again.');
    } finally {
      setExporting(false);
    }
  };
  return (
    <ReportScreen
      title={title}
      onExportPDF={() => exportReport('pdf')}
      onExportExcel={() => exportReport('excel')}
      exportDisabled={loading || !!error || !filtered.length}
      busy={exporting}
    >
      <FlatList
        data={filtered}
        keyExtractor={row => row.id}
        refreshing={loading}
        onRefresh={fetchReport}
        contentContainerStyle={styles.content}
        ListHeaderComponent={
          <>
            <ReportFilters>
              <DateRangeFilter
                startDate={start}
                endDate={end}
                formatDate={displayDate}
                onPressStart={() => setPicker('start')}
                onPressEnd={() => setPicker('end')}
                onClear={() => {
                  setStart(startOfMonth(new Date()));
                  setEnd(new Date());
                  setSearch('');
                }}
              />
              <TourTarget hint="Choose the period in which documents were cancelled." style={styles.presets}>
                {presets.map(([label, range]) => (
                  <Button
                    key={label}
                    compact
                    onPress={() => {
                      const [from, to] = range();
                      setStart(from);
                      setEnd(to);
                    }}
                  >
                    {label}
                  </Button>
                ))}
              </TourTarget>
              <VoiceSearchbar
                placeholder={`Search ${
                  purchase ? 'vendor' : 'customer'
                }, phone or invoice`}
                value={search}
                onChangeText={setSearch}
              />
              <Button
                icon="refresh"
                onPress={fetchReport}
                loading={loading}
                disabled={loading}
              >
                Refresh
              </Button>
            </ReportFilters>
            {!loading && !error && filtered.length > 0 && (
              <Text style={styles.summary}>
                {filtered.length} cancelled records · ₹
                {currency(filtered.reduce((sum, row) => sum + row.amount, 0))}
              </Text>
            )}
          </>
        }
        ListEmptyComponent={
          <TourTarget hint="Cancelled records matching the selected dates appear here." style={styles.empty}>
            <Text variant="titleMedium">
              {loading
                ? 'Loading report…'
                : error
                ? 'Unable to load report'
                : search
                ? 'No matching records'
                : 'No Cancelled Records'}
            </Text>
            <Text style={styles.message}>
              {loading
                ? 'Please wait'
                : error ||
                  (search
                    ? 'Try a different name, phone or invoice.'
                    : 'No cancellations found in this date range.')}
            </Text>
            {!!error && <Button onPress={fetchReport}>Retry</Button>}
          </TourTarget>
        }
        renderItem={({ item }) => (
          <Card style={styles.card}>
            <Card.Content>
              <TourTarget hint="Check the cancelled document reference and amount." style={styles.row}>
                <Text variant="titleSmall" style={styles.flex}>
                  {item.invoice}
                </Text>
                <Text style={{ color: theme.colors.error }}>Cancelled</Text>
              </TourTarget>
              <Text variant="bodyLarge">{item.party}</Text>
              {!!item.phone && <Text>{item.phone}</Text>}
              <View style={styles.row}>
                <Text style={styles.flex}>{displayDate(item.date)}</Text>
                <Text variant="titleMedium">₹{currency(item.amount)}</Text>
              </View>
              {!!item.cancelledAt && (
                <Text>Cancelled on: {displayDate(item.cancelledAt)}</Text>
              )}
              {!!item.reason && <Text>Reason: {item.reason}</Text>}
            </Card.Content>
          </Card>
        )}
      />
      <DateTimePickerModal
        isVisible={!!picker}
        mode="date"
        date={picker === 'start' ? start : end}
        onCancel={() => setPicker(null)}
        onConfirm={date => {
          if (picker === 'start') setStart(date);
          else setEnd(date);
          setPicker(null);
        }}
      />
    </ReportScreen>
  );
}
const styles = StyleSheet.create({
  content: { padding: 12, paddingBottom: 32 },
  presets: { flexDirection: 'row', flexWrap: 'wrap' },
  summary: { marginVertical: 12 },
  empty: { padding: 28, alignItems: 'center' },
  message: { marginTop: 8, textAlign: 'center' },
  card: { marginBottom: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 5,
  },
  flex: { flex: 1 },
});
