import MaterialDesignIcons from '@react-native-vector-icons/material-design-icons';
import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
  Easing,
  PanResponder,
} from 'react-native';
import { useTheme } from 'react-native-paper';
import { BlurView } from '@react-native-community/blur';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

// Shared scroll state: 0 = bar visible, 1 = bar hidden
export const tabBarHidden = new Animated.Value(0);
let lastY = 0;
let isHidden = false;

const animateTabBar = hide => {
  if (isHidden === hide) return;
  isHidden = hide;
  Animated.timing(tabBarHidden, {
    toValue: hide ? 1 : 0,
    duration: 220,
    easing: Easing.out(Easing.cubic),
    useNativeDriver: true,
  }).start();
};

// Attach this to any ScrollView / FlatList: onScroll={handleTabBarScroll}
export const handleTabBarScroll = e => {
  const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
  const y = contentOffset.y;
  const maxY = contentSize.height - layoutMeasurement.height;

  // Ignore iOS bounce at the top and bottom
  if (y <= 0) {
    lastY = 0;
    animateTabBar(false);
    return;
  }
  if (y >= maxY) {
    lastY = y;
    return;
  }

  const dy = y - lastY;
  if (Math.abs(dy) < 8) return; // small movements are ignored

  if (dy > 0 && y > 40) animateTabBar(true);
  else if (dy < 0) animateTabBar(false);
  lastY = y;
};

