import React, { useEffect, useRef } from 'react';
import { Platform, AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { Text, useTheme } from 'react-native-paper';
import { BlurView } from '@react-native-community/blur';
import MaskedView from '@react-native-masked-view/masked-view';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Svg, { Path } from 'react-native-svg';

const spectrum = ['#286AFF', '#38D8EF', '#45D998', '#FFCB54', '#FF7483', '#EB57ED', '#8552FF'];
// Repeat the same colour sequence so the native animation wraps seamlessly.
const colors = [...spectrum, ...spectrum, spectrum[0]];

function Ribbon({ progress, width, spread = 0, opacity = 1 }) {
  return (
    <View
      pointerEvents="none"
      style={[
        styles.ribbon,
        { top: -spread, bottom: -spread, left: -spread, right: -spread, opacity },
      ]}
    >
      <Animated.View
        style={[
          styles.track,
          { transform: [{ translateX: Animated.multiply(progress, -width - 2 * spread) }] },
        ]}
      >
        <LinearGradient
          colors={colors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

// Keep the center transparent so the native blur samples the list underneath.
const halo = [
  [0, 14, 0.035], [4, 10, 0.06], [7, 7, 0.09],
  [10, 4, 0.15], [12, 2, 0.24], [14, 1.5, 1],
];

const subtleHalo = [[11, 3, 0.04], [13, 1, 0.08], [14, 1, 1]];

function GlassRim({ width, progress, subtle }) {
  return (
    <MaskedView
      pointerEvents="none"
      style={styles.halo}
      maskElement={
        <View style={{ flex: 1 }}>
          {(subtle ? subtleHalo : halo).map(([inset, borderWidth, opacity]) => (
            <View key={inset} style={{
              position: 'absolute', left: inset, top: inset, right: inset, bottom: inset,
              borderRadius: 60, borderWidth, borderColor: '#000', opacity,
            }} />
          ))}
        </View>
      }
    >
      <Ribbon width={width + 28} progress={progress} />
    </MaskedView>
  );
}

export default function VoiceBillButton({ onPress }) {
  return <VoiceButton label="Voice bill" onPress={onPress} />;
}

export function VoiceButton({ label, hint, floating = false, subtle = false, fullWidth = false, onPress, icon = "microphone", paired = false, compact = false }) {
  const { dark } = useTheme();
  const focused = useIsFocused();
  const progress = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = React.useState(0);
  useEffect(() => {
    if (!focused || !width) return;
    let active = true;
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: 4600,
        easing: Easing.linear,
        useNativeDriver: true,
        isInteraction: false,
      }),
    );
    const update = reduced => {
      if (!active) return;
      loop.stop();
      loop.reset();
      if (!reduced) loop.start();
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => {
      active = false;
      subscription.remove();
      loop.stop();
      progress.setValue(0);
    };
  }, [focused, width, progress]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      onPress={onPress}
      android_disableSound
      onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={({ pressed }) => [styles.button, paired && { marginHorizontal: 0, flex: 1 }, compact && styles.compact, floating && styles.floating, fullWidth && { width: '100%' }, pressed && styles.pressed]}
    >
      {!floating && [7, 5, 3, 1].map(spread => (
        <Ribbon
          key={spread}
          width={width}
          progress={progress}
          spread={spread}
          opacity={0.07 / Math.sqrt(spread)}
        />
      ))}
      {!floating && <Ribbon width={width} progress={progress} />}
      <View
        style={[
          styles.face,
          compact && { paddingHorizontal: 20 },
          { backgroundColor: dark ? '#1B2035' : '#FFFFFF' },
          floating && styles.floatingFace,
          subtle && { backgroundColor: '#FFFFFF' },
        ]}
      >
        {floating && !subtle && (
          <>
            {Platform.OS === 'ios' && <BlurView
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
              blurType={dark ? 'dark' : 'light'}
              blurAmount={20}
              overlayColor="transparent"
              reducedTransparencyFallbackColor={dark ? '#182039' : '#F4F8FF'}
            />}
            <LinearGradient
              pointerEvents="none"
              colors={dark
                ? ['#334771ED', '#142342F5', '#332260EF']
                : ['#FFFFFFFA', '#E2F5FFF0', '#F6ECFFF2']}
              start={{ x: 0.25, y: 0 }} end={{ x: 0.6, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            <View pointerEvents="none" style={styles.glint} />
          </>
        )}
        {React.isValidElement(icon) ? icon : !!icon && <LinearGradient
          colors={['#25B6FF', '#346AFF', '#A04EFF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.mic, floating && styles.floatingMic]}
        >
          <Icon name={icon} color="white" size={19} />
        </LinearGradient>}
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.label, floating && styles.floatingLabel, paired && { fontSize: 14, flexShrink: 1 }, { color: dark && !subtle ? '#F8FAFF' : floating ? '#15295B' : '#354469' }]}>{label}</Text>
        {!compact && !paired && (fullWidth || !floating || width >= 185) && (
          <Svg width={19} height={20} viewBox="0 0 19 20">
            <Path fill="#9855F5" d="M7 4Q8 11 14 12Q8 13 7 20Q6 13 0 12Q6 11 7 4" />
            <Path fill="#398AFF" d="M15 0Q15.5 4 19 5Q15.5 6 15 10Q14 6 11 5Q14 4 15 0" />
          </Svg>
        )}
      </View>
      {floating && <GlassRim subtle={subtle} width={width} progress={progress} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  floating: {
    marginHorizontal: 0,
    marginTop: 0,
    marginBottom: 0,
    flexShrink: 1,
    alignSelf: 'center',
    borderRadius: 32,
    maxWidth: '100%',
    width: 206,
  },
  halo: { position: 'absolute', left: -14, right: -14, top: -14, bottom: -14 },
  glint: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 48,
    borderWidth: 1,
    borderColor: '#FFFFFF70',
    borderTopColor: '#FFFFFFEF',
  },
  floatingFace: {
    minHeight: 49, paddingLeft: 6, paddingRight: 11, gap: 7,
    backgroundColor: 'transparent', overflow: 'hidden',
  },
  floatingMic: {
    width: 35, height: 35, borderRadius: 18,
    borderWidth: 1, borderColor: '#FFFFFF99',
  },
  floatingLabel: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  compact: { alignSelf: 'center', minWidth: '56%', marginHorizontal: 0 },
  button: {
    alignSelf: 'stretch',
    marginHorizontal: 18,
    padding: 1.5,
    marginTop: 5,
    marginBottom: 12,
  },
  pressed: { transform: [{ scale: 0.96 }] },
  ribbon: { position: 'absolute', overflow: 'hidden', borderRadius: 60 },
  track: { width: '200%', height: '100%' },
  face: {
    minHeight: 42,
    borderRadius: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    justifyContent: 'center',
  },
  mic: { width: 29, height: 29, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 16, fontWeight: '600', letterSpacing: -0.3 },
});
