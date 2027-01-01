import {invoiceEditBlock} from '../../utils/invoiceEditGuard';
import { needsPaymentCustomer, paymentCustomerMessage } from '../../utils/salePayment';
import SaleBreakdown from './SaleBreakdown';
import PaymentMenu from './PaymentMenu';
import {checkSaleStock, managesBatches} from '../../utils/batchStockPolicy';
import { DeviceEventEmitter } from 'react-native';
import { DraftCaptureButton } from './DraftCapture';
import { isService } from '../../utils/itemType';
import { InlineItemPicker, sameItem, lineSubtotal } from './InlineItemPicker';
import { calculateSale } from '../../utils/calculateSale';
import BillDraft, { BillDraftEditor, InvoiceParty } from './BillDraft';
import { deliveryAddressOf } from '../../utils/customerDelivery';
import { TourTarget } from '../../components/TourTarget';
import { useScrollChrome, ChromeLayout, ChromeTop, ChromeBody, ChromeBottom, ChromeReviewBar } from '../../hooks/useScrollChrome';

import * as React from 'react';
import { View, StyleSheet, KeyboardAvoidingView, ScrollView, Platform, Dimensions, BackHandler, Vibration, Keyboard, Image, Modal, InteractionManager, TextInput as NativeTextInput } from 'react-native';
import { Text, useTheme, TextInput, Surface, Portal, ActivityIndicator, TouchableRipple, Icon, Button, Divider } from 'react-native-paper';
import { TextSkeleton } from '../../components/Skeletons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { useState, useEffect, useMemo } from 'react';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useAuth, permissions } from '../../context/AuthContext';

import { useRefreshStoreSettings } from '../../hooks/useRefreshStoreSettings';
import { useInvoiceCatalogue } from '../../hooks/useInvoiceCatalogue';
import { WebView } from 'react-native-webview';
import { generateInvoiceHTML } from '../../utils/invoiceTemplate';
import { usePrintMode } from '../../hooks/usePrintMode';
import { Alert } from 'react-native';
import { voiceSummary } from '../../utils/voiceInvoice';
import api from '../../utils/api';
import Toast from 'react-native-toast-message';
import { FlatList, TouchableOpacity, Animated, Pressable } from 'react-native';
import debounce from 'lodash.debounce';
import CustomAlert from '../../components/CustomAlert';
import { stockWarning } from '../../utils/stockWarning';
import Sound from 'react-native-sound';
import DiscountBottomSheet from '../../components/BottomSheet/DiscountBottomSheet';
import AddInvoiceRemarksBottomSheet from '../../components/BottomSheet/AddInvoiceRemarksBottomSheet';
import BillLineSheet from './BillLineSheet';



import {
  batchId,
  salesBatchFields,
  salesProductId,

  withSaleBatchNumbers,
} from '../../utils/salesBatch';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

Sound.setCategory('Ambient', true);
const { height: screenHeight } = Dimensions.get('window');

const validationSchema = Yup.object().shape({
  gstin: Yup.string()
    .nullable()
    .test(
      'valid-gstin',
      'Invalid GSTIN format',
      value =>
        !value ||
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(value),
    )
    .uppercase(),
  partyName: Yup.string()
    .min(2, 'Party name must be at least 2 characters')
    .max(30, 'Party name must be less than 30 characters'),
  contactNumber: Yup.string()
    .transform(value => value === '' ? undefined : value)
    .matches(/^[0-9+\-\s()]+$/, 'Invalid contact number format')
    .min(10, 'Contact number must be at least 10 digits'),
});

// Each open creates a fresh edit session.
const ItemEditSheet = React.forwardRef(function ItemEditSheet(
  { onUpdate, onRemove, gst },
  ref,
) {
  const [session, setSession] = useState(null);
  const close = React.useCallback(() => {
    Keyboard.dismiss();
    setSession(null);
  }, []);
  React.useImperativeHandle(
    ref,
    () => ({
      open: next =>
        setSession({
          original: next,
          item: {
            ...next,
            discountPrice: Number(next.discountPrice ?? next.discount ?? 0),
            discountType: 'amount',
            discountPercent: 0,
          },
        }),
      close,
    }),
    [close],
  );
  if (!session) return null;
  const { item, original } = session;
  return (
    <BillLineSheet
      item={item}
      gst={gst}
      t={word => word}
      onClose={close}
      onSave={updated => {
        close();
        onUpdate(updated, original);
      }}
      onRemove={() => {
        close();
        onRemove(original);
      }}
    />
  );
});

const InvoiceReviewModal = function InvoiceReviewModal({
  onCapture,
  editDraft,
  voiceDraft,
  visible,
  onClose,
  onConfirm,
  saving,
  alert,
  formValues,
  cartItems,
  invoiceCalculations,
  invoiceNumber,
  invoiceDate,
  storedata,
  isGstInvoice,
  isMrpEnabled,
  isNetRateEnabled,
  payment,
}) {
  const theme = useTheme();
  const printMode = usePrintMode(storedata);
  const [previewWidth, setPreviewWidth] = useState(0);

  const source = useMemo(() => {
    if (!visible || !previewWidth) return null;
    return {
      html: generateInvoiceHTML({
        preview: true,
        previewWidth,
        mainDetailsOnly: true,
        pageFormat: printMode,
        formValues,
        cartItems,
        invoiceCalculations,
        invoiceNumber,
        invoiceDate,
        storedata,
        isGstInvoice,
        isMrpEnabled,
        isNetRateEnabled,
        payment,
      }),
    };
  }, [
    visible,
    previewWidth,
    printMode,
    formValues,
    cartItems,
    invoiceCalculations,
    invoiceNumber,
    invoiceDate,
    storedata,
    isGstInvoice,
    isMrpEnabled,
    isNetRateEnabled,
    payment,
  ]);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={{ flex: 1, backgroundColor: theme.colors.background }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 12,
            paddingVertical: 10,
          }}
        >
          <TouchableOpacity
            onPress={onClose}
            disabled={saving}
            hitSlop={8}
            accessibilityLabel="Close review"
            style={{ padding: 6 }}
          >
            <MaterialCommunityIcons
              name="close"
              size={24}
              color={theme.colors.onSurface}
            />
          </TouchableOpacity>
          <View style={{ marginLeft: 8, flex: 1 }}>
            <Text variant="titleMedium">Review Invoice</Text>
            <Text
              variant="labelSmall"
              style={{ color: theme.colors.onSurfaceVariant }}
            >
              Check the details, then confirm
            </Text>
          </View>
        </View>

        {!saving && <DraftCaptureButton editDraft={editDraft} onDraft={onCapture} />}
        {!!voiceDraft?.attachmentUri && <Image source={{uri:voiceDraft.attachmentUri}} resizeMode="contain" style={{height:72,width:'100%'}}/>}
        {!!voiceDraft?.fromImage && !!voiceDraft.extractedText && (
          <Button compact icon="text-box-outline" onPress={() => Alert.alert('Extracted text', voiceDraft.extractedText)}>
            View extracted text
          </Button>
        )}
        <View
          style={{
            flex: 1,
            marginHorizontal: 8,
            borderRadius: 8,
            overflow: 'hidden',
            backgroundColor: 'white',
          }}
          onLayout={e => setPreviewWidth(e.nativeEvent.layout.width)}
        >
          {source ? (
            <WebView
              source={source}
              originWhitelist={['*']}
              javaScriptEnabled
              domStorageEnabled
              scalesPageToFit={false}
              nestedScrollEnabled
              overScrollMode="never"
              bounces={false}
              showsHorizontalScrollIndicator
              showsVerticalScrollIndicator
              style={{ flex: 1, backgroundColor: 'white' }}
              setSupportMultipleWindows={false}
            />
          ) : (
            <ActivityIndicator style={{ marginTop: 32 }} />
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 8, padding: 12 }}>
          <Button mode="outlined" disabled={saving} onPress={onClose} style={{ flex: 1 }}>
            Edit Items
          </Button>
          <Button
            mode="contained"
            icon="check"
            onPress={onConfirm}
            disabled={saving}
            loading={saving}
            style={{ flex: 2 }}
          >
            {voiceDraft ? 'Confirm' : 'Continue to payment'}
          </Button>
        </View>
        {alert}
      </SafeAreaView>
    </Modal>
  );
};

export default function NewSale(props) {
  const params = props.route?.params;
  const { authState } = useAuth();
  const [emptyDraft] = useState(() => ({
    manual: true,
    items: [],
    type: authState?.user?.store?.gstNumber ? 'gst' : 'non-gst',
    paymentStatus: 'paid',
    paymentMethod: 'cash',
  }));

  if (params?.imageDraft || params?.voiceDraft) return <BillDraft {...props} />;

  const needsEditor = params?.mode === 'edit' || params?.reviewedDraft ||
    params?.sourceOrder || params?.sourceQuotation ||
    params?.withChallan || params?.existingCart;
  if (needsEditor) return <InvoiceEditor />;

  return <BillDraft {...props} route={{ ...props.route, params: { voiceDraft: emptyDraft } }} />;
}