const CustomTabBar = ({
  state,
  descriptors,
  navigation,
  fabOpen,
  setFabOpen,
}) => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  // Animated rotation value
  const rotation = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(rotation, {
      toValue: fabOpen ? 1 : 0,
      duration: 350,
      easing: Easing.out(Easing.quad), // fast → slow rotation
      useNativeDriver: true,
    }).start();
  }, [fabOpen]);

  // Show the bar again when switching tabs or opening the FAB menu
  useEffect(() => {
    lastY = 0;
    animateTabBar(false);
  }, [state.index]);

  useEffect(() => {
    if (fabOpen) animateTabBar(false);
  }, [fabOpen]);

  const hideDistance = 68 + (insets.bottom > 0 ? insets.bottom : 12) + 40;
  const barTranslateY = tabBarHidden.interpolate({
    inputRange: [0, 1],
    outputRange: [0, hideDistance],
  });
  const barOpacity = tabBarHidden.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  // ── Liquid glass selector (sized to each tab's icon + label) ──
  const BAR_H = 68;
  const BASE_W = 100;
  const BASE_H = 96;
  const RADIUS = 46;
  const BORDER = StyleSheet.hairlineWidth * 2;
  const PAD_X = 22;
  const PAD_Y = 14;

  const [hoverIndex, setHoverIndex] = useState(null);
  const [, bump] = useState(0);
  const btnLayouts = useRef({});
  const contentLayouts = useRef({});

  const selectorX = useRef(new Animated.Value(0)).current; // left edge
  const sw = useRef(new Animated.Value(1)).current; // width scale
  const sh = useRef(new Animated.Value(1)).current; // height scale
  const lens = useRef(new Animated.Value(0)).current; // 0 = pill, 1 = clear lens
  const stretch = useRef(new Animated.Value(0)).current; // 0 = still, 1 = fast
  const dir = useRef(new Animated.Value(0)).current; // signed pull direction (-1 left, +1 right)
  const pullY = useRef(new Animated.Value(0)).current; // vertical pull from the finger
  const impact = useRef(new Animated.Value(0)).current; // landing squash
  const dirSmooth = useRef(0);
  const idleTimer = useRef(null);

  const selectorValue = useRef(0);
  const dragStartX = useRef(0);
  const hoverRef = useRef(null);
  const didInit = useRef(false);
  const dragging = useRef(false);
  const moving = useRef(false);
  const lastX = useRef(0);
  const smooth = useRef(0);

  const latest = useRef({});
  latest.current = { state, navigation };

  // ── Icon zoom under the bubble ──
  const tabZoom = useRef({}).current;
  const getZoom = i => tabZoom[i] || (tabZoom[i] = new Animated.Value(1));
  const zoomTimer = useRef(null);

  // Zoom tab i in slightly, every other tab back to normal
  const zoomIn = i => {
    clearTimeout(zoomTimer.current);
    latest.current.state.routes.forEach((_, k) => {
      Animated.spring(getZoom(k), {
        toValue: k === i ? 1.1 : 1,
        friction: 6,
        tension: 140,
        useNativeDriver: true,
      }).start();
    });
  };

  // After a short pause, ease everything back to normal size
  const zoomOutLater = (delay = 220) => {
    clearTimeout(zoomTimer.current);
    zoomTimer.current = setTimeout(() => {
      latest.current.state.routes.forEach((_, k) => {
        Animated.spring(getZoom(k), {
          toValue: 1,
          friction: 7,
          tension: 70,
          useNativeDriver: true,
        }).start();
      });
    }, delay);
  };

  const rectOf = i => {
    const b = btnLayouts.current[i];
    const c = contentLayouts.current[i];
    if (!b || !c) return null;
    return { cx: b.x + c.x + c.width / 2, w: c.width, h: c.height };
  };

  const targetFor = r => ({
    x: r.cx - BASE_W / 2 + BORDER,
    sx: Math.max(r.w + PAD_X, 58) / BASE_W,
    sy: (r.h + PAD_Y) / BASE_H,
  });

  const realTabs = () =>
    latest.current.state.routes
      .map((r, i) => (r.name === 'Add' || !rectOf(i) ? null : i))
      .filter(i => i !== null);

  const bounds = () => {
    const xs = realTabs().map(i => targetFor(rectOf(i)).x);
    return { minX: Math.min(...xs), maxX: Math.max(...xs) };
  };

  const nearestIndex = leftX => {
    const center = leftX + BASE_W / 2 - BORDER;
    let best = null;
    let bestD = Infinity;
    realTabs().forEach(i => {
      const d = Math.abs(rectOf(i).cx - center);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };

    const settle = () => {
    moving.current = false;
    smooth.current = 0;
    dirSmooth.current = 0;
    Animated.parallel([
      Animated.timing(lens, {
        toValue: 0,
        duration: 320,
        useNativeDriver: true,
      }),
      Animated.timing(stretch, {
        toValue: 0,
        duration: 260,
        useNativeDriver: true,
      }),
      Animated.spring(dir, {
        toValue: 0,
        friction: 4,
        tension: 140,
        useNativeDriver: true,
      }),
      Animated.spring(pullY, {
        toValue: 0,
        friction: 4,
        tension: 140,
        useNativeDriver: true,
      }),
      // landing: squash onto the icon, then bounce back
      Animated.sequence([
        Animated.timing(impact, {
          toValue: 1,
          duration: 70,
          useNativeDriver: true,
        }),
        Animated.spring(impact, {
          toValue: 0,
          friction: 3,
          tension: 160,
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  };

  const springTo = i => {
    const r = rectOf(i);
    if (!r) return;
    const t = targetFor(r);
    zoomIn(i);
    moving.current = true;
    Animated.parallel([
      Animated.spring(selectorX, {
        toValue: t.x,
        useNativeDriver: true,
        friction: 5,
        tension: 110,
      }),
      Animated.spring(sw, {
        toValue: t.sx,
        useNativeDriver: true,
        friction: 6,
        tension: 120,
      }),
      Animated.spring(sh, {
        toValue: t.sy,
        useNativeDriver: true,
        friction: 6,
        tension: 120,
      }),
    ]).start(({ finished }) => {
      if (finished) {
        settle();
        zoomOutLater(220);
      }
    });
  };

  // Speed drives the stretch and how "clear" the lens becomes
    useEffect(() => {
    const id = selectorX.addListener(({ value }) => {
      selectorValue.current = value;
      if (!moving.current) {
        lastX.current = value;
        return;
      }
      const delta = value - lastX.current;
      lastX.current = value;
      smooth.current =
        smooth.current * 0.6 + Math.min(Math.abs(delta) / 25, 1) * 0.4;
      dirSmooth.current =
        dirSmooth.current * 0.6 + Math.max(-1, Math.min(1, delta / 25)) * 0.4;
      stretch.setValue(smooth.current);
      dir.setValue(dirSmooth.current);
      lens.setValue(dragging.current ? 1 : Math.min(smooth.current * 2.2, 1));

      // finger held still while dragging: relax the stretch
      if (dragging.current) {
        clearTimeout(idleTimer.current);
        idleTimer.current = setTimeout(() => {
          dirSmooth.current = 0;
          Animated.spring(dir, {
            toValue: 0,
            friction: 5,
            tension: 120,
            useNativeDriver: true,
          }).start();
        }, 90);
      }
    });
    return () => selectorX.removeListener(id);
  }, []);

  // Slide / resize the selector to the active tab (taps, drags, navigation)
  const activeRect = rectOf(state.index);
  useEffect(() => {
    if (!activeRect) return;
    if (!didInit.current) {
      didInit.current = true;
      const t = targetFor(activeRect);
      selectorX.setValue(t.x);
      sw.setValue(t.sx);
      sh.setValue(t.sy);
      return;
    }
    springTo(state.index);
  }, [state.index, activeRect?.cx, activeRect?.w, activeRect?.h]);

  const finishDrag = g => {
    dragging.current = false;
    Animated.spring(pullY, {
      toValue: 0,
      friction: 4,
      tension: 140,
      useNativeDriver: true,
    }).start();
    const { state: s, navigation: nav } = latest.current;
    const { minX, maxX } = bounds();
    const projected = Math.max(
      minX,
      Math.min(maxX, selectorValue.current + g.vx * 140),
    );
    const idx = nearestIndex(projected) ?? s.index;

    hoverRef.current = null;
    setHoverIndex(null);

    if (idx !== s.index) {
      nav.navigate(s.routes[idx].name);
    } else {
      springTo(idx);
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      // Takes over only for horizontal drags, so taps still reach the tabs
      onMoveShouldSetPanResponderCapture: (_, g) =>
        Math.abs(g.dx) > 3 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        dragging.current = true;
        zoomIn(latest.current.state.index);
        moving.current = true;
        dragStartX.current = selectorValue.current;
        selectorX.stopAnimation();
        Animated.timing(lens, {
          toValue: 1,
          duration: 120,
          useNativeDriver: true,
        }).start();
      },
      onPanResponderMove: (_, g) => {
        const { minX, maxX } = bounds();
        const x = Math.max(minX, Math.min(maxX, dragStartX.current + g.dx));
        selectorX.setValue(x);
        pullY.setValue(Math.max(-8, Math.min(8, g.dy * 0.3)));
        const idx = nearestIndex(x);
        if (idx !== null && hoverRef.current !== idx) {
          hoverRef.current = idx;
          setHoverIndex(idx); // icon colours follow the lens
          zoomIn(idx);
          const t = targetFor(rectOf(idx));
          Animated.spring(sw, {
            toValue: t.sx,
            useNativeDriver: true,
            friction: 6,
            tension: 120,
          }).start();
          Animated.spring(sh, {
            toValue: t.sy,
            useNativeDriver: true,
            friction: 6,
            tension: 120,
          }).start();
        }
      },
      onPanResponderRelease: (_, g) => finishDrag(g),
      onPanResponderTerminate: (_, g) => finishDrag(g),
    }),
  ).current;

  const lensX = lens.interpolate({ inputRange: [0, 1], outputRange: [1, 1.2] });
  const lensY = lens.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] });
  // Pull direction: leading edge stretches ahead, trailing edge lags
  const dirStretchX = dir.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1.16, 1, 1.16],
    extrapolate: 'clamp',
  });
  const dirSquashY = dir.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [0.86, 1, 0.86],
    extrapolate: 'clamp',
  });
  const dirShift = dir.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [-12, 0, 12],
    extrapolate: 'clamp',
  });
  // Vertical pull: grows taller, narrows slightly
  const pullScaleY = pullY.interpolate({
    inputRange: [-8, 0, 8],
    outputRange: [1.1, 1, 1.1],
    extrapolate: 'clamp',
  });
  const pullScaleX = pullY.interpolate({
    inputRange: [-8, 0, 8],
    outputRange: [0.95, 1, 0.95],
    extrapolate: 'clamp',
  });
  // Landing squash
  const impactX = impact.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.1],
  });
  const impactY = impact.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.88],
  });

  const scaleXAnim = Animated.multiply(
    Animated.multiply(Animated.multiply(sw, lensX), dirStretchX),
    Animated.multiply(pullScaleX, impactX),
  );
  const scaleYAnim = Animated.multiply(
    Animated.multiply(Animated.multiply(sh, lensY), dirSquashY),
    Animated.multiply(pullScaleY, impactY),
  );
  const idleOpacity = lens.interpolate({
    inputRange: [0, 0.6],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  // Interpolate rotation for the icon
  const spin = rotation.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '135deg'], // rotate into "×"
  });
  const isDark = theme.dark;
  const tint = isDark ? 'rgba(28,28,32,0.40)' : 'rgba(255,255,255,0.45)';
  const borderColor = isDark
    ? 'rgba(255,255,255,0.18)'
    : 'rgba(255,255,255,0.75)';

  return (
    <Animated.View
      style={[
        styles.floatingWrap,
        { bottom: insets.bottom > 0 ? insets.bottom : 12 },
        { opacity: barOpacity, transform: [{ translateY: barTranslateY }] },
      ]}
    >
      <View style={[styles.glass, { borderColor }]}>
        <BlurView
          style={StyleSheet.absoluteFill}
          blurType={isDark ? 'dark' : 'light'}
          blurAmount={20}
          overlayColor="transparent"
          reducedTransparencyFallbackColor={isDark ? '#1c1c20' : '#ffffff'}
        />
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: tint }]}
        />
               <View style={styles.tabBarContainer} {...panResponder.panHandlers}>

      {state.routes.map((route, index) => {
        if (route.name === 'Add') {
          return (
            <View key={route.key} style={styles.fabInlineWrapper}>
              <TouchableOpacity
                style={[
                  styles.fabButton,
                  { backgroundColor: theme.colors.primary, zIndex: 1000 }, // always above overlay
                ]}
                activeOpacity={0.9}
                onPress={() => setFabOpen(!fabOpen)}
              >
                <Animated.View style={{ transform: [{ rotate: spin }] }}>
                  <MaterialCommunityIcons name="plus" size={32} color="#fff" />
                </Animated.View>
              </TouchableOpacity>
            </View>
          );
        }

        const { options } = descriptors[route.key];
        const label =
          options.tabBarLabel !== undefined
            ? options.tabBarLabel
            : options.title !== undefined
            ? options.title
            : route.name;
        const isFocused = (hoverIndex ?? state.index) === index;

        let iconName;
        switch (route.name) {
          case 'Dashboard':
            iconName = isFocused ? 'view-dashboard' : 'view-dashboard-outline';
            break;
          case 'Invoice':
            iconName = isFocused ? 'invoice-list' : 'invoice-list-outline';
            break;
          case 'Item':
            iconName = isFocused ? 'cube' : 'cube-outline';
            break;
          case 'Menu':
            iconName = isFocused ? 'menu' : 'menu-open';
            break;
          default:
            iconName = 'circle';
        }

        return (
          <TouchableOpacity
            activeOpacity={0.7}
            key={route.key}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            accessibilityLabel={options.tabBarAccessibilityLabel}
            testID={options.tabBarTestID}
            onPress={() => {
              if (!isFocused) {
                navigation.navigate(route.name);
              }
            }}
            onLayout={e => {
              btnLayouts.current[index] = e.nativeEvent.layout;
              bump(n => n + 1);
            }}
            style={styles.tabButton}
          >
            <Animated.View
              style={[
                styles.tabContent,
                { transform: [{ scale: getZoom(index) }] },
              ]}
              onLayout={e => {
                contentLayouts.current[index] = e.nativeEvent.layout;
                bump(n => n + 1);
              }}
            >
            <MaterialDesignIcons
              name={iconName}
              size={26}
              color={isFocused ? theme.colors.primary : '#888'}
            />
            <Text
              style={[
                styles.tabLabel,
                { color: isFocused ? theme.colors.primary : '#888' },
              ]}
            >
              {label}
            </Text>
            </Animated.View>
          </TouchableOpacity>
        );
      })}
        </View>
      </View>
            {activeRect && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.lensSelector,
            {
              width: BASE_W,
              height: BASE_H,
              borderRadius: BASE_H / 2,
              top: (BAR_H - BASE_H) / 2 + BORDER,
              transform: [
                { translateX: Animated.add(selectorX, dirShift) },
                { translateY: pullY },
                { scaleX: scaleXAnim },
                { scaleY: scaleYAnim },
              ],
            },
          ]}
        >
          {/* Rim layers: outside-in = dark edge (depth), bright rim, soft inner glow */}
                    {/* Soft rim: many thin layers fading inward, no hard lines */}
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                opacity: lens.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.6, 1],
                }),
              },
            ]}
          >
            {[
              {
                inset: -1,
                width: 1,
                color: isDark ? 'rgba(0,0,0,0.22)' : 'rgba(0,0,0,0.10)',
              },
              { inset: 0, width: 1, color: 'rgba(255,255,255,0.10)' },
              { inset: 1, width: 1.5, color: 'rgba(255,255,255,0.38)' },
              { inset: 2.5, width: 2, color: 'rgba(255,255,255,0.20)' },
              { inset: 4.5, width: 3, color: 'rgba(255,255,255,0.10)' },
              { inset: 7.5, width: 4, color: 'rgba(255,255,255,0.05)' },
              { inset: 11, width: 5, color: 'rgba(255,255,255,0.025)' },
            ].map((r, i) => (
              <View
                key={i}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  top: r.inset,
                  bottom: r.inset,
                  left: r.inset,
                  right: r.inset,
                  borderRadius: RADIUS - r.inset,
                  borderWidth: r.width,
                  borderColor: r.color,
                }}
              />
            ))}
          </Animated.View>

          {/* Faint colour fringes, offset rings so they blend smoothly */}
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { opacity: lens }]}
          >
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 2,
                bottom: 2,
                left: 2,
                right: 2,
                borderRadius: RADIUS - 2,
                borderWidth: 1,
                borderColor: 'rgba(90,200,255,0.20)',
              }}
            />
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 3.5,
                bottom: 3.5,
                left: 3.5,
                right: 3.5,
                borderRadius: RADIUS - 3.5,
                borderWidth: 1,
                borderColor: 'rgba(255,110,190,0.18)',
              }}
            />
          </Animated.View>

          {/* Colour fringes on the edge only, visible while moving */}
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { opacity: lens }]}
          >
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 2.5,
                bottom: 2.5,
                left: 2.5,
                right: 2.5,
                borderRadius: RADIUS - 2.5,
                borderWidth: 1.5,
                borderTopColor: 'rgba(90,200,255,0.45)',
                borderLeftColor: 'rgba(90,200,255,0.35)',
                borderRightColor: 'rgba(255,110,190,0.45)',
                borderBottomColor: 'rgba(255,110,190,0.35)',
              }}
            />
          </Animated.View>
        </Animated.View>
      )}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  floatingWrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    borderRadius: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    zIndex: 10,
  },
  glass: {
    borderRadius: 32,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  lensSelector: {
    position: 'absolute',
    left: 0,
    
  },
  lensEdge: {
    borderRadius: 30,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  tabContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  selector: {
    position: 'absolute',
    left: 0,
    top: 8,
    height: 52,
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  selectorShine: {
    position: 'absolute',
    top: 3,
    left: '18%',
    right: '18%',
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  tabBarContainer: {
    flexDirection: 'row',
    height: 68,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  tabLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  fabInlineWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 10,
    zIndex: 20, // keep above overlay
  },
  fabButton: {
    width: 55,
    height: 55,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
});

export default CustomTabBar;
