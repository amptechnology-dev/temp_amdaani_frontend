/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import api from '../src/utils/api';
import PurchaseDuesBottomSheet from '../src/components/BottomSheet/PurchaseDuesBottomSheet';

jest.mock('../src/utils/api', () => ({ post: jest.fn() }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('../src/components/CustomAlert', () => 'CustomAlert');
jest.mock('react-native-paper', () => {
  const React = require('react');
  const component = name => props => React.createElement(name, props, props.children);
  const TextInput = component('Input');
  TextInput.Icon = component('InputIcon');
  TextInput.Affix = component('Affix');
  const Card = component('Card');
  Card.Content = component('CardContent');
  return {
    TextInput, Card, Button: component('Button'), Text: component('Text'),
    Portal: component('Portal'), Snackbar: component('Snackbar'),
    Divider: component('Divider'), Icon: component('Icon'),
    useTheme: () => ({ colors: {} }),
  };
});
jest.mock('../src/components/BottomSheet/BaseBottomSheet', () => {
  const React = require('react');
  return React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({ close: jest.fn() }));
    return React.createElement('Sheet', null, props.children, props.footerComponent);
  });
});

jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').TextInput }));
jest.mock('react-native-paper/lib/module/components/Button/Button', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').Button }));
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').Text }));
jest.mock('react-native-paper/lib/module/components/Portal/Portal', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').Portal }));
jest.mock('react-native-paper/lib/module/components/Snackbar', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').Snackbar }));
jest.mock('react-native-paper/lib/module/components/Card/Card', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').Card }));
jest.mock('react-native-paper/lib/module/components/Divider', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').Divider }));
jest.mock('react-native-paper/lib/module/components/Icon', () => ({ __esModule: true, default: jest.requireMock('react-native-paper').Icon }));
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: {} }) }));

let renderer;
const invoice = { _id: 'purchase-1', invoiceNumber: '120amp', grandTotal: 35400.25, amountPaid: 0, amountDue: 35400.25 };
const input = label => renderer.root.findAllByType('Input').find(node => node.props.label === label);
const submit = () => renderer.root.findAllByType('Button').find(node => node.props.children === 'Send Payment').props.onPress();
beforeEach(() => jest.clearAllMocks());
afterEach(() => { if (renderer) act(() => renderer.unmount()); });

async function mount(onPaymentSuccess = jest.fn()) {
  await act(async () => {
    renderer = create(<PurchaseDuesBottomSheet ref={React.createRef()} invoiceData={invoice} onPaymentSuccess={onPaymentSuccess} />);
  });
}

test('sends exact full amount and empty note, blocks duplicate submission, and returns updated purchase', async () => {
  const onSuccess = jest.fn();
  let finish;
  api.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await mount(onSuccess);
  expect(input('Payment Amount').props.value).toBe('35400.25');
  let pending;
  await act(async () => { pending = submit(); await submit(); });
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(api.post).toHaveBeenCalledWith('/purchase/add-payment/purchase-1', { amount: 35400.25, paymentMethod: 'cash', note: '' });
  const data = { updatedPurchase: { ...invoice, amountDue: 0, paymentStatus: 'paid' } };
  await act(async () => { finish({ success: true, data }); await pending; });
  expect(onSuccess).toHaveBeenCalledWith(data);
});

test('submits a decimal partial payment with the entered note', async () => {
  api.post.mockResolvedValue({ success: true, data: {} });
  await mount();
  act(() => {
    input('Payment Amount').props.onChangeText('100.50');
    input('Payment Reference / Note').props.onChangeText('Receipt 42');
  });
  await act(async () => { await submit(); });
  expect(api.post).toHaveBeenCalledWith('/purchase/add-payment/purchase-1', { amount: 100.5, paymentMethod: 'cash', note: 'Receipt 42' });
});

test.each(['0', '35401'])('rejects invalid amount %s', async amount => {
  await mount();
  act(() => input('Payment Amount').props.onChangeText(amount));
  await act(async () => { await submit(); });
  expect(api.post).not.toHaveBeenCalled();
});
