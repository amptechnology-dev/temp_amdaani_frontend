/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Keyboard } from 'react-native';
import BaseBottomSheet from '../src/components/BottomSheet/BaseBottomSheet';

const mockForceClose = jest.fn();
const mockSnapToIndex = jest.fn();

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/IconButton/IconButton', () => 'IconButton');
jest.mock('@gorhom/bottom-sheet', () => {
  const React = require('react');
  const Sheet = React.forwardRef((props, ref) => {
    React.useImperativeHandle(ref, () => ({
      forceClose: mockForceClose,
      snapToIndex: mockSnapToIndex,
    }));
    return React.createElement('Sheet', props, props.children,
      props.backdropComponent({ style: {} }));
  });
  return {
    __esModule: true,
    default: Sheet,
    BottomSheetView: 'SheetView',
    BottomSheetScrollView: 'SheetScrollView',
    BottomSheetBackdrop: 'Backdrop',
    BottomSheetHandle: 'Handle',
    BottomSheetFooter: 'Footer',
  };
});

test('cross and backdrop close immediately without waiting for a keyboard event, and allow reopening', () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const ref = React.createRef();
  let renderer;
  act(() => {
    renderer = create(<BaseBottomSheet ref={ref} title="Select Payment Method" />);
  });
  act(() => renderer.root.findByType('IconButton').props.onPress());
  expect(mockForceClose).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalledTimes(1);
  const backdrop = renderer.root.findByType('Backdrop');
  expect(backdrop.props.pressBehavior).toBe('none');
  act(() => backdrop.props.children.props.onPress());
  expect(mockForceClose).toHaveBeenCalledTimes(2);
  act(() => ref.current.present());
  expect(mockSnapToIndex).toHaveBeenCalledWith(0);
  act(() => ref.current.close());
  expect(mockForceClose).toHaveBeenCalledTimes(3);
  act(() => renderer.unmount());
  dismiss.mockRestore();
});
