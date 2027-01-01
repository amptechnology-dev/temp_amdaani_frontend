import React from 'react';
import { act, create } from 'react-test-renderer';
import VoiceNavigation from '../src/screens/dashboard/VoiceNavigation';
import api from '../src/utils/api';
jest.mock('../src/utils/api', () => ({ post: jest.fn() }));
jest.mock('../src/components/Navbar', () => 'Navbar');
jest.mock('../src/utils/invoiceRecording', () => ({
  createRecording: jest.fn(),
}));
jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({ planStatus: 'active', hasPermission: () => true }),
  permissions: {},
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'Safe' }));
jest.mock(
  'react-native-paper/lib/module/components/Button/Button',
  () => 'Button',
);
jest.mock(
  'react-native-paper/lib/module/components/TextInput/TextInput',
  () => 'Input',
);
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => 'Text',
);
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));
test('ambiguous command waits for a choice', async () => {
  const navigation = {
    addListener: jest.fn(() => jest.fn()),
    navigate: jest.fn(),
    replace: jest.fn(),
  };
  api.post.mockResolvedValue({
    success: true,
    data: {
      found: false,
      options: [
        { screen: 'SalesReport', title: 'Sales Report' },
        { screen: 'PurchaseReport', title: 'Purchase Report' },
      ],
    },
  });
  let tree;
  act(() => {
    tree = create(<VoiceNavigation navigation={navigation} />);
  });
  act(() => tree.root.findByType('Input').props.onChangeText('report'));
  await act(async () => {
    await tree.root.findByProps({ children: 'Send text' }).props.onPress();
  });
  expect(api.post).toHaveBeenCalledWith(
    '/v1/invoices/voice-navigate',
    { text: 'report' },
    expect.anything(),
  );
  expect(navigation.replace).not.toHaveBeenCalled();
  act(() =>
    tree.root.findByProps({ children: 'Sales Report' }).props.onPress(),
  );
  expect(navigation.replace).toHaveBeenCalledWith('SalesReport', {});
  act(() => tree.unmount());
});