function InvoiceEditor() {
  useRefreshStoreSettings();
  const navigation = useNavigation();
  const route = useRoute();
  const formikRef = React.useRef(null);
  const continueAfterSave = React.useRef(false);
  const saleDate = React.useRef(new Date()).current;
  const openChallanAfterSave = React.useRef(false);
  const handleChallanPress = async () => {
    Keyboard.dismiss();
    if (isEditMode && existingInvoice?._id) {
      navigation.navigate('InvoiceChallan', { invoiceId: existingInvoice._id });
      return;
    }
    if (openChallanAfterSave.current || formikRef.current?.isSubmitting) return;
    openChallanAfterSave.current = true;
    try {
      await formikRef.current?.submitForm();
    } finally {
      openChallanAfterSave.current = false;
    }
  };

  // Let the screen transition finish before mounting the heavy parts
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => setReady(true));
    return () => task.cancel();
  }, []);

  const isEditMode = route?.params?.mode === 'edit';
  const existingInvoice = route?.params?.invoiceData || null;
  const sourceOrder = route?.params?.sourceOrder || null;
  const voiceDraft = route.params?.reviewedDraft;
  const sourceQuotation = route.params?.sourceQuotation;
  const sourceDocument = sourceOrder || sourceQuotation;
  const draftCustomer = voiceDraft || sourceDocument;
  const [customersRequested, setCustomersRequested] = useState(false);

  const theme = useTheme();
  const {
    authState,
    updateAuthState,
    canCreateInvoice,
    fetchSubscription,
    hasPermission,
    isMrpEnabled,
    isNetRateEnabled, // FIX: was missing, caused "Property 'isNetRateEnabled' doesn't exist"
  } = useAuth();

  const productCacheKey =
    authState.accessToken && authState.user?.store?._id
      ? `${authState.user.store._id}:${authState.accessToken}`
      : null;
  // The item picker is always on screen now, so load products right away
  // (in edit mode wait until the screen transition has finished).
  const catalogue = useInvoiceCatalogue(
    'product',
    !voiceDraft && (!isEditMode || ready),
    true,
    productCacheKey,
  );

  const [afterStoredata, setAfterStoredata] = useState({});
  const storedata = authState?.user?.store;

  useEffect(() => {
    const checkPermission = () => {
      if (isEditMode) {
        if (!hasPermission(permissions.CAN_EDIT_INVOICES)) {
          setPermissionDenied(true);
          setAlertConfig({
            visible: true,
            title: 'Permission Denied',
            message: 'You do not have permission to edit invoices.',
            actions: [{ label: 'Go Back', onPress: () => navigation.goBack() }],
            type: 'error',
          });
        }
      } else {
        if (!hasPermission(permissions.CAN_CREATE_INVOICES)) {
          setPermissionDenied(true);
          setAlertConfig({
            visible: true,
            title: 'Permission Denied',
            message: 'You do not have permission to create invoices.',
            actions: [{ label: 'Go Back', onPress: () => navigation.goBack() }],
            type: 'error',
          });
        }
      }
    };

    checkPermission();
  }, [isEditMode, hasPermission, navigation]);

  const {
    records: customers,
    loading: loadingCustomers,
    loadingMore: loadingMoreCustomers,
    error: customerError,
    retry: retryCustomers,
  } = useInvoiceCatalogue('customer', ready && customersRequested);
  const [filteredCustomers, setFilteredCustomers] = useState([]);

  const discountSheetRef = React.useRef(null);
  const [discount, setDiscount] = useState({ type: 'flat', value: Number(voiceDraft?.discountTotal || 0) });

  const [mobileQuery, setMobileQuery] = useState('');
  const [nameQuery, setNameQuery] = useState('');

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [invoiceLoaded, setInvoiceLoaded] = useState(!isEditMode);
  const [nextInvoiceNo, setNextInvoiceNo] = useState(null);

  const [keyboardTop, setKeyboardTop] = useState(Infinity);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  React.useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', event => {
      setKeyboardTop(event.endCoordinates.screenY);
      setKeyboardOpen(true);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardOpen(false);
      setKeyboardTop(Infinity);
      setShowDropdown(false);
    });
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  const [invoiceRemarks, setInvoiceRemarks] = useState('');
  const [permissionDenied, setPermissionDenied] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [paymentNote, setPaymentNote] = useState('');

  const [paidAmount, setPaidAmount] = React.useState(Number(voiceDraft?.amountPaid || 0));
  const [paidAmountDraft, setPaidAmountDraft] = React.useState(null);

  // Keep paidAmount in sync with computed grand total by default (only when user hasn’t overridden)
  const hasUserEditedPaid = React.useRef(false);

  const remarksSheetRef = React.useRef(null);

  // Payment method options




  const [showDropdown, setShowDropdown] = useState(false);
  const dropdownAnim = React.useRef(new Animated.Value(0)).current;
  const [inputLayout, setInputLayout] = useState({
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  });
  const mobileInputRef = React.useRef(null);
  const nameInputRef = React.useRef(null);



  const handleCustomerSave = data => {
    setSelectedCustomer(data);
    setMobileQuery(data.mobile || '');
    setNameQuery(data.name || '');
    formikRef.current?.setValues({
      ...formikRef.current?.values,
      partyName: data.name || '',
      contactNumber: data.mobile || '',
      gstNumber: data.gstNumber || '',
      address: data.address || '',
      deliveryAddress: deliveryAddressOf(data),
      city: data.city || '',
      state: data.state || '',
      country: data.country || '',
      postalCode: data.postalCode || '',
    });

  };

  useEffect(() => {
    const loadInvoiceDetails = async () => {
      if (isEditMode && existingInvoice?._id) {
        try {
          const res = route.params?.invoiceIsComplete
            ? { success: true, data: existingInvoice }
            : await api.get(`/invoice/id/${existingInvoice._id}`);
          if (res?.success && res?.data) {
            const fullInvoice = res.data;
            formikRef.current?.setValues(current => ({
              ...current,
              partyName: fullInvoice.customerName ?? current.partyName ?? '',
              contactNumber: fullInvoice.customerMobile ?? current.contactNumber ?? '',
              gstNumber: fullInvoice.customerGstNumber ?? current.gstNumber ?? '',
              address: fullInvoice.customerAddress ?? current.address ?? '',
              city: fullInvoice.customerCity ?? current.city ?? '',
              state: fullInvoice.customerState ?? current.state ?? '',
              postalCode: fullInvoice.customerPostalCode ?? current.postalCode ?? '',
              country: fullInvoice.customerCountry ?? current.country ?? '',
              deliveryAddress: fullInvoice.deliveryAddress ?? current.deliveryAddress ?? '',
            }), false);

            const normalizedItems = (fullInvoice.items || []).map(item => ({
              ...item,
              _originalBatch: batchId(item.batch),
              qty: Number(item.quantity ?? item.qty ?? 0),
              price: Number(item.sellingPrice ?? item.price ?? 0),
              mrp: Number(item.mrp ?? 0),
              gstRate: Number(item.gstRate ?? 0),
              isTaxInclusive: item.isTaxInclusive ?? false,
              discount: Number(item.discount ?? 0),
              hsn: item.hsn ?? '',
              unit: item.unit ?? 'pcs',
              total: Number(item.total ?? 0),
            }));

            originalStockLines.current = normalizedItems;
            setCartItems(normalizedItems);
            setShowPreview(true);
            setSelectedCustomer({
              name: fullInvoice.customerName,
              mobile: fullInvoice.customerMobile,
              address: fullInvoice.customerAddress,
              deliveryAddress: deliveryAddressOf(fullInvoice),
              gstNumber: fullInvoice.customerGstNumber || '',
            });

            // Ensure invoice type reflects saved invoice
            if (fullInvoice.type === 'gst' || fullInvoice.type === 'non-gst') {
              setInvoiceKind(fullInvoice.type);
            }

            setPaidAmount(
              Number(fullInvoice.amountPaid ?? fullInvoice.grandTotal ?? 0),
            );
            setPaymentMethod(fullInvoice.paymentMethod || 'cash');
            setPaymentNote(fullInvoice.paymentNote || '');
            setInvoiceRemarks(fullInvoice.remarks || '');
            hasUserEditedPaid.current = true;

            setInvoiceLoaded(true);
          } else {
            console.warn('Invoice fetch failed or empty data');
          }
        } catch (err) {
          console.error('Failed to fetch invoice details:', err);
        }
      }
    };

    loadInvoiceDetails();
  }, [isEditMode, existingInvoice, route.params?.invoiceIsComplete]);

  const [cartItems, setCartItems] = useState(() => voiceDraft?.items || []);
  useEffect(() => {
    if (!sourceDocument || isEditMode) return;
    setCartItems((sourceDocument.items || []).map(item => ({
      ...(typeof item.product === 'object' ? item.product : {}),
      ...item,
      product: salesProductId(item),
      qty: Number(item.quantity ?? item.qty ?? 0),
      sellingPrice: Number(item.sellingPrice ?? item.product?.sellingPrice ?? 0),
      price: Number(item.sellingPrice ?? item.product?.sellingPrice ?? 0),
      discountPrice: Number(item.discount ?? item.discountPrice ?? 0),
      gstRate: Number(item.gstRate ?? item.product?.gstRate ?? 0),
      isTaxInclusive: item.isTaxInclusive ?? item.product?.isTaxInclusive ?? false,
    })));
    setSelectedCustomer({
      _id: sourceDocument.customer?._id || sourceDocument.customer,
      name: sourceDocument.customerName || '', mobile: sourceDocument.customerMobile || '',
      address: sourceDocument.customerAddress || '', gstNumber: sourceDocument.customerGstNumber || '',
      deliveryAddress: deliveryAddressOf(sourceDocument),
    });
    setMobileQuery(sourceDocument.customerMobile || '');
    setNameQuery(sourceDocument.customerName || '');
    setInvoiceRemarks(sourceQuotation
      ? `Created from quotation ${sourceQuotation.quotationNumber}`
      : `Created from order ${sourceDocument.orderNumber}`);
    setShowPreview(true);
  }, [sourceDocument, sourceQuotation, isEditMode]);
  const itemEditRef = React.useRef(null);

  const handleEditItem = React.useCallback(item => {
    Keyboard.dismiss();
    itemEditRef.current?.open(item);
  }, []);

  const handleCartChanged = React.useCallback(() => {
    hasUserEditedPaid.current = false;
  }, []);

  const originalStockLines = React.useRef([]);
  const strictStock = managesBatches(storedata?.settings);
  const [autoMode] = useState(() => !isEditMode && voiceDraft?.billingSource === 'voice' &&
    voiceDraft.freshVoiceSale && route.params?.autoPrintMode);
  const autoStarted = React.useRef(false);
  const saved = React.useRef(false);
  const [reviewVisible, setReviewVisible] = useState(Boolean(voiceDraft && !autoMode));
  const confirming = React.useRef(false);
  const [savingReview, setSavingReview] = useState(false);
  const confirmReview = async () => {
    // Manual sales still need the payment step. Automatic drafts already
    // collected payment details before the user opened this preview.
    if (!voiceDraft) {
      setReviewVisible(false);
      setShowPreview(true);
      return;
    }
    const form = formikRef.current;
    if (!form || confirming.current || form.isSubmitting || permissionDenied) return;
    confirming.current = true;
    setSavingReview(true);
    try {
      const errors = await form.validateForm();
      if (Object.keys(errors).length) {
        showAlert('Check invoice details', Object.values(errors).join('\n'));
        return;
      }
      await form.submitForm();
    } finally {
      confirming.current = false;
      setSavingReview(false);
    }
  };
  const handleReview = React.useCallback(() => {
    Keyboard.dismiss();
    setReviewVisible(true);
  }, []);

  const onItemSheetUpdate = React.useCallback((updated, original) => {
    // The sheet's `price` is AFTER discount; the base is `sellingPrice`.
    const price = Number(updated.sellingPrice ?? 0);
    const pct = Number(updated.discountPercent || 0);
    const isPct =
      updated.discountType === 'percent' ||
      updated.discountType === 'percentage';
    const flat =
      isPct && pct > 0
        ? (price * pct) / 100
        : Number(updated.discountPrice || 0);
    const qty = Number(updated.qty || 0);

    const next = {
      ...updated,
      price,
      sellingPrice: price,
      discountPrice: flat,
      discount: flat,
      qty,
      _manualDiscountApplied: flat > 0,
    };
    next.subtotal = lineSubtotal(next, qty);

    setCartItems(prev =>
      qty <= 0
        ? prev.filter(i => !sameItem(i, original))
        : prev.map(i => (sameItem(i, original) ? next : i)),
    );
    hasUserEditedPaid.current = false;
    Keyboard.dismiss();
    itemEditRef.current?.close();
  }, []);
  const [showPreview, setShowPreview] = useState(Boolean(voiceDraft));
  const { visibility: footerVisibility, handlers: footerScrollHandlers, shown: chromeShown } =
    useScrollChrome();
  const [invoiceKind, setInvoiceKind] = useState(
    voiceDraft?.type || (storedata?.gstNumber ? 'gst' : 'non-gst'),
  );
  React.useEffect(() => {
    if (!voiceDraft) return;
    setCartItems(voiceDraft.items);
    setShowPreview(true);
    setMobileQuery(voiceDraft.customerMobile || '');
    setNameQuery(voiceDraft.customerName || '');
    if (voiceDraft.type) setInvoiceKind(voiceDraft.type);
    setPaymentMethod(voiceDraft.paymentMethod || 'cash');
    hasUserEditedPaid.current = voiceDraft.amountPaid != null;
    setPaidAmount(Number(voiceDraft.amountPaid ?? 0));
    setDiscount({ type: 'flat', value: Number(voiceDraft.discountTotal || 0) });
    setInvoiceRemarks(voiceDraft.remarks || '');
    setPaymentNote(voiceDraft.paymentNote || '');
  }, [voiceDraft]);

  const isGstInvoice = invoiceKind === 'gst';

  const initialValues =
    isEditMode && existingInvoice
      ? {
          partyName: existingInvoice.customerName || '',
          contactNumber: existingInvoice.customerMobile || '',
          gstNumber: existingInvoice.customerGstNumber || '',
          address: existingInvoice.customerAddress || '',
          deliveryAddress: deliveryAddressOf(existingInvoice),
          city: existingInvoice.customerCity || '',
          state: existingInvoice.customerState || '',
          country: existingInvoice.customerCountry || 'India',
          postalCode: existingInvoice.customerPostalCode || '',
          invoicePrefix: existingInvoice.invoiceNumber.split('-')[0] || 'INV',
          invoiceNumber: existingInvoice.invoiceNumber,
        }
      : {
          partyName: draftCustomer?.customerName || '',
          contactNumber: draftCustomer?.customerMobile || '',
          gstNumber: draftCustomer?.customerGstNumber || '',
          address: draftCustomer?.customerAddress || draftCustomer?.customer?.address || '',
          deliveryAddress: deliveryAddressOf(draftCustomer),
          city: draftCustomer?.customerCity || '',
          state: draftCustomer?.customerState || '',
          country: 'India',
          postalCode: draftCustomer?.customerPostalCode || '',
          invoicePrefix: storedata?.settings?.invoicePrefix || 'INV',
          invoiceNumber: storedata?.settings?.invoiceStartNumber || 1,
        };

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    actions: [],
  });

  const showAlert = (title, message, actions = [], type = 'info') => {
    setAlertConfig({
      visible: true,
      title,
      message,
      actions,
      type,
    });
  };

  useFocusEffect(
    React.useCallback(() => {
      const onBackPress = () => {
        if (
          invoiceLoaded &&
          showPreview &&
          cartItems.length > 0
        ) {
          showAlert(
            'Discard Invoice',
            'Discard this invoice? All changes will be lost.',
            [
              {
                label: 'No',
                mode: 'text',
                onPress: () =>
                  setAlertConfig(prev => ({ ...prev, visible: false })),
              },
              {
                label: 'Yes',
                mode: 'contained',
                color: theme.colors.error,
                onPress: () => navigation.goBack(),
              },
            ],
            'warning',
          );

          return true; // prevent immediate navigation
        } else {
          navigation.goBack();
          return true;
        }
      };
      const sub = BackHandler.addEventListener(
        'hardwareBackPress',
        onBackPress,
      );
      return () => sub.remove();
    }, [invoiceLoaded, showPreview, cartItems, navigation, theme.colors.error]),
  );

  const fetchLastInvoice = async () => {
    try {
      const res = await api.get('/invoice/last');
      const prefix = storedata?.settings?.invoicePrefix || 'INV';
      const startNo = storedata?.settings?.invoiceStartNumber || 1;
      const currentFY = getFinancialYear();

      if (res?.success && res?.data?.invoiceNumber) {
        const newInvoice = incrementInvoiceNumber(res.data.invoiceNumber);
        setNextInvoiceNo(newInvoice);
        setAfterStoredata({
          address: res.data?.address,
          bankDetails: res.data?.bankDetails,
          name: res.data?.name,
          settings: res.data?.settings,
          contactNo: res.data?.contactNo,
          logoUrl: res.data?.logoUrl,
          gstNumber: res.data?.gstNumber,
          signatureUrl: res.data?.signatureUrl,
        });
      } else {
        // No invoice found → start fresh with correct prefix
        setNextInvoiceNo(`${prefix}-${currentFY}-${startNo}`);
      }
    } catch (err) {
      const prefix = storedata?.settings?.invoicePrefix || 'INV';
      const startNo = storedata?.settings?.invoiceStartNumber || 1;
      const currentFY = getFinancialYear();
      setNextInvoiceNo(`${prefix}-${currentFY}-${startNo}`);
    }
  };

  // Auth callbacks change after profile updates. Refresh only on screen focus.
  const refreshOnFocus = React.useRef(null);
  refreshOnFocus.current = () => {
    fetchSubscription();
    if (!isEditMode && !voiceDraft?.invoiceNumber) fetchLastInvoice();
  };
  useFocusEffect(
    React.useCallback(() => {
      const task = InteractionManager.runAfterInteractions(() => refreshOnFocus.current());
      return () => task.cancel();
    }, []),
  );

  function getFinancialYear(date = new Date()) {
    const year = date.getFullYear();
    const month = date.getMonth() + 1;
    if (month >= 4) {
      return `${String(year).slice(-2)}${String(year + 1).slice(-2)}`;
    } else {
      return `${String(year - 1).slice(-2)}${String(year).slice(-2)}`;
    }
  }

  function parseInvoiceNumber(invoiceNo) {
    const parts = invoiceNo.split('-');

    if (parts.length === 3) {
      const [prefix, financialYear, sequentialNo] = parts;
      return {
        prefix,
        financialYear,
        sequentialNo: parseInt(sequentialNo, 10),
      };
    }

    if (parts.length === 2) {
      const [prefix, sequentialNo] = parts;
      return {
        prefix,
        financialYear: getFinancialYear(), // fallback to current FY
        sequentialNo: parseInt(sequentialNo, 10),
      };
    }

    return {
      prefix: 'INV',
      financialYear: getFinancialYear(),
      sequentialNo: 1,
    };
  }

  function incrementInvoiceNumber(currentInvoiceNo) {
    const { financialYear, sequentialNo } =
      parseInvoiceNumber(currentInvoiceNo);

    // Always use the CURRENT store prefix, not whatever was stored in the old invoice
    const prefix = storedata?.settings?.invoicePrefix || 'INV';
    const currentFY = getFinancialYear();

    // If financial year changed → reset to 1 with new prefix
    if (financialYear !== currentFY) {
      return `${prefix}-${currentFY}-1`;
    }

    return `${prefix}-${currentFY}-${sequentialNo + 1}`;
  }

  // Search filter
  const debouncedSearch = useMemo(
    () =>
      debounce((mobileQ, nameQ) => {
        const m = (mobileQ || '').trim();
        const n = (nameQ || '').trim().toLowerCase();

        if (!m && !n) {
          setFilteredCustomers(customers);
          return;
        }

        setFilteredCustomers(
          customers.filter(c => {
            const nameMatch = n
              ? (c.name || '').toLowerCase().includes(n)
              : true;
            const mobileMatch = m
              ? (c.mobile || '').includes(m) ||
                (c.mobile || '')
                  .replace(/\D/g, '')
                  .includes(m.replace(/\D/g, ''))
              : true;
            // If both queries present, require BOTH to match (AND). If only one present, match that one.
            if (n && m) return nameMatch && mobileMatch;
            if (n) return nameMatch;
            return mobileMatch;
          }),
        );
      }, 200),
    [customers],
  );

  useEffect(() => {
    debouncedSearch(mobileQuery, nameQuery);
    return () => debouncedSearch.cancel();
  }, [debouncedSearch, mobileQuery, nameQuery]);

  const handleMobileChange = text => {
    setMobileQuery(text);
    // Keep Formik contactNumber in sync
    formikRef.current?.setFieldValue?.('contactNumber', text);
    // If user edits mobile after selecting customer, clear selectedCustomer
    if (selectedCustomer && text !== selectedCustomer.mobile) {
      setSelectedCustomer(null);
    }
    debouncedSearch(text, nameQuery);
  };

  const handleNameChange = text => {
    setNameQuery(text);
    // Keep Formik partyName in sync
    formikRef.current?.setFieldValue?.('partyName', text);
    if (selectedCustomer && text !== selectedCustomer.name) {
      setSelectedCustomer(null);
    }
    debouncedSearch(mobileQuery, text);
  };



  const handleAnyInputFocus = () => {
    setCustomersRequested(true);

    // Show dropdown if not already visible
    if (!showDropdown) {
      setShowDropdown(true);
      Animated.timing(dropdownAnim, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  };

  const handleAnyInputBlur = () => {

    setShowDropdown(false);
  };

  const closeDropdown = React.useCallback(() => {
    setShowDropdown(false);
    mobileInputRef.current?.blur();
    nameInputRef.current?.blur();
    Animated.timing(dropdownAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start();
  }, [dropdownAnim]);

  const renderCustomerItem = React.useCallback(
    ({ item }, setFieldValue) => (
      <TouchableRipple
        onPress={() => {
          setSelectedCustomer(item);
          setMobileQuery(item.mobile || '');
          setNameQuery(item.name || '');
          setFieldValue('contactNumber', item.mobile);
          setFieldValue('partyName', item.name);
          setFieldValue('gstNumber', item.gstNumber || '');
          setFieldValue('address', item.address || '');
          setFieldValue('deliveryAddress', deliveryAddressOf(item));
          setFieldValue('city', item.city || '');
          setFieldValue('state', item.state || '');
          setFieldValue('country', item.country || '');
          setFieldValue('postalCode', item.postalCode || '');
          closeDropdown();
        }}
        style={styles.dropdownItemMain}
        rippleColor={theme.colors.primary + '20'}
        borderless
      >
        <View style={{ flex: 1, paddingHorizontal: 16 }}>
          <View style={styles.dropdownItemContent}>
            {/* Left Icon */}
            <View style={styles.iconContainer}>
              <TextInput.Icon
                icon="account-circle"
                size={28}
                color={theme.colors.primary}
              />
            </View>

            {/* Customer Info */}
            <View style={styles.customerInfo}>
              {item.name && (
                <Text variant="titleMedium" style={styles.customerName}>
                  {item.name}
                </Text>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Icon source={'phone'} size={12} />
                <Text variant="bodyMedium" style={styles.customerMobile}>
                  {item.mobile}
                </Text>
              </View>
            </View>
          </View>
          {!!item.address && (
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Icon source={'map-marker'} size={16} />
              <Text
                variant="bodySmall"
                style={styles.customerAddress}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {item.address}
              </Text>
            </View>
          )}
        </View>
      </TouchableRipple>
    ),
    [theme.colors, closeDropdown],
  );

  useEffect(() => {
    if (route?.params?.existingCart) {
      setCartItems(route.params.existingCart);
      // Reset so paidAmount always tracks new total after items change
      hasUserEditedPaid.current = false;
    }
  }, [route?.params?.existingCart]);

  useEffect(() => {
    if (isEditMode && existingInvoice) {
      setMobileQuery(existingInvoice.customerMobile || '');
    }
  }, [isEditMode, existingInvoice]);

  const customerData = {
  name: formikRef.current?.values?.partyName || '',
  mobile: formikRef.current?.values?.contactNumber || '',
  address: formikRef.current?.values?.address || '',
  deliveryAddress: deliveryAddressOf(formikRef.current?.values),
  gstNumber: formikRef.current?.values?.gstNumber || '',
  city: formikRef.current?.values?.city || '',
  state: formikRef.current?.values?.state || '',
  country: formikRef.current?.values?.country || '',
  postalCode: formikRef.current?.values?.postalCode || '',
  };

  const customerGstFinal =
    customerData?.gstNumber || selectedCustomer?.gstNumber;
  const customerStateFinal = customerData?.state || selectedCustomer?.state;

  const isIgst = !customerGstFinal && !customerStateFinal && voiceDraft?.isIgst != null
    ? voiceDraft.isIgst : determineGstType(
    storedata?.gstNumber,
    customerGstFinal,
    storedata?.address?.state,
    customerStateFinal,
  );

  const chargeSource = voiceDraft || existingInvoice;
  const additionalChargesTotal = Number(chargeSource?.additionalChargesTotal || 0);
  const invoiceCalculations = useMemo(
    () => calculateSale(cartItems, isGstInvoice, discount, isIgst, additionalChargesTotal),
    [cartItems, isGstInvoice, discount, isIgst, additionalChargesTotal],
  );

  React.useEffect(() => {
    const gt = Number(invoiceCalculations?.netTotal ?? 0);
    // Only auto-update if user hasn’t manually edited paid amount
    if (!hasUserEditedPaid.current) {
      setPaidAmount(gt);
    }
  }, [invoiceCalculations?.netTotal]);

  // Derived payment info
  const payment = React.useMemo(() => {
    const grandTotal = Number(invoiceCalculations?.netTotal ?? 0);
    const paid = Math.max(0, Number.isFinite(paidAmount) ? paidAmount : 0);
    const normPaid = Math.min(paid, grandTotal); // disallow overpay in UI
    const due = Math.max(0, grandTotal - normPaid);

    let status = 'unpaid';
    if (normPaid === 0 && grandTotal > 0) status = 'unpaid';
    else if (due === 0 && grandTotal > 0) status = 'paid';
    else if (normPaid > 0 && normPaid < grandTotal) status = 'partial';

    return {
      grandTotal,
      paid: normPaid,
      due,
      status,
    };
  }, [invoiceCalculations?.netTotal, paidAmount]);

  function currentVoiceDraft(values) {
    return {
      invoiceNumber: existingInvoice?.invoiceNumber || nextInvoiceNo,
      invoiceDate: existingInvoice?.invoiceDate || saleDate,
      customer: selectedCustomer?._id || existingInvoice?.customer || null,
      customerName: values.partyName, customerMobile: values.contactNumber,
      customerGstNumber: values.gstNumber, customerAddress: values.address,
      customerCity: values.city, customerState: values.state,
      customerPostalCode: values.postalCode, deliveryAddress: deliveryAddressOf(values),
      type: invoiceKind, isIgst, items: invoiceCalculations.computedItems,
      subTotal: invoiceCalculations.subtotal, gstTotal: invoiceCalculations.totalTax,
      roundOff: invoiceCalculations.roundOff, discountTotal: invoiceCalculations.discountTotal,
      additionalChargesTotal, grandTotal: payment.grandTotal, amountPaid: payment.paid,
      amountDue: payment.due, paymentStatus: payment.status, paymentMethod,
      paymentNote, remarks: invoiceRemarks,
    };
  }

  function applyVoiceEdit(result) {
    const form = formikRef.current;
    const fields = {
      customerName: 'partyName', customerMobile: 'contactNumber',
      customerAddress: 'address', customerGstNumber: 'gstNumber',
      customerCity: 'city', customerState: 'state',
      customerPostalCode: 'postalCode', deliveryAddress: 'deliveryAddress',
    };
    const changes = {};
    for (const [key, field] of Object.entries(fields)) {
      if (result[key] !== undefined) changes[field] = result[key] ?? '';
    }
    form?.setValues(previous => ({...previous, ...changes}), false);
    if ('partyName' in changes) setNameQuery(changes.partyName);
    if ('contactNumber' in changes) setMobileQuery(changes.contactNumber);
    if ('customer' in result) setSelectedCustomer(result.customer ? {
      _id: result.customer?._id || result.customer, name: changes.partyName,
      mobile: changes.contactNumber, gstNumber: changes.gstNumber, state: changes.state,
    } : null);
    if (result.type) setInvoiceKind(result.type);
    if (result.paymentMethod) setPaymentMethod(result.paymentMethod);
    if (result.amountPaid != null) {
      hasUserEditedPaid.current = result.paymentStatus !== 'paid';
      setPaidAmountDraft(null);
      setPaidAmount(Number(result.amountPaid));
    }
    if (result.discountTotal != null && Number(result.discountTotal) !== invoiceCalculations.discountTotal)
      setDiscount({type:'flat', value:Number(result.discountTotal)});
    if (result.remarks != null) setInvoiceRemarks(result.remarks);
    if (result.paymentNote != null) setPaymentNote(result.paymentNote);
  }

  // Helper chip for status colors
  const getStatusStyle = (status, themeArg) => {
    switch (status) {
      case 'paid':
        return {
          bg: themeArg.colors.primary,
          fg: themeArg.colors.onPrimary,
          label: 'Paid',
        };
      case 'partial':
        return {
          bg: themeArg.colors.tertiary ?? themeArg.colors.secondary,
          fg: themeArg.colors.onTertiary ?? themeArg.colors.onSecondary,
          label: 'Partially Paid',
        };
      default:
        return {
          bg: themeArg.colors.errorContainer ?? '#FFE5E5',
          fg: themeArg.colors.error ?? '#B00020',
          label: 'Unpaid',
        };
    }
  };

  const needsCustomerFor = (amount, values) => needsPaymentCustomer({
    editing: isEditMode, paid: amount, total: payment.grandTotal,
    customer: voiceDraft?.customer || selectedCustomer?._id,
    name: values?.partyName, mobile: values?.contactNumber,
  });

  const handlePaidChange = txt => {


    let cleanValue = txt
      .replace(/,/g, '.')
      .replace(/[^0-9.]/g, '')
      .replace(/^(\d*\.?\d{0,2}).*$/, '$1')
      .replace(/^(\d+\.\d*)\./g, '$1');

    if (cleanValue.startsWith('.')) {
      cleanValue = '0' + cleanValue;
    }

    const numeric = parseFloat(cleanValue) || 0;
    const maxAmount = Number(invoiceCalculations?.netTotal ?? 0);
    const validatedValue = Math.min(Math.max(0, numeric), maxAmount);

    if (needsCustomerFor(validatedValue, formikRef.current?.values)) {
      Keyboard.dismiss();
      showAlert('Customer required', paymentCustomerMessage);
      return;
    }
    // Preserve a trailing decimal while editing; totals remain numeric.
    setPaidAmountDraft(numeric > maxAmount ? String(validatedValue) : cleanValue);
    setPaidAmount(validatedValue);
    hasUserEditedPaid.current = true;
  };

  const handlePaidBlur = () => {
    setPaidAmountDraft(null);
    if (paidAmount > 0) {
      setPaidAmount(prev => Number(Number(prev).toFixed(2)));
    }
  };

  const toggleReceived = () => {
    setPaidAmountDraft(null);
    setPaidAmount(paidAmount > 0 ? 0 : payment.grandTotal);
    hasUserEditedPaid.current = true;
  };

  const formatAmount = value => String(Number(Number(value || 0).toFixed(2)));

  const handleSubmit = async (values, formikHelpers) => {
    if (needsCustomerFor(payment.paid, values)) {
      showAlert('Customer required', paymentCustomerMessage);
      formikHelpers.setSubmitting(false);
      return;
    }
    const unlinked = cartItems.filter(line => line.isNewProduct && !line.product && !line.productId);
    if (unlinked.length) {
      showAlert('Review new items', 'Add these items to the catalogue or remove them before saving: ' +
        unlinked.map(line => line.name).join(', '));
      formikHelpers.setSubmitting(false);
      return;
    }
    
    let saleBatches;
    if (strictStock) {
      try {
        const checked = await checkSaleStock(cartItems,api,originalStockLines.current);
        if (checked.shortItems.length) {
          const row = checked.shortItems[0];
          showAlert('Adjust stock', row.name + ' · ' + row.stock + ' available, ' + row.sold + ' requested. Adjust stock or reduce the quantity.');
          formikHelpers.setSubmitting(false);
          return;
        }
        saleBatches = checked.fields;
      } catch (err) {
        showAlert('Could not check batches', err.message || 'Please retry.');
        formikHelpers.setSubmitting(false);
        return;
      }
    }
    Keyboard.dismiss();
    formikHelpers.setSubmitting(true);
    try {
      if (isEditMode) {
        await createInvoice({ ...values, saleBatches, invoiceNumber: existingInvoice.invoiceNumber }, formikHelpers);
        return;
      }
      if (voiceDraft?.invoiceNumber) {
        await createInvoice({ ...values, saleBatches, invoiceNumber: voiceDraft.invoiceNumber }, formikHelpers);
        return;
      }
      // Step 1: Fetch the last invoice number
      const res = await api.get('/invoice/last');
      const prefix = storedata?.settings?.invoicePrefix || 'INV';
      const startNo = storedata?.settings?.invoiceStartNumber || 1;
      const currentFY = getFinancialYear();

      let newInvoiceNo;
      if (res?.success && res?.data?.invoiceNumber) {
        newInvoiceNo = incrementInvoiceNumber(res.data.invoiceNumber);
      } else {
        newInvoiceNo = `${prefix}-${currentFY}-${startNo}`;
      }

      setNextInvoiceNo(newInvoiceNo);

      // Step 2: Create the invoice using the new number
      await createInvoice(
        { ...values, saleBatches, invoiceNumber: newInvoiceNo },
        formikHelpers,
      );
    } catch (error) {
      console.error('❌ Error preparing invoice:', error);
      showAlert('Error', 'Failed to prepare invoice number. Please try again.');
      formikHelpers.setSubmitting(false);
    }
  };

  // Determine whether invoice is IGST or CGST+SGST
  function determineGstType(storeGst, customerGst, storeState, customerState) {
    const extractStateCode = gst => gst?.substring(0, 2);

    let igst = false;

    if (storeGst && customerGst) {
      // Compare first 2 digits of GSTIN (state codes)
      const storeCode = extractStateCode(storeGst);
      const customerCode = extractStateCode(customerGst);
      if (storeCode && customerCode && storeCode !== customerCode) {
        igst = true;
      }
    } else if (storeState && customerState) {
      // Compare states when GSTINs are missing
      if (
        storeState.trim().toLowerCase() !== customerState.trim().toLowerCase()
      ) {
        igst = true;
      }
    }

    return igst;
  }

  const createInvoice = async (values, { setSubmitting, resetForm }, retryData) => {
    const check = canCreateInvoice();
    if (!check.allowed && !isEditMode) {
      // Only apply subscription limit on new invoice
      showAlert(
        'Subscription Restriction',
        check.message,
        [
          {
            label: 'View Plans',
            mode: 'contained',
            onPress: () => navigation.replace('Pricings'),
          },
        ],
        'error',
      );
      setSubmitting(false);
      return;
    }

    if (cartItems.length === 0) {
      showAlert('Error', 'Please add items to the invoice');
      setSubmitting(false);
      return;
    }

    const paymentStatus =
      payment.paid === 0 && payment.grandTotal > 0
        ? 'unpaid'
        : payment.due === 0 && payment.grandTotal > 0
        ? 'paid'
        : 'partial';

    const gstForInvoice = values?.gstNumber || selectedCustomer?.gstNumber;
    const stateForInvoice = values?.state || selectedCustomer?.state;

    const invoiceIsIgst = !gstForInvoice && !stateForInvoice && voiceDraft?.isIgst != null
      ? voiceDraft.isIgst : determineGstType(
      storedata?.gstNumber,
      gstForInvoice,
      storedata?.address?.state,
      stateForInvoice,
    );

    // Prepare invoice payload
    const invoiceData = retryData || {
      ...(voiceDraft?.billingSource && {
        billingSource: voiceDraft.billingSource,
        allowNegativeStock: !strictStock && (Boolean(autoMode) || voiceDraft.allowNegativeStock === true),
      }),
      ...(strictStock && !voiceDraft?.billingSource && {allowNegativeStock:false}),
      ...(sourceDocument && selectedCustomer?._id ? { customer: selectedCustomer._id } : {}),
      ...(voiceDraft?.customer ? {customer:voiceDraft.customer} : {}),
      ...(voiceDraft?.sourceProforma && {sourceProforma:voiceDraft.sourceProforma}),
      customerName: values.partyName,
      customerMobile: values.contactNumber,
      customerAddress: values.address || '',
      deliveryAddress: deliveryAddressOf(values),
      customerGstNumber: values.gstNumber || '',
      customerCity: values.city || '',
      customerState: values.state || '',
      customerCountry: values.country || 'India',
      customerPostalCode: values.postalCode || '',
      invoiceNumber: isEditMode
        ? existingInvoice?.invoiceNumber
        : values.invoiceNumber,
      type: isGstInvoice ? 'gst' : 'non-gst',
      isIgst: invoiceIsIgst,
      items: cartItems.map((item, index) => {
        const base = Number(item.sellingPrice ?? 0);
        const itemDiscount = Number(item.discountPrice ?? item.discount ?? 0);
        const gstRate = Number(item.gstRate ?? 0);
        const qty = Number(item.qty ?? 0);
        const mrp = Number(item.mrp ?? 0);

        const effectivePrice = Math.max(0, base - itemDiscount);
        const effectiveRate = isGstInvoice
          ? effectivePrice
          : effectivePrice * (1 + gstRate / 100);
        const lineTotal = effectiveRate * qty;

        return {
          name: item.name,
          product: salesProductId(item),
          ...(isService(item) && { type: 'service' }),
          ...(sourceQuotation ? {
            productId: salesProductId(item), discountType: 'amount',
            batch: null, batchNo: '', mfgDate: null, expiryDate: null,
          } : {}),
          ...(values.saleBatches?.[index] ?? salesBatchFields(item)),
          hsn: item.hsn || '',
          unit: item.unit || 'pcs',
          sellingPrice: base, // stored base selling price
          gstRate, // retained for data integrity
          isTaxInclusive: !!item.isTaxInclusive,
          quantity: qty,
          discount: itemDiscount,
          total: sourceDocument || voiceDraft ? Number(invoiceCalculations.computedItems[index].total.toFixed(2)) : Number(lineTotal.toFixed(2)),
          mrp: mrp > 0 ? mrp : null,
        };
      }),
      subTotal: Number(invoiceCalculations.subtotal.toFixed(2)),
      gstTotal: Number(
        (isGstInvoice ? invoiceCalculations.totalTax : 0).toFixed(2),
      ),
      discountTotal: Number(
        (invoiceCalculations.discountTotal || 0).toFixed(2),
      ),
      roundOff: Number(invoiceCalculations.roundOff),
      grandTotal: Number(invoiceCalculations.netTotal.toFixed(2)),
      amountPaid: Number(payment.paid.toFixed(2)),
      amountDue: Number(payment.due.toFixed(2)),
      paymentStatus,
      paymentMethod: paymentMethod,
      paymentNote: paymentNote || '',
      ...(voiceDraft?.invoiceDate ? { invoiceDate: voiceDraft.invoiceDate } : {}),
      ...(additionalChargesTotal ? { additionalCharges: chargeSource.additionalCharges, additionalChargesTotal } : {}),
      ...(sourceQuotation ? { additionalCharges: [], additionalChargesTotal: 0 } : {}),
      remarks: invoiceRemarks || '',
    };

    const handleFailure = message => {
      const warning = !strictStock && !retryData && stockWarning(
        message,
        invoiceData,
        () => setAlertConfig(prev => ({ ...prev, visible: false, actions: [] })),
        async invoice => {
          confirming.current = true;
          setSavingReview(true);
          setSubmitting(true);
          try {
            await createInvoice(values, { setSubmitting, resetForm }, invoice);
          } finally {
            confirming.current = false;
            setSavingReview(false);
          }
        },
      );
      if (warning) setAlertConfig(warning);
      else showAlert('Invoice not saved', message);
    };

    try {
      if (isEditMode) {
        const block = await invoiceEditBlock(api, existingInvoice);
        if (block) {
          showAlert('Edit not allowed', block, [], 'warning');
          return;
        }
      }
      const res = isEditMode
        ? await api.put(`/invoice/id/${existingInvoice._id}`, invoiceData)
        : await api.post(sourceOrder?._id ? `/order/create-invoice/${sourceOrder._id}` : '/invoice', invoiceData);

      if (res?.success) {
        saved.current = true;
        try {
          const successSound = new Sound(
            'success.mp3',
            Sound.MAIN_BUNDLE,
            error => {
              if (error) {
                console.warn('Sound playback error:', error);
                return;
              }
              successSound.play(() => {
                successSound.release(); // Release resources when done
              });
            },
          );
        } catch (err) {
          console.warn('Failed to play success sound:', err);
        }

        // small vibration on success (short buzz)
        Vibration.vibrate(150);

        Toast.show({
          type: 'success',
          text1: isEditMode ? 'Invoice Updated!' : 'Invoice Created!',
          text2: `Invoice #${invoiceData.invoiceNumber} has been successfully ${
            isEditMode ? 'updated' : 'created'
          }.`,
        });
        // Only update store invoice counters for NEW invoices. Do not modify invoice numbering on edit.
        if (!isEditMode) {
          const sequence = Number(String(values.invoiceNumber).split('-').pop());

          // Update invoice number inside authState.user.store.settings
          const updatedStore = {
            ...storedata,
            settings: {
              ...storedata.settings,
              ...(Number.isFinite(sequence) ? { invoiceStartNumber: sequence } : {}),
            },
          };

          const updatedAuth = {
            ...authState,
            user: {
              ...authState.user,
              store: updatedStore,
            },
          };

          try {
            await updateAuthState(updatedAuth);
          } catch {
            // A local cache failure must not invite a second invoice submission.
          }
        }
        const savedInvoice = withSaleBatchNumbers(res.data, invoiceData.items);
        // Full reset after successful invoice
        resetForm({
          values: {
            partyName: '',
            contactNumber: '',
            address: '',
            deliveryAddress: '',
            gstNumber: '',
            invoicePrefix: storedata?.settings?.invoicePrefix || 'INV',
            invoiceNumber: nextInvoiceNo || 1,
          },
        });

        // Reset all related states
        setSelectedCustomer(null);
        setMobileQuery('');
        setNameQuery('');
        setCartItems([]);
        setShowPreview(false);
        setDiscount({ type: 'flat', value: 0 });
        setPaymentMethod('cash');
        setPaidAmount(0);
        hasUserEditedPaid.current = false;

        if (continueAfterSave.current && !isEditMode && !voiceDraft) {
          continueAfterSave.current = false;
          navigation.replace('NewSale', {mode: 'create'});
        } else if (voiceDraft) {
          // A saved draft must not be reachable again from the invoice detail.
          const { routes, index } = navigation.getState();
          let start = index;
          if (['BillDraft', 'NewSale'].includes(routes[start - 1]?.name)) start--;
          if (routes[start - 1]?.name === 'VoiceInvoice') start--;
          const destination = openChallanAfterSave.current && res.data?._id
            ? { name: 'InvoiceChallan', params: { invoiceId: res.data._id } }
            : { name: 'InvoiceDetail', params: { storedata, invoice: savedInvoice, ...(autoMode && {autoPrintMode:autoMode}) } };
          navigation.reset({ index: start, routes: [...routes.slice(0, start), destination] });
        } else if ((openChallanAfterSave.current || route.params?.withChallan) && res.data?._id) {
          navigation.replace('InvoiceChallan', { invoiceId: res.data._id });
        } else if (sourceQuotation && res.data?._id) {
          navigation.replace('InvoiceDetail', { storedata, invoiceId: res.data._id });
        } else if (isEditMode) {
          navigation.replace('InvoiceDetail', {
            storedata,
            invoice: savedInvoice,
          });
        } else {
          navigation.push('InvoiceDetail', {
            storedata: authState?.user?.store || storedata,
            invoice: savedInvoice,
          });
        }
      } else {
        handleFailure(res?.message || 'Failed to create invoice. Please try again.');
      }
    } catch (error) {
      const failureMessage = error?.response?.data?.message || error?.message ||
        (isEditMode ? 'Failed to update invoice. Please try again.' : 'Failed to create invoice. Please try again.');
      handleFailure(failureMessage);
    } finally {
      setSubmitting(false);
      await fetchSubscription();
    }
  };

  const handleCancel = () => {
    showAlert(
      'Discard Invoice',
      'Discard this invoice? All changes will be lost.',
      [
        {
          label: 'No',
          mode: 'text',
          onPress: () => setAlertConfig({ ...alertConfig, visible: false }),
        },
        {
          label: 'Yes',
          mode: 'contained',
          color: theme.colors.error,
          onPress: () => navigation?.goBack(),
        },
      ],
      'warning',
    );
  };

  const submitVoiceSale = async () => {
    if (permissionDenied || !hasPermission(permissions.CAN_CREATE_INVOICES)) {
      setReviewVisible(true);
      return;
    }
    try {
      await confirmReview();
    } catch {
      if (!saved.current) showAlert('Check invoice', 'Check the invoice before trying again.');
    } finally {
      if (!saved.current) setReviewVisible(true);
    }
  };
  useEffect(() => {
    if (!ready || !autoMode || autoStarted.current || !navigation.isFocused()) return;
    autoStarted.current = true;
    navigation.setParams({autoPrintMode: undefined});
    submitVoiceSale();
  });
  useEffect(() => {
    if (!autoMode || reviewVisible) return;
    return navigation.addListener('beforeRemove', event => {
      if (confirming.current && !saved.current) event.preventDefault();
    });
  }, [navigation, autoMode, reviewVisible]);

  const hasItems =
    invoiceLoaded &&
    showPreview &&
    (invoiceCalculations.computedItems || cartItems).length > 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      // Edge-to-edge Android may overlay the keyboard. Only compensate while visible.
      behavior={Platform.OS === 'ios' || keyboardOpen ? 'padding' : undefined}
    >
      <SafeAreaView
        edges={keyboardOpen ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}
        style={[styles.container, { backgroundColor: theme.colors.background }, voiceDraft && reviewVisible && {opacity: 0}]}
      >
        {autoMode && !reviewVisible && <View style={{flex:1,alignItems:'center',justifyContent:'center',gap:12}}>
          <ActivityIndicator /><Text>Creating invoice…</Text>
        </View>}
        {!autoMode && <Navbar
          title={isEditMode ? 'Update Invoice' : route.params?.withChallan ? 'Invoice + Challan' : 'New Invoice'}
          showBackButton={true}
          help="Billing"
          onBackPress={() => {
            if (hasItems) {
              showAlert(
                'Discard Invoice',
                'Discard this invoice? All changes will be lost.',
                [
                  {
                    label: 'No',
                    mode: 'text',
                    onPress: () =>
                      setAlertConfig({ ...alertConfig, visible: false }),
                  },
                  {
                    label: 'Yes',
                    mode: 'contained',
                    color: theme.colors.error,
                    onPress: () => navigation.goBack(),
                  },
                ],
                'warning',
              );
            } else {
              navigation.goBack();
            }
          }}
          rightComponent={
            <View
              style={{
                justifyContent: 'flex-end',
                alignContent: 'flex-end',
                alignItems: 'flex-end',
              }}
            >
              <Text
                variant="labelMedium"
                style={{ color: theme.colors.onSurfaceVariant, fontWeight: '600' }}
              >
                {(existingInvoice?.invoiceDate ? new Date(existingInvoice.invoiceDate) : saleDate).toLocaleDateString('en-GB', {day:'2-digit',month:'short',year:'numeric'})}
              </Text>
              {isEditMode ? (
                <Text variant="titleSmall" style={styles.invoiceNumber}>
                  {'#'}
                  {existingInvoice?.invoiceNumber}
                </Text>
              ) : voiceDraft?.invoiceNumber || nextInvoiceNo ? (
                <Text variant="titleSmall" style={styles.invoiceNumber}>
                  {'#'}
                  {voiceDraft?.invoiceNumber || nextInvoiceNo}
                </Text>
              ) : (
                <TextSkeleton width={100} height={16} />
              )}
            </View>
          }
        />}

        <Formik
          innerRef={formikRef}
          initialValues={initialValues}
          enableReinitialize={true}
          validationSchema={validationSchema}
          onSubmit={handleSubmit}
        >
          {({
            values,
            isSubmitting,
            handleSubmit: submitForm,
            setFieldValue,
          }) => {
            if (voiceDraft) return null;
            const party = (<>
              <InvoiceParty

                values={values} setFieldValue={setFieldValue}
                nameRef={nameInputRef} phoneRef={mobileInputRef}
                onName={handleNameChange} onPhone={handleMobileChange}
                focus={handleAnyInputFocus} blur={handleAnyInputBlur}
                setLayout={setInputLayout}
                onTaxChange={(field, value) => setSelectedCustomer(prev => prev ? {...prev, [field]: value} : prev)}
                onContact={({name, number}) => {
                  closeDropdown();
                  Keyboard.dismiss();
                  const existing = customers.find(row => row.mobile === number);
                  handleCustomerSave({...existing, mobile: number,
                    name: (name === number ? existing?.name || '' : name).slice(0,30)});
                }}
              />
                {/* Dropdown */}
                <Portal>
                  {showDropdown && (
                    <View
                      style={StyleSheet.absoluteFillObject}
                      pointerEvents="box-none"
                    >
                      <Pressable
                        onPress={closeDropdown}
                        style={[StyleSheet.absoluteFill, { top: inputLayout.y + 4 }]}
                      />
                      <Animated.View
                        pointerEvents="auto"
                        style={[
                          styles.dropdown,
                          {
                            backgroundColor: theme.colors.surface,
                            top: inputLayout.y + 4,
                            left: 22,
                            right: 22,
                            opacity: dropdownAnim,
                            transform: [
                              {
                                translateY: dropdownAnim.interpolate({
                                  inputRange: [0, 1],
                                  outputRange: [-10, 0],
                                }),
                              },
                            ],
                          },
                        ]}
                      >
                        <Surface style={styles.dropdownSurface} elevation={8}>
                          {customerError ? (
                            <Button onPress={retryCustomers}>
                              Retry loading customers
                            </Button>
                          ) : loadingMoreCustomers ? (
                            <Text>Loading more customers…</Text>
                          ) : null}
                          {loadingCustomers ? (
                            <ActivityIndicator style={{ margin: 20 }} />
                          ) : filteredCustomers.length === 0 ? (
                            <Text style={{ padding: 16, textAlign: 'center' }}>
                              {nameQuery || mobileQuery
                                ? 'No customers found'
                                : 'No customers available'}
                            </Text>
                          ) : (
                            <FlatList
                              data={filteredCustomers}
                              keyExtractor={item => item._id}
                              renderItem={({ item }) =>
                                renderCustomerItem({ item }, setFieldValue)
                              }
                              keyboardShouldPersistTaps="handled"
                              maxToRenderPerBatch={8}
                              windowSize={8}
                              removeClippedSubviews={true}
                              showsVerticalScrollIndicator
                              keyboardDismissMode="none"
                              style={[styles.dropdownList, {maxHeight: Math.max(54,
                                Math.min(260, screenHeight * 0.35, keyboardTop - inputLayout.y - 20))}]}
                              contentContainerStyle={{ paddingBottom: 8 }}
                            />
                          )}
                        </Surface>
                      </Animated.View>
                    </View>
                  )}
                </Portal>



                {voiceDraft?.fromImage ? (
                  <Button compact icon="file-document-outline" onPress={() => Alert.alert('Original image draft', voiceSummary(voiceDraft))}>
                    {voiceDraft.unresolved.length
                      ? voiceDraft.unresolved.length + ' unmatched - review draft'
                      : 'Review image draft'}
                  </Button>
                ) : null}
            </>);
            const picker = (<>
              {isEditMode && !invoiceLoaded ? (
                    <ActivityIndicator style={{ marginTop: 32 }} />
                  ) : (
                    <View
                      style={[
                        styles.previewContainer,
                        { backgroundColor: theme.colors.surface },
                      ]}
                    >
                      <InlineItemPicker
                        key={voiceDraft ? 'voice' : 'manual'}
                        voiceItems={voiceDraft?.items}
                        catalogue={catalogue}
                        cartItems={cartItems}
                        setCartItems={setCartItems}
                        totalAmount={invoiceCalculations.netTotal}
                        onCartChanged={handleCartChanged}
                        onEditItem={handleEditItem}
                        onReview={handleReview}
                        scrollHandlers={footerScrollHandlers}
                        chromeShown={chromeShown}
                        hideReviewBar
                      />
                    </View>

                  )}
            </>);
            const paymentPanel = hasItems ? (
              <Surface
                      elevation={6}
                      style={{
                        paddingHorizontal: 12,
                        paddingBottom: 12,
                        paddingTop: 8,
                        backgroundColor: theme.colors.surfaceVariant,
                        borderTopLeftRadius: 16,
                        borderTopRightRadius: 16,
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 3 },
                        shadowOpacity: 0.15,
                        shadowRadius: 6,
                        borderTopWidth: theme.dark
                          ? 0
                          : StyleSheet.hairlineWidth,
                        borderColor: theme.colors.outlineVariant,
                      }}
                    >
                      {/* Top row: Amount / status / Add Remarks  +  Extra Discount % */}
                      <View
                        style={{
                          flexDirection: 'row',
                          justifyContent: 'space-between',
                          marginBottom: 4,
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                            flex: 1,
                            minWidth: 0,
                          }}
                        >
                          <Text variant="labelSmall" style={{ lineHeight: 10 }}>
                            Amount
                          </Text>
                          {/* Status chip */}
                          {(() => {
                            const s = getStatusStyle(payment.status, theme);
                            return (
                              <View
                                style={{
                                  backgroundColor: s.bg,
                                  borderRadius: 10,
                                  paddingHorizontal: 8,
                                  paddingVertical: 4,
                                  minHeight: 14,
                                  justifyContent: 'center',
                                }}
                              >
                                <Text
                                  variant="labelSmall"
                                  style={{ color: s.fg, lineHeight: 10 }}
                                >
                                  {s.label}
                                </Text>
                              </View>
                            );
                          })()}

                          {/* GST tag — only shows when invoice is GST */}
                          {isGstInvoice && (
                            <View
                              style={{
                                backgroundColor: theme.colors.primaryContainer,
                                borderRadius: 10,
                                paddingHorizontal: 8,
                                paddingVertical: 4,
                                minHeight: 14,
                                justifyContent: 'center',
                              }}
                            >
                              <Text
                                variant="labelSmall"
                                style={{
                                  color: theme.colors.primary,
                                  lineHeight: 10,
                                }}
                              >
                                GST
                              </Text>
                            </View>
                          )}

                          <Button
                            mode="text"
                            onPress={() => remarksSheetRef.current?.expand?.()}
                          >
                            Remarks
                          </Button>
                        </View>

                        {!sourceOrder && (!isEditMode || !!existingInvoice?._id) && (
                          <TouchableRipple
                            accessibilityRole="button"
                            accessibilityLabel={isEditMode ? 'Delivery Challan' : 'Create invoice and generate challan'}
                            disabled={isSubmitting}
                            onPress={handleChallanPress}
                            style={{
                              backgroundColor: theme.colors.primaryContainer,
                              borderRadius: 10,
                              paddingHorizontal: 8,
                              paddingVertical: 5,
                              minHeight: 40,
                              flexShrink: 0,
                              justifyContent: 'center',
                              opacity: isSubmitting ? 0.5 : 1,
                            }}
                          >
                            <View style={{ alignItems: 'center' }}>
                              <Icon source="truck-delivery-outline" size={18} color={theme.colors.primary} />
                              <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: '700', color: theme.colors.primary }}>
                                {isEditMode ? 'Challan' : 'Generate\nChallan'}
                              </Text>
                            </View>
                          </TouchableRipple>
                        )}

                        {/* Compact extra discount action */}
                        <TouchableRipple
                          accessibilityRole="button"
                          accessibilityLabel="Extra Discount percent"
                          onPress={() => {
                            Keyboard.dismiss();
                            discountSheetRef.current?.present?.();
                          }}
                          rippleColor="rgba(255,255,255,0.3)"
                          style={{
                            backgroundColor: '#15803D',
                            borderRadius: 10,
                            paddingHorizontal: 12,
                            paddingVertical: 5,
                            minHeight: 40,
                            flexShrink: 0,
                            justifyContent: 'center',
                          }}
                        >
                          <Text style={{ fontSize: 12, lineHeight: 15, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' }}>
                            {'Extra\nDiscount %'}
                          </Text>
                        </TouchableRipple>
                      </View>

                      {/* Paid amount  |  Cash button  |  Net Total */}
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-end',
                          gap: 8,
                          paddingBottom: 4,
                        }}
                      >
                        {/* Paid input row (compact) */}
                        <View style={{ flex: 1 }}>
                          <TextInput mode="outlined"
                                dense
                                left={<TextInput.Icon icon="currency-inr" />}
                                value={
                                  paidAmountDraft ??
                                  (paidAmount === 0 ? '' : String(paidAmount))
                                }
                                onFocus={() =>
                                  setPaidAmountDraft(
                                    paidAmount === 0 ? '' : String(paidAmount),
                                  )
                                }
                                onChangeText={handlePaidChange}
                                onBlur={handlePaidBlur}
                                keyboardType="numeric"
                                returnKeyType="done"
                                blurOnSubmit={true}
                                placeholder="0.00"
                                style={{
                                  backgroundColor: theme.colors.surface,
                                  height: 48,
                                }}
                                theme={{ roundness: 12 }}
                                contentStyle={{
                                  fontSize: 13,
                                  paddingVertical: 0,
                                }}
                              />
                        </View>

                        <PaymentMenu value={paymentMethod} onChange={value => {
                          setPaymentMethod(value);
                          if (value === 'cash') setPaymentNote('');
                        }} />

                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'flex-end',
                            alignItems: 'center',
                            columnGap: 14,
                          }}
                        >
                          <Divider
                            bold
                            style={{
                              width: 1,
                              height: 32,
                              backgroundColor: theme.colors.outline,
                            }}
                          />
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text
                              variant="labelSmall"
                              style={{ opacity: 0.7, lineHeight: 12 }}
                            >
                              Net Total
                            </Text>
                            <Text
                              variant="titleSmall"
                              style={{ lineHeight: 18 }}
                            >
                              ₹{payment.grandTotal.toFixed(2)}
                            </Text>
                          </View>
                        </View>
                      </View>

                      {paymentMethod !== 'cash' && <TextInput mode="outlined" dense label="Payment reference (optional)"
                        value={paymentNote} onChangeText={setPaymentNote} />}
                      {payment.due > 0 && (
                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 8,
                            justifyContent: 'flex-start',
                            paddingBottom: 4,
                            marginLeft: 4,
                          }}
                        >
                          <Icon
                            source="clock-outline"
                            size={16}
                            color={theme.colors.error}
                          />
                          <Text
                            variant="labelSmall"
                            style={{ opacity: 0.7, lineHeight: 12 }}
                          >
                            Due -
                          </Text>
                          <Text
                            variant="titleSmall"
                            style={{
                              color: theme.colors.error,
                              lineHeight: 18,
                            }}
                          >
                            ₹{payment.due.toFixed(2)}
                          </Text>
                        </View>
                      )}

                      {!isEditMode && !sourceDocument && !route.params?.withChallan && (
                        <View style={{flexDirection:'row',justifyContent:'space-evenly'}}>
                          <Button compact icon="eye-outline" disabled={isSubmitting} onPress={handleReview}>Preview</Button>
                          <Button compact icon="content-save-outline" disabled={isSubmitting} onPress={async () => {
                            continueAfterSave.current = true;
                            try { await formikRef.current?.submitForm(); }
                            finally { continueAfterSave.current = false; }
                          }}>Save &amp; Continue</Button>
                        </View>
                      )}
                      <TourTarget hint="Review the totals before confirming. Discard leaves the invoice editor." style={styles.buttonContainer}>
                        <Button
                          mode="outlined"
                          onPress={handleCancel}
                          style={styles.cancelButton}
                          disabled={isSubmitting}
                        >
                          Discard
                        </Button>

                        <Button
                          icon={'check'}
                          mode="contained"
                          onPress={submitForm}
                          style={styles.createButton}
                          loading={isSubmitting}
                          disabled={isSubmitting}
                          buttonColor={theme.colors.primary}
                          textColor={theme.colors.onPrimary}
                        >
                          {isEditMode ? 'Update Invoice' : route.params?.withChallan ? 'Create & continue to challan' : 'Create Invoice'}
                        </Button>
                      </TourTarget>
                    </Surface>
            ) : null;

            if (isEditMode) {
              const editPayment = hasItems ? payScroll => (
                <View style={{ gap: 14 }}>
                  {paymentMethod !== 'cash' && <TextInput mode="outlined" dense label="Payment reference (optional)"
                    value={paymentNote} onChangeText={setPaymentNote} />}
                  <View style={styles.pillRow}>
                    <TouchableOpacity
                      style={styles.pill}
                      onPress={() => {
                        Keyboard.dismiss();
                        discountSheetRef.current?.present?.();
                      }}
                    >
                      <Text style={[styles.pillText, { color: theme.colors.primary }]}>+ Extra Discount</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.pill}
                      onPress={() => remarksSheetRef.current?.expand?.()}
                    >
                      <Text style={[styles.pillText, { color: theme.colors.primary }]}>+ Remarks</Text>
                    </TouchableOpacity>
                    {!sourceOrder && !!existingInvoice?._id && (
                      <TouchableOpacity
                        style={styles.pill}
                        disabled={isSubmitting}
                        onPress={handleChallanPress}
                        accessibilityLabel="Delivery Challan"
                      >
                        <Text style={[styles.pillText, { color: theme.colors.primary }]}>Challan</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <SaleBreakdown calc={invoiceCalculations} />

                  <View style={styles.amountRow}>
                    <TouchableOpacity
                      style={styles.checkRow}
                      onPress={toggleReceived}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: payment.paid > 0 }}
                    >
                      <MaterialCommunityIcons
                        name={payment.paid > 0 ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        size={24}
                        color={theme.colors.primary}
                      />
                      <Text style={styles.mutedLabel}>Received</Text>
                    </TouchableOpacity>
                    <View style={styles.receivedBox}>
                      <Text style={styles.mutedLabel}>₹</Text>
                      <View style={{ flex: 1 }}>
                        <NativeTextInput
                          style={styles.receivedInput}
                          value={paidAmountDraft ?? (paidAmount === 0 ? '' : String(paidAmount))}
                          onFocus={event => { payScroll.focus(event); setPaidAmountDraft(paidAmount === 0 ? '' : String(paidAmount)); }}
                          onChangeText={handlePaidChange}
                          onBlur={event => { payScroll.blur(); handlePaidBlur(event); }}
                          keyboardType="numeric"
                          returnKeyType="done"
                          placeholder="0"
                          placeholderTextColor="#9CA3AF"
                        />
                      </View>
                    </View>
                  </View>

                  <View style={[styles.amountRow, styles.dueRow]}>
                    <Text style={[styles.totalLabel, { color: theme.colors.primary }]}>Balance due</Text>
                    <Text style={[styles.totalLabel, { color: theme.colors.primary }]}>
                      ₹ {formatAmount(payment.due)}
                    </Text>
                  </View>

                  <Button mode="text" onPress={handleCancel} disabled={isSubmitting} textColor={theme.colors.error}>
                    Discard changes
                  </Button>
                </View>
              ) : null;

              return (
                <View style={{ flex: 1 }}>
                  <View style={{ flex: 1 }}>
                    <BillDraftEditor editDraft={currentVoiceDraft(values)} onVoiceEdit={applyVoiceEdit} navigation={navigation} previewOpen={reviewVisible}
                      paymentAction={<PaymentMenu value={paymentMethod} onChange={value => {
                        setPaymentMethod(value);
                        if (value === 'cash') setPaymentNote('');
                      }} />}
                      computedItems={invoiceCalculations.computedItems}
                      loading={!invoiceLoaded}
                      party={party} picker={picker} payment={editPayment}
                      items={cartItems} setItems={setCartItems}
                      onEdit={handleEditItem} onChange={handleCartChanged}
                    />
                  </View>
                  {hasItems && !keyboardOpen && (
                    <View style={[styles.footer, { backgroundColor: theme.colors.surface, borderColor: theme.colors.outlineVariant }]}>
                      <View>
                        <Text style={styles.footerLabel}>Total amount</Text>
                        <Text style={[styles.footerAmount, { color: theme.colors.primary }]}>
                          ₹{payment.grandTotal.toFixed(2)}
                        </Text>
                      </View>
                      <Button
                        mode="contained"
                        icon="check"
                        onPress={submitForm}
                        loading={isSubmitting}
                        disabled={isSubmitting}
                        style={styles.footerButton}
                        contentStyle={{ height: 48 }}
                      >
                        Update Invoice
                      </Button>
                    </View>
                  )}
                </View>
              );
            }
            return (
              <View style={{ flex: 1 }}>
                <ChromeLayout visibility={footerVisibility}>
                  <ChromeTop>{party}</ChromeTop>

                  <ChromeBody>{picker}</ChromeBody>
                  {paymentPanel ? <ChromeBottom>{paymentPanel}</ChromeBottom> :
                    cartItems.length > 0 ? (
                      <ChromeBottom>
                    <ChromeReviewBar
                      count={cartItems.reduce((s, i) => s + Number(i.qty || 0), 0)}
                      amount={invoiceCalculations.netTotal}
                      onReview={handleReview}
                    />
                  </ChromeBottom>
                    ) : null}
                </ChromeLayout>
              </View>
            );
          }}
        </Formik>

        <CustomAlert
          visible={alertConfig.visible && !reviewVisible && !autoMode}
          stacked={alertConfig.stacked}
          title={alertConfig.title}
          message={alertConfig.message}
          type={alertConfig.type}
          actions={alertConfig.actions}
          onDismiss={() => setAlertConfig({ ...alertConfig, visible: false })}
        />
      </SafeAreaView>

      <InvoiceReviewModal
        editDraft={voiceDraft || currentVoiceDraft(formikRef.current?.values || initialValues)}
        onCapture={result => {
          if (confirming.current) return;
          const channel = route.params?.draftChannel;
          DeviceEventEmitter.emit(channel || 'draftItems:' + route.key, result);
          if (voiceDraft && channel) navigation.goBack();
          else setReviewVisible(false);
        }}
        voiceDraft={voiceDraft}
        visible={reviewVisible}
        onClose={() => {
          if (confirming.current) return;
          if (voiceDraft) navigation.goBack();
          else setReviewVisible(false);
        }}
        saving={savingReview}
        onConfirm={confirmReview}
        alert={alertConfig.visible && (
          <CustomAlert inline {...alertConfig}
            onDismiss={() => permissionDenied ? navigation.goBack() : setAlertConfig(prev => ({ ...prev, visible: false }))}
          />
        )}
        formValues={formikRef.current?.values || initialValues}
        cartItems={
          invoiceCalculations.computedItems?.length
            ? invoiceCalculations.computedItems
            : cartItems
        }
        invoiceCalculations={invoiceCalculations}
        invoiceNumber={
          isEditMode
            ? existingInvoice?.invoiceNumber
            : voiceDraft?.invoiceNumber || nextInvoiceNo || 'Loading...'
        }
        invoiceDate={
          isEditMode && existingInvoice?.invoiceDate
            ? new Date(existingInvoice.invoiceDate)
            : voiceDraft?.invoiceDate ? new Date(voiceDraft.invoiceDate) : new Date()
        }
        storedata={
          Object.keys(afterStoredata).length > 0
            ? {
                ...afterStoredata,
                settings: {
                  ...afterStoredata.settings,
                  ...storedata?.settings,
                },
              }
            : storedata
        }
        isGstInvoice={isGstInvoice}
        isMrpEnabled={isMrpEnabled}
        isNetRateEnabled={isNetRateEnabled}
        payment={{
          paid: payment.paid,
          due: payment.due,
          status: payment.status,
        }}
      />

      <ItemEditSheet
        ref={itemEditRef}
        gst={isGstInvoice}
        onUpdate={onItemSheetUpdate}
        onRemove={original => {
          setCartItems(prev => prev.filter(i => !sameItem(i, original)));
          hasUserEditedPaid.current = false;
        }}
      />

      {ready && (
        <>
          <DiscountBottomSheet
            ref={discountSheetRef}
            discount={discount}
            setDiscount={setDiscount}
            currentTotal={invoiceCalculations.grandTotalRaw || 0}
          />

          <AddInvoiceRemarksBottomSheet
            ref={remarksSheetRef}
            onSaveInvoice={remarks => {
              setInvoiceRemarks(remarks);
              remarksSheetRef.current?.close?.();
            }}
          />
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  inputRow: {
    paddingHorizontal: 16,
  },
  invoiceNumber: { fontSize: 15, fontWeight: '700', letterSpacing: 0.2 },
  input: { fontSize: 14 },
  dropdown: {
    position: 'absolute',
    zIndex: 1000,
    elevation: 10,
    borderRadius: 12,
    backgroundColor: '#fff',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    maxHeight: Math.min(screenHeight * 0.35, 300),
  },
  dropdownSurface: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  dropdownItemMain: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  dropdownItemContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    marginHorizontal: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  customerInfo: {
    marginHorizontal: 12,
  },
  customerName: {},
  customerMobile: {
    color: '#444',
    marginLeft: 4,
  },
  customerAddress: {
    color: '#777',
    marginLeft: 4,
    fontStyle: 'italic',
  },
  dropdownList: {
    maxHeight: Math.min(screenHeight * 0.35, 260),
  },
  previewContainer: {
    flex: 1,
    marginHorizontal: 8,
    marginTop: 4,
    marginBottom: 6,
    elevation: 2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelButton: {
    flex: 1,
  },
  createButton: {
    flex: 2,
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pillFilled: { backgroundColor: '#E8F1FD', borderColor: '#E8F1FD' },
  pillText: { fontSize: 13, fontWeight: '700' },
  amountRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { fontSize: 15, fontWeight: '700' },
  mutedLabel: { fontSize: 14, fontWeight: '600', color: '#4B5563' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // Match the input padding and its one-point border.
  amountInset: { paddingRight: 13 },
  receivedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '48%',
    height: 44,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    backgroundColor: '#F5F8FD',
  },
  receivedInput: { textAlign: 'right', fontSize: 15, fontWeight: '700', color: '#111827', padding: 0 },
  dueRow: { backgroundColor: '#E8F1FD', borderRadius: 12, paddingLeft: 12, paddingRight: 13, paddingVertical: 14 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  footerLabel: { fontSize: 12, color: '#6B7280' },
  footerAmount: { fontSize: 20, fontWeight: '700' },
  footerButton: { flex: 1, borderRadius: 14 },
});
