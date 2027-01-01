/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Keyboard } from 'react-native';
import BaseBottomSheet from '../src/components/BottomSheet/BaseBottomSheet';

const mockForceClose = jest.fn();
const mockSnapToIndex = jest.fn();
const mockExpand = jest.fn();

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
      expand: mockExpand,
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
    renderer = create(<BaseBottomSheet ref={ref} lazyMount={false} title="Select Payment Method" />);
  });
  act(() => renderer.root.findByType('IconButton').props.onPress());
  expect(mockForceClose).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalledTimes(1);
  const backdrop = renderer.root.findByType('Backdrop');
  expect(backdrop.props.pressBehavior).toBe('none');
  act(() => backdrop.props.children.props.onPress());
  expect(mockForceClose).toHaveBeenCalledTimes(2);
  act(() => ref.current.present());
  expect(mockExpand).toHaveBeenCalled();
  act(() => ref.current.close());
  expect(mockForceClose).toHaveBeenCalledTimes(3);
  act(() => renderer.unmount());
  dismiss.mockRestore();
});


test('lazy sheets mount on the first open and can close and reopen', () => {
  mockExpand.mockClear();
  const ref = React.createRef();
  let renderer;
  act(() => { renderer = create(<BaseBottomSheet ref={ref} />); });
  expect(renderer.root.findAllByType('Sheet')).toHaveLength(0);
  act(() => ref.current.present());
  expect(renderer.root.findAllByType('Sheet')).toHaveLength(1);
  expect(mockExpand).toHaveBeenCalledTimes(1);
  expect(renderer.root.findByType('Sheet').props.index).toBe(1);
  act(() => ref.current.close());
  act(() => ref.current.present());
  expect(mockExpand).toHaveBeenCalledTimes(2);
  act(() => renderer.unmount());
});

test('exclusive dropdowns remove the previous sheet and reopen after close', () => {
  const group = { current: null };
  const first = React.createRef();
  const second = React.createRef();
  let renderer;
  act(() => {
    renderer = create(<>
      <BaseBottomSheet ref={first} unmountOnClose exclusiveGroup={group} />
      <BaseBottomSheet ref={second} unmountOnClose exclusiveGroup={group} />
    </>);
  });
  act(() => first.current.present());
  const oldChange = renderer.root.findByType('Sheet').props.onChange;
  act(() => second.current.present());
  expect(renderer.root.findAllByType('Sheet')).toHaveLength(1);
  act(() => oldChange(0)); // Late keyboard/layout callback from the old sheet.
  expect(renderer.root.findAllByType('Sheet')).toHaveLength(1);
  act(() => second.current.close());
  expect(renderer.root.findAllByType('Sheet')).toHaveLength(0);
  act(() => first.current.present());
  expect(renderer.root.findAllByType('Sheet')).toHaveLength(1);
  act(() => { first.current.close(); first.current.present(); });
  expect(renderer.root.findAllByType('Sheet')).toHaveLength(1);
  act(() => renderer.unmount());
});

test.each([['60%'], ['50%', '80%'], ['40%', '70%', '95%']])(
  'initially visible sheets use their largest configured snap point: %s',
  (...points) => {
    let renderer;
    act(() => { renderer = create(<BaseBottomSheet initialSnapIndex={0} snapPoints={points} />); });
    expect(renderer.root.findByType('Sheet').props.index).toBe(points.length - 1);
    act(() => renderer.unmount());
  },
);

test('stock form keeps keyboard on drag and dismisses it before closing on backdrop tap', () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => {});
  const visible = jest.spyOn(Keyboard, 'isVisible').mockReturnValue(true);
  mockForceClose.mockClear();
  let tree;
  act(() => {
    tree = create(<BaseBottomSheet contentType="scroll" keepKeyboardOnScroll initialSnapIndex={0} />);
  });
  const scroll = tree.root.findByType('SheetScrollView');
  expect(scroll.props.keyboardDismissMode).toBe('none');
  expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  expect(tree.root.findByType('Sheet').props.enableBlurKeyboardOnGesture).toBe(false);
  act(() => tree.root.findByType('Backdrop').props.children.props.onPress());
  expect(dismiss).toHaveBeenCalled();
  expect(mockForceClose).not.toHaveBeenCalled();
  visible.mockReturnValue(false);
  act(() => tree.root.findByType('Backdrop').props.children.props.onPress());
  expect(mockForceClose).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
  visible.mockRestore();
  dismiss.mockRestore();
});

test.each([[780, 280, false], [500, 0, false], [780, 280, true], [500, 0, true]])('Android viewport ending at %i reserves %i with native scroll %s', (bottom, expected, native) => {
  jest.useFakeTimers();
  const { Platform, StyleSheet, StatusBar } = require('react-native');
  const platform = Platform.OS;
  Platform.OS = 'android';
  const listeners = {};
  const subscribe = jest.spyOn(Keyboard, 'addListener').mockImplementation((event, callback) => {
    listeners[event] = callback;
    return {remove: jest.fn()};
  });
  let tree;
  try {
    act(() => {
      tree = create(<BaseBottomSheet contentType="scroll" nativeFormScroll={native} keepKeyboardOnScroll initialSnapIndex={0} />);
    });
    const viewport = tree.root.findAllByProps({collapsable:false}).find(node => node.instance?.measureInWindow).instance;
    viewport.measureInWindow.mockImplementation(cb => cb(0, 100, 360, bottom - 100));
    const scrollType = native ? require('react-native').ScrollView : 'SheetScrollView';
    const margin = () => StyleSheet.flatten(tree.root.findByType(scrollType).props.style).marginBottom;
    act(() => listeners.keyboardDidShow({endCoordinates: {screenY:500 + (StatusBar.currentHeight || 0)}}));
    act(() => jest.advanceTimersByTime(32));
    expect(margin()).toBe(expected);
    act(() => listeners.keyboardDidHide());
    act(() => jest.advanceTimersByTime(32));
    expect(margin()).toBe(0);
  } finally {
    act(() => tree.unmount());
    Platform.OS = platform;
    subscribe.mockRestore();
    jest.useRealTimers();
  }
});
