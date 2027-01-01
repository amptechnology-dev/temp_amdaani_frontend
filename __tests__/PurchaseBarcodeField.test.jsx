/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import PurchaseBarcodeField from '../src/components/PurchaseBarcodeField';
import api from '../src/utils/api';

jest.mock('react-native-paper/lib/module/components/IconButton/IconButton', () => 'IconButton');
jest.mock('../src/utils/api', () => ({ get: jest.fn() }));
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () => 'TextInput');
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: { error: 'red' } }) }));
jest.mock('react-native-paper', () => ({
  Button: 'Button', IconButton: 'IconButton', Text: 'Text', TextInput: 'TextInput',
  useTheme: () => ({ colors: { error: 'red' } }),
}));

jest.mock('../src/components/BarcodeScannerModal', () => 'Scanner');
beforeEach(() => jest.clearAllMocks());

test('keeps the current barcode after failure and allows a successful retry', async () => {
  const onChange = jest.fn();
  const onBusyChange = jest.fn();
  api.get.mockRejectedValueOnce(new Error('Offline'))
    .mockResolvedValueOnce({ success: true, data: { barcode: '2005970873157' } });
  let view;
  act(() => { view = create(<PurchaseBarcodeField value="2006215902564" onChange={onChange} onBusyChange={onBusyChange} />); });
  await act(async () => { await view.root.findByProps({accessibilityLabel:'Generate barcode'}).props.onPress(); });
  expect(onChange).not.toHaveBeenCalled();
  expect(view.root.findByType('TextInput').props.value).toBe('2006215902564');
  expect(view.root.findByType('Text').props.children).toBe('Offline');
  await act(async () => { await view.root.findByProps({accessibilityLabel:'Generate barcode'}).props.onPress(); });
  expect(api.get).toHaveBeenLastCalledWith('/batch/generate-barcode', expect.objectContaining({ signal: expect.anything() }));
  expect(onChange).toHaveBeenCalledWith('2005970873157');
  expect(onBusyChange).toHaveBeenLastCalledWith(false);
  act(() => view.unmount());
});

test('blocks duplicate generation and ignores a response after leaving the item', async () => {
  let resolve;
  api.get.mockReturnValue(new Promise(done => { resolve = done; }));
  const onChange = jest.fn();
  let view;
  act(() => { view = create(<PurchaseBarcodeField value="" onChange={onChange} />); });
  let pending;
  act(() => {
    const press = view.root.findByProps({accessibilityLabel:'Generate barcode'}).props.onPress;
    pending = press();
    press();
  });
  expect(api.get).toHaveBeenCalledTimes(1);
  expect(view.root.findByProps({accessibilityLabel:'Generate barcode'}).props.disabled).toBe(true);
  act(() => view.unmount());
  await act(async () => { resolve({ success: true, data: { barcode: '2005970873157' } }); await pending; });
  expect(onChange).not.toHaveBeenCalled();
});

test('scanning updates only the selected item', () => {
  const first = jest.fn(), second = jest.fn();
  let tree;
  act(() => { tree = create(<><PurchaseBarcodeField onChange={first} /><PurchaseBarcodeField onChange={second} /></>); });
  act(() => tree.root.findAllByProps({accessibilityLabel:'Scan item barcode'})[1].props.onPress());
  act(() => tree.root.findByType('Scanner').props.onScanned('00123'));
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledWith('00123');
  act(() => tree.unmount());
});
