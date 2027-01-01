import React, {useEffect, useRef, useState} from 'react';
import {Animated, StyleSheet, TouchableOpacity, View} from 'react-native';
import {Text} from 'react-native-paper';

const Segmented = ({ options, value, onChange, disabled, large, compact, inline }) => {
  const [layouts, setLayouts] = useState({});
  const x = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(0)).current;
  const placed = useRef(false);
  const index = options.findIndex(o => o.value === value);
  const target = layouts[index];

  useEffect(() => {
    if (!target) return;
    if (!placed.current) {
      x.setValue(target.x);
      width.setValue(target.width);
      placed.current = true;
      return;
    }
    const spring = (node, toValue) =>
      Animated.spring(node, {
        toValue,
        speed: 18,
        bounciness: 6,
        useNativeDriver: false,
      });
    Animated.parallel([
      spring(x, target.x),
      spring(width, target.width),
    ]).start();
  }, [target, x, width]);

  return (
    <View style={[styles.segment, inline && styles.inline, { backgroundColor: '#FBFAFF' }]}>
      <Animated.View
        style={[
          styles.segmentPill,
          { width, backgroundColor: '#EDE9FE', transform: [{ translateX: x }] },
        ]}
      />
      {options.map((o, i) => (
        <TouchableOpacity
          key={o.label}
          accessibilityRole="radio"
          accessibilityState={{ checked: i === index }}
          activeOpacity={0.8}
          disabled={disabled || o.disabled}
          onPress={() => value !== o.value && onChange(o.value)}
          onLayout={e => {
            const { x: left, width: w } = e.nativeEvent.layout;
            setLayouts(prev =>
              prev[i]?.x === left && prev[i]?.width === w
                ? prev
                : { ...prev, [i]: { x: left, width: w } },
            );
          }}
          style={[
            styles.segmentItem,
            inline && {paddingVertical: 0, justifyContent: 'center'},
            compact && {flexShrink: 1, paddingHorizontal: 5, justifyContent: 'center'},
            large && { paddingVertical: 10, borderRadius: 20 },
          ]}
        >
          <Text
            numberOfLines={compact || inline ? 1 : undefined}
            adjustsFontSizeToFit={compact || inline}
            style={{
              fontSize: large ? 15 : 12,
              fontWeight: '700',
              opacity: o.disabled ? 0.4 : 1,
              color: i === index ? '#6D28D9' : '#8B8798',
            }}
          >
            {o.label}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  segmentPill: {
    position: 'absolute',
    left: 0,
    top: 2,
    bottom: 2,
    borderRadius: 16,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 20,
    padding: 3,
    marginBottom: 6,
  },
  inline: {height: 34, marginBottom: 0},
  segmentItem: {
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 16,
  },
});

export default Segmented;
