jest.mock('../src/screens/sales/DraftCapture', () => ({DraftCaptureButton:'DraftCaptureButton'}));
jest.mock('../src/screens/sales/PaymentMenu', () => 'PaymentMenu');
/* eslint-env jest */
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'Stub',
);
jest.mock('react-native-paper/lib/module/components/Surface', () => 'Stub');
jest.mock(
  'react-native-paper/lib/module/components/Portal/Portal',
  () => 'Stub',
);
jest.mock(
  'react-native-paper/lib/module/components/TouchableRipple/TouchableRipple',
  () => 'Stub',
);
jest.mock('react-native-paper/lib/module/components/Icon', () => 'Stub');
jest.mock('react-native-paper/lib/module/components/Divider', () => 'Stub');
import React from 'react';
import { act, create } from 'react-test-renderer';
import NewSale from '../src/screens/sales/NewSale';
import api from '../src/utils/api';
jest.mock('../src/screens/sales/InlineItemPicker', () => 'InlineItemPicker');
jest.mock('../src/screens/sales/BillDraft', () => 'BillDraft');
jest.mock('../src/components/TourTarget', () => 'TourTarget');
jest.mock('../src/components/VoiceSearch', () => 'VoiceSearch');
jest.mock('../src/components/Skeletons', () => 'Skeletons');
jest.mock('../src/components/Navbar', () => 'Navbar');
jest.mock(
  '../src/components/VendorContactSuggestions',
  () => 'VendorContactSuggestions',
);
jest.mock('../src/utils/invoiceTemplate', () => 'invoiceTemplate');
jest.mock('../src/components/CustomAlert', () => 'CustomAlert');
jest.mock(
  '../src/components/BottomSheet/CustomerDetailsSheet',
  () => 'CustomerDetailsSheet',
);
jest.mock(
  '../src/components/BottomSheet/DiscountBottomSheet',
  () => 'DiscountBottomSheet',
);
jest.mock(
  '../src/components/BottomSheet/PaymentMethodBottomSheet',
  () => 'PaymentMethodBottomSheet',
);
jest.mock(
  '../src/components/BottomSheet/AddInvoiceRemarksBottomSheet',
  () => 'AddInvoiceRemarksBottomSheet',
);
jest.mock(
  '../src/components/BottomSheet/CartItemBottomSheet',
  () => 'CartItemBottomSheet',
);
jest.mock('../src/utils/api', () => ({ post: jest.fn() }));
jest.mock('../src/hooks/useScrollChrome', () => ({
  useScrollChrome: () => ({}),
}));
jest.mock('../src/hooks/usePrintMode', () => ({ usePrintMode: () => 'a4' }));
jest.mock('../src/hooks/useRefreshStoreSettings', () => ({
  useRefreshStoreSettings: jest.fn(),
}));
jest.mock('../src/hooks/useInvoiceCatalogue', () => ({
  useInvoiceCatalogue: () => ({ records: [] }),
}));
jest.mock('react-native-sound', () =>
  Object.assign(jest.fn(), { setCategory: jest.fn() }),
);
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('react-native-webview', () => ({ WebView: 'Web' }));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'Safe' }));
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));
jest.mock(
  'react-native-paper/lib/module/components/Button/Button',
  () => 'Button',
);
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => 'Text',
);
jest.mock(
  'react-native-paper/lib/module/components/ActivityIndicator',
  () => 'Spinner',
);
const mockRoute = {
  params: {
    reviewedDraft: {
      customer: 'saved-customer',
      customerName: 'Raju Samanta',
      invoiceNumber: 'INV-2627-3',
      paymentMethod: 'upi',
      amountPaid: 15,
      items: [{ name: 'Pen', product: 'p', qty: 2, sellingPrice: 10 }],
    },
  },
};
const mockNavigation = {
  reset: jest.fn(),
  goBack: jest.fn(),
  getState: () => ({
    index: 3,
    routes: ['Home', 'VoiceInvoice', 'BillDraft', 'NewSale'].map(name => ({
      name,
    })),
  }),
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => mockRoute,
  useFocusEffect: jest.fn(),
}));
jest.mock('../src/context/AuthContext', () => ({
  permissions: {},
  useAuth: () => ({
    authState: { user: { store: { settings: {} } } },
    hasPermission: () => true,
    canCreateInvoice: () => ({ allowed: true }),
    updateAuthState: jest.fn(),
    fetchSubscription: jest.fn(),
  }),
}));
test('Confirm creates the reviewed draft once, stays on errors and opens the saved invoice on retry', async () => {
  let tree;
  await act(async () => {
    tree = create(<NewSale route={mockRoute} />);
  });
  const confirm = () =>
    tree.root.findByProps({ children: 'Confirm' }).props.onPress();
  api.post.mockResolvedValueOnce({ success: false, message: 'Check price' });
  await act(async () => {
    await Promise.all([confirm(), confirm()]);
  });
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(mockNavigation.reset).not.toHaveBeenCalled();
  const alert = tree.root.findByProps({ inline: true, message: 'Check price' });
  act(() => alert.props.onDismiss());
  api.post.mockResolvedValueOnce({ success: true, data: { _id: 'saved' } });
  await act(async () => {
    await confirm();
  });
  expect(api.post).toHaveBeenLastCalledWith(
    '/invoice',
    expect.objectContaining({
      invoiceNumber: 'INV-2627-3',
      grandTotal: 20,
      amountPaid: 15,
      amountDue: 5,
      paymentStatus: 'partial',
      paymentMethod: 'upi',
    }),
  );
  expect(mockNavigation.reset).toHaveBeenCalledWith({
    index: 1,
    routes: [
      { name: 'Home' },
      expect.objectContaining({ name: 'InvoiceDetail' }),
    ],
  });
  act(() => tree.unmount());
});
