/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Keyboard, Modal, Pressable } from 'react-native';
import PaymentMethodBottomSheet from '../src/components/BottomSheet/PaymentMethodBottomSheet';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0 }),
}));
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () => 'Input');
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Icon', () => 'Icon');
jest.mock('react-native-paper/lib/module/components/IconButton/IconButton', () => 'IconButton');
jest.mock('react-native-paper/lib/module/components/TouchableRipple/TouchableRipple', () => 'Option');

let renderer;
let ref;
let setMethod;
let setNote;
beforeEach(() => {
  jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  ref = React.createRef();
  setMethod = jest.fn();
  setNote = jest.fn();
  act(() => {
    renderer = create(<PaymentMethodBottomSheet ref={ref}
      paymentMethod="bank_transfer" paymentNote="saved reference"
      setPaymentMethod={setMethod} setPaymentNote={setNote} />);
  });
});
afterEach(() => {
  act(() => renderer.unmount());
  jest.restoreAllMocks();
});

test.each(['cross', 'backdrop', 'back'])('%s closes repeatedly while reference is focused without committing drafts', exit => {
  for (let cycle = 0; cycle < 3; cycle++) {
    act(() => ref.current.present());
    expect(renderer.root.findByType(Modal).props.visible).toBe(true);
    const input = renderer.root.findByType('Input');
    expect(input.props.value).toBe('saved reference');
    act(() => {
      input.props.onFocus();
      input.props.onChangeText('unsaved reference');
    });
    act(() => {
      if (exit === 'cross') renderer.root.findByType('IconButton').props.onPress();
      if (exit === 'backdrop') renderer.root.findByType(Pressable).props.onPress();
      if (exit === 'back') renderer.root.findByType(Modal).props.onRequestClose();
    });
    expect(renderer.root.findByType(Modal).props.visible).toBe(false);
    expect(setMethod).not.toHaveBeenCalled();
    expect(setNote).not.toHaveBeenCalled();
  }
  expect(Keyboard.dismiss).toHaveBeenCalled();
});

test('Done commits the same payment values and closes without requiring an external close callback', () => {
  act(() => ref.current.expand());
  act(() => renderer.root.findByType('Input').props.onChangeText(' TXN123 '));
  act(() => renderer.root.findAllByType('Button').find(button => button.props.children === 'Done').props.onPress());
  expect(setMethod).toHaveBeenCalledWith('bank_transfer');
  expect(setNote).toHaveBeenCalledWith('TXN123');
  expect(renderer.root.findByType(Modal).props.visible).toBe(false);
});
