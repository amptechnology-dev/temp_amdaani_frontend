import { TourTarget } from '../../components/TourTarget';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Button, Surface, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import RNPrint from 'react-native-print';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import Share from 'react-native-share';
import Navbar from '../../components/Navbar';
import GraphLoader from '../../components/GraphLoader';
import { useAuth } from '../../context/AuthContext';
import api from '../../utils/api';
import { generateDeliveryDocument } from '../../utils/deliveryDocument';
import { fitInvoicePreview } from '../../utils/fitInvoicePreview';
import { invoicePreviewZoomScript } from '../../utils/invoicePreviewZoom';

export default function DeliveryDocument({ route, navigation }) {
  const theme = useTheme();
  const { authState } = useAuth();
  const { challan, loadingSheetId } = route.params;
  const [document, setDocument] = useState(challan || null);
  const [store, setStore] = useState(authState?.user?.store || {});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [openingChallan, setOpeningChallan] = useState(false);
  const challanRequest = useRef(false);
  const [width, setWidth] = useState(0);
  const web = useRef(null);
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    Promise.all([api.get('/store'), loadingSheetId ? api.get(`/order/loading-sheet/${loadingSheetId}`) : Promise.resolve({ success: true, data: challan })])
      .then(([business, result]) => {
        if (!active) return;
        if (!business?.success || !result?.success || !result.data) throw new Error(result?.message || business?.message || 'Unable to load document.');
        setStore(business.data); setDocument(result.data);
      }).catch(e => { if (active) setError(e.response?.data?.message || e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [challan, loadingSheetId, retry]);
  const html = useMemo(() => document ? generateDeliveryDocument({ document, store, loadingSheet: !!loadingSheetId }) : '', [document, store, loadingSheetId]);
  const source = useMemo(() => ({ html: fitInvoicePreview(html, width) }), [html, width]);
  const linkedChallans = loadingSheetId ? (document?.orders || []).filter((order, index, orders) => {
    const id = order.challan?._id || order.challan;
    return id && orders.findIndex(entry => (entry.challan?._id || entry.challan) === id) === index;
  }) : [];
  const viewChallan = async order => {
    if (challanRequest.current) return;
    challanRequest.current = true;
    setOpeningChallan(true); setError('');
    try {
      const invoiceId = order.invoice?._id || order.invoice;
      const challanId = order.challan?._id || order.challan;
      if (!invoiceId) throw new Error('This loading sheet has no linked invoice for the challan.');
      const response = await api.get(`/challan/invoice/${invoiceId}`);
      const linked = response?.success && response.data?.challans?.find(entry => entry._id === challanId);
      if (!linked) throw new Error(response?.success ? 'The linked challan could not be found.' : response?.message || 'Unable to load challan.');
      navigation.push('DeliveryDocument', { challan: linked });
    } catch (e) { setError(e.response?.data?.message || e.message); }
    finally { challanRequest.current = false; setOpeningChallan(false); }
  };
  const exportDocument = async share => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const pdf = await RNHTMLtoPDF.convert({ html, fileName: `${loadingSheetId ? 'LoadingSheet' : 'Challan'}_${Date.now()}`, width: 595.28, height: 841.89, padding: 0 });
      if (!pdf.filePath) throw new Error('Unable to create PDF.');
      if (share) await Share.open({ url: `file://${pdf.filePath}`, type: 'application/pdf', failOnCancel: false });
      else await RNPrint.print({ filePath: pdf.filePath });
    } catch (e) { setError(e.message || 'Unable to export document.'); }
    finally { setBusy(false); }
  };
  return <SafeAreaView style={[styles.screen, { backgroundColor: theme.colors.background }]}>
    <Navbar onBackPress={() => navigation.reset({
      index: 0,
      routes: [{ name: 'MainTabs', params: { screen: 'Invoice', params: { purchase: false } } }],
    })} title={loadingSheetId ? `Loading Sheet ${document?.sheetNumber || ''}` : `Challan ${document?.challanNumber || ''}`} />
    {!!error && <View style={styles.error}><Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text><Button onPress={() => setRetry(value => value + 1)}>Retry</Button></View>}
    {loading ? <GraphLoader /> : !error && <TourTarget hint="Review the delivery document before giving it to the driver." style={styles.screen} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && <WebView
        ref={web}
        source={source}
        originWhitelist={['*']}
        injectedJavaScript={invoicePreviewZoomScript}
        onLoadEnd={() => web.current?.injectJavaScript(`${invoicePreviewZoomScript}\nwindow.invoicePreviewLayout && window.invoicePreviewLayout(); true;`)}
        javaScriptEnabled
        scrollEnabled
        nestedScrollEnabled
        directionalLockEnabled={false}
        scalesPageToFit={false}
        androidLayerType="software"
        setBuiltInZoomControls={false}
        setDisplayZoomControls={false}
        onError={() => setError('Unable to display document. Please retry.')}
      />}
    </TourTarget>}
    <Surface elevation={8} style={[styles.footer, { backgroundColor: theme.colors.surface }]}>
      <TourTarget hint="Share a PDF copy through another app."><Button mode="outlined" icon="share-variant" disabled={loading || busy || !!error} onPress={() => exportDocument(true)}>Share PDF</Button></TourTarget>
      <TourTarget hint="Open printing options or save a PDF copy."><Button mode="contained" icon="printer" loading={busy} disabled={loading || busy || !!error} onPress={() => exportDocument(false)}>Print / Save PDF</Button></TourTarget>
      {!loadingSheetId && !!document?.loadingSheet && <Button mode="outlined" icon="truck-outline" onPress={() => navigation.push('DeliveryDocument', { loadingSheetId: document.loadingSheet?._id || document.loadingSheet })}>View Loading Sheet</Button>}
      {!loading && linkedChallans.map(order => <Button
        key={order.challan?._id || order.challan}
        mode="outlined"
        icon="file-document-outline"
        loading={openingChallan}
        disabled={busy || openingChallan}
        onPress={() => viewChallan(order)}
      >{linkedChallans.length === 1 ? 'View Challan' : `View Challan #${order.challanNumber || order.challan?._id || order.challan}`}</Button>)}
    </Surface>
  </SafeAreaView>;
}
const styles = StyleSheet.create({ screen: { flex: 1 }, row: { flexDirection: 'row' }, error: { padding: 16 }, footer: { padding: 12, gap: 10, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' } });
