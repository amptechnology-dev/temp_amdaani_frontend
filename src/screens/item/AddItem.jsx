import Segmented from '../../components/ItemSegmented';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { generateBatchNumber } from '../../utils/batchNumber';
import { itemTypeOf, typedProduct } from '../../utils/itemType';
import { loadItemForEdit, productPrefill } from '../../utils/itemEditor';
import { TourTarget } from '../../components/TourTarget';
import React, {
  useState,
  useCallback,
  useMemo,
  useRef,
  useEffect,
} from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Text,
  useTheme,
  Icon,
  IconButton,
  Button,
  TextInput,
  Divider,
  ActivityIndicator,
  ThemeProvider,
  Switch,
} from 'react-native-paper';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  ToastAndroid,
  TouchableOpacity,
  View,
  Platform,
  Keyboard,
  InteractionManager,
  LayoutAnimation,
  UIManager,
  Text as RNText,
} from 'react-native';
import { Formik } from 'formik';
import * as Yup from 'yup';
import {
  itemValidationSchema as validationSchema,
  itemSaveError,
  requiredItemFieldsReady,
} from '../../utils/itemValidation';
import Toast from 'react-native-toast-message';
import Navbar from '../../components/Navbar';
import BarcodePreview from './BarcodePreview';
import ProductBatches from './ProductBatches';
import {createItem} from '../../utils/createItem';
import {batchErrors, openingBatchRows, initialBatch, withProductBatches} from '../../utils/productBatches';
import BarcodeScannerModal from '../../components/BarcodeScannerModal';
import { normalizeBarcode } from '../../utils/barcode';
import UnitSelectorBottomSheet from '../../components/BottomSheet/UnitSelectorBottomSheet';
import CategorySelectorBottomSheet from '../../components/BottomSheet/CategorySelectorBottomSheet';
import AddCategoryBottomSheet from '../../components/BottomSheet/AddCategoryBottomSheet';
import TaxSelectorBottomSheet from '../../components/BottomSheet/TaxSelectorBottomSheet';
import { useBottomSheet } from '../../hook/useBottomSheet';
import unitsData from '../../assets/data/units.json';
import categoriesData from '../../assets/data/categories.json';
import DiscountTypeSelectorBottomSheet from '../../components/BottomSheet/DiscountTypeSelectorBottomSheet';
import TaxRateSelectorBottomSheet from '../../components/BottomSheet/TaxRateSelectorBottomSheet';
import BaseBottomSheet from '../../components/BottomSheet/BaseBottomSheet';
import AdjustStockBottomSheet from '../../components/BottomSheet/AdjustStocksBottmSheet';
import SelectStockReasonBottomSheet from '../../components/BottomSheet/SelectStockReasonBottomSheet';
import { useNavigation, useRoute } from '@react-navigation/native';
import api from '../../utils/api';
import HsnCodeSelectorBottomSheet from '../../components/BottomSheet/HsnCodeSelectorBottomSheet';
import AddHsnCodeBottomSheet from '../../components/BottomSheet/HsnCodeCreateBottomSheet';
import { useAuth, permissions } from '../../context/AuthContext';
import CustomAlert from '../../components/CustomAlert';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
//import { useAuth, permissions } from '../../context/AuthContext';

// Validation Schema
const serviceSchema = validationSchema.omit(['batchNo', 'mfgDate', 'expiryDate']);
const openingStockSchema = Yup.object().shape({
  openingStock: Yup.number()
    .typeError('Opening stock must be a number')
    .integer('Opening stock must be an integer')
    .positive('Opening stock must be greater than 0')
    .required('Opening stock is required'),
  value: Yup.number()
    .typeError('Value must be a number')
    .positive('Value must be greater than 0')
    .required('Value is required'),
});

if (Platform.OS === 'android') {
  UIManager.setLayoutAnimationEnabledExperimental?.(true);
}

const PURPLE = '#C4B5FD';

// Keep the card mounted so each change starts at its current displayed height.
function PricingCard({children}) {
  const height = useSharedValue(-1);
  const measured = useRef(null);
  const frame = useAnimatedStyle(() => ({
    height: height.value < 0 ? undefined : height.value,
  }));
  function measure({nativeEvent: {layout}}) {
    if (layout.height <= 0 || measured.current === layout.height) return;
    height.value = measured.current == null
      ? layout.height
      : withTiming(layout.height, {
          duration: 320,
          easing: Easing.bezier(0.22, 0.68, 0.24, 1),
        });
    measured.current = layout.height;
  }
  return (
    <View style={styles.card}>
      <Reanimated.View style={[{overflow:'hidden'}, frame]}>
        <View style={{flexShrink:0}} onLayout={measure}>{children}</View>
      </Reanimated.View>
    </View>
  );
}



const requiredLabel = text => (
  <RNText>
    {text}
    <RNText style={{ color: '#DC2626' }}> *</RNText>
  </RNText>
);

const FieldError = ({ msg }) => {
  const theme = useTheme();
  return msg ? (
    <Text style={[styles.errorText, { color: theme.colors.error }]}>{msg}</Text>
  ) : null;
};

