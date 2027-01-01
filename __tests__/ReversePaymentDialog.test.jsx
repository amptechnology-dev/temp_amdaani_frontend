/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import ReversePaymentDialog from '../src/components/ReversePaymentDialog';
import api from '../src/utils/api';

jest.mock('../src/utils/api', () => ({ put: jest.fn() }));
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () => 'TextInput');
jest.mock('react-native-paper/lib/module/components/Portal/Portal', () => 'Portal');
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: {} }) }));

// Use simple host components to exercise the form without Paper's portal host.
jest.mock('react-native-paper/lib/module/components/Dialog/Dialog', () => {
  const React = require('react');
  const Dialog = props => React.createElement('Dialog', props, props.children);
  Dialog.Title = 'Title';
  Dialog.ScrollArea = 'ScrollArea';
  Dialog.Actions = 'Actions';
  return Dialog;
});

beforeEach(() => jest.clearAllMocks());

const setup = (paymentType = 'invoice') => {
  const onSuccess = jest.fn();
  let renderer;
  act(() => { renderer = create(<ReversePaymentDialog paymentType={paymentType} payment={{ _id: 'payment-1', amount: 200, invoice: { invoiceNumber: 'ATE-128' } }} onClose={jest.fn()} onSuccess={onSuccess} />); });
  const submit = () => renderer.root.findAllByType('Button')[1];
  const enter = value => act(() => renderer.root.findByType('TextInput').props.onChangeText(value));
  return { renderer, submit, enter, onSuccess };
};

test('requires a reason and sends the trimmed reason with PUT using the payment id only once', async () => {
  const form = setup();
  expect(form.submit().props.disabled).toBe(true);
  form.enter('   ');
  await act(async () => form.submit().props.onPress());
  expect(api.put).not.toHaveBeenCalled();
  form.enter('  Wrong amount  ');
  let resolve;
  api.put.mockImplementation(() => new Promise(done => { resolve = done; }));
  let request;
  act(() => {
    request = form.submit().props.onPress();
    form.submit().props.onPress();
  });
  expect(api.put).toHaveBeenCalledTimes(1);
  expect(api.put).toHaveBeenCalledWith('/invoice/payment/payment-1/reverse', { reason: 'Wrong amount' });
  expect(form.submit().props.disabled).toBe(true);
  await act(async () => { resolve({ success: true, data: { payment: { status: 'cancelled' } } }); await request; });
  expect(form.onSuccess).toHaveBeenCalledWith({ payment: { status: 'cancelled' } });
});

test('keeps the reason and displays API errors so the user can retry', async () => {
  const form = setup();
  form.enter('Incorrect payment');
  api.put.mockRejectedValue(new Error('Permission denied'));
  await act(async () => form.submit().props.onPress());
  expect(form.onSuccess).not.toHaveBeenCalled();
  expect(form.renderer.root.findByType('TextInput').props.value).toBe('Incorrect payment');
  expect(form.renderer.root.findAllByType('Text').some(text => text.props.children === 'Permission denied')).toBe(true);
  expect(form.submit().props.disabled).toBe(false);
});

test('reverses vendor payments through the purchase endpoint and returns updated purchase dues', async () => {
  const form = setup('purchase');
  const data = {
    purchase: { _id: 'purchase-1', amountPaid: 0, amountDue: 200 },
    payment: { _id: 'payment-1', purchase: 'purchase-1', status: 'cancelled' },
  };
  api.put.mockResolvedValue({ success: true, data });
  form.enter('  by mistake  ');
  await act(async () => form.submit().props.onPress());
  expect(api.put).toHaveBeenCalledWith('/purchase/payment/payment-1/reverse', { reason: 'by mistake' });
  expect(form.onSuccess).toHaveBeenCalledWith(data);
});
