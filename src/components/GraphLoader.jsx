import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';

// A short native-driver loop. It never delays the content becoming visible.
export default function GraphLoader({ label = 'Loading…', compact = false }) {
  const theme = useTheme();
  const progress = useRef(new Animated.Value(0)).current;
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReduceMotion(value);
    }).catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; listener.remove(); };
  }, []);
  useEffect(() => {
    if (reduceMotion) { progress.setValue(0); return; }
    const animation = Animated.loop(Animated.timing(progress, {
      toValue: 1, duration: 1100, easing: Easing.linear,
      useNativeDriver: true, isInteraction: false,
    }));
    animation.start();
    return () => { animation.stop(); progress.setValue(0); };
  }, [progress, reduceMotion]);
  return (
    <View style={[styles.container, compact && styles.compact]} accessible
      accessibilityRole="progressbar" accessibilityLabel={label} accessibilityState={{ busy: true }}>
      <View style={styles.graph} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {[14, 22, 30, 38].map((height, index) => (
          <Animated.View key={height} style={[styles.bar, {
            height,
            backgroundColor: [theme.colors.primary, '#38BDF8', '#2DD4BF', '#FBBF24'][index],
            transform: [{ translateY: progress.interpolate({
              inputRange: [0, 0.12 + index * 0.12, 0.28 + index * 0.12, 0.48 + index * 0.12, 1],
              outputRange: [0, 0, -4, 0, 0],
            }) }],
          }]}>
            <View style={styles.highlight} />
            {index === 3 && <View style={styles.face}>
              <View style={styles.eyes}><View style={styles.eye} /><View style={styles.eye} /></View>
              <View style={styles.smile} />
            </View>}
          </Animated.View>
        ))}
      </View>
      <View style={[styles.baseline, { backgroundColor: theme.dark ? '#000000' : '#94A3B8' }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', paddingVertical: 24, minHeight: 160, width: '100%' },
  compact: { flex: 0, paddingVertical: 12, minHeight: 100 },
  graph: { height: 46, flexDirection: 'row', alignItems: 'flex-end', gap: 4 },
  bar: { width: 13, borderRadius: 4, elevation: 3, shadowColor: '#0F172A', shadowOffset: { width: 1, height: 3 }, shadowOpacity: 0.18, shadowRadius: 3 },
  highlight: { position: 'absolute', top: 3, bottom: 4, left: 2, width: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)' },
  baseline: { height: 4, width: 68, borderRadius: 34, marginTop: 6, opacity: 0.18, transform: [{ scaleY: 0.65 }] },
  face: { alignItems: 'center', marginTop: 9 },
  eyes: { flexDirection: 'row', gap: 3 },
  eye: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#713F12' },
  smile: { width: 8, height: 5, borderBottomWidth: 1.5, borderColor: '#713F12', borderBottomLeftRadius: 5, borderBottomRightRadius: 5, marginTop: 2 },
});
