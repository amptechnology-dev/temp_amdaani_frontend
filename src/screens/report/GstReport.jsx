import React, { useEffect, useMemo, useState } from 'react';
import {
  View,
  FlatList,
  ScrollView,
  StyleSheet,
  Alert,
  Platform,
  Pressable,
} from 'react-native';
import {
  Text,
  IconButton,
  SegmentedButtons,
  useTheme,
  Icon,
} from 'react-native-paper';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { useRoute } from '@react-navigation/native';
import RNFS from 'react-native-fs';
import FileViewer from 'react-native-file-viewer';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import Share from 'react-native-share';
import * as XLSX from 'xlsx';
import {
  ReportScreen,
  ReportFilters,
  DateRangeFilter,
  PresetChips,
  GenerateButton,
  ReportBody,
} from '../../components/ReportLayout';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';
import {
  gstDates,
  isoDay,
  displayDate,
  gstReport,
  gstSheet,
  gstHtml,
  money,
} from '../../utils/gstReport';

const widths = [102, 140, 154, 160, 180, 92, 70, 122, 105, 105, 105, 116, 135];
const tableWidth = widths.reduce((a, b) => a + b, 0);

const Row = React.memo(function Row({
  cells,
  rates,
  first,
  heading = false,
  footer = false,
}) {
  const { colors, dark } = useTheme();
  const band = heading || footer;
  return (
    <View
      style={[
        s.row,
        {
          backgroundColor: band
            ? dark
              ? '#1a3455'
              : '#edf5ff'
            : colors.surface,
          borderTopWidth: first || footer ? 1 : StyleSheet.hairlineWidth,
          borderColor: colors.outlineVariant,
        },
      ]}
    >
      {cells.map((value, i) => {
        const rate = rates?.[i - 8];
        return (
          <View
            key={i}
            style={{
              width: widths[i],
              paddingHorizontal: 9,
              paddingVertical: band ? 10 : 12,
            }}
          >
            <Text
              style={{
                fontSize: heading ? 12 : 13,
                fontWeight: band || i === 1 || i === 12 ? '700' : '400',
                color:
                  band || i === 11
                    ? colors.primary
                    : rate
                    ? dark
                      ? '#ffd08e'
                      : '#a74c00'
                    : colors.onSurface,
                textAlign: i >= 6 ? 'right' : 'left',
              }}
            >
              {!heading && i >= 7 && value !== ''
                ? money(value)
                : value === '' && first
                ? '–'
                : value}
            </Text>
            {!!rate && (
              <Text
                style={{
                  fontSize: 11,
                  color: colors.onSurfaceVariant,
                  textAlign: 'right',
                }}
              >
                {rate}%
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
});
const renderEntry = ({ item }) => <Row {...item} />;

export default function GstReport() {
  const { colors } = useTheme();
  const { authState } = useAuth();
  const route = useRoute();
  const [store, setStore] = useState(authState?.user?.store || {});
  const [purchase, setPurchase] = useState(false);
  const [dates, setDates] = useState(() => gstDates(route.params));
  const [query, setQuery] = useState(null);
  const [picker, setPicker] = useState(null);
  const [compact, setCompact] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const title = purchase ? 'Purchase GST' : 'Sales GST';
  const endpoint = purchase
    ? '/invoice/gst-purchase'
    : '/invoice/gst-sales-report';
  const current =
    result?.query === query && result?.endpoint === endpoint ? result : null;
  const loading = !!query && !current;
  const report = useMemo(
    () => gstReport(current?.rows || [], purchase),
    [current, purchase],
  );
  const { totals, entries } = report;
  const period = query
    ? displayDate(query.start) + ' – ' + displayDate(query.end)
    : 'Select dates';
  const generate = range => {
    if (!range.start || !range.end || isoDay(range.start) > isoDay(range.end))
      return Alert.alert(
        'Check dates',
        'Choose a start date on or before the end date.',
      );
    setDates(range);
    setQuery({ ...range });
    setExpanded(false);
  };
  useEffect(() => {
    const range = gstDates(route.params);
    setDates(range);
    setQuery(range);
  }, [route.params]);
  useEffect(() => {
    const controller = new AbortController();
    api
      .get('/store', { signal: controller.signal })
      .then(res => {
        if (!controller.signal.aborted && res?.data) setStore(res.data);
      })
      .catch(() => {
        /* Keep the signed-in store for offline exports. */
      });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!query) return;
    const controller = new AbortController();
    const { signal } = controller;
    api
      .get(endpoint, {
        params: { startDate: isoDay(query.start), endDate: isoDay(query.end) },
        signal,
      })
      .then(res => {
        const rows = Array.isArray(res?.data) ? res.data : res?.data?.data;
        if (res?.success === false || !Array.isArray(rows))
          throw new Error(res?.message || 'Invalid report response.');
        if (!signal.aborted) setResult({ query, endpoint, rows });
      })
      .catch(err => {
        if (!signal.aborted)
          setResult({
            query,
            endpoint,
            error:
              err.response?.data?.message ||
              err.message ||
              'Could not load report.',
          });
      });
    return () => controller.abort();
  }, [query, endpoint]);

  const deliverFile = async (fileName, tmpPath, mime) => {
    let savedPath = null;
    if (Platform.OS === 'android') {
      try {
        const dest = `${RNFS.DownloadDirectoryPath}/${fileName}`;
        if (await RNFS.exists(dest)) await RNFS.unlink(dest);
        await RNFS.copyFile(tmpPath, dest);
        savedPath = dest;
      } catch (e) {
        console.warn('Copy to Downloads failed:', e?.message);
      }
    }
    const openPath = savedPath || tmpPath;
    try {
      await FileViewer.open(openPath, { showOpenWithDialog: true });
    } catch (openErr) {
      try {
        await Share.open({
          url: `file://${openPath}`,
          type: mime,
          failOnCancel: false,
        });
      } catch (shareErr) {
        Alert.alert(
          'File Saved',
          savedPath
            ? `Saved to Downloads:\n${fileName}`
            : `Saved in app storage:\n${openPath}`,
        );
      }
    }
  };

  async function save(kind) {
    if (!entries.length || busy) return;
    setBusy(true);
    try {
      const startDate = isoDay(query.start),
        endDate = isoDay(query.end);
      const base =
        'GST_' +
        (purchase ? 'Purchase' : 'Sales') +
        '_' +
        startDate +
        '_to_' +
        endDate;
      const filename = base + '.' + kind;
      const path = RNFS.CachesDirectoryPath + '/' + filename;
      if (kind === 'pdf') {
        const file = await RNHTMLtoPDF.convert({
          html: gstHtml(report, title, store, period),
          fileName: base,
          width: 842,
          height: 595,
          base64: false,
        });
        await deliverFile(filename, file.filePath, 'application/pdf');
      } else if (kind === 'xlsx') {
        const workbook = XLSX.utils.book_new();
        const sheet = XLSX.utils.aoa_to_sheet(
          gstSheet(report, title, store, period),
        );
        sheet['!cols'] = [
          18, 24, 26, 26, 34, 14, 9, 16, 14, 14, 14, 12, 12, 12, 16, 21,
        ].map(wch => ({ wch }));
        XLSX.utils.book_append_sheet(workbook, sheet, title);
        await RNFS.writeFile(
          path,
          XLSX.write(workbook, { type: 'base64', bookType: 'xlsx' }),
          'base64',
        );
        await deliverFile(
          filename,
          path,
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        );
      } else {
        await RNFS.writeFile(
          path,
          JSON.stringify(
            {
              report: purchase ? 'GST Purchase' : 'GST Sales',
              startDate,
              endDate,
              generatedAt: new Date().toISOString(),
              totals,
              rows: current.rows,
            },
            null,
            2,
          ),
          'utf8',
        );
        await deliverFile(filename, path, 'application/json');
      }
    } catch (error) {
      Alert.alert('Export failed', error.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  }
  const surface = {
    backgroundColor: colors.surface,
    borderColor: colors.outlineVariant,
  };
  const stats = [
    ['Total amount', money(totals.totalAmount)],
    ['Taxable', money(totals.taxableValue)],
    ['Invoices', totals.count],
    ['CGST', money(totals.cgst)],
    ['SGST', money(totals.sgst)],
    ['IGST', money(totals.igst)],
  ];
  return (
    <ReportScreen
      title="GST Report"
      onExportPDF={() => save('pdf')}
      onExportExcel={() => save('xlsx')}
      exportDisabled={!entries.length || busy}
      busy={busy}
      extraActions={
        <IconButton
          icon="code-json"
          iconColor="#E88B12"
          onPress={() => save('json')}
          disabled={!entries.length || busy}
          accessibilityLabel="Export JSON"
        />
      }
    >
      <View style={s.tabs}>
        <SegmentedButtons
          value={purchase ? 'purchase' : 'sales'}
          onValueChange={value => setPurchase(value === 'purchase')}
          buttons={[
            { value: 'sales', label: 'Sales GST' },
            { value: 'purchase', label: 'Purchase GST' },
          ]}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={[s.range, surface]}
        onPress={() => setExpanded(v => !v)}
      >
        <Icon source="calendar-range" color={colors.primary} size={21} />
        <Text style={[s.flex, s.strong, { color: colors.primary }]}>
          {period}
        </Text>
        <Icon
          source={expanded ? 'chevron-up' : 'chevron-down'}
          color={colors.primary}
          size={22}
        />
      </Pressable>
      {expanded ? (
        <ScrollView keyboardShouldPersistTaps="handled">
          <ReportFilters>
            <DateRangeFilter
              startDate={dates.start}
              endDate={dates.end}
              formatDate={displayDate}
              onPressStart={() => setPicker('start')}
              onPressEnd={() => setPicker('end')}
              onClear={() => {
                setDates({});
                setQuery(null);
                setResult(null);
              }}
              clearDisabled={!dates.start && !dates.end}
            />
            <PresetChips
              presets={[
                { label: 'This Year', onPress: () => generate(gstDates()) },
                {
                  label: 'This Month',
                  onPress: () =>
                    generate(gstDates({ dashboardMonthlyFlag: true })),
                },
                {
                  label: 'Prev Month',
                  onPress: () => generate(gstDates({ previousMonth: true })),
                },
              ]}
            />
            <GenerateButton
              loading={loading}
              disabled={!dates.start || !dates.end || loading}
              onPress={() => generate(dates)}
            />
          </ReportFilters>
        </ScrollView>
      ) : (
        <ReportBody
          loading={loading}
          isEmpty={!entries.length}
          emptyMessage={
            current?.error ||
            (query
              ? 'No entries for this period.'
              : 'Select dates to generate a report.')
          }
        >
          {!compact && (
            <View style={[s.summary, surface]}>
              {stats.map(([label, value]) => (
                <View key={label} style={s.stat}>
                  <Text
                    style={{ color: colors.onSurfaceVariant, fontSize: 12 }}
                  >
                    {label}
                  </Text>
                  <Text adjustsFontSizeToFit numberOfLines={1} style={s.strong}>
                    {value}
                  </Text>
                </View>
              ))}
              <View style={[s.gst, { borderColor: colors.outlineVariant }]}>
                <Text style={s.strong}>Total GST</Text>
                <Text
                  style={[s.strong, { color: colors.primary, fontSize: 17 }]}
                >
                  {money(totals.totalGst)}
                </Text>
              </View>
            </View>
          )}
          <View style={[s.table, surface, compact && { marginTop: 10 }]}>
            <View style={s.caption}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[s.strong, s.flex]}
              >
                {title} entries
              </Text>
              <Text style={{ color: colors.onSurfaceVariant, fontSize: 12 }}>
                {totals.count} records
              </Text>
              <Icon
                source="arrow-left-right"
                size={17}
                color={colors.primary}
              />
              <IconButton
                size={18}
                style={{ margin: 0 }}
                icon={compact ? 'arrow-collapse' : 'arrow-expand'}
                accessibilityLabel={compact ? 'Show summary' : 'Expand entries'}
                onPress={() => setCompact(v => !v)}
              />
            </View>
            <ScrollView
              horizontal
              nestedScrollEnabled
              showsHorizontalScrollIndicator
            >
              <View style={{ width: tableWidth }}>
                <Row heading cells={report.columns} />
                <FlatList
                  style={s.flex}
                  nestedScrollEnabled
                  data={entries}
                  renderItem={renderEntry}
                  keyExtractor={(_, i) => String(i)}
                  initialNumToRender={10}
                  windowSize={7}
                />
                <Row footer cells={report.footer} />
              </View>
            </ScrollView>
          </View>
        </ReportBody>
      )}
      <DateTimePickerModal
        isVisible={!!picker}
        mode="date"
        date={dates[picker] || new Date()}
        maximumDate={new Date()}
        onConfirm={date => {
          setDates({ ...dates, [picker]: date });
          setPicker(null);
        }}
        onCancel={() => setPicker(null)}
      />
    </ReportScreen>
  );
}
const s = StyleSheet.create({
  flex: { flex: 1 },
  strong: { fontSize: 14, fontWeight: '700' },
  tabs: { marginHorizontal: 12, marginTop: 6 },
  range: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    minHeight: 46,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    marginHorizontal: 12,
    marginTop: 10,
  },
  summary: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    margin: 12,
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  stat: { width: '33.33%', paddingRight: 5, marginBottom: 10, gap: 3 },
  gst: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  table: {
    flex: 1,
    marginHorizontal: 12,
    marginBottom: 6,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  caption: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center' },
});
