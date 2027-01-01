import {invoiceEditBlock} from '../utils/invoiceEditGuard';
import { deliveryAddressOf } from '../utils/customerDelivery';
import { useInvoiceDocument } from '../hooks/useInvoiceDocument';
import { TourTarget } from '../components/TourTarget';
import InvoiceActionsMenu from '../components/InvoiceActionsMenu';
import GraphLoader from '../components/GraphLoader';
import React, {
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react';
import {
  View,
  StyleSheet,
  Platform,
  Linking,
} from 'react-native';
import {
  Button,
  Menu,
  IconButton,
  Surface,
  Text,
  useTheme,
} from 'react-native-paper';
import { WebView } from 'react-native-webview';
import {
  useNavigation,
  useRoute,
  useFocusEffect,
} from '@react-navigation/native';
import { printInvoicePaper } from '../utils/printInvoicePaper';
import RNHTMLtoPDF from 'react-native-html-to-pdf';
import Share from 'react-native-share';
import { generateInvoiceHTML } from '../utils/invoiceTemplate';
import {
  invoicePreviewZoomScript,
  zoomInvoicePreview,
} from '../utils/invoicePreviewZoom';
import { fitInvoicePreview } from '../utils/fitInvoicePreview';
import { generateThermalInvoiceHTML } from '../utils/generateThermalInvoiceHTML';
import { generateA5InvoiceHTML } from '../utils/generateA5InvoiceHTML';
import { Printer } from '../native/Printer';
import { printThermalInvoice } from '../utils/printThermal';
import { printThermalKOT } from '../utils/Printthermalkot';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Navbar from '../components/Navbar';
import { SafeAreaView } from 'react-native-safe-area-context';
import api from '../utils/api';
import { useAuth, permissions } from '../context/AuthContext';
import Toast from 'react-native-toast-message';
import Sound from 'react-native-sound';
import CustomAlert from '../components/CustomAlert';

// ── A5 PDF dimensions (landscape) ──
const A5_PDF_WIDTH = (210 * 72) / 25.4;
const A5_PDF_HEIGHT = (148 * 72) / 25.4;

function PrintSavedSale({onPrint, navigation, finish, started}) {
  useEffect(() => {
    if (started.current || !navigation.isFocused()) return;
    started.current = true;
    navigation.setParams({autoPrintMode: undefined});
    onPrint().then(success => {
      if (success && navigation.isFocused() && navigation.canGoBack()) navigation.goBack();
      else finish(false);
    });
  }, [navigation, onPrint, finish, started]);
  return <View style={{flex:1,justifyContent:'center',alignItems:'center'}}>
    <Text>Invoice saved. Preparing print…</Text>
  </View>;
}

export default function InvoiceDetail() {
  const navigation = useNavigation();
  const route = useRoute();
  const theme = useTheme();
  const {
    authState,
    subscription,
    hasPermission,
    isMrpEnabled,
    isNetRateEnabled,
  } = useAuth();
  const prvstoredata = authState?.user?.store;

  const { invoice, setInvoice, loading, verifying, fetchInvoice, targetInvoiceId } =
    useInvoiceDocument(route.params || {});
  const [reloadKey, setReloadKey] = useState(0);
  const printStarted = useRef(false);
  const [autoPrinting, setAutoPrinting] = useState(Boolean(route.params?.autoPrintMode));
  const [printing, setPrinting] = useState(false);
  const [printingKOT, setPrintingKOT] = useState(false);
  // ✅ FIX: default to 'a4' instead of null. If printMode stays null (e.g.
  // AsyncStorage resolves late or a focus-effect cleanup races it), the HTML
  // generation effect used to bail out forever, leaving an infinite spinner.
  const [printMode, setPrintMode] = useState(
    route.params?.autoPrintMode || prvstoredata?.settings?.printMode || 'a4',
  );
  const [cancelAlertVisible, setCancelAlertVisible] = useState(false);
  const [actionsMenuVisible, setActionsMenuVisible] = useState(false);
  const [menuTop, setMenuTop] = useState(0);
  const dismissActions = useCallback(() => setActionsMenuVisible(false), []);

  // ── HTML generation state — explicit instead of a silent useMemo ─────────
  const [html, setHtml] = useState('');
  const [previewWidth, setPreviewWidth] = useState(0);
  const previewHtml = useMemo(
    () => fitInvoicePreview(html, previewWidth),
    [html, previewWidth],
  );
  const webViewSource = useMemo(() => ({ html: previewHtml }), [previewHtml]);
  const [htmlGenError, setHtmlGenError] = useState(null);

  const [checkingEdit, setCheckingEdit] = useState(false);
  const [editAlert, setEditAlert] = useState(null);
  const openEditor = async () => {
    if (checkingEdit) return;
    setCheckingEdit(true);
    try {
      const message = await invoiceEditBlock(api, invoice);
      if (!navigation.isFocused()) return;
      if (message) {
        setEditAlert({title: 'Edit not allowed', message});
        return;
      }
      navigation.replace('NewSale', {
        mode: 'edit', invoiceIsComplete: true, invoiceData: invoice,
      });
    } catch {
      setEditAlert({title: 'Could not verify due payments', message: 'Please try again.'});
    } finally {
      setCheckingEdit(false);
    }
  };
  const showEditButton =
    invoice?.status === 'active' &&
    hasPermission(permissions.CAN_EDIT_INVOICES);
  const showKOTButton = printMode === 'thermal';

  // Order is: Print Preference, Edit?, Print, Print Order Copy(KOT)?
  // Whichever button is rendered LAST ends up alone on the final row
  // whenever the total count is odd — center that one.
  const totalActionButtons =
    2 + (showEditButton ? 1 : 0) + (showKOTButton ? 1 : 0);
  const lastButtonIsAlone = totalActionButtons % 2 === 1;

  const printCentered = !showKOTButton && lastButtonIsAlone; // Print is last when no KOT
  const kotCentered = showKOTButton && lastButtonIsAlone;

  const webViewRef = useRef(null);

  const planName = subscription?.planName || subscription?.plan?.name || '';
  const isFreePlan =
    planName?.toLowerCase() === 'free' && subscription?.status === 'active';

  // ✅ FIX (Rules of Hooks): this hook was previously declared further down,
  // AFTER several conditional `if (...) return` statements (loading /
  // !invoice / !invoiceComputed / !html). Hooks must run in identical order
  // on every render — on any render that hit one of those early returns,
  // this hook was skipped entirely, changing the hook count between
  // renders. That inconsistency is what caused the WebView to intermittently
  // fail to recover / render unpredictably. It must live above all early
  // returns, alongside the other top-level state/refs.
  const forceWebViewReload = useCallback(() => {
    // Bumping this forces a full remount via the key prop below — more
    // reliable than webViewRef.current.reload() alone when the underlying
    // native render process has actually died (Android kills it under
    // memory pressure — e.g. after backgrounding or heavy navigation).
    setReloadKey(k => k + 1);
  }, []);

  // ── Re-sync print mode every time this screen regains focus ─────────────
  // (e.g. returning from PrintPreference after switching A4 → A5 → Thermal)
  useFocusEffect(
    useCallback(() => {
      if (autoPrinting) return;
      let isActive = true;
      (async () => {
        try {
          const savedMode = await AsyncStorage.getItem('printMode');
          if (isActive)
            setPrintMode(
              savedMode || prvstoredata?.settings?.printMode || 'a4',
            );
        } catch (e) {
          console.error('Load print mode error:', e);
        }
      })();
      return () => {
        isActive = false;
      };
    }, [prvstoredata?.settings?.printMode, autoPrinting]),
  );

  // ── Permission check ────────────────────────────────────────────────────────
  useEffect(() => {
    if (!hasPermission(permissions.CAN_VIEW_INVOICES)) {
      Toast.show({
        type: 'error',
        text1: 'Permission Denied',
        text2: 'You do not have permission to view invoices.',
      });
      navigation.goBack();
    }
  }, [hasPermission, navigation]);

  // ── Effective store data ────────────────────────────────────────────────────
  const effectiveStoredata = useMemo(() => {
    if (!invoice) return prvstoredata || {};
    const hasEmbeddedStoreData = !!invoice?.name;
    if (hasEmbeddedStoreData) {
      return {
        ...prvstoredata,
        name: invoice.name,
        tagline: invoice.tagline ?? prvstoredata?.tagline,
        ownershipType: invoice.ownershipType ?? prvstoredata?.ownershipType,
        gstNumber: invoice.gstNumber ?? prvstoredata?.gstNumber,
        panNumber: invoice.panNumber ?? prvstoredata?.panNumber,
        registrationNo: invoice.registrationNo ?? prvstoredata?.registrationNo,
        contactNo: invoice.contactNo ?? prvstoredata?.contactNo,
        email: invoice.email ?? prvstoredata?.email,
        address: invoice.address ?? prvstoredata?.address,
        bankDetails: invoice.bankDetails ?? prvstoredata?.bankDetails,
        settings: { ...prvstoredata?.settings, ...invoice.settings },
        logoUrl: invoice.logoUrl ?? prvstoredata?.logoUrl,
        signatureUrl: invoice.signatureUrl ?? prvstoredata?.signatureUrl,
        isActive: invoice.isActive ?? prvstoredata?.isActive,
      };
    }
    return prvstoredata || {};
  }, [invoice, prvstoredata]);

  // ── All computed invoice values in one memo ─────────────────────────────────
  const invoiceComputed = useMemo(() => {
    if (!invoice || !Array.isArray(invoice.items)) {
      return null;
    }

    const isGstInvoice = (invoice?.type || 'gst') !== 'non-gst';
    let subtotal = 0;
    let totalTax = 0;

    const enrichedItems = invoice.items.map(item => {
      const gstRate = Number(item.gstRate || 0);
      const qty = Number(item.quantity || 0);
      const sellingPriceRaw = Number(item.sellingPrice || 0);
      const discount = Number(item.discountPrice ?? item.discount ?? 0);
      const sellingPrice = Math.max(0, sellingPriceRaw - discount);

      let baseRate = 0;
      let taxableValue = 0;
      let gstAmount = 0;
      let totalAmount = 0;

      if (isGstInvoice) {
        if (item.isTaxInclusive) {
          baseRate = sellingPriceRaw / (1 + gstRate / 100);
          taxableValue = (sellingPrice / (1 + gstRate / 100)) * qty;
          gstAmount = taxableValue * (gstRate / 100);
          totalAmount = sellingPrice * qty;
        } else {
          baseRate = sellingPriceRaw;
          taxableValue = sellingPrice * qty;
          gstAmount = taxableValue * (gstRate / 100);
          totalAmount = taxableValue + gstAmount;
        }
      } else {
        baseRate = sellingPriceRaw;
        taxableValue = sellingPrice * qty;
        gstAmount = 0;
        totalAmount = taxableValue;
      }

      subtotal += totalAmount;
      totalTax += gstAmount;

      return {
        ...item,
        baseRate,
        taxableValue,
        gstAmount,
        total: totalAmount,
        discountApplied: discount,
      };
    });

    const grandTotalRaw = enrichedItems.reduce((sum, i) => sum + i.total, 0);
    const discountTotal = invoice?.discountTotal || 0;
    const netTotal = Math.round(grandTotalRaw - discountTotal);

    const gstBreakdown = {};
    if (isGstInvoice) {
      enrichedItems.forEach(item => {
        const gstRate = Number(item.gstRate || 0);
        const gstAmount = item.gstAmount;
        const cgstAmount =
          invoice.isIgst || invoice.isCgst === false ? 0 : gstAmount / 2;
        const sgstAmount =
          invoice.isIgst || invoice.isSgst === false ? 0 : gstAmount / 2;

        if (!gstBreakdown[gstRate]) {
          gstBreakdown[gstRate] = {
            taxableAmount: 0,
            cgstAmount: 0,
            sgstAmount: 0,
            igstAmount: 0,
            totalGst: 0,
          };
        }

        gstBreakdown[gstRate].taxableAmount += item.taxableValue;
        gstBreakdown[gstRate].cgstAmount += cgstAmount;
        gstBreakdown[gstRate].sgstAmount += sgstAmount;
        gstBreakdown[gstRate].igstAmount += invoice.isIgst ? gstAmount : 0;
        gstBreakdown[gstRate].totalGst += gstAmount;
      });
    }

    const paidAmount = Number(invoice.amountPaid || 0);
    const grandTotal = Number(Math.round(invoice.grandTotal || 0));
    const dueAmount = Number(invoice.amountDue || 0);
    const paymentStatus = invoice?.paymentStatus || 0;

    return {
      isGstInvoice,
      enrichedItems,
      subtotal,
      totalTax,
      grandTotalRaw,
      discountTotal,
      netTotal,
      gstBreakdown,
      paidAmount,
      grandTotal,
      dueAmount,
      paymentStatus,
    };
  }, [invoice]);

  // ── Generate HTML — explicit effect + visible error state ───────────────────
  // (Was a useMemo with a silent try/catch that returned '' forever on failure.
  //  Now any render error shows up ON SCREEN instead of an infinite spinner.)
  // ✅ FIX: no longer gated on `!printMode` — printMode now always has a
  // real value ('a4' default or the loaded saved value), so this effect
  // can never get permanently stuck waiting on it.
  useLayoutEffect(() => {
    if (!invoice || !invoiceComputed) {
      setHtml('');
      return;
    }

    const {
      isGstInvoice,
      enrichedItems,
      subtotal,
      grandTotalRaw,
      discountTotal,
      netTotal,
      gstBreakdown,
      paidAmount,
      dueAmount,
    } = invoiceComputed;

    const baseArgs = {
      preview: false,
      createdInvoice: true,
      invoiceData: invoice,
      appBrand: { name: 'AMDAANI', logoUrl: '' },
      formValues: {
        customerName: invoice.customerName,
        contactNumber: invoice.customerMobile,
        customerAddress: invoice.customerAddress || '',
        deliveryAddress: deliveryAddressOf(invoice),
        customerGstNumber: invoice.customerGstNumber || '',
      },
      cartItems: enrichedItems,
      invoiceCalculations: {
        subtotal,
        totalTax: invoice.gstTotal,
        discountTotal,
        grandTotal: grandTotalRaw,
        netTotal,
        grandTotalRaw,
        gstBreakdown: isGstInvoice ? gstBreakdown : {},
      },
      invoiceNumber: invoice.invoiceNumber,
      currentDate: new Date(invoice.invoiceDate).toLocaleDateString('en-IN'),
      currentTime: new Date(invoice.invoiceDate).toLocaleTimeString('en-IN', {
        hour12: false,
      }),
      invoiceDate: invoice.invoiceDate,
      storedata: effectiveStoredata,
      isGstInvoice,
      isMrpEnabled,
      isNetRateEnabled,
      isFreePlan,
      payment: {
        paid: paidAmount,
        due: dueAmount,
        status: invoice.paymentStatus || 'unpaid',
      },
    };

    const buildA4 = () =>
      generateInvoiceHTML({
        ...baseArgs,
        pageFormat: 'a4',
        invoiceCalculations: {
          ...baseArgs.invoiceCalculations,
          totalQuantity: (invoice.items ?? []).reduce(
            (sum, i) => sum + (i.quantity || 0),
            0,
          ),
          itemCount: (invoice.items ?? []).length,
        },
      });

    setHtmlGenError(null);

    try {
      if (printMode === 'thermal') {
        setHtml(generateThermalInvoiceHTML(baseArgs));
      } else if (printMode === 'a5') {
        setHtml(generateA5InvoiceHTML(baseArgs)); // ← A5 entry point
      } else {
        setHtml(buildA4());
      }
    } catch (err) {
      console.error('HTML generation error:', err);
      Toast.show({
        type: 'error',
        text1: 'Could not render this print format',
        text2: err.message || 'Please retry this print format.',
      });
      setHtmlGenError(
        `${printMode.toUpperCase()} render failed: ${err.message}`,
      );
      setHtml('');
    }
  }, [
    invoice,
    invoiceComputed,
    printMode,
    effectiveStoredata,
    isFreePlan,
    isMrpEnabled,
    isNetRateEnabled,
  ]);

  // ── Helper: PDF convert options ─────────────────────────────────────────────
  const getPdfOptions = fileName => ({
    html,
    fileName: fileName.replace(/[^a-zA-Z0-9_.-]/g, '_'),
    base64: false,
    width: Math.round((210 * 72) / 25.4),
    height: Math.round((297 * 72) / 25.4),
    padding: 0,
    ...(printMode === 'a5' && {
      width: Math.round(A5_PDF_WIDTH),
      height: Math.round(A5_PDF_HEIGHT),
      padding: 0,
    }),
  });

  // ── Loading state ───────────────────────────────────────────────────────────
  if (loading || (invoiceComputed && !html && !htmlGenError)) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <Navbar title="Invoice Detail" />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <GraphLoader label="Loading invoice…" />
        </View>
      </SafeAreaView>
    );
  }

  // ── No invoice found ────────────────────────────────────────────────────────
  if (!invoice) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <Navbar title="Invoice Detail" />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <Button onPress={() => fetchInvoice()}>
            Invoice not found. Tap to retry.
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  // ── Invoice data not yet computed (items missing) ───────────────────────────
  if (!invoiceComputed) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <Navbar title="Invoice Detail" />
        <View
          style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
        >
          <Button onPress={() => fetchInvoice()}>
            Invalid invoice data. Tap to reload.
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  // ── HTML not yet generated, OR render failed ─────────────────────────────────
  if (!html) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <Navbar title="Invoice Detail" />
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 24,
          }}
        >
          {htmlGenError ? (
            <>
              <Text
                style={{
                  color: 'red',
                  textAlign: 'center',
                  marginBottom: 12,
                }}
              >
                {htmlGenError}
              </Text>
              <Button mode="contained" onPress={() => fetchInvoice()}>
                Retry
              </Button>
            </>
          ) : (
            <GraphLoader label="Preparing invoice…" />
          )}
        </View>
      </SafeAreaView>
    );
  }

  const {
    enrichedItems,
    gstBreakdown,
    isGstInvoice,
    paidAmount,
    dueAmount,
    paymentStatus,
  } = invoiceComputed;

  // ── Actions ─────────────────────────────────────────────────────────────────
  const cancelInvoice = async () => {
    try {
      const res = await api.put(`/invoice/status/${invoice._id}`, {
        status: 'cancelled',
      });
      if (res.success) {
        setInvoice(res.data);
        Toast.show({ type: 'success', text1: res.message });
      } else {
        Toast.show({ type: 'error', text1: 'Failed to discard invoice' });
      }
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Error canceling invoice',
        text2: error.message,
      });
    }
  };

  const handlePrint = async () => {
    if (printMode === 'thermal') {
      try {
        setPrinting(true);
        const connected = await Printer.ensureConnected();
        if (!connected) {
          Toast.show({
            type: 'error',
            text1: 'Printer not connected',
            text2:
              'Trying to reconnect failed — please select your printer again',
          });
          navigation.navigate('PrintPreference', {
            invoice,
            store: effectiveStoredata,
          });
          return;
        }
        await printThermalInvoice(
          invoice,
          paidAmount,
          dueAmount,
          paymentStatus,
          gstBreakdown,
          enrichedItems,
          isFreePlan,
          effectiveStoredata,
        );
        Toast.show({ type: 'success', text1: 'Print successful' });
        return true;
      } catch (err) {
        console.error('Thermal print error:', err);
        Toast.show({
          type: 'error',
          text1: 'Print failed',
          text2: err.message || 'Unknown error',
        });
        navigation.navigate('PrintPreference', {
          invoice,
          store: effectiveStoredata,
        });
      } finally {
        setPrinting(false);
      }
    } else {
      try {
        setPrinting(true);
        await printInvoicePaper(getPdfOptions('invoice-' + invoice.invoiceNumber), printMode);
        return true;
      } catch (err) {
        Toast.show({
          type: 'error',
          text1: `${printMode.toUpperCase()} Print error`,
          text2: err.message,
        });
      } finally {
        setPrinting(false);
      }
    }
  };

  const handlePrintKOT = async () => {
    try {
      setPrintingKOT(true);
      const connected = await Printer.ensureConnected();
      if (!connected) {
        Toast.show({
          type: 'error',
          text1: 'Printer not connected',
          text2:
            'Trying to reconnect failed — please select your printer again',
        });
        navigation.navigate('PrintPreference', {
          invoice,
          store: effectiveStoredata,
        });
        return;
      }
      await printThermalKOT(invoice, invoice.items, effectiveStoredata);
      Toast.show({ type: 'success', text1: 'KOT printed' });
    } catch (err) {
      console.error('KOT print error:', err);
      Toast.show({
        type: 'error',
        text1: 'KOT print failed',
        text2: err.message || 'Unknown error',
      });
    } finally {
      setPrintingKOT(false);
    }
  };

  const handleShare = async () => {
    try {
      const file = await RNHTMLtoPDF.convert(
        getPdfOptions(`invoice-${invoice.invoiceNumber}`),
      );
      await Share.open({
        url: `file://${file.filePath}`,
        type: 'application/pdf',
        failOnCancel: false,
      });
    } catch (err) {
      console.error('Share error:', err);
    }
  };

  const handleDownload = async () => {
    try {
      const file = await RNHTMLtoPDF.convert(
        getPdfOptions(`invoice-${invoice.invoiceNumber}`),
      );
      Toast.show({
        type: 'success',
        text1: 'Invoice downloaded',
        text2: file.filePath,
      });
    } catch (err) {
      console.error('Download error:', err);
      Toast.show({
        type: 'error',
        text1: 'Download failed',
        text2: err.message || 'Unable to save invoice.',
      });
    }
  };

  const handleWhatsAppShare = async () => {
    try {
      const file = await RNHTMLtoPDF.convert(
        getPdfOptions(`invoice-${invoice.invoiceNumber}`),
      );
      const pdfPath = file.filePath;

      let isInstalled = false;
      let wpBusiness = false;

      if (Platform.OS === 'android') {
        const wp = await Share.isPackageInstalled('com.whatsapp');
        const wpB = await Share.isPackageInstalled('com.whatsapp.w4b');
        isInstalled = wp.isInstalled || wpB.isInstalled;
        wpBusiness = wpB.isInstalled;
      } else if (Platform.OS === 'ios') {
        const wpIOS = await Share.isPackageInstalled('whatsapp');
        isInstalled = wpIOS.isInstalled;
      }

      if (!isInstalled) {
        Toast.show({
          type: 'error',
          text1: 'WhatsApp not installed',
          text2: 'Please install WhatsApp to share the invoice.',
        });
        return;
      }

      const phoneNumber = invoice?.customerMobile?.trim() || '';
      const message = `Hello ${
        invoice.customerName || 'Customer'
      }, \nHere is your invoice #${
        invoice.invoiceNumber
      }.\nThank you for your business!\nTotal Amount: ₹${
        invoice?.grandTotal || '0'
      }`;

      await Share.shareSingle({
        url: `file://${pdfPath}`,
        type: 'application/pdf',
        social: wpBusiness
          ? Share.Social.WHATSAPPBUSINESS
          : Share.Social.WHATSAPP,
        whatsAppNumber: `91${phoneNumber}`,
        message,
      });

      Toast.show({
        type: 'success',
        text1: 'Sent successfully',
        text2: 'Invoice shared with customer on WhatsApp',
      });
    } catch (err) {
      console.error('WhatsApp share error:', err);
      Toast.show({
        type: 'error',
        text1: 'Failed to send on WhatsApp',
        text2: err.message || 'Something went wrong while sharing.',
      });
    }
  };

  if (autoPrinting) {
    return <PrintSavedSale navigation={navigation} onPrint={handlePrint} finish={setAutoPrinting} started={printStarted} />;
  }

  const handleZoomIn = () => zoomInvoicePreview(webViewRef, 1);
  const handleZoomOut = () => zoomInvoicePreview(webViewRef, -1);
  const runInvoiceAction = action => {
    dismissActions();
    action();
  };

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <Navbar
        title="Invoice Detail"
        rightComponent={verifying ? null : (
          <TourTarget hint="Use the invoice actions to access available payment and document tools." style={styles.headerActions}>

            <IconButton
              icon="download"
              accessibilityLabel="Download invoice"
              size={22}
              style={styles.headerIcon}
              onPress={handleDownload}
            />
            {invoice?.status === 'active' &&
              hasPermission(permissions.CAN_CANCEL_INVOICES) && (
                <IconButton
                  icon="cancel"
                  accessibilityLabel="Discard invoice"
                  size={22}
                  iconColor={theme.colors.error}
                  style={styles.headerIcon}
                  onPress={() => setCancelAlertVisible(true)}
                />
              )}
            {!!invoice?.customerMobile && (
              <IconButton
                icon="whatsapp"
                accessibilityLabel="Share on WhatsApp"
                size={22}
                iconColor="#25D366" // WhatsApp green
                style={styles.headerIcon}
                onPress={handleWhatsAppShare}
              />
            )}
            <IconButton
              icon="dots-vertical"
              accessibilityLabel="Invoice actions"
              accessibilityState={{ expanded: actionsMenuVisible }}
              size={24}
              onPress={() => setActionsMenuVisible(true)}
            />
          </TourTarget>
        )}
      />

      <TourTarget hint="Check the invoice preview before printing or sharing it."
        style={[
          styles.previewContainer,
          { backgroundColor: theme.colors.surface },
        ]}
        onLayout={({ nativeEvent }) => {
          setPreviewWidth(nativeEvent.layout.width);
          setMenuTop(nativeEvent.layout.y);
        }}
      >
        {previewWidth > 0 && <WebView
          // ✅ reloadKey included — this is what actually recovers the view
          // when Android kills the render process (onContentProcessDidTerminate).
          key={`${invoice._id}-${printMode}-${reloadKey}`}
          ref={webViewRef}
          source={webViewSource}
          injectedJavaScript={invoicePreviewZoomScript}
          onLoadEnd={() =>
            webViewRef.current?.injectJavaScript(
              `${invoicePreviewZoomScript}\nwindow.invoicePreviewLayout && window.invoicePreviewLayout(); true;`,
            )
          }
          setBuiltInZoomControls={false}
          setDisplayZoomControls={false}
          style={styles.webview}
          scrollEnabled
          nestedScrollEnabled
          showsVerticalScrollIndicator
          showsHorizontalScrollIndicator
          directionalLockEnabled={false}
          scalesPageToFit={false}
          overScrollMode="never"
          bounces={false}
          setSupportMultipleWindows={false}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          mixedContentMode="compatibility"
          originWhitelist={['*']}
          // A hardware layer can freeze the painted invoice while scrollY moves.
          androidLayerType="software"
          onError={e => {
            console.error('WebView onError:', JSON.stringify(e.nativeEvent));
            forceWebViewReload(); // ✅ actually recover instead of just logging
          }}
          onHttpError={e => {
            console.error(
              'WebView onHttpError:',
              JSON.stringify(e.nativeEvent),
            );
            forceWebViewReload();
          }}
          onContentProcessDidTerminate={() => {
            console.error(
              'WebView content process terminated — forcing reload',
            );
            forceWebViewReload(); // ✅ this was missing entirely before
          }}
        />}
      </TourTarget>

      {verifying ? (
        <Text style={{ textAlign: 'center', padding: 12 }}>Updating invoice…</Text>
      ) : (
        <Surface
          elevation={8}
          style={[styles.footer, { backgroundColor: theme.colors.surface }]}
        >
          <Button
            mode="outlined"
            icon={'tune'}
            onPress={() =>
              navigation.push('PrintPreference', {
                invoice,
                onPrinterSelected: async payload => {
                  try {
                    if (payload?.mode === 'a4') {
                      setPrintMode('a4');
                      await AsyncStorage.setItem('printMode', 'a4');
                      await AsyncStorage.removeItem('selectedPrinter');
                    } else if (payload?.mode === 'a5') {
                      setPrintMode('a5');
                      await AsyncStorage.setItem('printMode', 'a5');
                      await AsyncStorage.removeItem('selectedPrinter');
                    } else if (payload?.mode === 'thermal') {
                      setPrintMode('thermal');
                      await AsyncStorage.setItem('printMode', 'thermal');
                      if (payload?.selectedPrinter) {
                        await AsyncStorage.setItem(
                          'selectedPrinter',
                          JSON.stringify(payload.selectedPrinter),
                        );
                      }
                    }
                  } catch (e) {
                    console.error('Save print mode error:', e);
                  }
                },
              })
            }
            style={[styles.actionButton]}
          >
            Print Preference
          </Button>

          {showEditButton && (
            <Button
              mode="outlined"
              icon={'pencil'}
              onPress={openEditor}
              loading={checkingEdit}
              disabled={checkingEdit}
              style={[styles.actionButton]}
            >
              Edit
            </Button>
          )}

          <Button
            elevation={4}
            mode="contained"
            icon={'printer'}
            loading={printing}
            disabled={printing}
            onPress={handlePrint}
            style={[
              styles.actionButton,
              printCentered && styles.centeredActionButton,
            ]}
          >
            {printing ? 'Printing...' : 'Print'}
          </Button>

          {showKOTButton && (
            <Button
              mode="contained"
              icon={'printer'}
              loading={printingKOT}
              disabled={printingKOT}
              onPress={handlePrintKOT}
              style={[
                styles.actionButton,
                kotCentered && styles.centeredActionButton,
              ]}
            >
              {printingKOT ? 'Printing...' : 'Print Order Copy'}
            </Button>
          )}
        </Surface>
      )}

      {actionsMenuVisible && (
        <InvoiceActionsMenu top={menuTop} onDismiss={dismissActions}>
          {invoice?.transactions?.length > 0 && (
            <Menu.Item
              leadingIcon="receipt-text-check-outline"
              title="Payment history"
              onPress={() =>
                runInvoiceAction(() =>
                  navigation.navigate('InvoiceTransactions', {
                    invoice,
                    onInvoiceUpdated: fetchInvoice,
                  }),
                )
              }
            />
          )}
          <Menu.Item
            leadingIcon="share-variant"
            title="Share"
            onPress={() => runInvoiceAction(handleShare)}
          />
          <Menu.Item
            leadingIcon="truck-delivery-outline"
            title="Delivery Challan"
            onPress={() => runInvoiceAction(() => navigation.navigate('InvoiceChallan', { invoiceId: targetInvoiceId }))}
          />

          <Menu.Item
            leadingIcon="magnify-plus-outline"
            title="Zoom in"
            onPress={() => runInvoiceAction(handleZoomIn)}
          />
          <Menu.Item
            leadingIcon="magnify-minus-outline"
            title="Zoom out"
            onPress={() => runInvoiceAction(handleZoomOut)}
          />
        </InvoiceActionsMenu>
      )}

      {editAlert && (
        <CustomAlert visible type="warning" {...editAlert} onDismiss={() => setEditAlert(null)} />
      )}
      <CustomAlert
        visible={cancelAlertVisible}
        onDismiss={() => setCancelAlertVisible(false)}
        title="Discard Invoice?"
        message="Are you sure you want to discard this invoice?"
        type="warning"
        actions={[
          {
            label: 'No',
            mode: 'outlined',
            onPress: () => setCancelAlertVisible(false),
          },
          {
            label: 'Yes',
            mode: 'contained',
            onPress: () => {
              setCancelAlertVisible(false);
              cancelInvoice();
            },
          },
        ]}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  headerIcon: { margin: 0 },
  previewContainer: {
    flex: 1,
    margin: 8,
  },
  webview: { flex: 1, backgroundColor: 'white' },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    padding: 12,
    gap: 8,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
  },
  actionButton: { flexBasis: '47%', marginHorizontal: 0 },
  centeredActionButton: {
    // stays 47% wide but centers itself on its own row via auto margins,
    // regardless of the container's space-between justifyContent
    marginHorizontal: 'auto',
  },
});
