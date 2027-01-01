jest.mock('@react-native-async-storage/async-storage', () => ({getItem: jest.fn(async () => null)}));
/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { FlatList } from 'react-native';
import Settings from '../src/screens/menu/settings';
import api from '../src/utils/api';
let mockAuth;
jest.mock('../src/context/AuthContext', () => ({
  permissions: { CAN_MANAGE_SETTINGS: 'settings' },
  useAuth: () => ({
    authState: mockAuth,
    hasPermission: () => true,
    updateAuthState: async fn => {
      mockAuth = fn(mockAuth);
    },
  }),
}));
jest.mock('../src/utils/api', () => ({ put: jest.fn(), post: jest.fn() }));
jest.mock('react-native-paper/lib/module/components/List/List', () => ({ Item: 'Item' }));
jest.mock('react-native-paper/lib/module/components/Divider', () => 'Divider');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Portal/Portal', () => () => null);
jest.mock(
  'react-native-paper/lib/module/components/TouchableRipple/TouchableRipple',
  () => 'TouchableRipple',
);
jest.mock('react-native-paper/lib/module/components/Icon', () => 'Icon');
jest.mock('react-native-paper/lib/module/components/Switch/Switch', () => 'Switch');
jest.mock('react-native-paper/lib/module/components/Modal', () => 'Modal');
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () => 'TextInput');
jest.mock('react-native-device-info', () => ({ getVersion: () => '1' }));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({}) }));
jest.mock('../src/components/TourTarget', () => ({ TourTarget: 'Target' }));
jest.mock('../src/components/PremiumBadge', () => 'Badge');
jest.mock('../src/components/PlanAccess', () => ({ usePlanAccess: () => ({}) }));
jest.mock('../src/components/Navbar', () => 'Navbar');
jest.mock('../src/context/ThemeContext', () => ({
  useThemeContext: () => ({ themeMode: 'light' }),
}));
jest.mock('../src/context/AppLockContext', () => ({ useAppLock: () => ({}) }));
jest.mock('../src/components/BottomSheet/TermsBottomSheet', () => 'Terms');
test.each([true, false])(
  'batch switch stays optimistic and reconciles a save with success=%s',
  async success => {
    mockAuth = {
      user: {
        store: { _id: 'store', settings: { batchTracking: true, batchNumberTracking: false } },
      },
    };
    let resolve, view, save;
    api.put.mockReturnValueOnce(
      new Promise(done => {
        resolve = done;
      }),
    );
    api.post.mockResolvedValue({ success: true });
    act(() => {
      view = create(<Settings />);
    });
    const row = title =>
      view.root
        .findAllByType(FlatList)[0]
        .props.data.flatMap(s => s.data)
        .find(r => r.title === title);
    act(() => {
      save = row('Batch Number').onToggle(true);
    });
    expect(row('Batch Number').value).toBe(true);
    expect(row('Stock Management').value).toBe(true);
    expect(api.put).toHaveBeenCalledWith('/store/update-my-store', {settings:{batchNumberTracking:true,batchTracking:false,stockManagement:true}});
    expect(row('Barcode, Batch & Expiry').value).toBe(false);
    expect(row('Barcode, Batch & Expiry').disabled).toBe(true);
    await act(async () => {
      resolve({ success });
      await save;
    });
    expect(row('Batch Number').value).toBe(success);
    expect(row('Barcode, Batch & Expiry').value).toBe(!success);
    expect(row('Batch Number').disabled).toBe(false);
    act(() => view.unmount());
  },
);
