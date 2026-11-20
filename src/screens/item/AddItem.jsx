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
  Button,
  TextInput,
  Divider,
  ActivityIndicator,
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
} from 'react-native';
import { Formik } from 'formik';
import * as Yup from 'yup';
import Toast from 'react-native-toast-message';
import Navbar from '../../components/Navbar';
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
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import CustomAlert from '../../components/CustomAlert';
//import { useAuth, permissions } from '../../context/AuthContext';

// Validation Schema
const validationSchema = Yup.object().shape({
  itemName: Yup.string()
    .trim()
    .required('Item name is required')
    .min(2, 'Item name must be at least 2 characters'),
  itemCode: Yup.string().trim(),
  hsnCode: Yup.string().trim(),
  salesPrice: Yup.number()
    .required('Sales price is required')
    .positive('Sales price must be positive'),
  purchasePrice: Yup.number().positive('Purchase price must be positive'),
  mrp: Yup.number()
    .nullable()
    .positive('MRP must be positive')
    .typeError('MRP must be a valid number'),
  selectedUnit: Yup.object().nullable().required('Unit is required'),
  selectedCategory: Yup.object().nullable(),
  selectedTaxOption: Yup.object().nullable().required('Tax option is required'),
  selectedTaxRate: Yup.object()
    .nullable()
    .when('selectedTaxOption', {
      is: taxOption => taxOption && taxOption.id !== 'without_tax',
      then: schema =>
        schema.required('Tax rate is required when tax is applicable'),
      otherwise: schema => schema.nullable(),
    }),
  discountPrice: Yup.number()
    .nullable()
    .min(0, 'Discount price cannot be negative')
    .typeError('Discount must be a valid number'),
  selectedDiscountType: Yup.object().nullable(),
  discountType: Yup.string().oneOf(['percentage', 'amount']),
  discountPercentage: Yup.number()
    .typeError('Discount percentage must be a number')
    .min(0, 'Discount percentage cannot be negative')
    .max(100, 'Discount percentage cannot be more than 100'),
  purchaseDiscountType: Yup.string().oneOf(['percentage', 'amount']),
  purchaseDiscountPercentage: Yup.number()
    .typeError('Purchase discount percentage must be a number')
    .min(0, 'Purchase discount percentage cannot be negative')
    .max(100, 'Purchase discount percentage cannot be more than 100'),
});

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