const AddItem = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const itemToEdit = route.params?.item || null;
  const scannedBarcode = String(route.params?.barcode ?? '').trim();
  const draftName = route.params?.name || '';
  const draftPrice = route.params?.voicePrice;
  const draftUnit = route.params?.draftUnit;

  const isEditMode = Boolean(itemToEdit);
  const { authState, isStockEnabled, isBatchTrackingEnabled, hasPermission } =
    useAuth();
  const storedata = authState?.user?.store;
  const isBatchNumberEnabled =
    authState?.user?.store?.settings?.batchNumberTracking === true;
  const showBarcodeFields = isBatchTrackingEnabled || !!scannedBarcode;

  const theme = useTheme();
  const formikRef = useRef(null);
  const barcodeRequestRef = useRef(false);
  const [isGeneratingBarcode, setIsGeneratingBarcode] = useState(false);
  const [barcodeError, setBarcodeError] = useState('');
  const [itemDatePicker, setItemDatePicker] = useState(null);
  const [serverError, setServerError] = useState(null);

  const dropdownGroup = useRef(null);
  const [showCategory, setShowCategory] = useState(false);
  const [showBarcode, setShowBarcode] = useState(null);
  const [showStock, setShowStock] = useState(false);
  const [showPurchaseDiscount, setShowPurchaseDiscount] = useState(null);
  const [showMrpOnBill, setShowMrpOnBill] = useState(false);
  const [itemType, setItemType] = useState(() => itemTypeOf(itemToEdit || route.params));
  const [scannerVisible, setScannerVisible] = useState(!!route.params?.scanOnOpen);

  // Bottom Sheet Hooks
  const unitSheet = useBottomSheet();
  const categorySheet = useBottomSheet();
  const hsnBottomSheet = useBottomSheet();
  const addCategorySheet = useBottomSheet();
  const addHsnSheet = useBottomSheet();
  const taxOptionSheet = useBottomSheet();
  const discountTypeSheet = useBottomSheet();
  const taxRateSheet = useBottomSheet();
  const purchaseRateSheet = useBottomSheet();
  const adjustSheetRef = useRef(null);
  const reasonSheetRef = useRef(null);
  const [showOpeningStockInline, setShowOpeningStockInline] = useState(false);
  const [selectedReason, setSelectedReason] = useState(null);
  const [actionType, setActionType] = useState('add');

  const { isMrpEnabled, updateAuthState } = {
    isMrpEnabled: undefined,
    updateAuthState: undefined,
    ...useAuth(),
  };

  const [batchRows, setBatchRows] = useState([]);
  const [batchSubmitted, setBatchSubmitted] = useState(false);
  const savedBatches = useRef(null);
  const [batchLoadFailed, setBatchLoadFailed] = useState(false);
  const [batchRetry, setBatchRetry] = useState(0);
  const canBatch = itemType === 'product' &&
    (isBatchTrackingEnabled || isBatchNumberEnabled);
  const batching = canBatch && batchRows.length > 0;
  const formSchema = useMemo(() => {
    if (batching) return validationSchema.pick(['itemName', 'selectedUnit', 'selectedCategory', 'hsnCode', 'itemCode']);
    const base = itemType === 'service' ? serviceSchema : validationSchema;
    return isMrpEnabled ? base.shape({mrp: base.fields.mrp.required('MRP is required')}) : base;
  }, [itemType, isMrpEnabled, batching]);

  const defaultTaxOption = useMemo(
    () => ({
      id: 'without_tax',
      label: 'Exclude Tax',
      description: 'Price excludes taxes (tax will be added)',
      icon: 'minus-circle-outline',
    }),
    [],
  );

  const defaultDiscountType = useMemo(
    () => ({
      id: 'amount',
      label: 'Amount',
      description: 'Discount as fixed amount off the sales price',
      icon: 'currency-inr',
      symbol: '₹',
    }),
    [],
  );

  const [categories, setCategories] = useState(categoriesData.categories);
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [cancelPressedOnce, setCancelPressedOnce] = useState(false);
  const [categoryToEdit, setCategoryToEdit] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [categoryRefreshKey, setCategoryRefreshKey] = useState(0);
  const [refreshKey, setRefreshKey] = useState(Date.now());
  const [selectedHsnCode, setSelectedHsnCode] = useState(null);
  const [hsnCodeRefreshKey, setHsnCodeRefreshKey] = useState(0);
  const [alertVisible, setAlertVisible] = useState(false);
  const [sheetsReady, setSheetsReady] = useState(false);
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() =>
      setSheetsReady(true),
    );
    return () => task.cancel();
  }, []);
  const [isFetchingProduct, setIsFetchingProduct] = useState(isEditMode);
  const [openingStockErrors, setOpeningStockErrors] = useState({});
  const [openingStockTouched, setOpeningStockTouched] = useState({
    openingStock: false,
    value: false,
  });

  const { units } = unitsData;

  const mapUnitFromItem = useCallback(
    unitValue => {
      if (!unitValue) return null;
      if (typeof unitValue === 'object' && unitValue.name) {
        return (
          units.find(
            u => u.name?.toLowerCase() === unitValue.name?.toLowerCase(),
          ) || null
        );
      }
      if (typeof unitValue === 'string') {
        return (
          units.find(u => u.name?.toLowerCase() === unitValue.toLowerCase()) ||
          null
        );
      }
      return null;
    },
    [units],
  );

  const mapCategoryFromItem = useCallback(
    categoryValue => {
      if (!categoryValue) return null;
      if (typeof categoryValue === 'object' && (categoryValue._id || categoryValue.id)) {
        return categoryValue;
      }
      if (typeof categoryValue === 'string') {
        return categories.find(c => c._id === categoryValue) || {_id: categoryValue, name: 'Selected category'};
      }
      return null;
    },
    [categories],
  );

  //console.log('mrp--->', isMrpEnabled);

  const mapTaxFromItem = useCallback(
    gstRate => {
      if (!gstRate || Number(gstRate) <= 0) {
        return {
          taxOption: defaultTaxOption,
          taxRate: null,
        };
      }
      return {
        taxOption: {
          id: 'with_tax',
          label: 'Include Tax',
          description: 'Price includes/applies tax',
          icon: 'check-decagram',
        },
        taxRate: {
          rate: Number(gstRate),
          label: `${gstRate}% GST`,
        },
      };
    },
    [defaultTaxOption],
  );

  const validateOpeningStockValues = (stockStr, valueStr, isEdit = false) => {
    const errors = {};

    const hasStock =
      stockStr !== '' && stockStr !== undefined && stockStr !== null;
    const hasValue =
      valueStr !== '' && valueStr !== undefined && valueStr !== null;

    // Asymmetric rule:
    // - Quantity alone is fine (value is optional in that case).
    // - Value alone is NOT fine — quantity becomes required.
    if (hasValue && !hasStock) {
      errors.openingStock =
        'Opening stock quantity is required when value is entered';
    }

    if (hasStock) {
      const num = Number(stockStr);
      if (isNaN(num)) {
        errors.openingStock = 'Opening stock must be a number';
      } else if (isEdit) {
        // Edit mode: 0 is allowed (e.g. correcting stock down to zero)
        if (num < 0) {
          errors.openingStock = 'Opening stock cannot be negative';
        }
      } else {
        // Add mode: 0 doesn't make sense, must be a positive quantity
        if (num <= 0) {
          errors.openingStock = 'Opening stock must be greater than 0';
        }
      }
    }

    if (hasValue) {
      const num = Number(valueStr);
      if (isNaN(num)) {
        errors.value = 'Value must be a number';
      } else if (num < 0) {
        errors.value = 'Value cannot be negative';
      }
    }

    return errors;
  };

  // Initial Form Values (Add vs Edit)
  const initialValues = useMemo(() => {
    const unitMapped = mapUnitFromItem(itemToEdit?.unit || draftUnit);
    const categoryMapped = itemToEdit?.category
      ? mapCategoryFromItem(itemToEdit.category)
      : null;

    const taxOption = itemToEdit?.isTaxInclusive
      ? {
          id: 'with_tax',
          label: 'Include Tax',
          description: 'Price includes/applies tax',
          icon: 'check-decagram',
        }
      : defaultTaxOption;

    const taxRate =
      itemToEdit?.gstRate && Number(itemToEdit.gstRate) > 0
        ? {
            rate: Number(itemToEdit.gstRate),
            label: `${itemToEdit.gstRate}% GST`,
          }
        : null;

    const savedDiscountType = itemToEdit?.discountType ?? 'amount';
    const savedDiscountPercentage = Number(itemToEdit?.discountPercentage ?? 0);
    const savedDiscountPrice = Number(itemToEdit?.discountPrice ?? 0);

    const discountPriceDisplay =
      savedDiscountType === 'percentage'
        ? savedDiscountPercentage > 0
          ? String(savedDiscountPercentage)
          : ''
        : savedDiscountPrice > 0
        ? String(savedDiscountPrice)
        : '';

    const selectedDiscountType =
      savedDiscountType === 'percentage'
        ? {
            id: 'percentage',
            label: 'Percentage',
            icon: 'percent',
            symbol: '%',
          }
        : defaultDiscountType;

    const savedPurchaseDiscountType =
      itemToEdit?.purchaseDiscountType ?? 'amount';
    const savedPurchaseDiscountPercentage = Number(
      itemToEdit?.purchaseDiscountPercentage ?? 0,
    );

    return {
      itemName: itemToEdit?.name || draftName,
      itemCode: itemToEdit?.sku || '',
      batchNo: String(
        itemToEdit?.openingBatch?.batchNo ?? itemToEdit?.batchNo ?? '',
      ),
      barcodes:
        itemToEdit?.barcodes || (scannedBarcode ? [scannedBarcode] : []),
      mfgDate: (
        itemToEdit?.openingBatch?.mfgDate ||
        itemToEdit?.mfgDate ||
        ''
      ).slice(0, 10),
      expiryDate: (
        itemToEdit?.openingBatch?.expiryDate ||
        itemToEdit?.expiryDate ||
        ''
      ).slice(0, 10),
      hsnCode: itemToEdit?.hsn || '',
      salesPrice: itemToEdit?.sellingPrice
        ? String(itemToEdit.sellingPrice)
        : itemToEdit?.price
        ? String(itemToEdit.price)
        : !itemToEdit && draftPrice > 0
        ? String(draftPrice)
        : '',
      purchasePrice: itemToEdit?.costPrice ? String(itemToEdit.costPrice) : '',
      mrp: itemToEdit?.mrp ? String(itemToEdit.mrp) : '',
      selectedUnit: unitMapped,
      selectedCategory: categoryMapped,
      selectedTaxOption: taxOption,
      isPurchaseTaxInclusive: itemToEdit?.isPurchaseTaxInclusive === true,
      selectedTaxRate: taxRate,
      selectedPurchaseTaxRate: itemToEdit?.purchaseGstRate != null
        ? {rate: Number(itemToEdit.purchaseGstRate), label: itemToEdit.purchaseGstRate + '% GST'}
        : taxRate,
      discountPrice: discountPriceDisplay,
      selectedDiscountType,
      discountType: savedDiscountType,
      discountPercentage: savedDiscountPercentage,
      purchaseDiscountType: savedPurchaseDiscountType,
      purchaseDiscount: itemToEdit?.purchaseDiscount ?? itemToEdit?.purchaseDiscountPrice ?? 0,
      purchaseDiscountPercentage: savedPurchaseDiscountPercentage,
    };
  }, [
    itemToEdit,
    scannedBarcode,
    draftName,
    draftPrice,
    draftUnit,
    mapUnitFromItem,
    mapCategoryFromItem,
    defaultTaxOption,
    defaultDiscountType,
  ]);

  const handleAddNewHsnCode = useCallback(() => {
    hsnBottomSheet.close();
    addHsnSheet.expand();
  }, [hsnBottomSheet, addHsnSheet]);

  const handleCreateHsnCode = useCallback(
    newHsnRes => {
      // Normalize — AddHsnCodeBottomSheet passes res.data, but guard
      // against a double-wrapped shape just in case.
      const newHsn = newHsnRes?.code ? newHsnRes : newHsnRes?.data ?? newHsnRes;

      addHsnSheet.close();

      if (!newHsn || !newHsn.code) {
        console.warn(
          'handleCreateHsnCode: unexpected payload shape',
          newHsnRes,
        );
        Toast.show({
          type: 'error',
          text1: 'Something went wrong',
          text2: 'Could not select the new HSN code.',
        });
        return;
      }

      if (formikRef.current) {
        const { setFieldValue, setFieldTouched, setFieldError } =
          formikRef.current;

        setSelectedHsnCode(newHsn);
        setFieldValue('hsnCode', newHsn.code);
        setFieldValue('selectedPurchaseTaxRate', newHsn.gstRate == null ? null : {rate: Number(newHsn.gstRate), label: newHsn.gstRate + '% GST'});

        if (newHsn.gstRate && Number(newHsn.gstRate) > 0) {
          setFieldValue('selectedTaxRate', {
            rate: Number(newHsn.gstRate),
            label: `${newHsn.gstRate}% GST`,
          });
        } else {
          setFieldValue('selectedTaxRate', null);
        }

        // Clear any stale touched/error so the field renders cleanly right away
        setTimeout(() => {
          setFieldTouched('hsnCode', true);
          setFieldError('hsnCode', undefined);
        }, 0);
      }

      setHsnCodeRefreshKey(Date.now());

      Toast.show({
        type: 'success',
        text1: 'HSN code created',
        text2: `${newHsn.code} selected for this item`,
      });
    },
    [addHsnSheet],
  );

  const handleUpdateCategory = useCallback(
    updatedCategory => {
      if (!updatedCategory || !updatedCategory._id) {
        console.warn(
          'handleUpdateCategory: unexpected payload shape',
          updatedCategory,
        );
        Toast.show({
          type: 'error',
          text1: 'Something went wrong',
          text2: 'Could not update category.',
        });
        return;
      }

      setCategories(prev =>
        prev.map(cat =>
          cat._id === updatedCategory._id ? updatedCategory : cat,
        ),
      );

      // If the category being edited is the one currently selected on the form,
      // keep the form in sync with the new name/details.
      if (formikRef.current) {
        const currentSelected = formikRef.current.values?.selectedCategory;
        if (currentSelected?._id === updatedCategory._id) {
          formikRef.current.setFieldValue('selectedCategory', updatedCategory);
        }
      }

      setCategoryRefreshKey(prev => prev + 1);
      categorySheet.expand();
      addCategorySheet.close();
      setCategoryToEdit(null);

      Toast.show({ type: 'success', text1: 'Category updated successfully!' });
    },
    [categorySheet, addCategorySheet],
  );

  const handleSelect = ({ field, value, helpers, closeFn, extra }) => {
    const { setFieldValue, setFieldTouched, setFieldError } = helpers;
    setFieldValue(field, value);
    setTimeout(() => {
      setFieldTouched(field, true);
      setFieldError(field, undefined);
    }, 0);
    if (extra) extra(helpers, value);
    closeFn?.();
  };

  const handleCreateCategory = useCallback((newCategory, setFieldValue) => {
    if (!newCategory || !newCategory._id) {
      console.warn(
        'handleCreateCategory: unexpected payload shape',
        newCategory,
      );
      Toast.show({
        type: 'error',
        text1: 'Something went wrong',
        text2: 'Could not select the new category.',
      });
      return;
    }

    setCategories(prev => [...prev, newCategory]);
    setSelectedCategory(newCategory);
    setFieldValue('selectedCategory', newCategory);

    Toast.show({
      type: 'success',
      text1: 'Success',
      text2: 'Category created and selected successfully!',
    });
  }, []);

  const handleGenerateBarcode = async () => {
    if (!isBatchTrackingEnabled || barcodeRequestRef.current || isTransitioning)
      return;
    barcodeRequestRef.current = true;
    setIsGeneratingBarcode(true);
    setBarcodeError('');
    try {
      const response = await api.get('/batch/generate-barcode');
      const barcode = response?.data?.barcode;
      if (
        !response?.success ||
        typeof barcode !== 'string' ||
        !barcode.trim()
      ) {
        throw new Error(
          response?.message || 'No barcode was returned. Please try again.',
        );
      }
      const existing = formikRef.current?.values.barcodes || [];
      formikRef.current?.setFieldValue('barcodes', [
        barcode.trim(),
        ...existing.slice(1),
      ]);
    } catch (error) {
      setBarcodeError(
        error.response?.data?.message ||
          error.message ||
          'Could not generate barcode. Please try again.',
      );
    } finally {
      barcodeRequestRef.current = false;
      setIsGeneratingBarcode(false);
    }
  };

  const handleSubmitForm = async (
    values,
    { resetForm, setSubmitting, setErrors },
  ) => {
    if (barcodeRequestRef.current) {
      setSubmitting(false);
      return;
    }
    try {
      setIsTransitioning(true);
      setServerError(null);
      if (batching) {
        setBatchSubmitted(true);
        const invalid = batchErrors(batchRows, isMrpEnabled).findIndex(row => Object.keys(row).length);
        if (invalid >= 0) {
          Toast.show({type:'error', text1:'Check batch ' + (invalid + 1), text2:'Correct the highlighted fields.'});
          return;
        }
      }

      const salesPrice = Number(values.salesPrice) || 0;
      const purchasePrice = Number(values.purchasePrice) || 0;
      const inputDiscount = Number(values.discountPrice) || 0;

      const discountTypeId = values.selectedDiscountType?.id ?? 'amount';

      let discountValue = 0;
      let discountPercentage = 0;

      if (discountTypeId === 'percentage') {
        discountPercentage = inputDiscount;
        discountValue = parseFloat(
          ((salesPrice * inputDiscount) / 100).toFixed(2),
        );
      } else {
        discountValue = inputDiscount;
        discountPercentage =
          salesPrice > 0
            ? parseFloat(((inputDiscount / salesPrice) * 100).toFixed(4))
            : 0;
      }

      const purchaseDiscountType = values.purchaseDiscountType ?? 'amount';
      const purchaseDiscountPercentage =
        purchaseDiscountType === 'percentage' ? Number(values.purchaseDiscountPercentage) || 0 : 0;

      const payload = {
        name: values.itemName,
        unit: values.selectedUnit?.name || values.selectedUnit || '',
        category:
          values.selectedCategory?._id || values.selectedCategory?.id || '',
        sku: values.itemCode,
        barcodes: [
          ...new Set(
            (values.barcodes || [])
              .map(code => String(code).trim())
              .filter(Boolean),
          ),
        ],
        ...((isBatchTrackingEnabled || isBatchNumberEnabled) &&
            (isEditMode || values.batchNo.trim() || values.mfgDate || values.expiryDate)
          ? {
              ...((isEditMode || values.batchNo.trim()) ? {batchNo: values.batchNo.trim()} : {}),
              mfgDate: values.mfgDate || null,
              expiryDate: values.expiryDate || null,
            }
          : {}),
        hsn: values.hsnCode,
        sellingPrice: salesPrice,
        costPrice: purchasePrice,
        ...(isMrpEnabled ? { mrp: Number(values.mrp) || 0 } : {}),
        discountPrice: discountValue,
        discountType: discountTypeId,
        discountPercentage: discountPercentage,

        purchaseDiscountType,
        purchaseDiscountPercentage,

        gstRate: Number(values.selectedTaxRate?.rate) || 0,
        purchaseGstRate: Number(values.selectedPurchaseTaxRate?.rate) || 0,
        purchaseDiscount: purchaseDiscountType === 'amount' ? Number(values.purchaseDiscount) || 0 : Number((purchasePrice * purchaseDiscountPercentage / 100).toFixed(2)),
        isTaxInclusive: values.selectedTaxOption?.id === 'with_tax',
        isPurchaseTaxInclusive: values.isPurchaseTaxInclusive,
      };
      const stockErrors = validateOpeningStockValues(
        openingStockValues.openingStock,
        openingStockValues.value,
        isEditMode,
      );

      if (!batching && itemType !== 'service' && Object.keys(stockErrors).length > 0) {
        setOpeningStockErrors(stockErrors);
        setOpeningStockTouched({ openingStock: true, value: true });
        setIsTransitioning(false);
        setSubmitting(false);
        Toast.show({
          type: 'error',
          text1: 'Fix opening stock',
          text2: 'Opening stock quantity and value must be entered together.',
        });
        return; // stop submission, don't call the API
      }

      const hasOpeningStock =
        openingStockValues.openingStock !== '' &&
        openingStockValues.openingStock !== undefined &&
        openingStockValues.openingStock !== null;

      const hasOpeningValue =
        openingStockValues.value !== '' &&
        openingStockValues.value !== undefined &&
        openingStockValues.value !== null;

      if (hasOpeningStock || hasOpeningValue) {
        payload.openingStock = hasOpeningStock
          ? Number(openingStockValues.openingStock)
          : 0;
        payload.value = hasOpeningValue ? Number(openingStockValues.value) : 0;
      }

      //console.log('hasOpeningStock:', hasOpeningStock);
      //console.log('hasOpeningValue:', hasOpeningValue);

      //console.log('openingStockValues:', openingStockValues);
      // console.log('opeing stock :', openingStockValues);

      // If the user touched either field, send both together so the
      // backend always receives a consistent pair (never a partial update).
      if (hasOpeningStock) {
        payload.openingStock = hasOpeningStock
          ? Number(openingStockValues.openingStock)
          : 0;
        payload.value = hasOpeningValue ? Number(openingStockValues.value) : 0;
      } else {
        payload.openingStock = 0;
      }

      if (hasOpeningValue) {
        payload.openingStock = hasOpeningStock
          ? Number(openingStockValues.openingStock)
          : 0;
        payload.value = hasOpeningValue ? Number(openingStockValues.value) : 0;
      } else {
        payload.value = 0;
      }

      const productPayload = typedProduct(
        batching ? withProductBatches(payload, batchRows, isMrpEnabled) : payload, itemType,
      );

      if (isEditMode) {
        const id = itemToEdit.id || itemToEdit._id;
        if (canBatch && !batching && !hasOpeningStock && !hasOpeningValue) {
          delete productPayload.openingStock;
          delete productPayload.value;
        }
        if (batching) {
          productPayload.barcodes = payload.barcodes;
          // An unrelated edit must not post stock again.
          if (batchRows === savedBatches.current) delete productPayload.batches;
        }
        const response = await api.put(`/product/id/${id}`, productPayload);
        if (!response?.success)
          throw new Error(response?.message || 'Could not update item');
        if (batching) savedBatches.current = batchRows;

        Toast.show({
          type: 'success',
          text1: 'Success',
          text2: 'Item updated successfully!',
        });

        if (route.params?.onDraftItemUpdated) {
          route.params.onDraftItemUpdated({...productPayload, ...response.data, _id: id});
          navigation.pop();
          return;
        }

        resetForm({
          values: {
            ...values,
            itemName: payload.name,
            itemCode: payload.sku,
            barcodes: payload.barcodes,
            batchNo: payload.batchNo ?? values.batchNo,
            mfgDate: values.mfgDate,
            expiryDate: values.expiryDate,
            hsnCode: payload.hsn,
            salesPrice: String(payload.sellingPrice),
            purchasePrice: String(payload.costPrice),
            selectedUnit: values.selectedUnit,
            selectedCategory: values.selectedCategory,
            selectedTaxOption: values.selectedTaxOption,
            selectedTaxRate: values.selectedTaxRate,
            selectedPurchaseTaxRate: values.selectedPurchaseTaxRate,
            isPurchaseTaxInclusive: values.isPurchaseTaxInclusive,
            purchaseDiscount: values.purchaseDiscount,
            discountPrice: inputDiscount > 0 ? String(inputDiscount) : '',
            selectedDiscountType: values.selectedDiscountType,
            discountType: discountTypeId,
            discountPercentage: discountPercentage,
            purchaseDiscountType,
            purchaseDiscountPercentage,
          },
        });
      } else {
        const response = await createItem(api, productPayload);
        if (!response?.success) throw new Error(response?.message || 'Could not add item');
        const newItem = {type: itemType, ...response.data};

        Toast.show({
          type: 'success',
          text1: 'Success',
          text2: 'Item added successfully!',
        });

        if (
          route.params?.onItemCreated &&
          typeof route.params.onItemCreated === 'function'
        ) {
          route.params.onItemCreated(newItem);
          navigation.pop();
          return;
        }

        const { routes, index } = navigation.getState();
        const previous = routes[index - 1];
        const tabs = previous?.state;
        if (previous?.name === 'Itemlist' || tabs?.routes?.[tabs.index]?.name === 'Item') {
          navigation.goBack();
        } else {
          navigation.replace('Itemlist');
        }
      }
    } catch (error) {
      const { message, fields } = itemSaveError(error);
      const isDuplicate =
        message.toLowerCase().includes('already exists') ||
        message.toLowerCase().includes('duplicate') ||
        error?.status === 409 ||
        error?.code === 11000;

      setServerError(message);

      if (isDuplicate) {
        setErrors({
          itemName: 'An item with this name already exists',
        });
      } else {
        setErrors(fields);
      }

      Toast.show({ type: 'error', text1: 'Failed', text2: message });
    } finally {
      setSubmitting(false);
      setIsTransitioning(false);
    }
  };

  // Display helpers
  const getUnitText = unit => (unit ? `${unit.name} (${unit.symbol})` : '');
  const getCategoryText = cat => (cat ? cat.name : '');
  const getTaxRateText = rate =>
    rate ? `${rate.rate}% ${rate.label.includes('IGST') ? 'IGST' : 'GST'}` : '';

  const productId = itemToEdit?.id || itemToEdit?._id;

  // Opening stock state — starts empty; useEffect below populates it in edit mode
  const [openingStockValues, setOpeningStockValues] = useState({
    openingStock: '',
    value: '',
  });
  const [unitPrice, setUnitPrice] = useState(null);
  const [asOfDate, setAsOfDate] = useState(new Date());
  const [showAsOfPicker, setShowAsOfPicker] = useState(false);
  const [showLowStock, setShowLowStock] = useState(false);
  const [lowStockQty, setLowStockQty] = useState('');

  const { openingStock: stockQty, value: stockValue } = openingStockValues;
  const shownUnitPrice =
    unitPrice ??
    (Number(stockQty) > 0 && stockValue !== ''
      ? String(Number((Number(stockValue) / Number(stockQty)).toFixed(2)))
      : '');

  useEffect(() => {
    if (stockQty === '' && stockValue === '') setUnitPrice(null);
  }, [stockQty, stockValue]);

  const updateStock = (qty, price) => {
    const value =
      price === ''
        ? ''
        : qty === ''
        ? price
        : String(Number((Number(qty) * Number(price)).toFixed(2)));
    const next = { openingStock: qty, value };
    setShowStock(true);
    setUnitPrice(price);
    setOpeningStockValues(next);
    setOpeningStockErrors(validateOpeningStockValues(qty, value, isEditMode));
  };

  // ─── Fetch fresh product data in edit mode to prefill opening stock ──────────
  useEffect(() => {
    if (!isEditMode || !productId) return;

    let active = true;
    const initial = formikRef.current?.values;
    const fetchProduct = async () => {
      try {
        setIsFetchingProduct(true);
        const response = await loadItemForEdit(
          productId,
          route.params?.editRequest,
        );
        if (!active) return;
        const data = response?.data?.data || response?.data;
        if (data?.type) setItemType(itemTypeOf(data));
        if (initial && formikRef.current) {
          // Apply all untouched fields together, with a single validation pass.
          formikRef.current.setValues(current =>
            productPrefill(
              data,
              initial,
              current,
              isMrpEnabled,
              barcodeRequestRef.current,
            ),
          );
        }

        if ((isBatchTrackingEnabled || isBatchNumberEnabled) && data?.type !== 'service') {
          const result = await api.get('/batch/product/' + encodeURIComponent(productId), {
            params: { all: true },
          });
          if (!active) return;
          if (!result?.success || !Array.isArray(result.data)) throw new Error('Could not load batches');
          const rows = openingBatchRows(data, result.data);
          if (result.data.length && !rows.length) {
            // Do not turn live receipt stock into new opening stock.
            setOpeningStockValues({openingStock: '', value: ''});
          }
          savedBatches.current = rows;
          setBatchRows(rows);
          setBatchLoadFailed(false);
          if (rows.length || result.data.length) return;
        }
        const fyStock = data?.financialYearStock;
        if (fyStock) {
          setOpeningStockValues({
            openingStock: fyStock.stock > 0 ? String(fyStock.stock) : '',
            value: fyStock.value > 0 ? String(fyStock.value) : '',
          });
        }
      } catch (err) {
        if (active && (isBatchTrackingEnabled || isBatchNumberEnabled)) setBatchLoadFailed(true);
        console.warn('Failed to fetch product for opening stock prefill:', err);
      } finally {
        if (active) setIsFetchingProduct(false);
      }
    };

    fetchProduct();
    return () => {
      active = false;
    };
  }, [isEditMode, productId, isMrpEnabled, route.params?.editRequest, isBatchNumberEnabled, isBatchTrackingEnabled, batchRetry]);
  // ─────────────────────────────────────────────────────────────────────────────

  const openStockAdjustmentScreen = useCallback(() => {
    const baseCurrentStock = Number(itemToEdit?.currentStock || 0);

    // If the user has edited Opening Stock in this session (but not yet saved),
    // reflect that change optimistically so StockTransactionScreen shows the
    // correct starting point.
    const editedOpeningStock =
      openingStockValues.openingStock !== '' &&
      openingStockValues.openingStock !== undefined &&
      openingStockValues.openingStock !== null
        ? Number(openingStockValues.openingStock)
        : null;

    const originalOpeningStock = Number(
      itemToEdit?.financialYearStock?.stock ?? 0,
    );

    const diff =
      editedOpeningStock !== null
        ? editedOpeningStock - originalOpeningStock
        : 0;

    navigation.navigate('StockTransactionScreen', {
      id: productId,
      costPrice: itemToEdit?.costPrice || 0,
      currentStock: baseCurrentStock + diff,
      name: itemToEdit?.name || '',
    });
  }, [navigation, productId, itemToEdit, openingStockValues]);

  const openAddOpeningStockInline = useCallback(() => {
    setShowOpeningStockInline(true);
  }, []);

  const handleSaveOpeningStock = useCallback(values => {
    setOpeningStockValues({
      openingStock: values.openingStock,
      value: values.value,
    });
    setShowOpeningStockInline(false);
    Toast.show({
      type: 'success',
      text1: 'Opening stock saved',
      text2: `Qty: ${values.openingStock}, Value: ₹${values.value}`,
    });
  }, []);

  return (
    <View style={styles.container}>
      <SafeAreaView style={[styles.container, { backgroundColor: '#F3F6FC' }]}>
        <Navbar
          title={isEditMode ? 'Edit Item' : 'Add New Item'}
          showSettings
          rightComponent={
            isEditMode && itemType !== 'service' &&
            isStockEnabled && (
              <View>
                {hasPermission(permissions.CAN_MANAGE_STOCKS) && (
                  <Button
                    icon={'warehouse'}
                    mode="outlined"
                    onPress={openStockAdjustmentScreen}
                    style={styles.button}
                    contentStyle={styles.buttonContent}
                  >
                    Stock adjustment
                  </Button>
                )}
              </View>
            )
          }
        />

        <Formik
          innerRef={formikRef}
          initialValues={initialValues}
          validationSchema={formSchema}
          onSubmit={handleSubmitForm}
          validateOnBlur
          validateOnChange={false}
        >
          {({
            values,
            errors,
            touched,
            setFieldValue,
            setFieldTouched,
            setFieldError,
            handleChange,
            handleBlur,
            handleSubmit,
            isSubmitting,
          }) => {
            const submitDisabled =
              isSubmitting || isTransitioning || isGeneratingBarcode || isFetchingProduct || (canBatch && batchLoadFailed) ||
              !hasPermission(permissions.CAN_MANAGE_PRODUCTS) ||
              !requiredItemFieldsReady(values, isMrpEnabled, batching ? batchRows : []);
            const barcodeOpen = showBarcode ?? !!values.barcodes?.[0];
            const hasStockSection =
              itemType !== 'service' &&
              (isStockEnabled || showBarcodeFields || isBatchNumberEnabled);
            const hasStockData = !!(
              values.batchNo ||
              values.mfgDate ||
              values.expiryDate ||
              stockQty !== '' ||
              stockValue !== '' ||
              lowStockQty ||
              errors.batchNo ||
              errors.expiryDate ||
              openingStockErrors.openingStock ||
              openingStockErrors.value
            );
            const stockOpen = showStock || hasStockData || (!isEditMode && !canBatch && isStockEnabled);
            const purchaseDiscountOpen =
              showPurchaseDiscount ??
              Number(values.purchaseDiscountType === 'amount' ? values.purchaseDiscount : values.purchaseDiscountPercentage) > 0;
            const handleHsnCodeSelect = hsnCode => {
              if (!hsnCode) {
                setSelectedHsnCode(null);
                setFieldValue('hsnCode', '');
                setFieldValue('selectedPurchaseTaxRate', null);
                setFieldValue('selectedTaxRate', null);
                hsnBottomSheet.close();
                return;
              }

              setFieldValue('selectedPurchaseTaxRate', hsnCode.gstRate == null ? null : {
                rate: Number(hsnCode.gstRate), label: hsnCode.gstRate + '% GST',
              });
              setSelectedHsnCode(hsnCode);
              setFieldValue('hsnCode', hsnCode.code);

              if (hsnCode.gstRate && Number(hsnCode.gstRate) > 0) {
                setFieldValue('selectedTaxRate', {
                  rate: Number(hsnCode.gstRate),
                  label: `${hsnCode.gstRate}% GST`,
                });
              } else {
                setFieldValue('selectedTaxRate', null);
              }

              hsnBottomSheet.close();
            };

            return (
              <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
                <ThemeProvider
                  theme={{
                    ...theme,
                    roundness: 4,
                    colors: {
                      ...theme.colors,
                      background: '#FFFFFF',
                      outline: '#93B4E8',
                      onSurfaceVariant: '#334155',
                      onSurface: '#0F172A',
                      primary: '#2563EB',
                    },
                  }}
                >
                  <ScrollView
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="always"
                    keyboardDismissMode="none"
                  >
                    <View style={styles.card}>
                      {/* Item Name Input */}
                      <Segmented
                        large
                        disabled={isFetchingProduct || isTransitioning}
                        value={itemType}
                        onChange={type => {
                          setItemType(type);
                          if (type === 'service') {
                            setFieldError('expiryDate', undefined);
                            setOpeningStockErrors({});
                          }
                        }}
                        options={[
                          { label: 'Product', value: 'product' },
                          { label: 'Service', value: 'service' },
                        ]}
                      />
                      <View style={styles.topRow}>
                        <TourTarget
                          hint="Give the product a name you can find during billing."
                          style={styles.flex}
                        >
                          <TextInput
                            label={requiredLabel('Item Name')}
                            mode="outlined"
                            value={values.itemName}
                            onChangeText={handleChange('itemName')}
                            onBlur={() => setFieldTouched('itemName', true)}
                            autoCapitalize="words"
                            maxLength={30}
                            error={touched.itemName && !!errors.itemName}
                            style={styles.input}
                            theme={{ roundness: 12 }}
                          />
                        </TourTarget>
                        <TourTarget
                          hint="Choose the unit used to count or sell this product."
                          style={styles.unitBox}
                        >
                          <TextInput
                            label={requiredLabel('Unit')}
                            mode="outlined"
                            editable={false}
                            value={values.selectedUnit?.symbol || ''}
                            right={<TextInput.Icon icon="menu-down" />}
                            error={
                              touched.selectedUnit && !!errors.selectedUnit
                            }
                            style={styles.input}
                            theme={{ roundness: 12 }}
                          />
                          <TouchableOpacity
                            style={StyleSheet.absoluteFill}
                            disabled={isTransitioning}
                            onPress={() => {
                              Keyboard.dismiss();
                              unitSheet.expand();
                            }}
                            accessibilityLabel="Select unit of measurement"
                          />
                        </TourTarget>
                      </View>
                      <FieldError msg={touched.itemName && errors.itemName} />
                      <FieldError
                        msg={touched.selectedUnit && errors.selectedUnit}
                      />

                      {(!barcodeOpen || (!showCategory && !values.selectedCategory)) && (
                        <View style={styles.toggleRow}>
                          {!showCategory && !values.selectedCategory && (
                            <Button compact mode="text" onPress={() => {
                              Keyboard.dismiss();
                              setShowCategory(true);
                              categorySheet.expand();
                            }}>+ Category</Button>
                          )}
                          {!barcodeOpen && (
                            <Button compact mode="text" onPress={() => {
                              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                              setShowBarcode(true);
                            }}>+ Barcode</Button>
                          )}
                        </View>
                      )}
                      {(showCategory || !!values.selectedCategory) && (
                      <View style={styles.barcodeRow}>
                        <View style={styles.flex}>
                        <TextInput
                          label="Category"
                          mode="outlined"
                          editable={false}
                          value={getCategoryText(values.selectedCategory)}
                          right={<TextInput.Icon icon="menu-down" />}
                          error={touched.selectedCategory && !!errors.selectedCategory}
                          style={styles.input}
                          theme={{ roundness: 12 }}
                        />
                        <TouchableOpacity
                          style={StyleSheet.absoluteFill}
                          disabled={isTransitioning}
                          onPress={() => {
                            Keyboard.dismiss();
                            categorySheet.expand();
                          }}
                          accessibilityLabel="Select item category"
                        />
                        </View>
                        <IconButton icon="close" size={18} accessibilityLabel="Remove category"
                          onPress={() => {
                            setFieldValue('selectedCategory', null);
                            setShowCategory(false);
                          }} />
                      </View>
                      )}
                      <FieldError
                        msg={touched.selectedCategory && errors.selectedCategory}
                      />

                      {barcodeOpen && (
                        <>

                          <TourTarget
                            hint="Enter or scan the product barcode."
                            style={styles.barcodeRow}
                          >
                            <View style={styles.flex}>
                            <TextInput
                              label="Barcode"
                              contentStyle={{ paddingRight: 30 }}
                              mode="outlined"
                              value={values.barcodes?.[0] || ''}
                              onChangeText={value => {
                                setShowBarcode(true);
                                setBarcodeError('');
                                setFieldValue('barcodes', [
                                  value,
                                  ...(values.barcodes || []).slice(1),
                                ]);
                              }}
                              editable={
                                !isGeneratingBarcode &&
                                !isTransitioning &&
                                !isFetchingProduct
                              }
                              autoCapitalize="none"
                              autoCorrect={false}
                              style={styles.input}
                              theme={{ roundness: 12 }}
                            />
                            <IconButton
                              icon="close"
                              size={18}
                              disabled={isGeneratingBarcode || isFetchingProduct || isTransitioning}
                              style={{ position: 'absolute', top: 7, right: 2, margin: 0, width: 34, height: 34 }}
                              hitSlop={10}
                              accessibilityLabel="Close barcode"
                              onPress={() => {
                                LayoutAnimation.configureNext(
                                  LayoutAnimation.Presets.easeInEaseOut,
                                );
                                setBarcodeError('');
                                const remaining = (values.barcodes || []).slice(1);
                                setFieldValue('barcodes', remaining);
                                setShowBarcode(remaining.length > 0);
                              }}
                            />
                            </View>
                            <IconButton
                                icon="barcode-scan"
                                mode="contained-tonal"
                                size={20}
                                style={{ margin: 0 }}
                                accessibilityLabel="Scan barcode"
                                disabled={
                                  isTransitioning ||
                                  isFetchingProduct ||
                                  isGeneratingBarcode
                                }
                                onPress={() => {
                                  Keyboard.dismiss();
                                  setScannerVisible(true);
                                }}
                              />
                            {isBatchTrackingEnabled && (<Button
                              mode="contained-tonal"
                              icon="auto-fix"
                              loading={isGeneratingBarcode}
                              disabled={
                                isGeneratingBarcode ||
                                isTransitioning ||
                                isFetchingProduct ||
                                !hasPermission(permissions.CAN_MANAGE_PRODUCTS)
                              }
                              onPress={handleGenerateBarcode}
                            >
                              Generate
                            </Button>)}
                          </TourTarget>
                          <FieldError msg={barcodeError} />
                          <BarcodePreview value={values.barcodes?.[0]} />
                        </>
                      )}

                      {!!storedata?.gstNumber && (
                        <View>
                          <TextInput
                            label="HSN/SAC"
                            mode="outlined"
                            editable={false}
                            value={values.hsnCode}
                            right={<TextInput.Icon icon="magnify" />}
                            style={styles.input}
                            theme={{ roundness: 12 }}
                          />
                          <TouchableOpacity
                            style={StyleSheet.absoluteFill}
                            disabled={isTransitioning}
                            onPress={() => hsnBottomSheet.expand()}
                            accessibilityLabel="Search HSN code"
                          />
                        </View>
                      )}
                    </View>
                    {canBatch && batchLoadFailed && (
                      <Button onPress={() => setBatchRetry(n => n + 1)}>Could not load opening batches. Retry</Button>
                    )}
                    <PricingCard>
                    {batching ? (
                        <ProductBatches quantityLabel={isEditMode ? 'Opening Stock Qty' : 'Quantity'} Segmented={Segmented} pricingStyles={styles} requiredLabel={requiredLabel} dropdownGroup={dropdownGroup}
                          rows={batchRows} setRows={setBatchRows}
                          submitted={batchSubmitted} requireMrp={isMrpEnabled} />
                    ) : (
                    <>
                      {/* Sales Price Section */}
                      <TourTarget hint="Set the selling price and tax treatment below.">
                        <Text style={styles.sectionTitle}>Pricing</Text>
                      </TourTarget>

                      <View>
                        <TextInput
                          label={requiredLabel('Sales Price')}
                          mode="outlined"
                          keyboardType="numeric"
                          maxLength={15}
                          value={values.salesPrice}
                          onChangeText={handleChange('salesPrice')}
                          onBlur={() => setFieldTouched('salesPrice', true)}
                          error={touched.salesPrice && !!errors.salesPrice}
                          style={styles.input}
                          theme={{ roundness: 12 }}
                          contentStyle={{ paddingRight: 190 }}
                        />
                        <View style={styles.inField}>
                          <Segmented inline
                            disabled={isTransitioning}
                            value={values.selectedTaxOption?.id === 'with_tax'}
                            options={[
                              { label: 'With tax', value: true },
                              { label: 'Without tax', value: false },
                            ]}
                            onChange={withTax =>
                              setFieldValue(
                                'selectedTaxOption',
                                withTax
                                  ? {
                                      id: 'with_tax',
                                      label: 'Include Tax',
                                      icon: 'check-decagram',
                                    }
                                  : defaultTaxOption,
                              )
                            }
                          />
                        </View>
                      </View>
                      <FieldError
                        msg={touched.salesPrice && errors.salesPrice}
                      />

                      {!!storedata?.gstNumber && (
                        <View>
                          <TextInput
                            label="GST Rate"
                            mode="outlined"
                            editable={false}
                            value={
                              getTaxRateText(values.selectedTaxRate) || 'None'
                            }
                            right={<TextInput.Icon icon="menu-down" />}
                            style={styles.input}
                            theme={{ roundness: 12 }}
                          />
                          <TouchableOpacity
                            style={StyleSheet.absoluteFill}
                            disabled={isTransitioning}
                            onPress={() => taxRateSheet.present()}
                            accessibilityLabel="Select tax rate"
                          />
                        </View>
                      )}
                      <FieldError
                        msg={touched.selectedTaxRate && errors.selectedTaxRate}
                      />

                      <View>
                        <TextInput
                          label="Discount on Sale Price"
                          mode="outlined"
                          keyboardType="numeric"
                          maxLength={10}
                          value={values.discountPrice}
                          onChangeText={handleChange('discountPrice')}
                          onBlur={() => setFieldTouched('discountPrice', true)}
                          error={
                            touched.discountPrice && !!errors.discountPrice
                          }
                          style={styles.input}
                          theme={{ roundness: 12 }}
                          contentStyle={{ paddingRight: 90 }}
                        />
                        <View style={styles.inField}>
                          <Segmented inline
                            disabled={isTransitioning}
                            value={values.selectedDiscountType?.id}
                            options={[
                              { label: '₹', value: 'amount' },
                              { label: '%', value: 'percentage' },
                            ]}
                            onChange={id => {
                              const input = Number(values.discountPrice) || 0;
                              const sale = Number(values.salesPrice) || 0;
                              const converted =
                                id === 'percentage'
                                  ? sale > 0
                                    ? parseFloat(
                                        ((input / sale) * 100).toFixed(2),
                                      )
                                    : 0
                                  : parseFloat(
                                      ((sale * input) / 100).toFixed(2),
                                    );
                              setFieldValue(
                                'selectedDiscountType',
                                id === 'amount'
                                  ? defaultDiscountType
                                  : {
                                      id: 'percentage',
                                      label: 'Percentage',
                                      icon: 'percent',
                                      symbol: '%',
                                    },
                              );
                              setFieldValue('discountType', id);
                              setFieldValue(
                                'discountPrice',
                                converted > 0 ? String(converted) : '',
                              );
                            }}
                          />
                        </View>
                      </View>
                      {!!values.salesPrice && !!values.discountPrice && (() => {
                        const sale = Number(values.salesPrice) || 0;
                        const input = Number(values.discountPrice) || 0;
                        const off = Math.min(
                          sale,
                          values.selectedDiscountType?.id === 'percentage'
                            ? (sale * input) / 100
                            : input,
                        );
                        return (
                          <View style={styles.discountSummary}>
                            <View>
                              <Text style={styles.discountLabel}>
                                Selling price after discount
                              </Text>
                              <Text style={styles.discountSaved}>
                                Discount: ₹{off.toFixed(2)}
                              </Text>
                            </View>
                            <Text style={styles.discountFinal}>
                              ₹{(sale - off).toFixed(2)}
                            </Text>
                          </View>
                        );
                      })()}
                      <FieldError
                        msg={touched.discountPrice && errors.discountPrice}
                      />


                      <Text variant="labelMedium" style={{marginTop: 8}}>
                        Purchase Price <Text style={{color: theme.colors.onSurfaceVariant}}>(Optional)</Text>
                      </Text>
                      <View>
                        <TextInput
                          accessibilityLabel="Purchase Price (Optional)"
                          placeholder="0.00"
                          mode="outlined"
                          keyboardType="numeric"
                          maxLength={15}
                          value={values.purchasePrice}
                          onChangeText={handleChange('purchasePrice')}
                          onBlur={() => setFieldTouched('purchasePrice', true)}
                          error={
                            touched.purchasePrice && !!errors.purchasePrice
                          }
                          style={styles.input}
                          theme={{ roundness: 12 }}
                          contentStyle={{ paddingRight: 190 }}
                        />
                        <View style={[styles.inField, styles.noFloatingLabel]}>
                          <Segmented inline
                            disabled={isTransitioning}
                            value={values.isPurchaseTaxInclusive}
                            options={[
                              { label: 'With tax', value: true },
                              { label: 'Without tax', value: false },
                            ]}
                            onChange={v =>
                              setFieldValue('isPurchaseTaxInclusive', v)
                            }
                          />
                        </View>
                      </View>
                      {!!storedata?.gstNumber && (
                        <View>
                          <TextInput
                            label="Purchase GST Rate"
                            mode="outlined"
                            editable={false}
                            value={
                              getTaxRateText(values.selectedPurchaseTaxRate) || 'None'
                            }
                            right={<TextInput.Icon icon="menu-down" />}
                            style={styles.input}
                            theme={{ roundness: 12 }}
                          />
                          <TouchableOpacity
                            style={StyleSheet.absoluteFill}
                            disabled={isTransitioning}
                            onPress={() => purchaseRateSheet.present()}
                            accessibilityLabel="Select purchase tax rate"
                          />
                        </View>
                      )}
                      {!purchaseDiscountOpen ? (
                        <Button
                          compact
                          mode="text"
                          style={{ alignSelf: 'flex-end' }}
                          onPress={() => {
                            LayoutAnimation.configureNext(
                              LayoutAnimation.Presets.easeInEaseOut,
                            );
                            setShowPurchaseDiscount(true);
                          }}
                        >
                          + Discount on purchase price
                        </Button>
                      ) : (
                                                <View style={{ marginTop: 8 }}>
                          <TextInput
                            label="Discount on Purchase Price"
                            mode="outlined"
                            keyboardType="numeric"
                            maxLength={10}
                            value={String((values.purchaseDiscountType === 'amount'
                              ? values.purchaseDiscount
                              : values.purchaseDiscountPercentage) || '')}
                            onChangeText={text => {
                              setShowPurchaseDiscount(true);
                              setFieldValue(
                                values.purchaseDiscountType === 'amount'
                                  ? 'purchaseDiscount'
                                  : 'purchaseDiscountPercentage',
                                text,
                              );
                            }}
                            style={styles.input}
                            theme={{ roundness: 12 }}
                            contentStyle={{ paddingRight: 90 }}
                          />
                          <View style={styles.inField}>
                            <Segmented inline
                              disabled={isTransitioning}
                              value={values.purchaseDiscountType}
                              options={[
                                { label: '₹', value: 'amount' },
                                { label: '%', value: 'percentage' },
                              ]}
                              onChange={id => {
                                const price = Number(values.purchasePrice) || 0;
                                const input = Number(id === 'percentage'
                                  ? values.purchaseDiscount
                                  : values.purchaseDiscountPercentage) || 0;
                                const converted = id === 'percentage'
                                  ? price > 0 ? parseFloat(((input / price) * 100).toFixed(2)) : 0
                                  : parseFloat(((price * input) / 100).toFixed(2));
                                setShowPurchaseDiscount(true);
                                setFieldValue('purchaseDiscountType', id);
                                setFieldValue(
                                  id === 'percentage'
                                    ? 'purchaseDiscountPercentage'
                                    : 'purchaseDiscount',
                                  converted,
                                );
                              }}
                            />
                          </View>
                          <IconButton
                            icon="close"
                            size={12}
                            mode="contained"
                            containerColor="#FFFFFF"
                            style={{ position: 'absolute', top: 0, right: 0, margin: 0, width: 20, height: 20 }}
                            hitSlop={10}
                            accessibilityLabel="Close purchase discount"
                            onPress={() => {
                              LayoutAnimation.configureNext(
                                LayoutAnimation.Presets.easeInEaseOut,
                              );
                              setShowPurchaseDiscount(false);
                              setFieldValue('purchaseDiscount', 0);
                              setFieldValue('purchaseDiscountPercentage', 0);
                            }}
                          />
                        </View>
                      )}

                      {isMrpEnabled && (
                        <>
                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              gap: 8,
                            }}
                          >
                            <TextInput
                              label={requiredLabel('MRP')}
                              mode="outlined"
                              keyboardType="numeric"
                              maxLength={15}
                              value={values.mrp}
                              onChangeText={handleChange('mrp')}
                              onBlur={() => setFieldTouched('mrp', true)}
                              error={touched.mrp && !!errors.mrp}
                              style={[styles.input, styles.flex]}
                              theme={{ roundness: 12 }}
                            />
                          </View>
                          <FieldError msg={touched.mrp && errors.mrp} />
                        </>
                      )}
                      {canBatch && !isFetchingProduct && !batchLoadFailed && (
                        <Button mode="outlined" icon="plus" compact
                          style={{alignSelf:'flex-start', marginTop:8}}
                          onPress={() => {
                            Keyboard.dismiss();
                            setBatchSubmitted(false);
                            setBatchRows([{...initialBatch(values, isEditMode ? '' : stockQty), key:1}]);
                          }}>
                          Batchwise opening Stock
                        </Button>
                      )}
                      {isEditMode && hasStockSection && !stockOpen && (
                        <Button
                          compact
                          mode="text"
                          style={{ alignSelf: 'flex-end' }}
                          onPress={() => {
                            LayoutAnimation.configureNext(
                              LayoutAnimation.Presets.easeInEaseOut,
                            );
                            setShowStock(true);
                          }}
                        >
                          + Stock and batch
                        </Button>
                      )}
                    </>
                    )}
                    </PricingCard>
                    {/* Opening Stock Section */}
                    {!batching && hasStockSection && stockOpen && (
                      <View style={styles.card}>
                        <View
                          style={{
                            flexDirection: 'row',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <Text style={styles.sectionTitle}>{isEditMode ? 'Stock and batch' : 'Opening Stock'}</Text>
                          {isEditMode && !hasStockData && (
                            <IconButton
                              icon="close"
                              size={16}
                              style={{ margin: 0, height: 22 }}
                              accessibilityLabel="Close stock and batch"
                              onPress={() => {
                                LayoutAnimation.configureNext(
                                  LayoutAnimation.Presets.easeInEaseOut,
                                );
                                setShowStock(false);
                              }}
                            />
                          )}
                        </View>
                        {isStockEnabled &&
                          (isFetchingProduct ? (
                            <ActivityIndicator size="small" />
                          ) : (
                            <>
                              <View style={styles.barcodeRow}>
                                <TextInput
                                  label={isEditMode ? 'Opening stock' : 'Quantity'}
                                  mode="outlined"
                                  keyboardType="numeric"
                                  value={String(stockQty)}
                                  onChangeText={text =>
                                    updateStock(text.trim(), shownUnitPrice)
                                  }
                                  error={!!openingStockErrors.openingStock}
                                  style={[styles.input, styles.flex]}
                                  theme={{ roundness: 12 }}
                                />
                                <TextInput
                                  label="At price / unit"
                                  mode="outlined"
                                  keyboardType="numeric"
                                  value={shownUnitPrice}
                                  onChangeText={text =>
                                    updateStock(String(stockQty), text.trim())
                                  }
                                  error={!!openingStockErrors.value}
                                  style={[styles.input, styles.flex]}
                                  theme={{ roundness: 12 }}
                                />
                              </View>
                              <FieldError
                                msg={openingStockErrors.openingStock}
                              />
                              <FieldError msg={openingStockErrors.value} />

                              <View style={styles.barcodeRow}>
                                <View style={styles.flex}>
                                  <TextInput
                                    label="As of date"
                                    mode="outlined"
                                    editable={false}
                                    value={asOfDate.toLocaleDateString('en-GB')}
                                    style={styles.input}
                                    theme={{ roundness: 12 }}
                                  />
                                  <TouchableOpacity
                                    style={StyleSheet.absoluteFill}
                                    onPress={() => {
                                      Keyboard.dismiss();
                                      setShowAsOfPicker(true);
                                    }}
                                  />
                                </View>
                              </View>
                              <DateTimePickerModal
                                isVisible={showAsOfPicker}
                                mode="date"
                                date={asOfDate}
                                onCancel={() => setShowAsOfPicker(false)}
                                onConfirm={date => {
                                  setShowAsOfPicker(false);
                                  setAsOfDate(date);
                                }}
                              />

                              <Button
                                compact
                                mode="text"
                                style={{ alignSelf: 'flex-end' }}
                                onPress={() => setShowLowStock(v => !v)}
                              >
                                + Add low stock alert
                              </Button>
                              {showLowStock && (
                                <TextInput
                                  label="Alert when stock is below"
                                  mode="outlined"
                                  keyboardType="numeric"
                                  value={lowStockQty}
                                  onChangeText={setLowStockQty}
                                  style={styles.input}
                                  theme={{ roundness: 12 }}
                                />
                              )}
                            </>
                          ))}

                        {(showBarcodeFields || isBatchNumberEnabled) && (
                          <TourTarget
                            hint="Set dates for this batch so you can track expiry."
                            style={{
                              flexDirection: 'row',
                              alignItems: 'flex-start',
                              gap: 6,
                            }}
                          >
                            {(isBatchTrackingEnabled ||
                              isBatchNumberEnabled) && (
                              <TextInput
                                label={isEditMode ? 'Batch No.' : 'Batch No. (optional)'}
                                placeholder={isEditMode ? 'Auto on save' : 'Leave blank if not needed'}
                                right={<TextInput.Icon icon="auto-fix" accessibilityLabel="Generate batch number"
                                  onPress={() => setFieldValue('batchNo', generateBatchNumber())} />}
                                mode="outlined"
                                value={values.batchNo}
                                onChangeText={text => {
                                  setShowStock(true);
                                  setFieldValue('batchNo', text);
                                }}
                                onBlur={handleBlur('batchNo')}
                                editable={
                                  !isTransitioning && !isFetchingProduct
                                }
                                autoCapitalize="none"
                                autoCorrect={false}
                                error={!!errors.batchNo}
                                style={[styles.input, { flex: 1 }]}
                                theme={{ roundness: 12 }}
                              />
                            )}
                            {['mfgDate', 'expiryDate'].map(field => (
                              <View
                                key={field}
                                style={[
                                  styles.itemDateField,
                                  {
                                    flex: 0,
                                    width: 86,
                                    minWidth: 0,
                                    height: 46,
                                    marginTop: 6,
                                    borderColor:
                                      field === 'expiryDate' &&
                                      errors.expiryDate
                                        ? theme.colors.error
                                        : '#94A3B8',
                                  },
                                ]}
                              >
                                <TouchableOpacity
                                  style={{
                                    flex: 1,
                                    height: '100%',
                                    justifyContent: 'center',
                                    paddingLeft: 8,
                                  }}
                                  disabled={
                                    isTransitioning || isFetchingProduct
                                  }
                                  onPress={() => {
                                    Keyboard.dismiss();
                                    setItemDatePicker(field);
                                  }}
                                  accessibilityLabel={
                                    field === 'mfgDate'
                                      ? 'Select MFG date'
                                      : 'Select expiry date'
                                  }
                                >
                                  <Text
                                    style={{ fontSize: 10, color: '#64748B' }}
                                  >
                                    {field === 'mfgDate'
                                      ? 'MFG date'
                                      : 'Expiry date'}
                                  </Text>
                                  <Text
                                    numberOfLines={1}
                                    style={{
                                      fontSize: 12,
                                      color: values[field]
                                        ? '#0F172A'
                                        : '#94A3B8',
                                    }}
                                  >
                                    {values[field]
                                      ? values[field]
                                          .split('-')
                                          .reverse()
                                          .join('/')
                                          .replace(/\/\d{2}(\d{2})$/, '/$1')
                                      : 'Select'}
                                  </Text>
                                </TouchableOpacity>
                                {!!values[field] && (
                                  <IconButton
                                    icon="close"
                                    size={14}
                                    style={{ margin: 0, width: 24 }}
                                    disabled={
                                      isTransitioning || isFetchingProduct
                                    }
                                    onPress={() => {
                                      setShowStock(true);
                                      setFieldValue(field, '');
                                    }}
                                    accessibilityLabel={
                                      field === 'mfgDate'
                                        ? 'Clear MFG date'
                                        : 'Clear expiry date'
                                    }
                                  />
                                )}
                              </View>
                            ))}
                          </TourTarget>
                        )}
                        <FieldError msg={errors.batchNo} />
                        <FieldError msg={errors.expiryDate} />

                        <DateTimePickerModal
                          isVisible={!!itemDatePicker}
                          mode="date"
                          date={
                            values[itemDatePicker]
                              ? new Date(`${values[itemDatePicker]}T12:00:00`)
                              : new Date()
                          }
                          minimumDate={
                            itemDatePicker === 'expiryDate' && values.mfgDate
                              ? new Date(`${values.mfgDate}T00:00:00`)
                              : undefined
                          }
                          maximumDate={
                            itemDatePicker === 'mfgDate' && values.expiryDate
                              ? new Date(`${values.expiryDate}T23:59:59`)
                              : undefined
                          }
                          onCancel={() => setItemDatePicker(null)}
                          onConfirm={date => {
                            const field = itemDatePicker;
                            setItemDatePicker(null);
                            if (field)
                              setFieldValue(
                                field,
                                `${date.getFullYear()}-${String(
                                  date.getMonth() + 1,
                                ).padStart(2, '0')}-${String(
                                  date.getDate(),
                                ).padStart(2, '0')}`,
                              );
                          }}
                        />
                      </View>
                    )}
                  </ScrollView>
                </ThemeProvider>

                <View
                  style={{
                    flexDirection: 'row',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  {/* Cancel Button */}
                  <Button
                    mode="outlined"
                    onPress={() => setAlertVisible(true)}
                    disabled={isTransitioning}
                    style={[
                      styles.submitButton,
                      {
                        flex: 1,
                        marginRight: 8,
                        backgroundColor: 'transparent',
                        borderColor: theme.colors.outline,
                        borderWidth: 1,
                      },
                    ]}
                    contentStyle={styles.submitButtonContent}
                    labelStyle={[
                      styles.submitButtonLabel,
                      { color: theme.colors.primary },
                    ]}
                  >
                    Cancel
                  </Button>

                  {/* Add / Update Item Button */}
                  <Button
                    mode="contained"
                    onPress={handleSubmit}
                    disabled={submitDisabled}
                    style={[
                      styles.submitButton,
                      { flex: 1 },
                      submitDisabled && {
                        backgroundColor: theme.dark ? '#444950' : '#E1E4E9',
                        elevation: 0,
                        shadowOpacity: 0,
                      },
                    ]}
                    contentStyle={styles.submitButtonContent}
                    labelStyle={[
                      styles.submitButtonLabel,
                      { color: submitDisabled
                          ? (theme.dark ? '#E2E5EA' : '#555D68')
                          : theme.colors.onPrimary },
                    ]}
                  >
                    {isTransitioning ? (
                      <ActivityIndicator
                        size="small"
                        color={theme.colors.primary}
                      />
                    ) : isEditMode ? (
                      'Update Item'
                    ) : (
                      'Add Item'
                    )}
                  </Button>
                </View>

                {sheetsReady && (
                  <>
                    <UnitSelectorBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={unitSheet.bottomSheetRef}
                      units={units}
                      selectedUnit={values.selectedUnit}
                      onUnitSelect={unit =>
                        handleSelect({
                          field: 'selectedUnit',
                          value: unit,
                          helpers: {
                            setFieldValue,
                            setFieldTouched,
                            setFieldError,
                          },
                          closeFn: unitSheet.close,
                        })
                      }
                    />
                    <CategorySelectorBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={categorySheet.bottomSheetRef}
                      selectedCategory={values.selectedCategory}
                      onCategorySelect={cat =>
                        handleSelect({
                          field: 'selectedCategory',
                          value: cat,
                          helpers: {
                            setFieldValue,
                            setFieldTouched,
                            setFieldError,
                          },
                          closeFn: categorySheet.close,
                        })
                      }
                      onAddNewCategory={async (category = null) => {
                        categorySheet.close();
                        setCategoryToEdit(category);
                        addCategorySheet.expand();
                      }}
                      refreshKey={categoryRefreshKey}
                    />
                    <AddCategoryBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={addCategorySheet.bottomSheetRef}
                      onCreateCategory={async res => {
                        // Normalize — guard against a double-wrapped response shape
                        const newCategory = res?._id ? res : res?.data;

                        if (!newCategory || !newCategory._id) {
                          console.warn(
                            'onCreateCategory: unexpected payload shape',
                            res,
                          );
                          Toast.show({
                            type: 'error',
                            text1: 'Something went wrong',
                            text2: 'Could not create category.',
                          });
                          return;
                        }

                        setCategoryRefreshKey(prev => prev + 1);

                        handleSelect({
                          field: 'selectedCategory',
                          value: newCategory,
                          helpers: {
                            setFieldValue,
                            setFieldTouched,
                            setFieldError,
                          },
                          closeFn: addCategorySheet.close,
                        });

                        setCategories(prev => [...prev, newCategory]);
                        setSelectedCategory(newCategory);

                        Toast.show({
                          type: 'success',
                          text1: 'Success',
                          text2: 'Category created and selected successfully!',
                        });
                      }}
                      onUpdateCategory={handleUpdateCategory}
                      category={categoryToEdit}
                    />
                    <HsnCodeSelectorBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={hsnBottomSheet.bottomSheetRef}
                      selectedHsnCode={selectedHsnCode}
                      onHsnCodeSelect={handleHsnCodeSelect}
                      onAddNewHsnCode={handleAddNewHsnCode}
                      refreshKey={hsnCodeRefreshKey}
                    />
                    <AddHsnCodeBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={addHsnSheet.bottomSheetRef}
                      onCreateHsnCode={handleCreateHsnCode}
                    />
                    <TaxRateSelectorBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={taxRateSheet.bottomSheetRef}
                      selectedTaxRate={values.selectedTaxRate}
                      onTaxRateSelect={rate =>
                        handleSelect({
                          field: 'selectedTaxRate',
                          value: rate,
                          helpers: {
                            setFieldValue,
                            setFieldTouched,
                            setFieldError,
                          },
                          closeFn: taxRateSheet.close,
                        })
                      }
                    />
                    <TaxRateSelectorBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={purchaseRateSheet.bottomSheetRef}
                      selectedTaxRate={values.selectedPurchaseTaxRate}
                      onTaxRateSelect={rate =>
                        handleSelect({
                          field: 'selectedPurchaseTaxRate',
                          value: rate,
                          helpers: {
                            setFieldValue,
                            setFieldTouched,
                            setFieldError,
                          },
                          closeFn: purchaseRateSheet.close,
                        })
                      }
                    />
                    <TaxSelectorBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={taxOptionSheet.bottomSheetRef}
                      selectedTaxOption={values.selectedTaxOption}
                      onTaxOptionSelect={option =>
                        handleSelect({
                          field: 'selectedTaxOption',
                          value: option,
                          helpers: {
                            setFieldValue,
                            setFieldTouched,
                            setFieldError,
                          },
                          closeFn: taxOptionSheet.close,
                          extra: (
                            { setFieldValue, setFieldTouched, setFieldError },
                            val,
                          ) => {
                            if (val.id === 'without_tax') {
                              setFieldTouched('selectedTaxRate', false);
                              setFieldError('selectedTaxRate', undefined);
                            }
                          },
                        })
                      }
                    />
                    <DiscountTypeSelectorBottomSheet
                      lazyMount
                      unmountOnClose
                      exclusiveGroup={dropdownGroup}
                      ref={discountTypeSheet.bottomSheetRef}
                      selectedDiscountType={values.selectedDiscountType}
                      onDiscountTypeSelect={type => {
                        const currentInput = Number(values.discountPrice) || 0;
                        const salesPrice = Number(values.salesPrice) || 0;
                        let convertedInput = currentInput;

                        if (
                          type.id === 'percentage' &&
                          values.selectedDiscountType?.id === 'amount'
                        ) {
                          convertedInput =
                            salesPrice > 0
                              ? parseFloat(
                                  ((currentInput / salesPrice) * 100).toFixed(
                                    2,
                                  ),
                                )
                              : 0;
                        } else if (
                          type.id === 'amount' &&
                          values.selectedDiscountType?.id === 'percentage'
                        ) {
                          convertedInput = parseFloat(
                            ((salesPrice * currentInput) / 100).toFixed(2),
                          );
                        }

                        setFieldValue('selectedDiscountType', type);
                        setFieldValue('discountType', type.id);
                        setFieldValue(
                          'discountPrice',
                          convertedInput > 0 ? String(convertedInput) : '',
                        );
                        setTimeout(() => {
                          setFieldTouched('selectedDiscountType', true);
                          setFieldError('selectedDiscountType', undefined);
                        }, 0);
                        discountTypeSheet.close();
                      }}
                    />
                    <AdjustStockBottomSheet
                      lazyMount
                      ref={adjustSheetRef}
                      productId={productId}
                      costPrice={Number(itemToEdit?.costPrice || 0)}
                      selectedReason={selectedReason}
                      initialActionType={actionType}
                      onActionTypeChange={value => { setActionType(value); setSelectedReason(null); }}
                      onOpenReason={() => reasonSheetRef.current?.present()}
                      onStockAdjusted={() => {
                        Toast.show({
                          type: 'success',
                          text1: 'Success',
                          text2: 'Opening stock updated successfully.',
                        });
                      }}
                    />
                    <SelectStockReasonBottomSheet
                      lazyMount
                      ref={reasonSheetRef}
                      actionType={actionType}
                      selectedReason={selectedReason}
                      onSelect={setSelectedReason}
                    />
                  </>
                )}
              </KeyboardAvoidingView>
            );
          }}
        </Formik>
        <BarcodeScannerModal
          visible={scannerVisible && !isFetchingProduct && !isTransitioning}
          onClose={() => setScannerVisible(false)}
          onScanned={code => {
            const value = normalizeBarcode(code);
            const existing = formikRef.current?.values.barcodes || [];
            formikRef.current?.setFieldValue('barcodes', [
              value,
              ...existing.slice(1),
            ]);
            setBarcodeError('');
            setShowBarcode(true);
            setScannerVisible(false);
          }}
        />
        <CustomAlert
          visible={alertVisible}
          onDismiss={() => setAlertVisible(false)}
          title="Discard changes?"
          message="Are you sure you want to discard all changes and exit?"
          type="warning"
          actions={[
            {
              label: 'No',
              mode: 'outlined',
              color: theme.colors.primary,
              onPress: () => setAlertVisible(false),
            },
            {
              label: 'Yes',
              mode: 'contained',
              color: theme.colors.error,
              onPress: () => {
                setAlertVisible(false);
                formikRef.current?.resetForm();
                navigation.goBack();
              },
            },
          ]}
        />
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  flex: { flex: 1 },
  discountSummary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginTop: 4,
  },
  discountLabel: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  discountSaved: { fontSize: 12, color: '#047857' },
  discountFinal: { fontSize: 18, fontWeight: '700', color: '#047857' },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  unitBox: { width: 112 },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 8,
  },
  unitWrap: { position: 'absolute', right: 8, top: 10 },
  noFloatingLabel: {top: 4},
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: 8,
    marginBottom: 8,
  },
  band: {
    height: 8,
    marginHorizontal: -20,
    marginVertical: 12,
    backgroundColor: '#e3e8f2',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 12,
    marginTop: 12,
    padding: 14,
    borderRadius: 20,
    elevation: 2,
    shadowColor: '#1E3A8A',
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  barcodeSection: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 10,
    marginVertical: 8,
  },
  barcodeHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barcodeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barcodeInput: { flex: 1, minWidth: 0 },
  generateBarcodeButton: { borderRadius: 10, marginTop: 6 },
  generateBarcodeContent: { height: 46 },
  itemDateRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  itemDateField: {
    flex: 1,
    minWidth: 138,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
  },
  itemDateTap: { flex: 1, paddingLeft: 10, paddingVertical: 10, gap: 4 },
  itemDateLabel: { fontSize: 11 },
  itemDateIcon: { margin: 0, width: 32, height: 44 },
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 120,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  headerSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    padding: 16,
    borderRadius: 18,
    gap: 12,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  divider: {
    marginBottom: 8,
    height: 1,
  },
  inputContainer: {
    position: 'relative',
    marginBottom: 8,
  },
  input: {
    marginBottom: 14,
    backgroundColor: 'transparent',
  },
  inputDisabled: {
    opacity: 0.6,
  },
  inputContent: {
    fontSize: 16,
  },
  itemCodeInputContainer: {
    position: 'relative',
  },
  itemCodeInputContent: {
    fontSize: 16,
    paddingRight: 110,
  },
  assignCodeButton: {
    position: 'absolute',
    right: 8,
    top: '50%',
    transform: [{ translateY: -16 }],
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 15,
    borderWidth: 1,
    minWidth: 90,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    zIndex: 10,
  },
  assignCodeButtonText: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  salesPriceSection: {
    marginTop: 8,
  },
  salesPriceInputContainer: {
    position: 'relative',
  },
  salesPriceInputContent: {
    fontSize: 16,
    paddingRight: 130,
  },
  gstToggle: {
    position: 'absolute',
    right: 10,
    top: 12,
    height: 32,
    width: 112,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    borderRadius: 16,
    borderWidth: 1,
    zIndex: 10,
    elevation: 0,
  },
  gstToggleText: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 4,
    includeFontPadding: false,
  },
  taxOptionButton: {
    position: 'absolute',
    right: 8,
    top: 12,
    transform: [{ translateY: -18 }],
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    minWidth: 120,
    height: 32,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    zIndex: 10,
  },
  taxOptionButtonText: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginHorizontal: 4,
    flex: 1,
  },
  submitButton: {
    borderRadius: 12,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    marginVertical: 8,
    marginHorizontal: 20,
  },
  submitButtonContent: {},
  submitButtonLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  discountPriceSection: {
    marginTop: 8,
  },
  discountPriceInputContainer: {
    position: 'relative',
  },
  discountPriceInputContent: {
    fontSize: 16,
    paddingRight: 130,
  },
  discountTypeButton: {
    position: 'absolute',
    right: 8,
    top: '50%',
    transform: [{ translateY: -18 }],
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    minWidth: 120,
    height: 32,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    zIndex: 10,
  },
  discountTypeButtonText: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    marginHorizontal: 4,
    flex: 1,
  },
  taxRateSection: {
    marginTop: 8,
  },
  openingStockSection: {
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  openingStockButton: {
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    marginTop: 8,
  },
  openingStockButtonContent: {
    height: 41,
    backgroundColor: '#F2F7FF',
  },
  openingStockSummary: {
    marginTop: 10,
    color: '#6b6b6b',
    fontSize: 14,
    lineHeight: 20,
  },
  openingStockSheetContent: {
    paddingBottom: 20,
  },
  openingStockSheetButton: {
    marginTop: 16,
    borderRadius: 12,
    height: 50,
    justifyContent: 'center',
  },
  // Compact overrides: these replace the earlier styles of the same name
  ...{
    input: {
      height: 42,
      fontSize: 14,
      fontWeight: '500',
      marginBottom: 4,
      backgroundColor: '#FFFFFF',
    },
    card: {
      backgroundColor: '#FFFFFF',
      marginHorizontal: 8,
      marginTop: 8,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 14,
      elevation: 1,
    },
    sectionTitle: {
      fontSize: 14,
      fontWeight: '700',
      color: '#0F172A',
      marginBottom: 2,
    },
    segment: {
      flexDirection: 'row',
      borderRadius: 18,
      padding: 2,
      marginBottom: 2,
    },
    segmentItem: {
      flexGrow: 1,
      alignItems: 'center',
      paddingVertical: 4,
      paddingHorizontal: 9,
      borderRadius: 16,
    },
    inField: { position: 'absolute', right: 6, top: 12 },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'flex-end',
      marginTop: -8,
      marginBottom: -2,
    },
    toggleRow: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      alignItems: 'center',
      gap: 6,
      marginTop: -6,
    },
    openingStockSection: { marginBottom: 4 },
    openingStockSummary: {
      marginTop: 0,
      marginBottom: 4,
      color: '#6b6b6b',
      fontSize: 12,
    },
    scrollContent: { flexGrow: 1, paddingBottom: 12 },
    submitButton: { borderRadius: 12, marginVertical: 4, marginHorizontal: 12 },
    errorText: {
      color: '#b00020',
      fontSize: 11,
      marginTop: -4,
      marginBottom: 4,
    },
  },
});

export default AddItem;
