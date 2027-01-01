import { TourTarget } from '../../components/TourTarget';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Image,
  Platform,
  Keyboard,
} from 'react-native';
import {
  Text,
  TextInput,
  Button,
  Card,
  useTheme,
  SegmentedButtons,
  Divider,
  Surface,
  IconButton,
  Icon,
  Modal,
  Portal,
  List,
  ActivityIndicator,
  Chip,
} from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import StateSelectorBottomSheet from '../../components/BottomSheet/SelectStateBottomSheet';
import ImagePickerBottomSheet from '../../components/BottomSheet/ImagePickerBottomSheet';
import { launchImageLibrary, launchCamera } from 'react-native-image-picker';
import SignaturePadModal from '../../components/SignaturePadModal';
import api from '../../utils/api';
import { mergeProfileSession } from '../../utils/mergeProfileSession';
import ImageCropPicker from 'react-native-image-crop-picker';
import {
  ensureCameraPermission,
  ensurePhotoPermission,
} from '../../utils/permissions';
import Toast from 'react-native-toast-message';
import CustomAlert from '../../components/CustomAlert';
import { Formik } from 'formik';
import * as Yup from 'yup';
import { useAuth, permissions } from '../../context/AuthContext';
import * as ImagePicker from 'react-native-image-picker';
import BusinessTypeSelectorBottomSheet from '../../components/BottomSheet/BusinessTypeSelectorBottomSheet';
import GraphLoader from '../../components/GraphLoader';
import LinearGradient from 'react-native-linear-gradient';
import {
  actions,
  RichEditor,
  RichToolbar,
} from 'react-native-pell-rich-editor';

const bankFieldNames = [
  'bankName',
  'accountNo',
  'holderName',
  'ifsc',
  'branch',
];

const anyBankFilled = vals =>
  bankFieldNames.some(f => vals[f] && vals[f].trim() !== '');

const validationSchema = Yup.object().shape(
  {
    businessName: Yup.string().required('Business Name is required'),

    gstin: Yup.string()
      .nullable()
      .test(
        'valid-gstin',
        'Invalid GSTIN format',
        value =>
          !value ||
          /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(
            value,
          ),
      )
      .uppercase(),

    phoneNumber: Yup.string().matches(
      /^[0-9]{10}$/,
      'Phone Number must be 10 digits',
    ),

    emailId: Yup.string().email('Invalid email'),

    businessType: Yup.string().required('Business Type is required'),

    businessTagline: Yup.string().nullable(),
    registrationNo: Yup.string().nullable(),

    street: Yup.string().required('Street is required'),
    city: Yup.string().required('City is required'),
    state: Yup.string().required('State is required'),
    country: Yup.string().nullable(),

    pincode: Yup.string()
      .required('Pincode is required')
      .matches(/^[0-9]{6}$/, 'Pincode must be 6 digits'),

    // ✅ Bank fields — all reference each other, noSortEdges fixes cyclic error
    bankName: Yup.string()
      .nullable()
      .when(['accountNo', 'holderName', 'ifsc', 'branch'], {
        is: (...others) => others.some(v => v && v.trim()),
        then: schema => schema.required('Bank Name is required'),
        otherwise: schema => schema,
      }),

    accountNo: Yup.string()
      .nullable()
      .test(
        'accountNo-format',
        'Must be 9–18 digits',
        value => !value || /^[0-9]{9,18}$/.test(value),
      )
      .when(['bankName', 'holderName', 'ifsc', 'branch'], {
        is: (...others) => others.some(v => v && v.trim()),
        then: schema => schema.required('Account Number is required'),
        otherwise: schema => schema,
      }),

    holderName: Yup.string()
      .nullable()
      .when(['bankName', 'accountNo', 'ifsc', 'branch'], {
        is: (...others) => others.some(v => v && v.trim()),
        then: schema => schema.required('Holder Name is required'),
        otherwise: schema => schema,
      }),

    ifsc: Yup.string()
      .nullable()
      .test(
        'ifsc-format',
        'Invalid IFSC code',
        value => !value || /^[A-Z]{4}0[A-Z0-9]{6}$/.test(value),
      )
      .when(['bankName', 'accountNo', 'holderName', 'branch'], {
        is: (...others) => others.some(v => v && v.trim()),
        then: schema => schema.required('IFSC Code is required'),
        otherwise: schema => schema,
      }),

    branch: Yup.string()
      .nullable()
      .when(['bankName', 'accountNo', 'holderName', 'ifsc'], {
        is: (...others) => others.some(v => v && v.trim()),
        then: schema => schema.required('Branch is required'),
        otherwise: schema => schema,
      }),

    upiId: Yup.string()
      .matches(/^\w+@\w+$/, 'Invalid UPI ID')
      .nullable(),

    invoicePrefix: Yup.string()
      .trim()
      .required('Invoice prefix is required')
      .test(
        'valid-chars',
        'Prefix can only contain uppercase letters, /, or -',
        value => /^[A-Z/-]+$/.test(value || ''),
      )
      .test(
        'length',
        'Prefix must be 2–6 characters long. e.g- INV, A2Z, CAFE24',
        value => (value ? value.length >= 2 && value.length <= 6 : false),
      )
      .uppercase(),

    invoiceStartNumber: Yup.string()
      .matches(/^[0-9]+$/, 'Must be a number')
      .nullable(),

    userName: Yup.string().required('User Name is required'),
    userEmail: Yup.string().email('Invalid email'),
    userPhone: Yup.string().matches(/^[0-9]{10}$/, 'Must be 10 digits'),

    logo: Yup.mixed().nullable(),
    signature: Yup.mixed().nullable(),
  },
  [
    ['bankName', 'accountNo'],
    ['bankName', 'holderName'],
    ['bankName', 'ifsc'],
    ['bankName', 'branch'],
    ['accountNo', 'holderName'],
    ['accountNo', 'ifsc'],
    ['accountNo', 'branch'],
    ['holderName', 'ifsc'],
    ['holderName', 'branch'],
    ['ifsc', 'branch'],
  ],
);

// ───────── Icon colours ─────────
const ICON_COLORS = {
  store: '#1E88E5',
  'store-outline': '#1E88E5',
  domain: '#5E35B1',
  phone: '#43A047',
  email: '#E53935',
  'file-document-outline': '#FB8C00',
  'file-document': '#FB8C00',
  'certificate-outline': '#8E24AA',
  'format-quote-close': '#00ACC1',
  road: '#6D4C41',
  city: '#3949AB',
  map: '#00897B',
  'map-marker-outline': '#E53935',
  'map-marker-radius': '#D81B60',
  bank: '#2E7D32',
  'bank-outline': '#43A047',
  'credit-card-outline': '#F4511E',
  account: '#1E88E5',
  'bank-transfer': '#00897B',
  'source-branch': '#7CB342',
  qrcode: '#8E24AA',
  'image-outline': '#8E24AA',
  draw: '#00ACC1',
  'chevron-down': '#757575',
};
const iconColor = name => ICON_COLORS[name] || '#757575';

