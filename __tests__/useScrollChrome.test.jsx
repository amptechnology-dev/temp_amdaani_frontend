jest.mock('react-native-paper/lib/module/components/Surface', () => 'Surface');
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: {} }) }));
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Animated } from 'react-native';
import { useScrollChrome } from '../src/hooks/useScrollChrome';
jest.mock('react-native-paper', () => ({ Surface: 'Surface', Button: 'Button', Text: 'Text', useTheme: () => ({ colors: {} }) }));
let hook;
function Probe() { hook = useScrollChrome(); return null; }
const event = y => ({ nativeEvent: { contentOffset: { y }, contentSize: { height: 2000 }, layoutMeasurement: { height: 500 } } });

test('ignores layout scrolling and changes chrome only after deliberate gesture direction changes', () => {
  const timing = jest.spyOn(Animated, 'timing').mockReturnValue({ start: jest.fn() });
  let renderer;
  act(() => { renderer = create(<Probe />); });
  act(() => { hook.handlers.onScroll(event(100)); });
  expect(timing).not.toHaveBeenCalled();
  act(() => {
    hook.handlers.onScrollBeginDrag(event(100));
    hook.handlers.onScroll(event(130));
    hook.handlers.onScroll(event(129.7));
    hook.handlers.onScroll(event(130.2));
  });
  expect(timing).toHaveBeenCalledTimes(1);
  expect(timing.mock.calls[0][1].toValue).toBe(0);
  act(() => { hook.handlers.onScroll(event(110)); });
  expect(timing).toHaveBeenCalledTimes(1);
  act(() => {
    hook.handlers.onScrollEndDrag();
    hook.handlers.onMomentumScrollBegin();
    hook.handlers.onScroll(event(0));
    hook.handlers.onMomentumScrollEnd();
  });
  expect(timing).toHaveBeenCalledTimes(1);
  act(() => {
    hook.handlers.onScrollBeginDrag(event(110));
    hook.handlers.onScroll(event(90));
  });
  expect(timing.mock.calls[1][1].toValue).toBe(1);
  act(() => {
    hook.handlers.onScrollEndDrag();
    hook.handlers.onScroll(event(250));
  });
  expect(timing).toHaveBeenCalledTimes(2);
  act(() => {
    hook.handlers.onScrollBeginDrag(event(250));
    hook.handlers.onScrollEndDrag();
    hook.handlers.onMomentumScrollBegin();
    hook.handlers.onScroll(event(280));
    hook.handlers.onMomentumScrollEnd();
  });
  expect(timing.mock.calls[2][1].toValue).toBe(0);
  act(() => renderer.unmount());
  timing.mockRestore();
});
