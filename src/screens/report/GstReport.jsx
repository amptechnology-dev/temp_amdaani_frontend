import React, {
  useState,
  useMemo,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  Alert,
  Platform,
  PermissionsAndroid,
  useWindowDimensions,
} from 'react-native';
import {
  Text,
  Button,
  useTheme,
  ActivityIndicator,
  Card,
  IconButton,
  SegmentedButtons,
} from 'react-native-paper';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import RNFS from 'react-native-fs';
import FileViewer from 'react-native-file-viewer';
import api from '../../utils/api';
import { SafeAreaView } from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import { useAuth } from '../../context/AuthContext';
import { useRoute } from '@react-navigation/native';
import Config from 'react-native-config';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import Share from 'react-native-share';

const CHUNK_SIZE = 25;

const GstReport = () => {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const compact = width < 380;

  const [gstData, setGstData] = useState([]); // only the "revealed" slice feeds FlatList
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [excelLoading, setExcelLoading] = useState(false); // true during any export

  const [gstType, setGstType] = useState('sales');

  const [startDate, setStartDate] = useState(null);
  const [endDate, setEndDate] = useState(null);
  const [pickerMode, setPickerMode] = useState(null);

  const { authState } = useAuth();
  const route = useRoute();

  // ── Chunked-loading refs (same pattern as SalesReport) ──────────────────────
  const allGstDataRef = useRef([]); // full dataset lives here, doesn't trigger re-render
  const cursorRef = useRef(0);

  const dashboardFlag = route?.params?.dashboardFlag || false;
  const dashboardWeeklyFlag = route?.params?.dashboardWeeklyFlag || false;
  const dashboardMonthlyFlag = route?.params?.dashboardMonthlyFlag || false;
  const dashboardTodayFlag = route?.params?.dashboardTodayFlag || false;

  // ✅ Derive endpoints directly from gstType — no ref needed
  const endpoint =
    gstType === 'sales' ? '/invoice/gst-sales-report' : '/invoice/gst-purchase';
  const excelEndpoint =
    gstType === 'sales'
      ? '/invoice/gst-sales-report/excel'
      : '/invoice/gst-purchase/excel';

  const toLocalISODate = d => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const toSafeDate = d => (d instanceof Date ? d : new Date(d));

  const formatDate = date => {
    if (!date) return 'All';
    const d = toSafeDate(date);
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = String(d.getFullYear()).slice(-2);
    return `${day}/${month}/${year}`;
  };

  const formattedRange = useMemo(() => {
    const s = startDate ? formatDate(startDate) : 'All';
    const e = endDate ? formatDate(endDate) : 'All';
    return `${s} - ${e}`;
  }, [startDate, endDate]);

  // ─── Chunk helpers (same pattern as SalesReport) ────────────────────────────

  const loadNextChunk = useCallback(() => {
    const start = cursorRef.current;
    const end = start + CHUNK_SIZE;
    const nextSlice = allGstDataRef.current.slice(start, end);
    if (nextSlice.length === 0) return;

    setGstData(prev => [...prev, ...nextSlice]);
    cursorRef.current = end;
  }, []);

  const handleEndReached = useCallback(() => {
    if (loadingMore) return;
    if (cursorRef.current >= allGstDataRef.current.length) return;

    setLoadingMore(true);
    setTimeout(() => {
      loadNextChunk();
      setLoadingMore(false);
    }, 0);
  }, [loadNextChunk, loadingMore]);

  // ✅ Reveal the first chunk of a freshly fetched dataset, resetting state
  const revealFromScratch = useCallback(rows => {
    allGstDataRef.current = rows; // keep full list out of state
    cursorRef.current = 0;
    setGstData([]); // reset visible slice
    // reveal first batch
    const nextSlice = rows.slice(0, CHUNK_SIZE);
    setGstData(nextSlice);
    cursorRef.current = nextSlice.length;
  }, []);

  // ─── Data fetch ─────────────────────────────────────────────────────────────

  // ✅ Accept endpoint as a parameter so the caller always passes the correct one
  const fetchByDates = useCallback(
    async (sDate, eDate, ep) => {
      if (!sDate || !eDate) {
        Alert.alert('Select Dates', 'Please select both start and end date.');
        return;
      }
      const safeStart = toSafeDate(sDate);
      const safeEnd = toSafeDate(eDate);
      if (safeEnd < safeStart) {
        Alert.alert('Invalid Range', 'End date cannot be before start date.');
        return;
      }
      try {
        setLoading(true);
        const params = {
          startDate: toLocalISODate(safeStart),
          endDate: toLocalISODate(safeEnd),
        };
        console.log('fetchByDates →', ep, params);
        const response = await api.get(ep, { params });
        let rows = [];
        if (Array.isArray(response?.data)) {
          rows = response.data;
        } else if (Array.isArray(response?.data?.data)) {
          rows = response.data.data;
        }
        revealFromScratch(rows);
      } catch (error) {
        console.error('GST date fetch error:', error?.message);
        Alert.alert('Error', error?.message || 'Failed to fetch GST data.');
      } finally {
        setLoading(false);
      }
    },
    [revealFromScratch],
  );

  const fetchByRange = useCallback(
    async (range, ep) => {
      try {
        setLoading(true);
        console.log('fetchByRange →', ep, range);
        const response = await api.get(ep, { params: { range } });
        let rows = [];
        if (Array.isArray(response?.data)) {
          rows = response.data;
        } else if (Array.isArray(response?.data?.data)) {
          rows = response.data.data;
        }
        revealFromScratch(rows);
      } catch (error) {
        console.error('GST range fetch error:', error?.message);
        Alert.alert('Error', error?.message || 'Failed to fetch GST data.');
      } finally {
        setLoading(false);
      }
    },
    [revealFromScratch],
  );

  // ─── Re-fetch when gstType changes (if dates already selected) ───────────────

  useEffect(() => {
    if (startDate && endDate) {
      fetchByDates(startDate, endDate, endpoint);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gstType]);

  // ─── Dashboard flags ─────────────────────────────────────────────────────────

  useEffect(() => {
    const today = new Date();
    if (dashboardFlag) {
      const currentMonth = today.getMonth() + 1;
      const fyStart =
        currentMonth >= 4
          ? new Date(today.getFullYear(), 3, 1)
          : new Date(today.getFullYear() - 1, 3, 1);
      setStartDate(fyStart);
      setEndDate(today);
      fetchByRange('year', endpoint);
    } else if (dashboardWeeklyFlag) {
      const weekStart = new Date(today);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      setStartDate(weekStart);
      setEndDate(today);
      fetchByDates(weekStart, today, endpoint);
    } else if (dashboardMonthlyFlag) {
      setStartDate(new Date(today.getFullYear(), today.getMonth(), 1));
      setEndDate(today);
      fetchByRange('thisMonth', endpoint);
    } else if (dashboardTodayFlag) {
      setStartDate(today);
      setEndDate(today);
      fetchByDates(today, today, endpoint);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    dashboardFlag,
    dashboardWeeklyFlag,
    dashboardMonthlyFlag,
    dashboardTodayFlag,
  ]);

  // ─── Quick range buttons ─────────────────────────────────────────────────────

  const applyThisYear = () => {
    const today = new Date();
    const currentMonth = today.getMonth() + 1;
    const fyStart =
      currentMonth >= 4
        ? new Date(today.getFullYear(), 3, 1)
        : new Date(today.getFullYear() - 1, 3, 1);
    setStartDate(fyStart);
    setEndDate(today);
    fetchByRange('year', endpoint);
  };

  const applyThisMonth = () => {
    const today = new Date();
    setStartDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setEndDate(today);
    fetchByRange('thisMonth', endpoint);
  };

  const applyPreviousMonth = () => {
    const today = new Date();
    const prevStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const prevEnd = new Date(today.getFullYear(), today.getMonth(), 0);
    setStartDate(prevStart);
    setEndDate(prevEnd);
    fetchByRange('previousMonth', endpoint);
  };

  // ─── Excel export ─────────────────────────────────────────────────────────────

  const ensureAndroidDownloadPermission = async () => {
    if (Platform.OS !== 'android') return true;
    if (Platform.Version < 29) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
        {
          title: 'Storage Permission',
          message: 'Allow saving reports to Downloads folder',
          buttonPositive: 'OK',
        },
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  };

  const XLSX_MIME =
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  const exportBaseName = () => {
    const prefix = gstType === 'sales' ? 'GST_Sales' : 'GST_Purchase';
    return `${prefix}_${toLocalISODate(
      toSafeDate(startDate),
    )}_to_${toLocalISODate(toSafeDate(endDate))}`;
  };

  const canExport = () => {
    if (!allGstDataRef.current.length) {
      Alert.alert('No Data', 'Generate a report first.');
      return false;
    }
    if (!startDate || !endDate) {
      Alert.alert('No Date Range', 'Please select a date range first.');
      return false;
    }
    return true;
  };

  // File is always created in app-private storage first (always allowed),
  // then copied to Downloads when the OS permits, then opened / shared.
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

  const exportExcel = async () => {
    if (!canExport()) return;
    try {
      setExcelLoading(true);

      const params = new URLSearchParams({
        startDate: toLocalISODate(toSafeDate(startDate)),
        endDate: toLocalISODate(toSafeDate(endDate)),
      }).toString();

      const storedAuth = await AsyncStorage.getItem('auth');
      const token = storedAuth ? JSON.parse(storedAuth).accessToken : null;

      const baseURL =
        api?.defaults?.baseURL ||
        Config.API_BASE_URL ||
        'https://amdaani.v1.amptechnology.in/api';
      const downloadUrl = `${String(baseURL).replace(
        /\/+$/,
        '',
      )}${excelEndpoint}?${params}`;

      const fileName = `${exportBaseName()}.xlsx`;
      const tmpPath = `${RNFS.CachesDirectoryPath}/${fileName}`;
      if (await RNFS.exists(tmpPath)) await RNFS.unlink(tmpPath);

      console.log('Excel download URL:', downloadUrl);
      const result = await RNFS.downloadFile({
        fromUrl: downloadUrl,
        toFile: tmpPath,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: XLSX_MIME,
        },
        background: false,
        discretionary: false,
      }).promise;
      console.log(
        'Excel status:',
        result.statusCode,
        'bytes:',
        result.bytesWritten,
      );

      if (result.statusCode !== 200) {
        let serverMsg = '';
        try {
          serverMsg = (await RNFS.readFile(tmpPath, 'utf8')).slice(0, 200);
        } catch (e) {}
        Alert.alert(
          'Download Failed',
          `Server returned status ${result.statusCode}${
            serverMsg ? `\n${serverMsg}` : ''
          }`,
        );
        return;
      }

      // A real .xlsx is a zip file: first bytes "PK\x03\x04" = "UEsD" in base64
      const head = await RNFS.read(tmpPath, 4, 0, 'base64');
      if (!head.startsWith('UEsD')) {
        let body = '';
        try {
          body = (await RNFS.readFile(tmpPath, 'utf8')).slice(0, 200);
        } catch (e) {}
        Alert.alert(
          'Invalid Excel file',
          `Server did not return an Excel file.${body ? `\n${body}` : ''}`,
        );
        return;
      }

      await deliverFile(fileName, tmpPath, XLSX_MIME);
    } catch (error) {
      console.error('Excel export error:', error?.message);
      Alert.alert(
        'Export Failed',
        error?.message || 'Could not download Excel file.',
      );
    } finally {
      setExcelLoading(false);
    }
  };

  const exportJson = async () => {
    if (!canExport()) return;
    try {
      setExcelLoading(true);
      const fileName = `${exportBaseName()}.json`;
      const tmpPath = `${RNFS.CachesDirectoryPath}/${fileName}`;
      const payload = {
        report: gstType === 'sales' ? 'GST Sales' : 'GST Purchase',
        startDate: toLocalISODate(toSafeDate(startDate)),
        endDate: toLocalISODate(toSafeDate(endDate)),
        generatedAt: new Date().toISOString(),
        totals,
        rows: allGstDataRef.current,
      };
      await RNFS.writeFile(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      await deliverFile(fileName, tmpPath, 'application/json');
    } catch (error) {
      console.error('JSON export error:', error?.message);
      Alert.alert('Export Failed', error?.message || 'Could not create JSON.');
    } finally {
      setExcelLoading(false);
    }
  };

  const escapeHtml = v =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const exportPdf = async () => {
    if (!canExport()) return;
    try {
      setExcelLoading(true);
      const isSales = gstType === 'sales';
      const money = v => Number(v || 0).toFixed(2);

      const rowsHtml = allGstDataRef.current
        .map((r, i) => {
          const cgst = Number(r.cgstAmount || 0);
          const sgst = Number(r.sgstAmount || 0);
          const date = isSales ? r.invoiceDate : r.purchaseDate;
          return `<tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(isSales ? r.invoiceNumber : r.billNumber)}</td>
            <td>${date ? new Date(date).toLocaleDateString('en-IN') : '-'}</td>
            <td>${escapeHtml(isSales ? r.customerName : r.vendorName)}</td>
            <td>${escapeHtml(isSales ? r.customerGst : r.vendorGst)}</td>
            <td>${escapeHtml(r.item)}</td>
            <td>${escapeHtml(r.hsn)}</td>
            <td class="n">${escapeHtml(r.quantity)}</td>
            <td class="n">${money(r.taxableValue)}</td>
            <td class="n">${money(cgst)}</td>
            <td class="n">${money(sgst)}</td>
            <td class="n">${money(cgst + sgst)}</td>
            <td class="n">${money(
              isSales ? r.invoiceAmount : r.billAmount,
            )}</td>
          </tr>`;
        })
        .join('');

      const html = `<html><head><meta charset="utf-8"><style>
        body{font-family:Arial,sans-serif;font-size:9px;padding:12px;color:#000}
        h2{margin:0 0 4px;font-size:14px}
        .sub{color:#555;margin-bottom:8px}
        table{width:100%;border-collapse:collapse}
        th{background:#2c5aa0;color:#fff;padding:4px;border:1px solid #000}
        td{padding:3px 4px;border:1px solid #999}
        td.n{text-align:right}
        tr.t td{font-weight:bold;background:#f0f4ff}
      </style></head><body>
        <h2>${isSales ? 'GST Sales Report' : 'GST Purchase Report'}</h2>
        <div class="sub">${formattedRange} &nbsp;|&nbsp; Records: ${
        totals.count
      }</div>
        <table>
          <thead><tr>
            <th>#</th><th>${
              isSales ? 'Invoice No' : 'Bill No'
            }</th><th>Date</th>
            <th>${
              isSales ? 'Customer' : 'Vendor'
            }</th><th>GSTIN</th><th>Item</th>
            <th>HSN</th><th>Qty</th><th>Taxable</th><th>CGST</th><th>SGST</th>
            <th>Total GST</th><th>Amount</th>
          </tr></thead>
          <tbody>${rowsHtml}
            <tr class="t"><td colspan="8">Total</td>
              <td class="n">${money(totals.taxableValue)}</td>
              <td class="n">${money(totals.cgst)}</td>
              <td class="n">${money(totals.sgst)}</td>
              <td class="n">${money(totals.totalGst)}</td>
              <td class="n">${money(totals.totalAmount)}</td>
            </tr>
          </tbody>
        </table></body></html>`;

      const baseName = exportBaseName();
      const file = await RNHTMLtoPDF.convert({
        html,
        fileName: baseName,
        base64: false,
        width: 842, // A4 landscape
        height: 595,
      });
      await deliverFile(`${baseName}.pdf`, file.filePath, 'application/pdf');
    } catch (error) {
      console.error('PDF export error:', error?.message);
      Alert.alert('Export Failed', error?.message || 'Could not create PDF.');
    } finally {
      setExcelLoading(false);
    }
  };

  // ─── Totals ──────────────────────────────────────────────────────────────────
  // Totals are always computed over the FULL fetched dataset (allGstDataRef),
  // not just the chunk currently rendered in the FlatList. The `gstData`
  // dependency just makes this re-run as each chunk streams in.
  const totals = useMemo(() => {
    const toNum = v => Number(v || 0);
    const all = allGstDataRef.current;
    return {
      count: all.length,
      taxableValue: all.reduce((s, r) => s + toNum(r.taxableValue), 0),
      cgst: all.reduce((s, r) => s + toNum(r.cgstAmount), 0),
      sgst: all.reduce((s, r) => s + toNum(r.sgstAmount), 0),
      totalGst: all.reduce(
        (s, r) => s + toNum(r.cgstAmount) + toNum(r.sgstAmount),
        0,
      ),
      totalAmount: all.reduce(
        (s, r) => s + toNum(r.invoiceAmount || r.billAmount),
        0,
      ),
    };
  }, [gstData]);

  // ─── Render item ──────────────────────────────────────────────────────────────

  const renderItem = useCallback(
    ({ item }) => {
      const isSales = gstType === 'sales';
      const invoiceNo = isSales ? item.invoiceNumber : item.billNumber;
      const date = isSales ? item.invoiceDate : item.purchaseDate;
      const partyName = isSales ? item.customerName : item.vendorName;
      const partyGst = isSales ? item.customerGst : item.vendorGst;
      const amount = isSales ? item.invoiceAmount : item.billAmount;
      const cgst = Number(item.cgstAmount || 0);
      const sgst = Number(item.sgstAmount || 0);
      const totalGst = cgst + sgst;
      const taxable = Number(item.taxableValue || 0);
      const cgstPct = Number(item.cgstPercent || 0);
      const sgstPct = Number(item.sgstPercent || 0);

      return (
        <Card style={styles.card}>
          <Card.Content style={styles.cardContent}>
            <View style={styles.cardRow}>
              <Text variant="titleSmall" style={styles.cardTitle}>
                {invoiceNo || '-'}
              </Text>
              <Text variant="titleSmall" style={styles.cardTitle}>
                ₹{Number(amount || 0).toFixed(2)}
              </Text>
            </View>
            <View style={[styles.cardRow, { marginTop: 3 }]}>
              <Text variant="bodySmall" style={styles.muted}>
                {partyName || '-'}
              </Text>
              {!!partyGst && (
                <Text variant="bodySmall" style={styles.muted}>
                  {partyGst}
                </Text>
              )}
            </View>
            <View style={[styles.cardRow, { marginTop: 3 }]}>
              <Text variant="bodySmall" style={styles.muted}>
                {date ? new Date(date).toLocaleDateString() : '-'}
              </Text>
              {!!item.hsn && (
                <Text variant="bodySmall" style={styles.muted}>
                  HSN: {item.hsn}
                </Text>
              )}
            </View>
            <View style={[styles.cardRow, { marginTop: 3 }]}>
              <Text variant="bodySmall" style={styles.muted}>
                {item.item || '-'}
                {item.unit ? ` (${item.unit})` : ''}
              </Text>
              <Text variant="bodySmall" style={styles.muted}>
                Qty: {item.quantity || 0}
              </Text>
            </View>
            <View
              style={[
                styles.hr,
                { backgroundColor: theme.colors.outline, marginVertical: 8 },
              ]}
            />
            <View style={styles.taxRow}>
              <View style={styles.taxCol}>
                <Text variant="labelSmall" style={styles.muted}>
                  Taxable
                </Text>
                <Text variant="bodySmall" style={styles.taxValue}>
                  ₹{taxable.toFixed(2)}
                </Text>
              </View>
              <View
                style={[
                  styles.vDivider,
                  { backgroundColor: theme.colors.outline },
                ]}
              />
              <View style={styles.taxCol}>
                <Text variant="labelSmall" style={styles.muted}>
                  CGST {cgstPct}%
                </Text>
                <Text variant="bodySmall" style={styles.taxValue}>
                  ₹{cgst.toFixed(2)}
                </Text>
              </View>
              <View
                style={[
                  styles.vDivider,
                  { backgroundColor: theme.colors.outline },
                ]}
              />
              <View style={styles.taxCol}>
                <Text variant="labelSmall" style={styles.muted}>
                  SGST {sgstPct}%
                </Text>
                <Text variant="bodySmall" style={styles.taxValue}>
                  ₹{sgst.toFixed(2)}
                </Text>
              </View>
              <View
                style={[
                  styles.vDivider,
                  { backgroundColor: theme.colors.outline },
                ]}
              />
              <View style={styles.taxCol}>
                <Text variant="labelSmall" style={styles.muted}>
                  Total GST
                </Text>
                <Text
                  variant="bodySmall"
                  style={[styles.taxValue, { fontWeight: '700' }]}
                >
                  ₹{totalGst.toFixed(2)}
                </Text>
              </View>
            </View>
          </Card.Content>
        </Card>
      );
    },
    [gstType, theme.colors],
  );

  // ─── UI ───────────────────────────────────────────────────────────────────────

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <Navbar
        showBackButton
        title="GST Report"
        rightComponent={
          excelLoading ? (
            <ActivityIndicator size="small" style={{ marginRight: 12 }} />
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <IconButton
                icon="file-excel"
                iconColor="green"
                size={22}
                style={{ margin: 0 }}
                onPress={exportExcel}
                disabled={!allGstDataRef.current.length || loading}
                accessibilityLabel="Export Excel"
              />
              <IconButton
                icon="file-pdf-box"
                iconColor="red"
                size={22}
                style={{ margin: 0 }}
                onPress={exportPdf}
                disabled={!allGstDataRef.current.length || loading}
                accessibilityLabel="Export PDF"
              />
              <IconButton
                icon="code-json"
                iconColor="#F59E0B"
                size={22}
                style={{ margin: 0 }}
                onPress={exportJson}
                disabled={!allGstDataRef.current.length || loading}
                accessibilityLabel="Export JSON"
              />
            </View>
          )
        }
      />

      <View style={[styles.header, compact && { paddingHorizontal: 12 }]}>
        <SegmentedButtons
          value={gstType}
          onValueChange={value => {
            setGstType(value);
            setStartDate(null);
            setEndDate(null);
            allGstDataRef.current = [];
            cursorRef.current = 0;
            setGstData([]);
          }}
          buttons={[
            { value: 'sales', label: 'Sales GST' },
            { value: 'purchase', label: 'Purchase GST' },
          ]}
          style={styles.segmented}
        />

        <View style={[styles.row, compact && { gap: 6 }]}>
          <Button
            mode="outlined"
            onPress={() => setPickerMode('start')}
            style={[styles.dateBtn, compact && { paddingHorizontal: 0 }]}
            icon="calendar-start"
            contentStyle={{ flexDirection: 'row-reverse' }}
          >
            {startDate ? formatDate(startDate) : 'Start Date'}
          </Button>
          <Button
            mode="outlined"
            onPress={() => setPickerMode('end')}
            style={[styles.dateBtn, compact && { paddingHorizontal: 0 }]}
            icon="calendar-end"
            contentStyle={{ flexDirection: 'row-reverse' }}
          >
            {endDate ? formatDate(endDate) : 'End Date'}
          </Button>
          <IconButton
            icon="calendar-remove"
            mode="contained-tonal"
            size={20}
            onPress={() => {
              setStartDate(null);
              setEndDate(null);
              allGstDataRef.current = [];
              cursorRef.current = 0;
              setGstData([]);
            }}
            style={styles.iconBtn}
            disabled={loading || (!startDate && !endDate)}
            accessibilityLabel="Clear date range"
          />
        </View>

        <View style={[styles.row, compact && { gap: 4 }]}>
          <Button
            mode="outlined"
            compact
            onPress={applyThisYear}
            style={{ flex: 1 }}
            labelStyle={{ fontSize: 11 }}
          >
            This Year
          </Button>
          <Button
            mode="outlined"
            compact
            onPress={applyThisMonth}
            style={{ flex: 1 }}
            labelStyle={{ fontSize: 11 }}
          >
            This Month
          </Button>
          <Button
            mode="outlined"
            compact
            onPress={applyPreviousMonth}
            style={{ flex: 1 }}
            labelStyle={{ fontSize: 11 }}
          >
            Prev Month
          </Button>
        </View>

        <View style={[styles.row, compact && { gap: 6 }]}>
          <Button
            mode="contained"
            onPress={() => fetchByDates(startDate, endDate, endpoint)}
            disabled={!startDate || !endDate || loading}
            style={{ flex: 1 }}
            labelStyle={[
              styles.submitButtonLabel,
              {
                color:
                  !startDate || !endDate
                    ? theme.colors.onBackground
                    : theme.colors.onSurface,
              },
            ]}
            icon={loading ? 'progress-clock' : 'refresh'}
          >
            {loading ? 'Loading...' : 'Generate'}
          </Button>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator />
          <Text style={styles.mt8}>Loading...</Text>
        </View>
      ) : gstData.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.muted}>
            No records. Select a date range and Generate.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.summaryWrap}>
            <Card mode="elevated" style={styles.summaryCard}>
              <Card.Content style={styles.summaryContent}>
                <View style={styles.summaryHeader}>
                  <Text variant="labelSmall" style={styles.summaryLabel}>
                    Range
                  </Text>
                  <Text
                    variant="titleSmall"
                    numberOfLines={1}
                    style={styles.summaryValue}
                  >
                    {formattedRange}
                  </Text>
                </View>
                <View
                  style={[styles.hr, { backgroundColor: theme.colors.outline }]}
                />
                <View style={styles.summaryRow}>
                  <View style={styles.summaryCol}>
                    <Text variant="labelSmall" style={styles.summaryLabel}>
                      Total Amount
                    </Text>
                    <Text variant="titleSmall" style={styles.summaryValue}>
                      ₹{totals.totalAmount.toFixed(2)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.vDivider,
                      { backgroundColor: theme.colors.outline },
                    ]}
                  />
                  <View style={styles.summaryCol}>
                    <Text variant="labelSmall" style={styles.summaryLabel}>
                      Taxable
                    </Text>
                    <Text variant="titleSmall" style={styles.summaryValue}>
                      ₹{totals.taxableValue.toFixed(2)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.vDivider,
                      { backgroundColor: theme.colors.outline },
                    ]}
                  />
                  <View style={styles.summaryCol}>
                    <Text variant="labelSmall" style={styles.summaryLabel}>
                      Count
                    </Text>
                    <Text variant="titleSmall" style={styles.summaryValue}>
                      {totals.count}
                    </Text>
                  </View>
                </View>
                <View
                  style={[styles.hr, { backgroundColor: theme.colors.outline }]}
                />
                <View style={styles.summaryRow}>
                  <View style={styles.summaryCol}>
                    <Text variant="labelSmall" style={styles.summaryLabel}>
                      CGST
                    </Text>
                    <Text variant="titleSmall" style={styles.summaryValue}>
                      ₹{totals.cgst.toFixed(2)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.vDivider,
                      { backgroundColor: theme.colors.outline },
                    ]}
                  />
                  <View style={styles.summaryCol}>
                    <Text variant="labelSmall" style={styles.summaryLabel}>
                      SGST
                    </Text>
                    <Text variant="titleSmall" style={styles.summaryValue}>
                      ₹{totals.sgst.toFixed(2)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.vDivider,
                      { backgroundColor: theme.colors.outline },
                    ]}
                  />
                  <View style={styles.summaryCol}>
                    <Text variant="labelSmall" style={styles.summaryLabel}>
                      Total GST
                    </Text>
                    <Text
                      variant="titleSmall"
                      style={[
                        styles.summaryValue,
                        { color: theme.colors.primary },
                      ]}
                    >
                      ₹{totals.totalGst.toFixed(2)}
                    </Text>
                  </View>
                </View>
              </Card.Content>
            </Card>
          </View>

          <FlatList
            data={gstData}
            keyExtractor={(item, idx) =>
              `${
                item._id || item.billNumber || item.invoiceNumber || 'row'
              }-${idx}`
            }
            renderItem={renderItem}
            contentContainerStyle={styles.list}
            onEndReached={handleEndReached}
            onEndReachedThreshold={0.5}
            ListFooterComponent={
              loadingMore ? (
                <ActivityIndicator style={{ marginVertical: 12 }} />
              ) : null
            }
            initialNumToRender={15}
            maxToRenderPerBatch={15}
            windowSize={7}
            removeClippedSubviews={true}
          />
        </>
      )}

      <DateTimePickerModal
        isVisible={!!pickerMode}
        mode="date"
        maximumDate={new Date()}
        onConfirm={pickedDate => {
          const safeDate =
            pickedDate instanceof Date ? pickedDate : new Date(pickedDate);
          const mode = pickerMode;
          setPickerMode(null);
          if (mode === 'start') {
            setStartDate(safeDate);
            if (endDate) fetchByDates(safeDate, endDate, endpoint);
          } else if (mode === 'end') {
            setEndDate(safeDate);
            if (startDate) fetchByDates(startDate, safeDate, endpoint);
          }
        }}
        onCancel={() => setPickerMode(null)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { paddingHorizontal: 16, paddingTop: 12, gap: 10 },
  segmented: { marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dateBtn: { flex: 1 },
  iconBtn: { margin: 0 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  muted: { opacity: 0.6 },
  mt8: { marginTop: 8 },
  list: { padding: 16, gap: 10 },
  card: { borderRadius: 10 },
  cardContent: { paddingVertical: 10 },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: { fontWeight: '600' },
  taxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  taxCol: { flex: 1, alignItems: 'center', gap: 2 },
  taxValue: { fontWeight: '500' },
  summaryWrap: { paddingHorizontal: 16, paddingTop: 12 },
  summaryCard: { borderRadius: 12 },
  summaryContent: { gap: 10 },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    opacity: 0.6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  summaryValue: { fontWeight: '700' },
  summaryRow: { flexDirection: 'row', alignItems: 'center' },
  summaryCol: { flex: 1, alignItems: 'center', gap: 2 },
  hr: { height: 1, opacity: 0.2 },
  vDivider: { width: 1, height: 36, opacity: 0.2 },
  submitButtonLabel: { fontWeight: '600' },
});

export default GstReport;
