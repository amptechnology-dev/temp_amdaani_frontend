import React, {
  createContext,
  useContext,
  useRef,
  useCallback,
  useMemo,
  useState,
  useEffect,
} from 'react';
import { Animated, Easing, View } from 'react-native';
import { Surface, Button, Text, useTheme } from 'react-native-paper';

const ChromeContext = createContext({
  topH: 0,
  bottomH: 0,
  h: 0,
  visibility: null,
  setTopH: () => {},
  setBottomH: () => {},
});

// Extra bottom padding the list needs (the list is taller than its viewport)
export const useChromeInsets = () => {
  const { topH, bottomH } = useContext(ChromeContext);
  return topH + bottomH;
};

/** Scroll down -> hide, scroll up -> show. Fully native-driven. */
export function useScrollChrome({
  hideAfter = 24,
  hideDistance = 18,
  showDistance = 12,
  duration = 260,
} = {}) {
  const visibility = useRef(new Animated.Value(1)).current;
  const lastY = useRef(0);
  const acc = useRef(0);
  const shown = useRef(true);
  const dragging = useRef(false);
  const momentum = useRef(false);
  const gestureChangedChrome = useRef(false);

  const animateTo = useCallback(
    show => {
      if (shown.current === show) return;
      // Moving the body can itself change native offsets under a held finger.
      // Keep one decision for this drag and its momentum; a new drag can reverse it.
      if (gestureChangedChrome.current) return;
      gestureChangedChrome.current = true;
      shown.current = show;
      acc.current = 0;
      visibility.stopAnimation();
      Animated.timing(visibility, {
        toValue: show ? 1 : 0,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    },
    [visibility, duration],
  );

  const onScroll = useCallback(
    e => {
      const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
      const y = contentOffset.y;
      const maxY = Math.max(0, contentSize.height - layoutMeasurement.height);

      if (y < 0 || y > maxY) {
        lastY.current = Math.min(Math.max(y, 0), maxY); // ignore bounce
        return;
      }

      const dy = y - lastY.current;
      lastY.current = y;
      // Layout, keyboard and data updates must not look like user direction changes.
      if (!dragging.current && !momentum.current) {
        acc.current = 0;
        return;
      }
      if (Math.abs(dy) < 1) return;

      // accumulate distance in one direction so slow drags still trigger
      if ((dy > 0 && acc.current < 0) || (dy < 0 && acc.current > 0)) {
        acc.current = 0;
      }
      acc.current += dy;

      if (y <= hideAfter) {
        animateTo(true);
      } else if (acc.current > hideDistance) {
        animateTo(false);
      } else if (acc.current < -showDistance) {
        animateTo(true);
      }
    },
    [animateTo, hideAfter, hideDistance, showDistance],
  );

  const handlers = useMemo(
    () => ({
      onScroll,
      onScrollBeginDrag: e => {
        dragging.current = true;
        momentum.current = false;
        gestureChangedChrome.current = false;
        lastY.current = Math.max(0, e.nativeEvent.contentOffset.y);
        acc.current = 0;
      },
      onScrollEndDrag: () => { dragging.current = false; },
      onMomentumScrollBegin: () => { momentum.current = true; },
      onMomentumScrollEnd: () => {
        momentum.current = false;
        acc.current = 0;
      },
      scrollEventThrottle: 16,
    }),
    [onScroll],
  );

  useEffect(() => () => visibility.stopAnimation(), [visibility]);
  return { visibility, handlers, shown };
}

export function ChromeLayout({ visibility, style, children }) {
  const [topH, setTopH] = useState(0);
  const [bottomH, setBottomH] = useState(0);
  const [h, setH] = useState(0);

  const value = useMemo(
    () => ({ topH, bottomH, h, visibility, setTopH, setBottomH }),
    [topH, bottomH, h, visibility],
  );

  return (
    <ChromeContext.Provider value={value}>
      <View
        style={[{ flex: 1, overflow: 'hidden' }, style]}
        onLayout={e => setH(Math.round(e.nativeEvent.layout.height))}
      >
        {children}
      </View>
    </ChromeContext.Provider>
  );
}

export function ChromeTop({ children, style }) {
  const theme = useTheme();
  const { topH, visibility, setTopH } = useContext(ChromeContext);
  const translateY = useMemo(
    () => visibility.interpolate({ inputRange: [0, 1], outputRange: [-topH, 0] }),
    [visibility, topH],
  );
  return (
    <Animated.View
      onLayout={e => {
        const n = Math.round(e.nativeEvent.layout.height);
        if (n !== topH) setTopH(n);
      }}
      style={[{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 2,
        backgroundColor: theme.colors.background,
        transform: [{ translateY }],
      }, style]}
    >
      {children}
    </Animated.View>
  );
}

export function ChromeBody({ children }) {
  const { topH, h, visibility } = useContext(ChromeContext);
  const translateY = useMemo(
    () => visibility.interpolate({ inputRange: [0, 1], outputRange: [0, topH] }),
    [visibility, topH],
  );
  // Search and items rise together into the space released by the header.
  // Keep the native list height constant throughout the animation.
  return (
    <Animated.View
      style={[
        { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 0 },
        h ? { height: h } : { bottom: 0 },
        { transform: [{ translateY }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function ChromeBottom({ children }) {
  const { bottomH, visibility, setBottomH } = useContext(ChromeContext);
  const translateY = useMemo(
    () => visibility.interpolate({ inputRange: [0, 1], outputRange: [bottomH, 0] }),
    [visibility, bottomH],
  );
  useEffect(() => () => setBottomH(0), [setBottomH]);
  return (
    <Animated.View
      onLayout={e => {
        const n = Math.round(e.nativeEvent.layout.height);
        if (n !== bottomH) setBottomH(n);
      }}
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        zIndex: 2,
        transform: [{ translateY }],
      }}
    >
      {children}
    </Animated.View>
  );
}

// "N items / ₹total / Review Invoice" bar (used when the picker's own bar is hidden)
export function ChromeReviewBar({ count, amount, onReview }) {
  const theme = useTheme();
  return (
    <Surface
      elevation={6}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderTopLeftRadius: 16,
        borderTopRightRadius: 16,
        backgroundColor: theme.colors.surfaceVariant,
      }}
    >
      <View>
        <Text variant="labelMedium">{count} items</Text>
        <Text
          variant="titleMedium"
          style={{ color: theme.colors.primary, fontWeight: 'bold' }}
        >
          ₹{Number(amount || 0).toFixed(2)}
        </Text>
      </View>
      <Button
        mode="contained"
        icon="arrow-right"
        contentStyle={{ flexDirection: 'row-reverse' }}
        onPress={onReview}
      >
        Review Invoice
      </Button>
    </Surface>
  );
}
