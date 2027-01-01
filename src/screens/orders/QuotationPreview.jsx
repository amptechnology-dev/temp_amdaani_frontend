import {proformaInvoiceParams, proformaStatus} from '../../utils/proforma';
import React, { useState, useEffect, useMemo } from 'react';
import { Alert, View, StyleSheet, ScrollView, Platform } from 'react-native';
import { ActivityIndicator, Button, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import Share from 'react-native-share';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import RNPrint from 'react-native-print';
import Navbar from '../../components/Navbar';
import api from '../../utils/api';
import {
  fetchQuotationDocument,
  quotationHtml,
  quoteStatus,
  quotationInvoiceParams,
} from '../../utils/quotation';

export default function QuotationPreview({ route, navigation }) {
  const { id, number, proforma = false } = route.params;
  const title = proforma ? 'Proforma' : 'Quotation';
  const { colors } = useTheme();
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState('a4');
  const [busy, setBusy] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    fetchQuotationDocument(api, id, proforma)
      .then(result => {
        if (!active) return;
        setSize(result.store.settings?.printMode === 'a5' ? 'a5' : 'a4');
        setDoc(result);
      })
      .catch(e => {
        if (active) setError(e.message || 'Unable to load document.');
      });
    return () => {
      active = false;
    };
  }, [id, attempt, proforma]);
  const source = useMemo(
    () => (doc ? { html: quotationHtml(doc.quote, doc.store, size, true) } : null),
    [doc, size],
  );
  async function output(action) {
    if (busy || !doc) return;
    setBusy(action);
    try {
      const { quote, store } = doc;
      const file = await RNHTMLtoPDF.convert({
        html: quotationHtml(quote, store, size),
        fileName:
          title + '_' +
          String(quote.proformaNumber || quote.quotationNumber).replace(/[^a-z0-9_-]/gi, '_') +
          '_' +
          Date.now(),
        width: (210 * 72) / 25.4,
        height: ((size === 'a5' ? 148 : 297) * 72) / 25.4,
        padding: 0,
        base64: false,
      });
      if (!file.filePath) throw Error('Could not generate the PDF.');
      if (action === 'print') await RNPrint.print({ filePath: file.filePath });
      else {
        const business =
          Platform.OS === 'android' &&
          (await Share.isPackageInstalled('com.whatsapp.w4b')).isInstalled;
        await Share.shareSingle({
          url: 'file://' + file.filePath,
          type: 'application/pdf',
          social: business ? Share.Social.WHATSAPPBUSINESS : Share.Social.WHATSAPP,
        });
      }
    } catch (e) {
      if (!/cancel/i.test(e.message || ''))
        Alert.alert(title + ' PDF', e.message || 'Please try again.');
    } finally {
      setBusy('');
    }
  }
  return (
    <SafeAreaView style={[styles.flex, { backgroundColor: colors.background }]}>
      <Navbar
        title={title + ' #' + number}
        rightComponent={
          <View style={styles.switch}>
            {['a4', 'a5'].map(mode => (
              <Button
                key={mode}
                compact
                disabled={!!busy}
                mode={size === mode ? 'contained' : 'text'}
                onPress={() => setSize(mode)}
              >
                {mode.toUpperCase()}
              </Button>
            ))}
          </View>
        }
      />
      {error ? (
        <View style={styles.center}>
          <Text>{error}</Text>
          <Button onPress={() => setAttempt(v => v + 1)}>Retry</Button>
        </View>
      ) : !doc ? (
        <ActivityIndicator style={styles.flex} />
      ) : (
        <>
          <View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.toolbar}
            >
              <Button
                compact
                disabled={!!busy}
                loading={busy === 'share'}
                mode="outlined"
                textColor="#12985B"
                icon="whatsapp"
                onPress={() => output('share')}
              >
                WhatsApp
              </Button>
              <Button
                compact
                disabled={!!busy}
                loading={busy === 'print'}
                mode="outlined"
                icon="printer"
                onPress={() => output('print')}
              >
                Print
              </Button>
              {(proforma ? proformaStatus(doc.quote) === 'open' : quoteStatus(doc.quote) === 'approved') && (
                <Button
                  compact
                  mode="contained"
                  icon="file-document-plus-outline"
                  onPress={() => {
                    try {
                      navigation.push('NewSale', proforma ? proformaInvoiceParams(doc.quote) : quotationInvoiceParams(doc.quote));
                    } catch (e) {
                      Alert.alert('Cannot open invoice', e.message);
                    }
                  }}
                >
                  Create Invoice
                </Button>
              )}
            </ScrollView>
          </View>
          <View style={styles.paper}>
            <WebView
              key={size}
              source={source}
              startInLoadingState
              renderLoading={() => (
                <ActivityIndicator
                  style={StyleSheet.absoluteFill}
                  accessibilityLabel="Loading document"
                />
              )}
              originWhitelist={['*']}
              javaScriptEnabled={false}
              allowFileAccess={false}
              onShouldStartLoadWithRequest={req =>
                req.url === 'about:blank' || req.url.startsWith('data:text/html')
              }
              scalesPageToFit
              setBuiltInZoomControls
              setDisplayZoomControls={false}
              style={styles.flex}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  switch: { flexDirection: 'row' },
  toolbar: { padding: 10, gap: 8 },
  paper: { flex: 1, padding: 8, backgroundColor: '#E9EFF6' },
});
