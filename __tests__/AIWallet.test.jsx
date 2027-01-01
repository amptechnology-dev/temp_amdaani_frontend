/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Text } from 'react-native';
import AIWallet from '../src/screens/dashboard/AIWallet';
import api from '../src/utils/api';
jest.mock('../src/utils/api', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'Safe' }));
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));
jest.mock('react-native-linear-gradient', () => 'Gradient');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-svg', () => ({ SvgXml: 'SvgXml' }));
jest.mock('../src/components/BillActions', () => 'BillActions');
jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    authState: { user: { store: { name: 'City Stationery' } } },
  }),
  permissions: {},
}));
test('usage cards distinguish missing voice limits from zero images and show minute plans', async () => {
  const limits = { images: 0 };
  api.get.mockImplementation(async path =>
    path === '/invoice/ai-credit'
      ? {
          success: true,
          data: {
            balance: 1,
            freeLeft: 0,
            limits: { ...limits },
            rates: { audioUnit: 'minute', audioRate: 0, imageRate: 0 },
          },
        }
      : { success: false },
  );
  let tree;
  await act(async () => {
    tree = create(<AIWallet navigation={{}} />);
  });
  const labels = () =>
    tree.root.findAllByType(Text).map(n => [n.props.children].flat().join(''));
  expect(labels()).toEqual(
    expect.arrayContaining([
      'Voice',
      'Image',
      'Limit unavailable',
      '0',
      'images left',
      '₹0 per minute',
      '₹0 per image',
    ]),
  );
  limits.audioMinutes = 15;
  await act(async () =>
    tree.root
      .findByProps({ accessibilityLabel: 'Refresh credits' })
      .props.onPress(),
  );
  expect(labels()).toEqual(expect.arrayContaining(['15', 'minutes left']));
  expect(labels()).not.toContain('Limit unavailable');
  act(() => tree.unmount());
});

test('wallet handles zero credits, refresh, history and failure', async () => {
  api.get.mockResolvedValue({ success: false });
  let tree;
  api.get.mockResolvedValueOnce({
    success: true,
    data: { balance: 0, freeLeft: 0, history: [] },
  });
  await act(async () => {
    tree = create(<AIWallet navigation={{}} />);
  });
  const texts = () =>
    tree.root.findAllByType(Text).map(node => node.props.children);
  expect(api.get).toHaveBeenCalledWith(
    '/invoice/ai-credit',
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(texts().filter(v => v === '0')).toHaveLength(2);
  expect(texts()).toContain('City Stationery');
  const banner = tree.root.findByProps({
    accessibilityLabel: 'Next Gen automatic billing',
  });
  expect(banner.props.resizeMode).toBe('stretch');
  expect(banner.props.style).toMatchObject({ width: '100%', height: '100%' });
  expect(banner.parent.props.style).toMatchObject({
    width: '100%',
    aspectRatio: 466 / 220,
  });
  expect(texts()).not.toContain('Credit history');
  expect(tree.root.findAllByType('BillActions')).toHaveLength(0);
  const refresh = () =>
    act(async () =>
      tree.root
        .findByProps({ accessibilityLabel: 'Refresh credits' })
        .props.onPress(),
    );
  api.get.mockResolvedValueOnce({
    success: true,
    data: {
      balance: 15,
      freeLeft: 3,
      history: [{ description: 'Voice bill', amount: -1 }],
    },
  });
  await refresh();
  expect(texts()).toEqual(expect.arrayContaining(['15', '3']));
  expect(texts()).not.toContain('Voice bill');
  api.get.mockRejectedValueOnce(new Error('Unavailable'));
  await refresh();
  expect(texts()).toContain('15');
  expect(JSON.stringify(texts())).toContain('Couldn’t refresh');
  act(() => tree.unmount());
});

test('wallet sends the selected preset amount to checkout and shows current limits', async () => {
  const navigation = { isFocused: () => true, navigate: jest.fn() };
  api.get.mockImplementation(async path => ({
    success: true,
    data:
      path === '/subscription/ai-plan'
        ? {
            planId: 'ai1',
            minAmount: 0,
            maxAmount: 0,
            presets: [{ amount: 200, images: 208, audioRequests: 256 }],
          }
        : {
            balance: 599.633925,
            freeLeft: 0,
            limits: { images: 673, audioRequests: 673 },
          },
  }));
  const formData = { txnid: 'txn', amount: '236' };
  api.post.mockResolvedValue({
    success: true,
    data: { paymentUrl: 'https://checkout.example', formData },
  });
  let tree;
  await act(async () => {
    tree = create(<AIWallet navigation={navigation} />);
  });
  expect(tree.root.findByProps({ children: '599.633925' })).toBeTruthy();
  act(() =>
    tree.root.findByProps({ accessibilityRole: 'radio' }).props.onPress(),
  );
  await act(async () => {
    await tree.root
      .findByProps({ accessibilityLabel: 'Recharge AI wallet' })
      .props.onPress();
  });
  expect(api.post).toHaveBeenCalledWith('/subscription/initiate-payment', {
    planId: 'ai1',
    platform: 'web',
    amount: 200,
  });
  expect(navigation.navigate).toHaveBeenCalledWith(
    'PaymentScreen',
    expect.objectContaining({ aiPlanId: 'ai1', formData }),
  );
  act(() => tree.unmount());
});

test('custom amounts work without presets and respect plan limits', async () => {
  api.get.mockImplementation(async path => ({
    success: true,
    data:
      path === '/subscription/ai-plan'
        ? { planId: 'custom', minAmount: 10, maxAmount: 500, presets: [] }
        : { balance: 0, freeLeft: 0 },
  }));
  api.post.mockClear();
  let tree;
  await act(async () => {
    tree = create(<AIWallet navigation={{ isFocused: () => false }} />);
  });
  const enter = text =>
    act(() =>
      tree.root
        .findByProps({ accessibilityLabel: 'Recharge amount' })
        .props.onChangeText(text),
    );
  const pay = () =>
    tree.root.findByProps({ accessibilityLabel: 'Recharge AI wallet' });
  for (const n of ['0', '9', '501', '10.123', '-30']) {
    enter(n);
    expect(pay().props.disabled).toBe(true);
  }
  enter('123.50');
  await act(async () => {
    await pay().props.onPress();
  });
  expect(api.post).toHaveBeenCalledWith('/subscription/initiate-payment', {
    planId: 'custom',
    platform: 'web',
    amount: 123.5,
  });
  act(() => tree.unmount());
});
