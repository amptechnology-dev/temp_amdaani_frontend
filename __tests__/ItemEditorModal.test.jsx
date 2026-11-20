/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Keyboard, Modal, Pressable } from 'react-native';
import ItemEditorModal from '../src/components/BottomSheet/ItemEditorModal';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/IconButton/IconButton', () => 'IconButton');

test('twenty open/close cycles remove the modal and dismiss the keyboard', () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  let setOpen;
  function Harness() {
    const [open, updateOpen] = React.useState(false);
    setOpen = updateOpen;
    return open ? <ItemEditorModal title="Edit item" onChange={() => updateOpen(false)} /> : null;
  }
  let tree;
  act(() => { tree = create(<Harness />); });
  for (let i = 0; i < 20; i++) {
    act(() => setOpen(true));
    expect(tree.root.findByType(Modal).props.visible).toBe(true);
    act(() => {
      if (i % 3 === 0) tree.root.findByType(Modal).props.onRequestClose();
      else if (i % 3 === 1) tree.root.findByType('IconButton').props.onPress();
      else tree.root.findByType(Pressable).props.onPress();
    });
    expect(tree.root.findAllByType(Modal)).toHaveLength(0);
  }
  expect(dismiss).toHaveBeenCalledTimes(20);
  act(() => tree.unmount());
  dismiss.mockRestore();
});
