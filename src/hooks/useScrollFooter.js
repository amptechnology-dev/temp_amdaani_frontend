import { useCallback, useEffect, useRef } from 'react';
import { Animated } from 'react-native';

export function useScrollFooter() {
  const visibility = useRef(new Animated.Value(1)).current;
  const timer = useRef(null);
  const hidden = useRef(false);
  const show = useCallback(() => {
    clearTimeout(timer.current);
    hidden.current = false;
    Animated.timing(visibility, { toValue: 1, duration: 120, useNativeDriver: false }).start();
  }, [visibility]);
  const hide = useCallback(() => {
    clearTimeout(timer.current);
    if (!hidden.current) {
      hidden.current = true;
      Animated.timing(visibility, { toValue: 0, duration: 140, useNativeDriver: false }).start();
    }
  }, [visibility]);
  const scroll = useCallback(() => {
    hide();
    timer.current = setTimeout(show, 90);
  }, [hide, show]);
  useEffect(() => () => { clearTimeout(timer.current); visibility.stopAnimation(); }, [visibility]);
  return { visibility, handlers: {
    onScrollBeginDrag: hide,
    onScroll: scroll,
    onScrollEndDrag: scroll,
    onMomentumScrollBegin: hide,
    onMomentumScrollEnd: show,
    scrollEventThrottle: 16,
  } };
}