// ───────── Header card + section titles ─────────
const COMPLETION_FIELDS = [
  'businessName',
  'phoneNumber',
  'emailId',
  'gstin',
  'businessTagline',
  'registrationNo',
  'ownershipType',
  'street',
  'city',
  'state',
  'pincode',
  'bankName',
  'accountNo',
  'holderName',
  'ifsc',
  'branch',
  'upiId',
  'invoicePrefix',
  'invoiceTerms',
];

const heroStyles = StyleSheet.create({
  card: {
    marginHorizontal: 16,
    marginTop: 4,
    borderRadius: 22,
    padding: 18,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  logoWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: 'rgba(255,255,255,0.25)',
    borderWidth: 2,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 64, height: 64, borderRadius: 32 },
  initial: { color: '#fff', fontSize: 28, fontWeight: '800' },
  camBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  name: { color: '#fff', fontSize: 19, fontWeight: '800' },
  tagline: { color: 'rgba(255,255,255,0.85)', fontSize: 13, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginRight: 6,
    marginTop: 6,
  },
  chipText: { color: '#fff', fontSize: 11, fontWeight: '600', marginLeft: 4 },
  progressRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    marginBottom: 6,
  },
  progressLabel: { color: 'rgba(255,255,255,0.9)', fontSize: 12 },
  progressPct: { color: '#fff', fontSize: 12, fontWeight: '800' },
  track: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.3)',
    overflow: 'hidden',
  },
  fill: { height: 8, borderRadius: 4, backgroundColor: '#fff' },
});

const HERO_ICON_COLORS = {
  'check-decagram': '#69F0AE',
  domain: '#FFD54F',
  'certificate-outline': '#FF80AB',
};

const HeroChip = ({ label }) => (
  <View style={heroStyles.chip}>
    <Text numberOfLines={1} style={heroStyles.chipText}>
      {label}
    </Text>
  </View>
);