const AddItem = () => {
  const navigation = useNavigation();
  const route = useRoute();
  const itemToEdit = route.params?.item || null;



  const isEditMode = Boolean(itemToEdit);
  const { authState, isStockEnabled, hasPermission } = useAuth();
  const storedata = authState?.user?.store;

  const theme = useTheme();
  const formikRef = useRef(null);
  const [serverError, setServerError] = useState(null);

  // Bottom Sheet Hooks
  const unitSheet = useBottomSheet();
  const categorySheet = useBottomSheet();
  const hsnBottomSheet = useBottomSheet();
  const addCategorySheet = useBottomSheet();
  const addHsnSheet = useBottomSheet();
  const taxOptionSheet = useBottomSheet();
  const discountTypeSheet = useBottomSheet();
  const taxRateSheet = useBottomSheet();
  const adjustSheetRef = useRef(null);
  const reasonSheetRef = useRef(null);
  const [showOpeningStockInline, setShowOpeningStockInline] = useState(false);
  const [selectedReason, setSelectedReason] = useState(null);
  const [actionType, setActionType] = useState('add');

  const { isMrpEnabled, updateAuthState } = useAuth();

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
  const [isFetchingProduct, setIsFetchingProduct] = useState(false);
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
      if (typeof categoryValue === 'object' && categoryValue._id) {
        return categoryValue;
      }
      if (typeof categoryValue === 'string') {
        return categories.find(c => c._id === categoryValue) || null;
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
    const unitMapped = mapUnitFromItem(itemToEdit?.unit);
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
      itemName: itemToEdit?.name || '',
      itemCode: itemToEdit?.sku || '',
      hsnCode: itemToEdit?.hsn || '',
      salesPrice: itemToEdit?.sellingPrice
        ? String(itemToEdit.sellingPrice)
        : itemToEdit?.price
        ? String(itemToEdit.price)
        : '',
      purchasePrice: itemToEdit?.costPrice ? String(itemToEdit.costPrice) : '',
      mrp: itemToEdit?.mrp ? String(itemToEdit.mrp) : '',
      selectedUnit: unitMapped,
      selectedCategory: categoryMapped,
      selectedTaxOption: taxOption,
      selectedTaxRate: taxRate,
      discountPrice: discountPriceDisplay,
      selectedDiscountType,
      discountType: savedDiscountType,
      discountPercentage: savedDiscountPercentage,
      purchaseDiscountType: savedPurchaseDiscountType,
      purchaseDiscountPercentage: savedPurchaseDiscountPercentage,
    };
  }, [
    itemToEdit,
    mapUnitFromItem,
    mapCategoryFromItem,
    defaultTaxOption,
    defaultDiscountType,
  ]);

  const handleAddNewHsnCode = useCallback(() => {
    hsnBottomSheet.close();
    addHsnSheet.expand();
  }, []);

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

        if (newHsn.gstRate && Number(newHsn.gstRate) > 0) {
          setFieldValue('selectedTaxRate', {
            rate: Number(newHsn.gstRate),
            label: `${newHsn.gstRate}% GST`,
          });
          setFieldValue('selectedTaxOption', {
            id: 'without_tax',
            label: 'Exclude Tax',
            description: 'Price excludes taxes (tax will be added on top)',
            icon: 'minus-circle-outline',
          });
        } else {
          setFieldValue('selectedTaxRate', null);
          setFieldValue('selectedTaxOption', defaultTaxOption);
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
    [defaultTaxOption],
  );

  const handleUpdateCategory = useCallback(updatedCategory => {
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
  }, []);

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

  const handleSubmitForm = async (
    values,
    { resetForm, setSubmitting, setErrors },
  ) => {
    try {
      setIsTransitioning(true);
      setServerError(null);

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
        Number(values.purchaseDiscountPercentage) || 0;

      const payload = {
        name: values.itemName,
        unit: values.selectedUnit?.name || values.selectedUnit || '',
        category:
          values.selectedCategory?._id || values.selectedCategory?.id || '',
        sku: values.itemCode,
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
        isTaxInclusive: values.selectedTaxOption?.id === 'with_tax',
      };
      const stockErrors = validateOpeningStockValues(
        openingStockValues.openingStock,
        openingStockValues.value,
        isEditMode,
      );

      if (Object.keys(stockErrors).length > 0) {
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

      if (isEditMode) {
        const id = itemToEdit.id || itemToEdit._id;
        await api.put(`/product/id/${id}`, payload);

        Toast.show({
          type: 'success',
          text1: 'Success',
          text2: 'Item updated successfully!',
        });

        resetForm({
          values: {
            itemName: payload.name,
            itemCode: payload.sku,
            hsnCode: payload.hsn,
            salesPrice: String(payload.sellingPrice),
            purchasePrice: String(payload.costPrice),
            selectedUnit: values.selectedUnit,
            selectedCategory: values.selectedCategory,
            selectedTaxOption: values.selectedTaxOption,
            selectedTaxRate: values.selectedTaxRate,
            discountPrice: inputDiscount > 0 ? String(inputDiscount) : '',
            selectedDiscountType: values.selectedDiscountType,
            discountType: discountTypeId,
            discountPercentage: discountPercentage,
            purchaseDiscountType,
            purchaseDiscountPercentage,
          },
        });
      } else {
        const response = await api.post('/product', payload);
        const newItem = response.data;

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
        }

        resetForm();
        setOpeningStockValues({ openingStock: '', value: '' });
      }
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        error?.message ||
        'An error occurred while saving the item.';
      const isDuplicate =
        message.toLowerCase().includes('already exists') ||
        message.toLowerCase().includes('duplicate') ||
        error?.status === 409 ||
        error?.code === 11000;

      setServerError(message);

      if (isDuplicate) {
        setErrors({
          itemName: 'An item with this name already exists',
          salesPrice: ' ',
          selectedUnit: ' ',
          selectedTaxOption: ' ',
        });
      } else {
        setErrors({
          itemName: ' ',
          salesPrice: ' ',
          selectedUnit: ' ',
          selectedCategory: ' ',
          selectedTaxOption: ' ',
          selectedTaxRate: ' ',
          discountPrice: ' ',
          purchasePrice: ' ',
          hsnCode: ' ',
        });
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

  // ─── Fetch fresh product data in edit mode to prefill opening stock ──────────
  useEffect(() => {
    if (!isEditMode || !productId) return;

    let active = true;
    const initialMrp = formikRef.current?.values?.mrp;
    const fetchProduct = async () => {
      try {
        setIsFetchingProduct(true);
        const response = await api.get(`/product/id/${productId}`);
        if (!active) return;
        const data = response?.data?.data || response?.data;

        const fyStock = data?.financialYearStock;
        if (fyStock) {
          setOpeningStockValues({
            openingStock: fyStock.stock > 0 ? String(fyStock.stock) : '',
            value: fyStock.value > 0 ? String(fyStock.value) : '',
          });
        }

        if (isMrpEnabled && formikRef.current && formikRef.current.values.mrp === initialMrp) {
          const mrpValue = data?.mrp;
          formikRef.current.setFieldValue(
            'mrp',
            mrpValue && Number(mrpValue) > 0 ? String(mrpValue) : '',
          );
        }
      } catch (err) {
        console.warn('Failed to fetch product for opening stock prefill:', err);
      } finally {
        if (active) setIsFetchingProduct(false);
      }
    };

    fetchProduct();
    return () => { active = false; };
  }, [isEditMode, productId, isMrpEnabled]);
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
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <Navbar
          title={isEditMode ? 'Edit Item' : 'Add New Item'}
          rightComponent={
            isEditMode &&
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
          validationSchema={validationSchema}
          onSubmit={handleSubmitForm}
          validateOnBlur
          validateOnChange
        >
          {({
            values,
            errors,
            touched,
            setFieldValue,
            setFieldTouched,
            setFieldError,
            handleChange,
            handleSubmit,
            isValid,
          }) => {
            const handleHsnCodeSelect = hsnCode => {
              if (!hsnCode) {
                setSelectedHsnCode(null);
                setFieldValue('hsnCode', '');
                setFieldValue('selectedTaxRate', null);
                setFieldValue('selectedTaxOption', defaultTaxOption);
                hsnBottomSheet.close();
                return;
              }

              setSelectedHsnCode(hsnCode);
              setFieldValue('hsnCode', hsnCode.code);

              if (hsnCode.gstRate && Number(hsnCode.gstRate) > 0) {
                setFieldValue('selectedTaxRate', {
                  rate: Number(hsnCode.gstRate),
                  label: `${hsnCode.gstRate}% GST`,
                });
                setFieldValue('selectedTaxOption', {
                  id: 'without_tax',
                  label: 'Exclude Tax',
                  description:
                    'Price excludes taxes (tax will be added on top)',
                  icon: 'minus-circle-outline',
                });
              } else {
                setFieldValue('selectedTaxRate', null);
                setFieldValue('selectedTaxOption', defaultTaxOption);
              }

              hsnBottomSheet.close();
            };

            return (
              <>
                <KeyboardAwareScrollView
                  style={{ flex: 1 }}
                  contentContainerStyle={styles.scrollContent}
                  enableOnAndroid={true}
                  enableAutomaticScroll={true}
                  extraScrollHeight={Platform.OS === 'android' ? 140 : 90}
                  keyboardShouldPersistTaps="always"
                  keyboardDismissMode="on-drag"
                  keyboardOpeningTime={0}
                >
                  <View style={styles.content}>
                    {/* Header Section */}
                    <View style={styles.headerSection}>
                      <Icon
                        source="package-variant"
                        size={24}
                        color={theme.colors.primary}
                      />
                      <Text
                        style={[
                          styles.headerTitle,
                          { color: theme.colors.onSurface },
                        ]}
                      >
                        Product Details
                      </Text>
                    </View>

                    <Divider
                      style={[
                        styles.divider,
                        { backgroundColor: theme.colors.outline },
                      ]}
                    />

                    {/* Item Name Input */}
                    <TextInput
                      label="Item Name *"
                      mode="outlined"
                      value={values.itemName}
                      onChangeText={handleChange('itemName')}
                      onBlur={() => setFieldTouched('itemName', true)}
                      style={styles.input}
                      theme={{ roundness: 12 }}
                      contentStyle={styles.inputContent}
                      placeholder="Enter item name"
                      autoCapitalize="words"
                      maxLength={30}
                      error={touched.itemName && !!errors.itemName}
                    />
                    {touched.itemName && errors.itemName && (
                      <Text
                        style={{
                          color: theme.colors.error,
                          fontSize: 12,
                          marginTop: -4,
                          marginBottom: 8,
                        }}
                      >
                        {errors.itemName}
                      </Text>
                    )}

                    {/* Unit Selection */}
                    <View style={styles.inputContainer}>
                      <TextInput
                        label="Unit of Measurement *"
                        value={getUnitText(values.selectedUnit)}
                        mode="outlined"
                        editable={false}
                        style={[
                          styles.input,
                          isTransitioning && styles.inputDisabled,
                        ]}
                        theme={{ roundness: 12 }}
                        contentStyle={styles.inputContent}
                        right={<TextInput.Icon icon="chevron-down" />}
                        placeholder="Select unit"
                        error={touched.selectedUnit && !!errors.selectedUnit}
                      />
                      <TouchableOpacity
                        style={StyleSheet.absoluteFill}
                        onPress={() => {
                          unitSheet.expand();
                          Keyboard.dismiss();
                        }}
                        activeOpacity={0.7}
                        disabled={isTransitioning}
                        accessibilityLabel="Select unit of measurement"
                        accessibilityHint="Opens a list of available units"
                      />
                    </View>
                    {touched.selectedUnit && errors.selectedUnit && (
                      <Text
                        style={{
                          color: theme.colors.error,
                          fontSize: 12,
                          marginTop: -4,
                          marginBottom: 8,
                        }}
                      >
                        {errors.selectedUnit}
                      </Text>
                    )}

                    {/* Category Selection */}
                    <View style={styles.inputContainer}>
                      <TextInput
                        label="Item Category"
                        value={getCategoryText(values.selectedCategory)}
                        mode="outlined"
                        editable={false}
                        style={[
                          styles.input,
                          isTransitioning && styles.inputDisabled,
                        ]}
                        theme={{ roundness: 12 }}
                        contentStyle={styles.inputContent}
                        right={<TextInput.Icon icon="chevron-down" />}
                        placeholder="Select category"
                        error={
                          touched.selectedCategory && !!errors.selectedCategory
                        }
                      />
                      <TouchableOpacity
                        style={StyleSheet.absoluteFill}
                        onPress={() => {
                          categorySheet.expand();
                          Keyboard.dismiss();
                        }}
                        activeOpacity={0.7}
                        disabled={isTransitioning}
                        accessibilityLabel="Select item category"
                        accessibilityHint="Opens a list of available categories"
                      />
                    </View>
                    {touched.selectedCategory && errors.selectedCategory && (
                      <Text
                        style={{
                          color: theme.colors.error,
                          fontSize: 12,
                          marginTop: -4,
                          marginBottom: 8,
                        }}
                      >
                        {errors.selectedCategory}
                      </Text>
                    )}

                    {/* HSN/SAC Code Input */}
                    {storedata?.gstNumber && (
                      <View style={styles.inputContainer}>
                        <TextInput
                          label="HSN/SAC Code"
                          value={values.hsnCode}
                          onChangeText={handleChange('hsnCode')}
                          mode="outlined"
                          style={[
                            styles.input,
                            isTransitioning && styles.inputDisabled,
                          ]}
                          theme={{ roundness: 12 }}
                          contentStyle={styles.inputContent}
                          right={<TextInput.Icon icon="chevron-down" />}
                          placeholder="Select HSN"
                        />
                        <TouchableOpacity
                          style={StyleSheet.absoluteFill}
                          onPress={() => {
                            hsnBottomSheet.expand();
                          }}
                          activeOpacity={0.7}
                          disabled={isTransitioning}
                          accessibilityLabel="Select HSN Code"
                          accessibilityHint="Opens a list of available HSN Codes"
                        />
                      </View>
                    )}

                    {/* Sales Price Section */}
                    <View style={styles.salesPriceSection}>
                      <View style={styles.headerSection}>
                        <Icon
                          source="currency-inr"
                          size={24}
                          color={theme.colors.primary}
                        />
                        <Text
                          style={[
                            styles.headerTitle,
                            { color: theme.colors.onSurface },
                          ]}
                        >
                          Price
                        </Text>
                      </View>

                      <Divider
                        style={[
                          styles.divider,
                          { backgroundColor: theme.colors.outline },
                        ]}
                      />

                      {/* Purchase Price Input */}
                      <TextInput
                        label="Purchase Price (optional)"
                        mode="outlined"
                        value={values.purchasePrice}
                        onChangeText={handleChange('purchasePrice')}
                        onBlur={() => setFieldTouched('purchasePrice', true)}
                        style={[styles.input]}
                        theme={{ roundness: 12 }}
                        contentStyle={styles.salesPriceInputContent}
                        placeholder="Enter purchase price"
                        keyboardType="numeric"
                        maxLength={15}
                        error={touched.purchasePrice && !!errors.purchasePrice}
                      />
                      {touched.purchasePrice && errors.purchasePrice && (
                        <Text
                          style={{
                            color: theme.colors.error,
                            fontSize: 12,
                            marginTop: -4,
                            marginBottom: 8,
                          }}
                        >
                          {errors.purchasePrice}
                        </Text>
                      )}

                      {/* Sales Price Input with inline Tax Option Button */}
                      <View style={styles.salesPriceInputContainer}>
                        <TextInput
                          label="Sales Price *"
                          mode="outlined"
                          value={values.salesPrice}
                          onChangeText={handleChange('salesPrice')}
                          onBlur={() => setFieldTouched('salesPrice', true)}
                          style={styles.input}
                          theme={{ roundness: 12 }}
                          contentStyle={styles.salesPriceInputContent}
                          placeholder="Enter sales price"
                          keyboardType="numeric"
                          maxLength={15}
                          error={touched.salesPrice && !!errors.salesPrice}
                        />
                        {storedata?.gstNumber && (
                          <TouchableOpacity
                            style={[
                              styles.taxOptionButton,
                              {
                                backgroundColor:
                                  values.selectedTaxOption?.id === 'with_tax'
                                    ? theme.colors.primary
                                    : theme.colors.surfaceVariant,
                                borderColor:
                                  values.selectedTaxOption?.id === 'with_tax'
                                    ? theme.colors.primary
                                    : theme.colors.outline,
                              },
                            ]}
                            onPress={() => {
                              taxOptionSheet.present();
                              Keyboard.dismiss();
                            }}
                            disabled={isTransitioning}
                            activeOpacity={0.7}
                          >
                            <Icon
                              source={
                                values.selectedTaxOption?.icon ||
                                'minus-circle-outline'
                              }
                              size={14}
                              color={
                                values.selectedTaxOption?.id === 'with_tax'
                                  ? theme.colors.onPrimary
                                  : theme.colors.onSurfaceVariant
                              }
                            />
                            <Text
                              style={[
                                styles.taxOptionButtonText,
                                {
                                  color:
                                    values.selectedTaxOption?.id === 'with_tax'
                                      ? theme.colors.onPrimary
                                      : theme.colors.onSurfaceVariant,
                                },
                              ]}
                              numberOfLines={1}
                            >
                              {values.selectedTaxOption?.label || 'Exclude Tax'}
                            </Text>
                            <Icon
                              source="chevron-down"
                              size={14}
                              color={
                                values.selectedTaxOption?.id === 'with_tax'
                                  ? theme.colors.onPrimary
                                  : theme.colors.onSurfaceVariant
                              }
                            />
                          </TouchableOpacity>
                        )}
                      </View>
                      {touched.salesPrice && errors.salesPrice && (
                        <Text
                          style={{
                            color: theme.colors.error,
                            fontSize: 12,
                            marginTop: -4,
                            marginBottom: 8,
                          }}
                        >
                          {errors.salesPrice}
                        </Text>
                      )}

                      {isMrpEnabled && (
                        <>
                          <TextInput
                            label="MRP (optional)"
                            mode="outlined"
                            value={values.mrp}
                            onChangeText={handleChange('mrp')}
                            onBlur={() => setFieldTouched('mrp', true)}
                            style={styles.input}
                            theme={{ roundness: 12 }}
                            contentStyle={styles.salesPriceInputContent}
                            placeholder="Enter MRP"
                            keyboardType="numeric"
                            maxLength={15}
                            error={touched.mrp && !!errors.mrp}
                          />
                          {touched.mrp && errors.mrp && (
                            <Text
                              style={{
                                color: theme.colors.error,
                                fontSize: 12,
                                marginTop: -4,
                                marginBottom: 8,
                              }}
                            >
                              {errors.mrp}
                            </Text>
                          )}
                        </>
                      )}

                      {/* Discount Price Input with inline Discount Type Button */}
                      <View style={styles.discountPriceInputContainer}>
                        <TextInput
                          label="Discount on Sales"
                          mode="outlined"
                          value={values.discountPrice}
                          onChangeText={handleChange('discountPrice')}
                          onBlur={() => setFieldTouched('discountPrice', true)}
                          style={styles.input}
                          theme={{ roundness: 12 }}
                          contentStyle={styles.discountPriceInputContent}
                          placeholder="Enter discount on sales"
                          maxLength={10}
                          error={
                            touched.discountPrice && !!errors.discountPrice
                          }
                        />

                        {/* Inline Discount Type Button */}
                        <TouchableOpacity
                          style={[
                            styles.discountTypeButton,
                            {
                              backgroundColor:
                                values.selectedDiscountType?.id === 'amount'
                                  ? theme.colors.primary
                                  : theme.colors.surfaceVariant,
                              borderColor:
                                values.selectedDiscountType?.id === 'amount'
                                  ? theme.colors.primary
                                  : theme.colors.outline,
                            },
                          ]}
                          onPress={() => {
                            discountTypeSheet.present();
                            Keyboard.dismiss();
                          }}
                          disabled={isTransitioning}
                          activeOpacity={0.7}
                        >
                          <Icon
                            source={
                              values.selectedDiscountType?.icon || 'percent'
                            }
                            size={14}
                            color={
                              values.selectedDiscountType?.id === 'amount'
                                ? theme.colors.onPrimary
                                : theme.colors.onSurfaceVariant
                            }
                          />
                          <Text
                            style={[
                              styles.discountTypeButtonText,
                              {
                                color:
                                  values.selectedDiscountType?.id === 'amount'
                                    ? theme.colors.onPrimary
                                    : theme.colors.onSurfaceVariant,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {values.selectedDiscountType?.label || 'Percentage'}
                          </Text>
                          <Icon
                            source="chevron-down"
                            size={14}
                            color={
                              values.selectedDiscountType?.id === 'amount'
                                ? theme.colors.onPrimary
                                : theme.colors.onSurfaceVariant
                            }
                          />
                        </TouchableOpacity>
                      </View>
                      {values.salesPrice && values.discountPrice && (
                        <View style={{ marginBottom: 10 }}>
                          <Text
                            style={{
                              fontSize: 14,
                              color: theme.colors.onSurfaceVariant,
                              fontWeight: '500',
                            }}
                          >
                            {(() => {
                              const sale = Number(values.salesPrice) || 0;
                              const discount =
                                Number(values.discountPrice) || 0;
                              let finalPrice = sale;

                              if (
                                values.selectedDiscountType?.id === 'percentage'
                              ) {
                                finalPrice = sale - (sale * discount) / 100;
                              } else {
                                finalPrice = sale - discount;
                              }

                              if (finalPrice < 0) finalPrice = 0;

                              return `Sales Price (After Discount): ₹${finalPrice.toFixed(
                                2,
                              )}`;
                            })()}
                          </Text>
                        </View>
                      )}
                      {touched.discountPrice && errors.discountPrice && (
                        <Text
                          style={{
                            color: theme.colors.error,
                            fontSize: 12,
                            marginBottom: 8,
                          }}
                        >
                          {errors.discountPrice}
                        </Text>
                      )}
                    </View>

                    {/* Tax Rate Section - Conditionally Rendered */}
                    {storedata?.gstNumber && (
                      <>
                        <View style={styles.inputContainer}>
                          <TextInput
                            label="Tax Rate"
                            value={getTaxRateText(values.selectedTaxRate)}
                            mode="outlined"
                            editable={false}
                            style={[
                              styles.input,
                              isTransitioning && styles.inputDisabled,
                            ]}
                            theme={{ roundness: 12 }}
                            contentStyle={styles.inputContent}
                            right={<TextInput.Icon icon="chevron-down" />}
                            placeholder="Select tax rate"
                            error={
                              touched.selectedTaxRate &&
                              !!errors.selectedTaxRate
                            }
                          />
                          <TouchableOpacity
                            style={StyleSheet.absoluteFill}
                            onPress={() => taxRateSheet.present()}
                            activeOpacity={0.7}
                            disabled={isTransitioning}
                            accessibilityLabel="Select tax rate"
                            accessibilityHint="Opens a list of available GST tax rates"
                          />
                        </View>
                        {touched.selectedTaxRate && errors.selectedTaxRate && (
                          <Text
                            style={{
                              color: theme.colors.error,
                              fontSize: 12,
                              marginTop: -4,
                              marginBottom: 8,
                            }}
                          >
                            {errors.selectedTaxRate}
                          </Text>
                        )}
                      </>
                    )}
                  </View>

                  {/* Opening Stock Section */}
                  {isStockEnabled && (
                    <View style={styles.openingStockSection}>
                      {isFetchingProduct ? (
                        // Show a small spinner while fetching financial year stock
                        <ActivityIndicator
                          size="small"
                          style={{ marginVertical: 8, alignSelf: 'flex-start' }}
                          color={theme.colors.primary}
                        />
                      ) : !showOpeningStockInline ? (
                        <TouchableOpacity
                          onPress={openAddOpeningStockInline}
                          style={{
                            alignSelf: 'flex-start',
                            backgroundColor: theme.colors.background,
                            borderColor: theme.colors.primary + 20,
                            borderWidth: 1,
                            borderRadius: 12,
                            padding: 4,
                            marginVertical: 4,
                            paddingHorizontal: 16,
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 12,
                              color: theme.colors.primary,
                            }}
                          >
                            {openingStockValues.openingStock
                              ? 'Edit Opening Stock'
                              : 'Add Opening Stock'}
                          </Text>
                        </TouchableOpacity>
                      ) : (
                        <View style={{ width: '100%' }}>
                          <TextInput
                            label="Opening Stock (optional)"
                            mode="outlined"
                            value={String(
                              openingStockValues.openingStock,
                            ).trim()}
                            onChangeText={text => {
                              setOpeningStockValues(prev => {
                                const next = { ...prev, openingStock: text };
                                setOpeningStockErrors(
                                  validateOpeningStockValues(
                                    next.openingStock,
                                    next.value,
                                    isEditMode,
                                  ),
                                );
                                return next;
                              });
                            }}
                            onBlur={() =>
                              setOpeningStockTouched(prev => ({
                                ...prev,
                                openingStock: true,
                              }))
                            }
                            style={styles.input}
                            placeholder="Enter opening stock quantity (optional)"
                            keyboardType="numeric"
                            theme={{ roundness: 12 }}
                            error={
                              openingStockTouched.openingStock &&
                              !!openingStockErrors.openingStock
                            }
                          />
                          {openingStockTouched.openingStock &&
                            openingStockErrors.openingStock && (
                              <Text
                                style={{
                                  color: theme.colors.error,
                                  fontSize: 12,
                                  marginTop: -4,
                                  marginBottom: 8,
                                }}
                              >
                                {openingStockErrors.openingStock}
                              </Text>
                            )}

                          <TextInput
                            label="Opening Stock Value (optional)"
                            mode="outlined"
                            value={String(openingStockValues.value).trim()}
                            onChangeText={text => {
                              setOpeningStockValues(prev => {
                                const next = { ...prev, value: text };
                                setOpeningStockErrors(
                                  validateOpeningStockValues(
                                    next.openingStock,
                                    next.value,
                                    isEditMode,
                                  ),
                                );
                                return next;
                              });
                            }}
                            onBlur={() =>
                              setOpeningStockTouched(prev => ({
                                ...prev,
                                value: true,
                              }))
                            }
                            style={styles.input}
                            placeholder="Enter total opening stock value (in Total)"
                            keyboardType="numeric"
                            theme={{ roundness: 12 }}
                            error={
                              openingStockTouched.value &&
                              !!openingStockErrors.value
                            }
                          />
                          {openingStockTouched.value &&
                            openingStockErrors.value && (
                              <Text
                                style={{
                                  color: theme.colors.error,
                                  fontSize: 12,
                                  marginTop: -4,
                                  marginBottom: 8,
                                }}
                              >
                                {openingStockErrors.value}
                              </Text>
                            )}

                          <View
                            style={{
                              flexDirection: 'row',
                              alignItems: 'center',
                              backgroundColor: theme.colors.primary + '10',
                              borderRadius: 8,
                              paddingVertical: 6,
                              paddingHorizontal: 10,
                              marginTop: 4,
                              marginBottom: 8,
                            }}
                          >
                            <Icon
                              source="information-outline"
                              size={14}
                              color={theme.colors.primary}
                            />
                            <Text
                              style={{
                                fontSize: 12,
                                color: theme.colors.primary,
                                marginLeft: 6,
                                fontStyle: 'italic',
                              }}
                            >
                              Opening stock value = Opening stock qty × Purchase
                              rate
                            </Text>
                          </View>

                          <View style={{ flexDirection: 'row', marginTop: 8 }}>
                            <Button
                              mode="outlined"
                              onPress={() => setShowOpeningStockInline(false)}
                              style={{ flex: 1 }}
                            >
                              Close
                            </Button>
                          </View>
                        </View>
                      )}

                      {!showOpeningStockInline &&
                        openingStockValues.openingStock &&
                        openingStockValues.value && (
                          <Text style={styles.openingStockSummary}>
                            Opening Stock: {openingStockValues.openingStock},
                            Value: ₹{openingStockValues.value}
                          </Text>
                        )}
                    </View>
                  )}
                </KeyboardAwareScrollView>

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
                    disabled={
                      isTransitioning ||
                      !isValid ||
                      !hasPermission(permissions.CAN_MANAGE_PRODUCTS)
                    }
                    style={[styles.submitButton, { flex: 1 }]}
                    contentStyle={styles.submitButtonContent}
                    labelStyle={[
                      styles.submitButtonLabel,
                      {
                        color:
                          isTransitioning || !isValid
                            ? theme.colors.onBackground
                            : theme.colors.onPrimary,
                      },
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

                {/* Bottom Sheets */}
                <UnitSelectorBottomSheet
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
                    setTimeout(() => {
                      if (category) {
                        setCategoryToEdit(category);
                        addCategorySheet.expand(category);
                      } else {
                        setCategoryToEdit(null);
                        addCategorySheet.expand();
                      }
                    }, 300);
                  }}
                  refreshKey={categoryRefreshKey}
                />
                <AddCategoryBottomSheet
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
                  ref={hsnBottomSheet.bottomSheetRef}
                  selectedHsnCode={selectedHsnCode}
                  onHsnCodeSelect={handleHsnCodeSelect}
                  onAddNewHsnCode={handleAddNewHsnCode}
                  refreshKey={hsnCodeRefreshKey}
                />
                <AddHsnCodeBottomSheet
                  ref={addHsnSheet.bottomSheetRef}
                  onCreateHsnCode={handleCreateHsnCode}
                />
                <TaxRateSelectorBottomSheet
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
                <TaxSelectorBottomSheet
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
                              ((currentInput / salesPrice) * 100).toFixed(2),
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
                  ref={adjustSheetRef}
                  productId={productId}
                  costPrice={Number(itemToEdit?.costPrice || 0)}
                  selectedReason={selectedReason}
                  initialActionType={actionType}
                  onActionTypeChange={setActionType}
                  onOpenReason={() => {
                    adjustSheetRef.current?.close();
                    setTimeout(() => {
                      reasonSheetRef.current?.present();
                    }, 250);
                  }}
                  onStockAdjusted={() => {
                    Toast.show({
                      type: 'success',
                      text1: 'Success',
                      text2: 'Opening stock updated successfully.',
                    });
                  }}
                />
                <SelectStockReasonBottomSheet
                  ref={reasonSheetRef}
                  actionType={actionType}
                  selectedReason={selectedReason}
                  onSelect={reasonItem => {
                    setSelectedReason(reasonItem);
                    reasonSheetRef.current?.close();
                    setTimeout(() => {
                      adjustSheetRef.current?.present();
                    }, 250);
                  }}
                />
              </>
            );
          }}
        </Formik>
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
  container: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 120,
  },
  content: {
    paddingHorizontal: 20,
  },
  headerSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 8,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginLeft: 8,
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
    marginBottom: 8,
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
  taxOptionButton: {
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
    height: 48,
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
  errorText: {
    color: '#b00020',
    fontSize: 12,
    marginBottom: 8,
  },
});

export default AddItem;
