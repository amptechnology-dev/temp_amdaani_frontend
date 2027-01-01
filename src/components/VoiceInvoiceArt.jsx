import React, { memo, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

// Keep the SVG artwork static. Only transforms and opacity run on the native animation clock.
export function useCycle(duration, enabled) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!enabled) return;
    const cycle = Animated.loop(
      Animated.timing(value, {
        toValue: 1,
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    cycle.start();
    return () => {
      cycle.stop();
      value.setValue(0);
    };
  }, [value, enabled, duration]);
  return value;
}

export const interpolate = (value, outputRange) =>
  value.interpolate({
    inputRange: outputRange.map((_, index) => index / (outputRange.length - 1)),
    outputRange,
  });

const sky = [
  // Light and dark pigments, resting center, entry offset, drift period.
  ['#89D4FF', '#1C5594', 0.13, 0.56, -0.46, 0.18, 10400],
  ['#FFCCAE', '#744567', 0.93, 0.42, 0.43, -0.18, 13700],
  ['#AC95FF', '#4437A5', 0.25, 0.97, -0.18, 0.39, 12200],
  ['#F9ABDB', '#743C85', 0.94, 0.82, 0.42, 0.26, 9400],
];

// Scale a small soft texture instead of redrawing full-screen gradients each frame.
const texture = 192;
function Pigment({ index, dark, motion, spread }) {
  const [light, deep, x, y, dx, dy, period] = sky[index];
  const color = dark ? deep : light;
  const { width, height } = useWindowDimensions();
  const phase = useCycle(period, motion);
  const wave = (offset, amplitude) =>
    interpolate(
      phase,
      Array.from(
        { length: 49 },
        (_, i) => amplitude * Math.sin((i * Math.PI) / 24 + index * 1.7 + offset),
      ),
    );
  const delay = index * 0.09;
  const flow = (from, to) =>
    spread.interpolate({
      inputRange: [delay, delay + 0.15, delay + 0.34, delay + 0.52, delay + 0.73],
      outputRange: [0, 0.33, 0.76, 0.95, 1].map(t => from + (to - from) * t),
      extrapolate: 'clamp',
    });
  const id = 'wash' + index;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: texture,
        height: texture,
        left: x * width - texture / 2,
        top: y * height - texture / 2,
        opacity: flow(0, 1),
        transform: [
          { translateX: Animated.add(flow(dx * width, 0), wave(0, width * 0.21)) },
          { translateY: Animated.add(flow(dy * height, 0), wave(1.25, height * 0.12)) },
          {
            rotate: wave(2.1, 0.48).interpolate({
              inputRange: [-1, 1],
              outputRange: ['-1rad', '1rad'],
            }),
          },
          {
            scaleX: Animated.multiply(
              flow(0.35, 1),
              Animated.add((width * 1.95) / texture, wave(0.8, (width * 0.3) / texture)),
            ),
          },
          {
            scaleY: Animated.multiply(
              flow(0.48, 1),
              Animated.add((height * 1.04) / texture, wave(3.4, (height * 0.15) / texture)),
            ),
          },
        ],
      }}
    >
      <Svg width={texture} height={texture} viewBox="0 0 192 192">
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.8} />
            <Stop offset="0.5" stopColor={color} stopOpacity={0.42} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="96" cy="96" r="96" fill={'url(#' + id + ')'} />
        <Circle cx="126" cy="72" r="60" opacity={0.46} fill={'url(#' + id + ')'} />
      </Svg>
    </Animated.View>
  );
}

export const VoiceSky = memo(function VoiceSky({ dark, motion, listening, spread }) {
  const tint = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const change = Animated.timing(tint, {
      toValue: listening ? 1 : 0,
      duration: motion ? 750 : 0,
      useNativeDriver: true,
    });
    change.start();
    return () => change.stop();
  }, [tint, motion, listening]);

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: dark ? '#0C1225' : '#FBFCFF' }]}
      pointerEvents="none"
    >
      {sky.map(([color], index) => (
        <Pigment key={color} index={index} dark={dark} motion={motion} spread={spread} />
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: tint }]}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="listen" x1="0%" y1="0%" x2="80%" y2="100%">
              <Stop offset="0" stopColor={dark ? '#163375' : '#B1D7FF'} stopOpacity={0.58} />
              <Stop offset="0.55" stopColor={dark ? '#653DAD' : '#CFBBFF'} stopOpacity={0.48} />
              <Stop offset="1" stopColor={dark ? '#A54579' : '#FFBD95'} stopOpacity={0.7} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#listen)" />
        </Svg>
      </Animated.View>
    </View>
  );
});

// A little paper invoice above the prompt. The check floats independently while processing.
export const InvoiceMark = memo(function InvoiceMark({ motion, busy }) {
  const float = useCycle(busy ? 1250 : 5200, motion);
  return (
    <View style={{ width: 56, height: 56 }} accessible={false}>
      <Animated.View
        style={{
          transform: [
            { translateY: interpolate(float, [0, -3, 0]) },
            { rotate: interpolate(float, ['-10deg', '-4deg', '-10deg']) },
          ],
        }}
      >
        <Svg width={56} height={56} viewBox="0 0 56 56">
          <Defs>
            <LinearGradient id="page" x1="0%" y1="0%" x2="85%" y2="100%">
              <Stop offset="0" stopColor="#8BE6FF" />
              <Stop offset="0.48" stopColor="#4789FF" />
              <Stop offset="1" stopColor="#3843CE" />
            </LinearGradient>
            <LinearGradient id="fold" x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0" stopColor="#FFF" />
              <Stop offset="1" stopColor="#9AD0FF" />
            </LinearGradient>
          </Defs>
          <Path
            d="M6 12Q6 6 12 6H32L43 17V48L37 44L31 48L25 44L19 48L13 44L6 48Z"
            fill="#3C51CD"
            opacity="0.3"
          />
          <Path
            d="M5 10Q5 4 11 4H31L42 15V46L36 42L30 46L24 42L18 46L12 42L5 46Z"
            fill="url(#page)"
            stroke="#FFFFFF"
            strokeOpacity="0.55"
          />
          <Path d="M31 4V12Q31 15 34 15H42Z" fill="url(#fold)" />
          <Path
            d="M12 13H21M12 16H21M15 13C21 13 21 20 13 20L19 26M12 32H29M12 37H24"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          bottom: 3,
          right: 1,
          transform: [{ scale: interpolate(float, [1, 1.08, 1]) }],
        }}
      >
        <Svg width={24} height={24}>
          <Defs>
            <LinearGradient id="seal" x1="0%" y1="0%" x2="85%" y2="100%">
              <Stop offset="0" stopColor="#FFBAEF" />
              <Stop offset="1" stopColor="#8752FF" />
            </LinearGradient>
          </Defs>
          <Circle cx={12} cy={12} r={11} fill="url(#seal)" stroke="white" strokeWidth={1.5} />
          <Path
            d="M7.5 12L10.5 15L16.5 9"
            fill="none"
            stroke="white"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Animated.View>
    </View>
  );
});