const ProfileHero = ({ values, onLogoPress }) => {
  const theme = useTheme();
  const filled =
    COMPLETION_FIELDS.filter(
      f => String(values?.[f] ?? '').trim() !== '',
    ).length +
    (values?.logo ? 1 : 0) +
    (values?.signature ? 1 : 0);
  const total = COMPLETION_FIELDS.length + 2;
  const pct = Math.round((filled / total) * 100);
  const initial = (values?.businessName || 'B').trim().charAt(0).toUpperCase();

  return (
    <LinearGradient
      colors={[theme.colors.primary, `${theme.colors.primary}B3`]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={heroStyles.card}
    >
      <View style={heroStyles.row}>
        <TourTarget as={TouchableOpacity} hint="Review the logo used for your business."
          activeOpacity={0.85}
          onPress={onLogoPress}
          style={heroStyles.logoWrap}
        >
          {values?.logo?.uri ? (
            <Image
              source={{ uri: values.logo.uri }}
              style={heroStyles.logo}
              resizeMode="cover"
            />
          ) : (
            <Text style={heroStyles.initial}>{initial}</Text>
          )}
        </TourTarget>

        <View style={{ flex: 1, marginLeft: 14 }}>
          <Text numberOfLines={1} style={heroStyles.name}>
            {values?.businessName || 'Your Business'}
          </Text>
          {!!values?.businessTagline && (
            <Text numberOfLines={1} style={heroStyles.tagline}>
              {values.businessTagline}
            </Text>
          )}
          <View style={heroStyles.chips}>
            {!!values?.gstin && (
              <HeroChip icon="check-decagram" label="GST registered" />
            )}
            {!!values?.businessType && (
              <HeroChip icon="domain" label={values.businessType} />
            )}
            {!!values?.ownershipType && (
              <HeroChip
                icon="certificate-outline"
                label={values.ownershipType}
              />
            )}
          </View>
        </View>
      </View>

      <TourTarget hint="See how much of your profile is complete." style={heroStyles.progressRow}>
        <Text style={heroStyles.progressLabel}>Profile completion</Text>
        <Text style={heroStyles.progressPct}>{pct}%</Text>
      </TourTarget>
      <View style={heroStyles.track}>
        <View style={[heroStyles.fill, { width: `${pct}%` }]} />
      </View>
    </LinearGradient>
  );
};

const SignaturePreview = ({ uri }) => {
  const [imageSize, setImageSize] = useState(null);

  useEffect(() => {
    let active = true;
    setImageSize(null);
    Image.getSize(
      uri,
      (width, height) => {
        if (active && width > 0 && height > 0) {
          setImageSize({ uri, width, height });
        }
      },
      () => {},
    );
    return () => { active = false; };
  }, [uri]);

  const aspectRatio = imageSize?.uri === uri
    ? imageSize.width / imageSize.height
    : null;

  return (
    <Image
      source={{ uri }}
      style={[
        styles.signaturePreview,
        aspectRatio ? { aspectRatio } : { height: 184 },
      ]}
      resizeMode="contain"
    />
  );
};

const SectionTitle = ({ title }) => {
  const theme = useTheme();
  return <Text style={{ fontSize: 17, fontWeight: '700', color: theme.colors.onSurface, marginBottom: 6 }}>{title}</Text>;
};

const Profile = ({ navigation }) => {
  const appTheme = useTheme();
  const theme = appTheme.dark ? {
    ...appTheme,
    colors: {
      ...appTheme.colors,
      background: '#0D1522',
      surface: '#121F30',
      surfaceVariant: '#142741',
      outline: '#34485F',
    },
  } : appTheme;
  const { authState, updateAuthState, hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState('basic');
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState(null);
  const stateSheetRef = useRef(null);
  const businessTypeSheetRef = useRef(null);
  const imagePickerSheetRef = useRef(null);
  const [updating, setUpdating] = useState(false);

  // replace previous formData state
  const [initialValues, setInitialValues] = useState(null);
  const formikRef = useRef(null);

  const richTextRef = useRef(null);
  const insets = useSafeAreaInsets();

  // Track original data from API
  const [originalData, setOriginalData] = useState({});

  // Track which upload type is active (logo or signature)
  const [activeUploadType, setActiveUploadType] = useState(null);

  // Signature modal states
  const [showSignaturePad, setShowSignaturePad] = useState(false);

  // Selected state object
  const [selectedStateObj, setSelectedStateObj] = useState(null);

  const [alertConfig, setAlertConfig] = useState({
    visible: false,
    title: '',
    message: '',
    type: 'info',
    actions: [],
  });

  const ownershipType = [
    'Sole Proprietorship',
    'Partnership',
    'Private Limited Company',
    'LLP',
    'Public Limited Company',
    'OPC',
    'Others',
  ];

  const showAlert = ({ title, message, type = 'info', actions = [] }) => {
    setAlertConfig({ visible: true, title, message, type, actions });
  };

  const hideAlert = () => {
    setAlertConfig(prev => ({ ...prev, visible: false }));
  };

  useEffect(() => {
    fetchProfileData();
  }, []);

  const fetchProfileData = async () => {
    try {
      setLoading(true);
      setProfileError(null);
      const response = await api.get('/auth/me');
      // console.log('Profile Data Response:', response);
      if (response.success && response.data) {
        const { data } = response;
        const store = data.store || {};
        const address = store.address || {};
        const bankDetails = store.bankDetails || {};
        const settings = store.settings || {};

        // Map API response to form fields
        const mappedData = {
          // Basic Details
          businessName: store.name || '',
          gstin: store.gstNumber || '',
          phoneNumber: store.contactNo || '',
          emailId: store.email || '',
          businessAddress: `${address.street || ''} ${address.city || ''} ${
            address.state || ''
          }`.trim(),
          pincode: address.postalCode || '',
          businessDescription: store.tagline || '',

          // Additional basic fields
          businessTagline: store.tagline || '',
          registrationNo: store.registrationNo || '',

          // Address details
          street: address.street || '',
          city: address.city || '',
          state: address.state || '',
          country: address.country || '',

          // Business Details
          ownershipType: store.ownershipType || '',
          businessType: store.type || '',
          businessCategory: '',

          // Bank Details
          bankName: bankDetails.bankName || '',
          accountNo: bankDetails.accountNo || '',
          holderName: bankDetails.holderName || '',
          ifsc: bankDetails.ifsc || '',
          branch: bankDetails.branch || '',
          upiId: bankDetails.upiId || '',

          // Invoice Settings
          invoicePrefix: settings.invoicePrefix || '',
          invoiceTerms: settings.invoiceTerms || '',
          invoiceStartNumber: settings.invoiceStartNumber?.toString() || '',
          watermarkText: settings.watermarkText || '',
          watermarkType: settings.watermarkType === 'image' ? 'image' : 'text',
          watermarkImageUrl: store.watermarkImageUrl || '',
          watermarkOrientation: ['diagonal', 'horizontal', 'vertical'].includes(
            settings.watermarkOrientation,
          ) ? settings.watermarkOrientation : 'diagonal',

          // User Details
          userName: data.name || '',
          userEmail: data.email || '',
          userPhone: data.phone || '',
        };

        // after building mappedData:
        setInitialValues(mappedData);

        // set originalData including original file objects (keep this to compare later)
        setOriginalData({
          ...mappedData,
          logo: store.logoUrl
            ? {
                uri: store.logoUrl,
                fileName: 'business_logo.jpg',
                isOriginal: true,
              }
            : null,
          signature: store.signatureUrl
            ? {
                uri: store.signatureUrl,
                type: 'upload',
                fileName: 'business_signature.jpg',
                isOriginal: true,
              }
            : null,
        });

        // also set initialValues to include logo/signature if present
        setInitialValues(prev => ({
          ...mappedData,
          logo: store.logoUrl
            ? {
                uri: store.logoUrl,
                fileName: 'business_logo.jpg',
                isOriginal: true,
              }
            : null,
          signature: store.signatureUrl
            ? {
                uri: store.signatureUrl,
                type: 'upload',
                fileName: 'business_signature.jpg',
                isOriginal: true,
              }
            : null,
        }));

        // Set selected state object for state selector
        if (address.state) {
          setSelectedStateObj({ name: address.state });
        }
      }
    } catch (error) {
      const message = error.response?.status === 401
        ? 'Your session could not be verified. Please sign in again if retrying does not work.'
        : 'Unable to load your profile. Please try again.';
      setProfileError(message);
      if (initialValues) {
        showAlert({ title: 'Unable to load profile', message, type: 'error' });
      }
    } finally {
      setLoading(false);
    }
  };

  // Function to get only changed fields using Formik values
  const getChangedFields = values => {
    const changes = {};

    // Field mappings - API field name: form field name
    const fieldMappings = {
      tagline: 'businessTagline',
      gstNumber: 'gstin',
      registrationNo: 'registrationNo',
      contactNo: 'phoneNumber',
      email: 'emailId',
      'address[street]': 'street',
      'address[city]': 'city',
      'address[state]': 'state',
      'address[postalCode]': 'pincode',
      'bankDetails[bankName]': 'bankName',
      'bankDetails[accountNo]': 'accountNo',
      'bankDetails[holderName]': 'holderName',
      'bankDetails[ifsc]': 'ifsc',
      'bankDetails[branch]': 'branch',
      'bankDetails[upiId]': 'upiId',
      'settings[invoiceTerms]': 'invoiceTerms',
      'settings[invoicePrefix]': 'invoicePrefix',
      'settings[watermarkText]': 'watermarkText',
      'settings[watermarkType]': 'watermarkType',
      'settings[watermarkOrientation]': 'watermarkOrientation',
      ownershipType: 'ownershipType', // ✅ Yeh line add karo
    };

    // Check each field for changes
    Object.entries(fieldMappings).forEach(([apiField, formField]) => {
      const currentValue = values[formField] || '';
      const originalValue = originalData[formField] || '';

      if (currentValue !== originalValue) {
        changes[apiField] = currentValue;
      }
    });

    return changes;
  };

  const handleSave = async values => {
    try {
      // console.log('Form values on save:', values);
      setLoading(true);

      // Get only changed fields using Formik values
      const changedFields = getChangedFields(values);

      // Check for file changes
      const logoChanged = values.logo && !values.logo.isOriginal;
      const signatureChanged = values.signature && !values.signature.isOriginal;

      // If no changes detected, show message
      if (
        Object.keys(changedFields).length === 0 &&
        !logoChanged &&
        !signatureChanged
      ) {
        showAlert({
          title: 'No Changes',
          message: 'No changes detected to save.',
          type: 'info',
        });
        setLoading(false);
        return;
      }

      const formDataToSend = new FormData();

      // Add only changed text fields
      Object.entries(changedFields).forEach(([fieldName, value]) => {
        formDataToSend.append(fieldName, value);
      });

      // Add files only if they're new/changed
      if (logoChanged && values.logo) {
        formDataToSend.append('logo', {
          uri: values.logo.uri,
          type: values.logo.type || 'image/jpeg',
          name: values.logo.fileName || 'logo.jpg',
        });
      }

      if (signatureChanged && values.signature) {
        formDataToSend.append('signature', {
          uri: values.signature.uri,
          type: values.signature.type || 'image/png',
          name: values.signature.fileName || 'signature.png',
        });
      }

      const response = await api.put('/store/update-my-store', formDataToSend, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      if (response.success) {
        Toast.show({ type: 'success', text1: 'Profile updated successfully' });

        const refreshed = await api.get('/auth/me');
        if (refreshed.success && refreshed.data) {
          await updateAuthState(current =>
            mergeProfileSession(current, authState, refreshed.data),
          );
        }

        await fetchProfileData();

        // fetchProfileData restores the saved values and uploaded image URLs.
      } else {
        showAlert({
          title: 'Error',
          message: response.message || 'Failed to update profile',
          type: 'error',
        });
      }
    } catch (error) {
      console.error('Save profile error:', error);
      showAlert({
        title: 'Error',
        message: 'Something went wrong try again later',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleStateSelect = state => {
    setSelectedStateObj(state);
    formikRef.current?.setFieldValue('state', state.name);
    stateSheetRef.current?.close();
  };

  // const openBusinessTypeSelector = () => {
  // if (businessTypeSheetRef.current) {
  // businessTypeSheetRef.current.expand();
  // }
  // };

  const openStateSelector = () => {
    stateSheetRef.current?.expand();
  };

  const handleCancel = () => {
    showAlert({
      title: 'Cancel',
      message: 'Are you sure you want to cancel? All changes will be lost.',
      type: 'warning',
      actions: [
        { label: 'No', mode: 'outlined', onPress: hideAlert },
        {
          label: 'Yes',
          mode: 'contained',
          color: 'red',
          onPress: () => {
            hideAlert();
            navigation?.goBack();
          },
        },
      ],
    });
  };

  // Handle image picker selection
  const handleImagePickerSelect = async option => {
    imagePickerSheetRef.current?.close();
    if (option.id === 'signature-pad') {
      setShowSignaturePad(true);
      return;
    }

    try {
      const isLogo = activeUploadType === 'logo';
      const cropOptions = {
        cropping: true,
        width: isLogo ? 800 : 1000,
        height: isLogo ? 800 : 400,
        freeStyleCropEnabled: !isLogo,
        compressImageQuality: 0.9,
        forceJpg: true,
        mediaType: 'photo',
      };

      const hasPermission =
        option.id === 'camera'
          ? await ensureCameraPermission()
          : await ensurePhotoPermission();
      if (!hasPermission) return;

      // 🟢 Android 14+ → use system Photo Picker automatically
      let res;
      if (option.id === 'camera') {
        res = await launchCamera({ mediaType: 'photo', quality: 0.9 });
      } else {
        res = await ImagePicker.launchImageLibrary({
          mediaType: 'photo',
          quality: 0.9,
          selectionLimit: 1,
          includeBase64: false,
          presentationStyle: 'fullScreen', // iOS fix
        });
      }

      if (!res || res.didCancel) return;
      if (res.errorCode) throw new Error(res.errorMessage || res.errorCode);

      const asset = res.assets?.[0];
      if (!asset?.uri) throw new Error('No image selected');

      // Preserve the whole signature instead of cropping it to a fixed ratio.
      if (!isLogo) {
        formikRef.current?.setFieldValue('signature', {
          uri: asset.uri,
          type: asset.type || 'image/jpeg',
          fileName: asset.fileName || `signature_${Date.now()}.jpg`,
          isOriginal: false,
        });
        return;
      }

      const cropped = await ImageCropPicker.openCropper({
        path: asset.uri,
        ...cropOptions,
      });

      const fileObj = {
        uri: cropped.path,
        type: 'image/jpeg',
        fileName: `${activeUploadType}_${Date.now()}.jpg`,
        isOriginal: false,
      };
      formikRef.current?.setFieldValue(activeUploadType, fileObj);
    } catch (error) {
      console.error('Image picker error:', error);
      showAlert({
        title: 'Error',
        message: 'Failed to process image.',
        type: 'error',
      });
    } finally {
      setActiveUploadType(null);
    }
  };
  // Handle logo upload with bottom sheet
  const handleLogoUpload = () => {
    Keyboard.dismiss();
    setActiveUploadType('logo');
    imagePickerSheetRef.current?.expand();
  };

  // Get options based on upload type
  const getPickerOptions = () => {
    if (activeUploadType === 'signature') {
      return [
        {
          id: 'camera',
          label: 'Take Picture',
          description: 'Open camera to capture',
          icon: 'camera-outline',
        },
        {
          id: 'gallery',
          label: 'Pick Photo',
          description: 'Choose from your photos',
          icon: 'image-multiple-outline',
        },
        {
          id: 'signature-pad',
          label: 'Draw Signature',
          description: 'Use your finger to draw',
          icon: 'draw',
        },
      ];
    }
    return [
      {
        id: 'camera',
        label: 'Take Picture',
        description: 'Open camera to capture',
        icon: 'camera-outline',
      },
      {
        id: 'gallery',
        label: 'Pick Photo',
        description: 'Choose from your photos',
        icon: 'image-multiple-outline',
      },
    ];
  };

  // Show signature options using bottom sheet
  const handleSignatureAction = () => {
    Keyboard.dismiss();
    setActiveUploadType('signature');
    imagePickerSheetRef.current?.expand();
  };

  // Handle signature from signature pad
  const handleSignatureComplete = signatureData => {
    if (signatureData?.uri) {
      formikRef.current?.setFieldValue('signature', {
        uri: signatureData.uri,
        type: signatureData.type || 'image/png',
        fileName: signatureData.fileName || `signature_${Date.now()}.png`,
        isOriginal: false,
      });
    }
    setShowSignaturePad(false);
  };

  // Remove signature
  const removeSignature = () => {
    showAlert({
      title: 'Remove Signature',
      message: 'Are you sure you want to remove the signature?',
      type: 'warning',
      actions: [
        { label: 'Cancel', mode: 'outlined', onPress: hideAlert },
        {
          label: 'Remove',
          mode: 'contained',
          color: 'red',
          onPress: () => {
            hideAlert();
            formikRef.current?.setFieldValue('signature', null);
          },
        },
      ],
    });
  };

  const renderBasicDetails = ({
    values,
    errors,
    touched,
    handleChange,
    handleBlur,
    setFieldValue,
  }) => (
    <View style={styles.tabContent}>
      <TourTarget hint="Update your business and contact details below." style={styles.sectionHeader}>
        <SectionTitle icon="store" title="Basic Details" />
        {/* <Text style={styles.sectionDescription}>Basic Business Details</Text> */}
      </TourTarget>

      {/* Business Name */}
      <TextInput
        outlineColor={theme.colors.outline}
        label={<Text>Business Name <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
        value={values.businessName}
        onChangeText={handleChange('businessName')}
        onBlur={handleBlur('businessName')}
        error={touched.businessName && !!errors.businessName}
        mode="outlined"
        editable={false}
        style={styles.input}
        theme={{
          roundness: 12,
          colors: {
            background: theme.colors.surface,
          },
        }}
      />
      {touched.businessName && errors.businessName && (
        <Text style={styles.errorText}>{errors.businessName}</Text>
      )}

      {/* Business Type */}
      <TouchableOpacity activeOpacity={1}>
        <TextInput
        outlineColor={theme.colors.outline}
          label={<Text>Business Type <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
          value={values.businessType}
          mode="outlined"
          style={styles.input}
          editable={false}
          right={
            <TextInput.Icon
              icon="chevron-down"
              color={iconColor('chevron-down')}
            />
          }
          pointerEvents="none"
          theme={{
            roundness: 12,
            colors: {
              background: theme.colors.surface,
            },
          }}
        />
      </TouchableOpacity>
      {touched.businessType && errors.businessType && (
        <Text style={styles.errorText}>{errors.businessType}</Text>
      )}

      {/* Phone Number */}
      <TextInput
        outlineColor={theme.colors.outline}
        label={<Text>Phone Number <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
        value={values.phoneNumber}
        onChangeText={handleChange('phoneNumber')}
        onBlur={handleBlur('phoneNumber')}
        error={touched.phoneNumber && !!errors.phoneNumber}
        mode="outlined"
        style={styles.input}
        maxLength={10}
        keyboardType="phone-pad"
        // placeholder="+91 9876543210"
        theme={{ roundness: 12 }}
      />
      {touched.phoneNumber && errors.phoneNumber && (
        <Text style={styles.errorText}>{errors.phoneNumber}</Text>
      )}

      {/* Email ID */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="Email ID"
        value={values.emailId}
        onChangeText={handleChange('emailId')}
        onBlur={handleBlur('emailId')}
        error={touched.emailId && !!errors.emailId}
        mode="outlined"
        style={styles.input}
        keyboardType="email-address"
        // placeholder="business@example.com"
        theme={{ roundness: 12 }}
      />
      {touched.emailId && errors.emailId && (
        <Text style={styles.errorText}>{errors.emailId}</Text>
      )}

      {/* GSTIN */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="GSTIN"
        value={values.gstin}
        onChangeText={handleChange('gstin')}
        onBlur={handleBlur('gstin')}
        error={touched.gstin && !!errors.gstin}
        mode="outlined"
        style={styles.input}
        editable={!originalData.gstin} // ✅ editable only if GST was empty
        // placeholder="22AAAAA0000A1Z5"
        theme={{
          roundness: 12,
          colors: {
            background: theme.colors.surface,
          },
        }}
      />
      {touched.gstin && errors.gstin && (
        <Text style={styles.errorText}>{errors.gstin}</Text>
      )}

      {/* Registration Number */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="Registration Number"
        value={values.registrationNo}
        onChangeText={handleChange('registrationNo')}
        onBlur={handleBlur('registrationNo')}
        error={touched.registrationNo && !!errors.registrationNo}
        mode="outlined"
        editable={!originalData.registrationNo} // editable only if empty
        style={styles.input}
        // placeholder="Business registration number"
        theme={{
          roundness: 12,
          colors: {
            background: theme.colors.surface,
          },
        }}
      />
      {touched.registrationNo && errors.registrationNo && (
        <Text style={styles.errorText}>{errors.registrationNo}</Text>
      )}

      {/* Registeration Type with Icon */}
      <Text style={styles.fieldLabel}>Registeration Type</Text>
      <View style={styles.chipContainer}>
        {ownershipType.map(type => (
          <Chip
            key={type}
            mode={values.ownershipType === type ? 'flat' : 'outlined'}
            selected={values.ownershipType === type}
            onPress={() => setFieldValue('ownershipType', type)}
            style={styles.chip}
            textStyle={styles.chipText}
          >
            {type}
          </Chip>
        ))}
      </View>
      {errors.ownershipType && (
        <Text style={styles.errorText}>{errors.ownershipType}</Text>
      )}

      {/* Business Tagline */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="Business Tagline"
        value={values.businessTagline}
        onChangeText={handleChange('businessTagline')}
        onBlur={handleBlur('businessTagline')}
        error={touched.businessTagline && !!errors.businessTagline}
        mode="outlined"
        style={styles.input}
        // placeholder="Your business tagline"
        theme={{ roundness: 12 }}
      />
      {touched.businessTagline && errors.businessTagline && (
        <Text style={styles.errorText}>{errors.businessTagline}</Text>
      )}

      {/* Address Section */}
      <TourTarget hint="Review your business address here." style={styles.sectionHeader}>
        <SectionTitle icon="map-marker-outline" title="Business Address" />
        {/* <Text style={styles.sectionDescription}>Business Address Details</Text> */}
      </TourTarget>

      {/* Street */}
      <TextInput
        outlineColor={theme.colors.outline}
        label={<Text>Street Address <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
        value={values.street}
        onChangeText={handleChange('street')}
        onBlur={handleBlur('street')}
        error={touched.street && !!errors.street}
        mode="outlined"
        style={styles.input}
        // placeholder="Street address"
        theme={{ roundness: 12 }}
      />
      {touched.street && errors.street && (
        <Text style={styles.errorText}>{errors.street}</Text>
      )}

      {/* City */}
      <TextInput
        outlineColor={theme.colors.outline}
        label={<Text>City <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
        value={values.city}
        onChangeText={handleChange('city')}
        onBlur={handleBlur('city')}
        error={touched.city && !!errors.city}
        mode="outlined"
        style={styles.input}
        // placeholder="City"
        maxLength={20}
        theme={{ roundness: 12 }}
      />
      {touched.city && errors.city && (
        <Text style={styles.errorText}>{errors.city}</Text>
      )}

      <TouchableOpacity onPress={openStateSelector} activeOpacity={0.7}>
        <TextInput
        outlineColor={theme.colors.outline}
          label={<Text>State <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
          value={values.state}
          mode="outlined"
          style={styles.input}
          // placeholder="Select state"
          right={
            <TextInput.Icon
              icon="chevron-down"
              color={iconColor('chevron-down')}
            />
          }
          editable={false}
          pointerEvents="none"
          maxLength={20}
          theme={{ roundness: 12 }}
        />
      </TouchableOpacity>

      {/* Pincode */}
      <TextInput
        outlineColor={theme.colors.outline}
        label={<Text>Pincode <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
        value={values.pincode}
        onChangeText={handleChange('pincode')}
        onBlur={handleBlur('pincode')}
        error={touched.pincode && !!errors.pincode}
        mode="outlined"
        style={styles.input}
        keyboardType="numeric"
        maxLength={6}
        // placeholder="400001"
        theme={{ roundness: 12 }}
      />
      {touched.pincode && errors.pincode && (
        <Text style={styles.errorText}>{errors.pincode}</Text>
      )}
    </View>
  );

  const renderBusinessDetails = ({
    values,
    errors,
    touched,
    handleChange,
    handleBlur,
    setFieldValue,
  }) => (
    <View style={styles.tabContent}>
      {/* Bank Details Section */}
      <TourTarget hint="Check the details in this profile section." style={styles.sectionHeader}>
        <SectionTitle icon="bank-outline" title="Bank Details" />
        <Text style={styles.sectionDescription}>
          Payment and banking information
        </Text>
      </TourTarget>

      {/* Bank Name */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="Bank Name"
        value={values.bankName}
        onChangeText={handleChange('bankName')}
        onBlur={handleBlur('bankName')}
        error={touched.bankName && !!errors.bankName}
        mode="outlined"
        style={styles.input}
        // placeholder="Bank name"
        theme={{ roundness: 12 }}
      />
      {touched.bankName && errors.bankName && (
        <Text style={styles.errorText}>{errors.bankName}</Text>
      )}

      {/* Account Number */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="Account Number"
        value={values.accountNo}
        onChangeText={handleChange('accountNo')}
        onBlur={handleBlur('accountNo')}
        error={touched.accountNo && !!errors.accountNo}
        mode="outlined"
        style={styles.input}
        keyboardType="numeric"
        // placeholder="Account number"
        maxLength={18}
        theme={{ roundness: 12 }}
      />
      {touched.accountNo && errors.accountNo && (
        <Text style={styles.errorText}>{errors.accountNo}</Text>
      )}

      {/* Account Holder Name */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="Account Holder Name"
        value={values.holderName}
        onChangeText={handleChange('holderName')}
        onBlur={handleBlur('holderName')}
        error={touched.holderName && !!errors.holderName}
        mode="outlined"
        style={styles.input}
        maxLength={25}
        // placeholder="Account holder name"
        theme={{ roundness: 12 }}
      />
      {touched.holderName && errors.holderName && (
        <Text style={styles.errorText}>{errors.holderName}</Text>
      )}

      {/* IFSC Code */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="IFSC Code"
        value={values.ifsc}
        onChangeText={handleChange('ifsc')}
        onBlur={handleBlur('ifsc')}
        error={touched.ifsc && !!errors.ifsc}
        mode="outlined"
        maxLength={20}
        style={styles.input}
        // placeholder="IFSC code"
        theme={{ roundness: 12 }}
      />
      {touched.ifsc && errors.ifsc && (
        <Text style={styles.errorText}>{errors.ifsc}</Text>
      )}
      {/* Branch */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="Branch"
        value={values.branch}
        onChangeText={handleChange('branch')}
        onBlur={handleBlur('branch')}
        error={touched.branch && !!errors.branch}
        mode="outlined"
        maxLength={20}
        style={styles.input}
        // placeholder="Branch name"
        theme={{ roundness: 12 }}
      />
      {touched.branch && errors.branch && (
        <Text style={styles.errorText}>{errors.branch}</Text>
      )}

      {/* UPI ID */}
      <TextInput
        outlineColor={theme.colors.outline}
        label="UPI ID"
        value={values.upiId}
        onChangeText={handleChange('upiId')}
        onBlur={handleBlur('upiId')}
        error={touched.upiId && !!errors.upiId}
        mode="outlined"
        maxLength={70}
        style={styles.input}
        // placeholder="UPI ID"
        theme={{ roundness: 12 }}
      />
      {touched.upiId && errors.upiId && (
        <Text style={styles.errorText}>{errors.upiId}</Text>
      )}

      {/* Invoice Settings Section */}
      <View style={styles.sectionHeader}>
        <SectionTitle icon="file-document-outline" title="Invoice Settings" />
        <Text style={styles.sectionDescription}>
          Configure invoice preferences
        </Text>
      </View>

      {/* Invoice Prefix */}
      <TextInput
        outlineColor={theme.colors.outline}
        label={<Text>Invoice Prefix <Text style={{ color: '#D32F2F' }}>*</Text></Text>}
        value={values.invoicePrefix}
        onChangeText={handleChange('invoicePrefix')}
        onBlur={handleBlur('invoicePrefix')}
        error={touched.invoicePrefix && !!errors.invoicePrefix}
        mode="outlined"
        maxLength={8}
        style={[styles.input, { textTransform: 'uppercase' }]}
        placeholder="Enter prefix (e.g. INV, A2Z, CAFE24)"
        theme={{ roundness: 12 }}
      />
      {touched.invoicePrefix && errors.invoicePrefix && (
        <Text style={styles.errorText}>{errors.invoicePrefix}</Text>
      )}

      {/* Invoice Terms */}
      <Text style={styles.fieldLabel}>Invoice Terms & Conditions</Text>
      <RichEditor
        ref={richTextRef}
        initialContentHTML={values.invoiceTerms} // Formik value
        placeholder="Enter invoice terms and conditions"
        onChange={html => {
          // yaha pe tum Formik ka setFieldValue use kar sakte ho
          setFieldValue('invoiceTerms', html);
        }}
        editorStyle={{
          backgroundColor: theme.colors.background,
          padding: 10,
          color: theme.colors.onBackground,
          placeholderColor: theme.colors.disabled,
        }}
        style={styles.richeditor}
      />

      {/* Toolbar for Bold / Italic / etc */}
      <RichToolbar
        editor={richTextRef}
        actions={[
          actions.setBold,
          actions.setItalic,
          actions.setUnderline,
          actions.insertBulletsList,
          actions.insertOrderedList,
          actions.undo,
          actions.redo,
          'dismissKeyboard',
        ]}
        style={[styles.toolbar, { backgroundColor: theme.colors.background }]} // Optional stylingstyles.toolbar}
        dismissKeyboard={() => richTextRef.current?.blurContentEditor()}
      />

      {/* Business Logo */}
      <View style={styles.uploadSection}>
        <SectionTitle icon="image-outline" title="Business Logo" />
        <Text style={styles.sectionDescription}>
          Upload your business logo for invoices
        </Text>

        <TouchableOpacity
          style={styles.uploadButton}
          onPress={handleLogoUpload}
        >
          {values.logo ? (
            <View style={styles.uploadedImageContainer}>
              <Image
                source={{ uri: values.logo.uri }}
                style={styles.uploadedSignature}
                resizeMode="contain"
              />
              {values.logo.uri && !values.logo.uri.includes('http') && (
                <IconButton
                  icon="close-circle"
                  size={24}
                  onPress={() => setFieldValue('logo', null)}
                  style={styles.removeButton}
                  iconColor="white"
                  containerColor="#e74c3c"
                />
              )}
            </View>
          ) : (
            <View style={styles.uploadPlaceholder}>
              <Text style={styles.uploadText}>Tap to upload logo</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      {/* Digital Signature */}
      <View style={[styles.uploadSection, { marginBottom: 0 }]}>
        <SectionTitle icon="draw" title="Digital Signature" />
        <Text style={styles.sectionDescription}>
          Upload your signature for invoices
        </Text>

        <TouchableOpacity
          style={[styles.uploadButton, styles.signatureBox]}
          onPress={handleSignatureAction}
        >
          {values.signature ? (
            <View
              style={[
                styles.uploadedImageContainer,
                { minHeight: 224, justifyContent: 'center' },
              ]}
            >
              <SignaturePreview uri={values.signature.uri} />
              <View style={styles.signatureTypeIndicator}>
                <Text style={styles.signatureTypeText}>
                  {values.signature.type === 'drawn' ? 'Drawn' : 'Uploaded'}
                </Text>
              </View>
              {values.signature.uri &&
                !values.signature.uri.includes('http') && (
                  <IconButton
                    icon="close-circle"
                    size={24}
                    onPress={() => setFieldValue('signature', null)}
                    style={styles.removeButton}
                    iconColor="white"
                    containerColor="#e74c3c"
                  />
                )}
            </View>
          ) : (
            <View style={styles.uploadPlaceholder}>
              <Text style={styles.uploadText}>Tap to add signature</Text>
              <Text style={styles.uploadSubText}>
                Draw or upload from gallery
              </Text>
            </View>
          )}
        </TouchableOpacity>
        <Button
          mode="outlined"
          icon="draw"
          onPress={() => {
            Keyboard.dismiss();
            setShowSignaturePad(true);
          }}
          style={styles.drawSignatureButton}
        >
          Draw signature
        </Button>
      </View>

      <View style={styles.sectionHeader}>
        <SectionTitle icon="format-text" title="Bill Watermark" />
        <Text style={styles.sectionDescription}>
          {values.watermarkType === 'image' ? 'Use your saved watermark image on bills.' : 'Leave the text blank for no watermark.'}
        </Text>
        <SegmentedButtons
          value={values.watermarkType}
          onValueChange={value => setFieldValue('watermarkType', value)}
          buttons={[
            { value: 'text', label: 'Text' },
            { value: 'image', label: 'Image' },
          ]}
        />
        {values.watermarkType === 'image' ? (
          values.watermarkImageUrl ? (
            <Image source={{ uri: values.watermarkImageUrl }} resizeMode="contain" style={{ width: 100, height: 100, marginVertical: 12 }} accessibilityLabel="Saved watermark image" />
          ) : <Text style={styles.sectionDescription}>No watermark image saved.</Text>
        ) : (
        <TextInput
          label="Watermark text"
          value={values.watermarkText}
          onChangeText={handleChange('watermarkText')}
          onBlur={handleBlur('watermarkText')}
          mode="outlined"
          outlineColor={theme.colors.outline}
          style={styles.input}
          theme={{ roundness: 12 }}
        />
        )}
        <SegmentedButtons
          value={values.watermarkOrientation}
          onValueChange={value => setFieldValue('watermarkOrientation', value)}
          buttons={[
            { value: 'diagonal', label: 'Cross' },
            { value: 'horizontal', label: 'Horizontal' },
            { value: 'vertical', label: 'Vertical' },
          ]}
        />
        <View
          style={[styles.watermarkPreview, { borderColor: theme.colors.outline }]}
          accessibilityLabel="Bill watermark preview"
        >
          {values.watermarkType === 'image' ? (
            !!values.watermarkImageUrl && <Image
              source={{ uri: values.watermarkImageUrl }}
              resizeMode="contain"
              style={{ width: 100, height: 100, opacity: 0.1, transform: [{ rotate: values.watermarkOrientation === 'vertical' ? '-90deg' : values.watermarkOrientation === 'horizontal' ? '0deg' : '-35deg' }] }}
            />
          ) : !!values.watermarkText.trim() && (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.watermarkPreviewText,
                {
                  color: theme.colors.onSurface,
                  transform: [{ rotate: values.watermarkOrientation === 'vertical'
                    ? '-90deg'
                    : values.watermarkOrientation === 'horizontal' ? '0deg' : '-35deg' }],
                },
              ]}
            >
              {values.watermarkText}
            </Text>
          )}
        </View>
      </View>
    </View>
  );

  // Loading screen
  if (loading) {
    return (
      <SafeAreaView
        style={[styles.container, { backgroundColor: theme.colors.background }]}
      >
        <Navbar title="Business Profile" help="Business" />
        <View style={styles.loadingContainer}>
          <GraphLoader label="Loading profile…" />
        </View>
      </SafeAreaView>
    );
  }

  if (!initialValues) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
        <Navbar title="Business Profile" help="Business" />
        <View style={[styles.loadingContainer, { padding: 24 }]}>
          <Text style={{ textAlign: 'center', marginBottom: 16 }}>
            {profileError || 'Unable to load your profile. Please try again.'}
          </Text>
          <Button mode="contained" onPress={fetchProfileData}>Retry</Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
    >
      <Formik
        innerRef={formikRef}
        initialValues={initialValues}
        validationSchema={validationSchema}
        onSubmit={values => {
          // console.log('Formik submit triggered with values:', values);
          return handleSave(values); // return the promise so Formik awaits and resets isSubmitting
        }} // handleSave will now receive form values
        enableReinitialize
        validateOnChange={true} // ← add this
        validateOnBlur={true}
      >
        {({
          handleChange,
          handleBlur,
          handleSubmit,
          setFieldValue,
          values,
          errors,
          touched,
          isSubmitting,
        }) => (
          <>
            {/* Header */}
            <Navbar title="Business Profile" help="Business" />

            {/* Tab Navigation */}
            <View style={styles.tabContainer}>
              <View
                style={[
                  styles.tabPill,
                  { backgroundColor: theme.colors.surfaceVariant },
                ]}
              >
                {[
                  {
                    value: 'basic',
                    label: 'Business Details',
                    icon: 'store-outline',
                  },
                  {
                    value: 'business',
                    label: 'Bank and Invoice',
                    icon: 'bank-outline',
                  },
                ].map(t => {
                  const active = activeTab === t.value;
                  return (
                    <TouchableOpacity
                      key={t.value}
                      activeOpacity={0.85}
                      onPress={() => setActiveTab(t.value)}
                      style={[
                        styles.tabPillItem,
                        active && {
                          backgroundColor: theme.colors.primary,
                          elevation: 3,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          marginLeft: 6,
                          fontSize: 13,
                          fontWeight: active ? '700' : '500',
                          color: active
                            ? '#fff'
                            : theme.colors.onSurfaceVariant,
                        }}
                      >
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Content */}
            <View style={{ flex: 1 }}>
              <KeyboardAwareScrollView
                enableOnAndroid
                extraScrollHeight={24}
                enableResetScrollToCoords={false}
                keyboardDismissMode="on-drag"
                style={styles.scrollView}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                onScrollBeginDrag={() =>
                  richTextRef.current?.blurContentEditor()
                }
              >
                <ProfileHero values={values} onLogoPress={handleLogoUpload} />
                <Surface
                  style={[styles.contentContainer, styles.contentCard]}
                  elevation={1}
                >
                  {activeTab === 'basic'
                    ? renderBasicDetails({
                        values,
                        errors,
                        touched,
                        handleChange,
                        handleBlur,
                        setFieldValue,
                      })
                    : renderBusinessDetails({
                        values,
                        errors,
                        touched,
                        handleChange,
                        handleBlur,
                        setFieldValue,
                      })}
                </Surface>
                {/* Bottom spacing for buttons */}
                <View style={styles.bottomSpacing} />
              </KeyboardAwareScrollView>
            </View>

            {/* Bottom Buttons */}
            <View
              style={[
                styles.buttonContainer,
                {
                  backgroundColor: theme.colors.background,
                  elevation: 8,
                  borderTopLeftRadius: 22,
                  borderTopRightRadius: 22,
                  paddingBottom: insets.bottom,
                },
              ]}
            >
              <Divider />
              <View style={styles.buttonRow}>
                <Button
                  mode="outlined"
                  onPress={handleCancel}
                  style={[styles.button, styles.cancelButton]}
                  labelStyle={styles.cancelButtonText}
                >
                  Cancel
                </Button>
                <Button
                  mode="contained"
                  onPress={() => {
                    if (!isSubmitting && !updating) handleSubmit();
                  }}
                  disabled={!hasPermission(permissions.CAN_MANAGE_STORE)}
                  loading={isSubmitting || updating}
                  buttonColor={theme.colors.primary}
                  textColor="#fff"
                  style={[styles.button, styles.saveButton]}
                  labelStyle={{
                    color: hasPermission(permissions.CAN_MANAGE_STORE)
                      ? '#fff'
                      : theme.colors.onBackground,
                    fontWeight: '700',
                  }}
                >
                  {isSubmitting || updating ? 'Saving...' : 'Save Profile'}
                </Button>
              </View>
            </View>

            {/* State Selector Bottom Sheet */}
            <StateSelectorBottomSheet
              ref={stateSheetRef}
              onStateSelect={handleStateSelect}
              selectedState={selectedStateObj}
              title="Select State"
              // placeholder="Search states..."
              showSearch={true}
              showRegionFilter={true}
              showCapital={true}
              snapPoints={['50%', '80%']}
              enablePanDownToClose={true}
              enableDynamicSizing={false}
            />

            {/* Image Picker Bottom Sheet */}
            <ImagePickerBottomSheet
              ref={imagePickerSheetRef}
              title={
                activeUploadType === 'logo' ? 'Upload Logo' : 'Add Signature'
              }
              subtitle={
                activeUploadType === 'logo'
                  ? 'Choose how to upload your business logo'
                  : 'Choose how to add your signature'
              }
              onSelect={handleImagePickerSelect}
              options={getPickerOptions()}
              snapPoints={activeUploadType === 'signature' ? ['65%'] : ['45%']}
              initialSnapIndex={-1}
              enablePanDownToClose={true}
            />

            {/* <BusinessTypeSelectorBottomSheet
 ref={businessTypeSheetRef}
 onBusinessTypeSelect={type => {
 formikRef.current?.setFieldValue('businessType', type.name);
 businessTypeSheetRef.current?.close();
 }
 }
 /> */}

            {/* Signature Pad Modal */}
            <SignaturePadModal
              visible={showSignaturePad}
              title="Draw your signature"
              onDone={handleSignatureComplete}
              onCancel={() => setShowSignaturePad(false)}
            />
            <CustomAlert
              visible={alertConfig.visible}
              onDismiss={hideAlert}
              title={alertConfig.title}
              message={alertConfig.message}
              type={alertConfig.type}
              actions={alertConfig.actions}
            />
          </>
        )}
      </Formik>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    opacity: 0.7,
  },
  header: {
    paddingVertical: 8,
  },
  headerContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  headerTitle: {
    fontWeight: '600',
  },
  tabContainer: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  segmentedButtons: {
    marginHorizontal: 0,
  },
  scrollView: {
    flex: 1,
  },
  contentContainer: {
    margin: 16,
    borderRadius: 12,
  },
  tabContent: {
    padding: 20,
  },
  input: {
    marginTop: 4,
    marginBottom: 16,
  },
  sectionHeader: {
    marginTop: 24,
    marginBottom: 16,
  },
  uploadSection: {
    marginBottom: 16,
  },
  drawSignatureButton: {
    marginTop: 12,
    borderRadius: 12,
  },
  watermarkPreview: {
    marginTop: 16,
    height: 200,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  watermarkPreviewText: {
    width: 170,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '700',
    opacity: 0.18,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  sectionDescription: {
    fontSize: 14,
    opacity: 0.7,
    marginBottom: 12,
  },
  uploadButton: {
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(128,128,128,0.4)',
    backgroundColor: 'rgba(128,128,128,0.06)',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
  },
  uploadPlaceholder: {
    alignItems: 'center',
  },
  signatureBox: {
    minHeight: 240,
    padding: 8,
  },
  uploadText: {
    marginTop: 8,
    fontSize: 16,
    fontWeight: '500',
  },
  uploadSubText: {
    marginTop: 4,
    fontSize: 14,
    opacity: 0.6,
  },
  uploadedImageContainer: {
    position: 'relative',
    alignItems: 'center',
    width: '100%',
  },
  uploadedSignature: {
    width: '100%',
    height: 110,
    borderRadius: 8,
  },
  signaturePreview: {
    width: '100%',
    flexShrink: 0,
  },
  signatureTypeIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: 'rgba(33, 150, 243, 0.1)',
    borderRadius: 12,
  },
  signatureTypeText: {
    marginLeft: 4,
    fontSize: 12,
    fontWeight: '500',
    color: '#2196F3',
  },
  removeButton: {
    position: 'absolute',
    top: -15,
    right: -15,
  },
  infoCard: {
    marginTop: 16,
    backgroundColor: 'rgba(33, 150, 243, 0.05)',
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  infoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  infoTitle: {
    fontWeight: '600',
    color: '#2196F3',
    marginLeft: 4,
  },
  infoText: {
    lineHeight: 20,
    opacity: 0.8,
  },
  bottomSpacing: {
    height: 100,
  },
  buttonContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
  buttonRow: {
    flexDirection: 'row',
    padding: 16,
    gap: 12,
  },
  contentCard: {
    borderRadius: 22,
    overflow: 'hidden',
    marginTop: 12,
  },
  tabPill: {
    flexDirection: 'row',
    borderRadius: 18,
    padding: 4,
  },
  tabPillItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 14,
  },
  button: {
    borderRadius: 14,
    flex: 1,
    paddingVertical: 4,
  },
  cancelButton: {
    borderColor: '#757575',
  },
  cancelButtonText: {
    color: '#757575',
  },
  saveButton: {
    elevation: 2,
  },
  fieldLabel: {
    fontSize: 16,
    fontWeight: '500',
    marginTop: 12,
    marginBottom: 4,
    marginLeft: 4,
  },
  chipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: 16,
  },
  chipLabel: {
    fontSize: 12,
    marginBottom: 8,
    color: 'rgba(0, 0, 0, 0.54)',
  },
  chipsWrapper: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    margin: 4,
  },
  chipText: {
    fontSize: 12,
  },

  // Modal styles
  modalContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    padding: 24,
  },
  modalTitle: {
    fontWeight: '600',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    textAlign: 'center',
    opacity: 0.7,
    marginBottom: 24,
  },
  optionsList: {
    marginBottom: 20,
  },
  optionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 16,
    paddingHorizontal: 4,
  },
  optionContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  optionTextContainer: {
    marginLeft: 16,
    flex: 1,
  },
  optionTitle: {
    fontWeight: '500',
    marginBottom: 2,
  },
  optionDescription: {
    opacity: 0.7,
  },
  optionDivider: {
    marginVertical: 4,
  },
  modalCancelButton: {
    marginTop: 8,
  },
  errorText: {
    color: 'red',
    marginBottom: 8,
  },
  toolbar: {
    marginBottom: 16,
    borderRadius: 12,
    borderTopStartRadius: 0,
    borderTopEndRadius: 0,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.12)',
  },
  richeditor: {
    marginTop: 8,
    minHeight: 150,
    borderBottomRightRadius: 0,
    borderBottomLeftRadius: 0,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.12)',
  },
  richeditorContainer: {
    borderWidth: 1,
    borderColor: 'rgba(0, 0, 0, 0.12)',
    borderRadius: 12,
    marginBottom: 8,
  },
});

export default Profile;
