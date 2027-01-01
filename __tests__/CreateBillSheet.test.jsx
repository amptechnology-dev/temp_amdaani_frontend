/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Pressable } from 'react-native';
import CreateBillSheet from '../src/navigation/CreateBillSheet';
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 10, bottom: 10 }),
}));
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => 'Text',
);
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('@react-native-community/blur', () => ({ BlurView: 'BlurView' }));
jest.mock('@react-native-masked-view/masked-view', () => 'MaskedView');
jest.mock('react-native-linear-gradient', () => 'Gradient');
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Path: 'Path' }));
let mockCanBuy = true;
jest.mock('../src/context/AuthContext', () => ({
  permissions: {
    CAN_CREATE_INVOICES: 'sale',
    CAN_CREATE_PURCHASES: 'purchase',
    CAN_VIEW_PURCHASES: 'viewPurchase',
  },
  useAuth: () => ({
    isPurchaseOrderEnabled: mockCanBuy,
    hasPermission: () => true,
  }),
}));
function render() {
  const close = jest.fn(),
    push = jest.fn();
  let tree;
  act(() => {
    tree = create(
      <CreateBillSheet visible close={close} navigation={{ push }} />,
    );
  });
  const get = label =>
    tree.root
      .findAllByType(Pressable)
      .find(n => n.props.accessibilityLabel === label);
  return { get, push, close, tree };
}
test('grouped actions close the sheet and preserve the correct destination', () => {
  const { get, push, close, tree } = render();
  const cases = [
    ['VOICE AND IMAGE BILING', 'VoiceInvoice'],
    ['Bill / Invoice', 'NewSale'],
    ['Received Payment', 'PartyList', { defaultTab: 'due' }],
    ['Delivery Challan', 'NewSale', { withChallan: true }],
    ['Quotation / Estimate', 'Quotations'],
    ['Sales Order', 'NewOrder'],
    ['Customer', 'PartyList'],
    ['Purchase', 'Purchase'],
    ['Payment Out', 'VendorList', { defaultTab: 'due' }],
    ['Expenses', 'Expenses'],
    ['Vendor', 'VendorList'],
  ];
  for (const [label, ...target] of cases) {
    const button = get(label);
    expect(button.props.disabled).toBeFalsy();
    act(() => button.props.onPress());
    expect(push).toHaveBeenLastCalledWith(...target);
  }
  expect(close).toHaveBeenCalledTimes(cases.length);
  const labels = tree.root.findAllByType('Text').map(n => n.props.children);
  expect(labels).not.toContain('Create New Bill');
  expect(labels).not.toContain('Scan & Record Bills');
  expect(get('Sales Return').props.disabled).toBe(true);
  expect(get('Proforma Invoice').props.disabled).toBe(true);
  expect(labels).toEqual(['VOICE AND IMAGE BILING', 'Sales', 'Bill / Invoice', 'Received Payment', 'Sales Return', 'Delivery Challan', 'Quotation / Estimate', 'Proforma Invoice', 'Sales Order', 'Customer', 'Purchase & Expenses', 'Purchase', 'Payment Out', 'Expenses', 'Vendor']);
  act(() => tree.unmount());
});
test('disabled purchase management keeps sale access', () => {
  mockCanBuy = false;
  const { get, tree } = render();
  expect(get('Automatic Purchase')).toBeUndefined();
  expect(get('Purchase')).toBeUndefined();
  expect(get('Payment Out')).toBeUndefined();
  expect(get('New invoice')).toBeUndefined();
  expect(get('VOICE AND IMAGE BILING')).toBeDefined();
  expect(tree.root.findByProps({viewBox: '0 0 512 512'}).findAllByType('Path')).toHaveLength(13);
  expect(tree.root.findByProps({viewBox: '0 0 19 20'})).toBeTruthy();
  expect(tree.root.findAllByProps({name: 'microphone'})).toHaveLength(0);
  act(() => tree.unmount());
});

test('all bill menu icons exist in the bundled font', () => {
  mockCanBuy = true;
  const glyphs = require('react-native-vector-icons/glyphmaps/MaterialCommunityIcons.json');
  const { tree } = render();
  const names = tree.root.findAllByType('Icon').map(icon => icon.props.name);
  expect(names.length).toBe(13);
  expect(names.filter(name => !glyphs[name])).toEqual([]);
  act(() => tree.unmount());
});
