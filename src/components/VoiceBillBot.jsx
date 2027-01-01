import React, { memo, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import RNFS from 'react-native-fs';
import Svg, {
  Circle,
  Defs,
  RadialGradient,
  Stop,
  SvgXml,
} from 'react-native-svg';
import { WebView } from 'react-native-webview';
import { flight } from './holiday/sleighFlight';
import { stillHat } from './holiday/sleighArt';

// The same 600 frames as the supplied clip. Only its background edges and
// baked-in captions were removed so the real recorder owns the status text.
const clip = require('../assets/animations/voice_orb.mp4');
const poster = require('../assets/animations/voice_orb_still.png');
const labels = {
  idle: 'Tap to record',
  checking: 'Checking credits…',
  starting: 'Starting…',
  recording: 'Listening',
  stopping: 'Pausing…',
  paused: 'Paused',
  preparing: '',
  review: 'Bill ready',
  failed: '',
};

async function orbSource() {
  const { uri } = Image.resolveAssetSource(clip);
  // Metro serves the clip directly. Packaged builds have no server, and
  // Android's raw resource identifier is not a URL that WebView can open.
  if (/^https?:\/\//.test(uri)) return uri;
  const base64 =
    Platform.OS === 'android' && !uri.startsWith('file:')
      ? await RNFS.readFileRes(uri + '.mp4', 'base64')
      : await RNFS.readFile(
          decodeURIComponent(uri.replace(/^file:\/\//, '')),
          'base64',
        );
  return 'data:video/mp4;base64,' + base64;
}

// Fade the clip's white backdrop before the rim turns into a visible disk.
// The wider, much fainter glow below is independent of the video bounds.
const feather = `radial-gradient(circle closest-side,
  black 39%, rgba(0,0,0,.96) 46%, rgba(0,0,0,.80) 51%,
  rgba(0,0,0,.54) 56%, rgba(0,0,0,.31) 62%, rgba(0,0,0,.14) 70%,
  rgba(0,0,0,.045) 80%, rgba(0,0,0,.008) 90%, transparent 100%)`;

function videoDocument(src) {
  return {
    html: `<!doctype html><html><head>
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <style>
      html,body,canvas{margin:0;width:100%;height:100%;overflow:hidden;background:transparent;display:block}
      canvas{position:absolute;inset:0;pointer-events:none}
      video{display:block;margin:0;width:100%;height:100%;
        -webkit-mask-image:${feather};mask-image:${feather}}
      @media (min-aspect-ratio: 6/5) {
        video{position:absolute;left:50%;transform:translateX(-50%);top:18.75%;width:62.5vh;height:62.5%}
      }
    </style></head><body>
    <video muted autoplay loop playsinline webkit-playsinline disablepictureinpicture
      src="${src}" onplaying="window.ReactNativeWebView.postMessage('playing')"
      onerror="window.ReactNativeWebView.postMessage('failed')"></video>
    ${flight}
    </body></html>`,
  };
}

// Keep the document mounted across recorder transitions and timer updates.
const OrbMovie = memo(function OrbMovie({ processing, diameter }) {
  const { width } = useWindowDimensions();
  // Let the last receipt fly past the edge even on short or wide screens.
  const span = Math.max(width + 8, diameter * 2.4);
  const renderer = useRef(null);
  const [source, setSource] = useState(null);
  const [playing, setPlaying] = useState(false);
  const syncFlight = React.useCallback(() => {
    renderer.current?.injectJavaScript(
      `window.setFlight && window.setFlight(${processing}); true;`,
    );
  }, [processing]);
  useEffect(syncFlight, [syncFlight]);
  useEffect(() => {
    let active = true;
    orbSource()
      .then(uri => {
        if (active) setSource(videoDocument(uri));
      })
      .catch(() => {
        /* Keep the original still if the asset cannot be read. */
      });
    return () => {
      active = false;
    };
  }, []);
  const fallback = () => {
    setPlaying(false);
    setSource(null);
  };
  return (
    <>
      {source && (
        <WebView
          ref={renderer}
          source={source}
          originWhitelist={['*']}
          scrollEnabled={false}
          allowsInlineMediaPlayback
          allowsPictureInPictureMediaPlayback={false}
          mediaPlaybackRequiresUserAction={false}
          showsVerticalScrollIndicator={false}
          showsHorizontalScrollIndicator={false}
          style={styles.transparent}
          containerStyle={
            processing
              ? [styles.scene, { width: span, left: (diameter - span) / 2 }]
              : styles.transparent
          }
          onLoadEnd={syncFlight}
          onMessage={({ nativeEvent }) =>
            nativeEvent.data === 'playing' ? setPlaying(true) : fallback()
          }
          onError={fallback}
          onRenderProcessGone={fallback}
          renderError={() => null}
        />
      )}
      {!playing && processing && <StillHat />}
    </>
  );
});

export const VoiceOrb = memo(function VoiceOrb({diameter,motion,processing=false}) {
 return <>
              <Glow />
              {/* Keep the native globe mounted through first paint, video
                  surface changes and resets. Playback can start before the
                  WebView actually composites its first visible frame. */}
              <Image
                source={poster}
                resizeMode="contain"
                fadeDuration={0}
                style={styles.still}
              />
              {motion ? (
                <OrbMovie processing={processing} diameter={diameter} />
              ) : (
                processing && <StillHat />
              )}
</>;
});

function StillHat() {
  return (
    <View style={styles.hat}>
      <SvgXml xml={stillHat} width="100%" height="100%" />
    </View>
  );
}

function Glow() {
  return (
    <View style={styles.glow}>
      <Svg width="100%" height="100%" viewBox="0 0 200 200">
        <Defs>
          <RadialGradient id="orbGlow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#fff" stopOpacity={0.2} />
            <Stop offset="0.4" stopColor="#fff" stopOpacity={0.14} />
            <Stop offset="0.7" stopColor="#fff" stopOpacity={0.045} />
            <Stop offset="1" stopColor="#fff" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="100" cy="100" r="100" fill="url(#orbGlow)" />
      </Svg>
    </View>
  );
}

export function BillSlogan({ink, itemMode}) {
  return (
    <Text style={{fontFamily:'BagelFatOne-Regular', color:ink}}>
          You speak.{'\n'}
          <Text style={{ color: ink === '#14203A' ? '#215CD6' : '#A9D2FF' }}>
            {itemMode ? 'We add.' : 'We bill.'}
          </Text>
    </Text>
  );
}

function useOrbTransition(toValue, motion, expanded) {
  const progress = useRef(new Animated.Value(toValue)).current;
  useEffect(() => {
    if (!motion) {
      progress.setValue(toValue);
      return;
    }
    const transition = Animated.timing(progress, {
      toValue,
      duration: expanded ? 620 : 460,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: true,
      isInteraction: false,
    });
    transition.start();
    return () => transition.stop();
  }, [expanded, motion, progress, toValue]);
  return progress;
}

export default memo(function VoiceBillBot({
  printerDock,
  size,
  stage,
  motion,
  ink,
  onPress,
  disabled,
  itemMode,
  photoAction,
  introStyle,
  actionLabel,
}) {
  const diameter = Math.round(size * 1.55 * 0.66);
  const processing = stage === 'preparing';
  const expanded =
    stage === 'starting' || stage === 'recording' || stage === 'stopping';
  // Measure the free space above the tap target so the globe never covers the bill.
  const [space, setSpace] = useState(0);
  const lift = space * 0.9;
  // Keep the entire flight below the hint and above the cancel control.
  const dock = processing
    ? Math.max(0, Math.min(space - size * 0.36, size * 0.96))
    : Math.min(lift, 100);
  const printing = processing && printerDock != null;
  const offset = printing ? space + size / 2 + printerDock
    : stage === 'idle' ? 0 : expanded ? lift : dock;
  const position = useOrbTransition(-offset, motion, expanded);
  const progress = useOrbTransition(expanded ? 1 : printing ? -1 : 0, motion, expanded);
  const slogan = useOrbTransition(stage === 'idle' ? 1 : 0, motion, false);
  const captionSpace = useOrbTransition(
    processing ? size * 0.38 : 0,
    motion,
    false,
  );

  const scale = progress.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1.54, 1, 1.08 / 0.66],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-size * 0.2, 0],
  });
  return (
    <>
      <Animated.View
        style={[styles.space, introStyle]}
        onLayout={e => setSpace(e.nativeEvent.layout.height)}
      >
        <Animated.Text
          pointerEvents="none"
          accessible={stage === 'idle'}
          maxFontSizeMultiplier={1.25}
          style={[
            styles.slogan,
            {
              color: ink,
              opacity: slogan,
              fontSize: size < 145 ? 30 : 36,
              transform: [
                {
                  translateY: slogan.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-14, 0],
                  }),
                },
              ],
            },
          ]}
        >
          <BillSlogan ink={ink} itemMode={itemMode} />
        </Animated.Text>
        <View style={{ minHeight: 44 }}>{photoAction}</View>
      </Animated.View>
      <Animated.View style={{ transform: [{ translateY: position }] }}>
        <Pressable
          testID="voice-record-orb"
          style={styles.center}
          accessibilityRole="button"
          accessibilityLabel={disabled ? labels[stage] || (stage === 'failed' ? 'Recording stopped' : 'Preparing bill') : actionLabel}
          disabled={disabled}
          onPress={onPress}
        >
          <View
            pointerEvents="none"
            style={[styles.target, { width: size, height: size }]}
          >
            <Animated.View
              style={{
                width: diameter,
                height: diameter,
                transform: [{ scale }],
              }}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {/* Previous flight loader: <VoiceOrb diameter={diameter} motion={motion} processing={processing} /> */}
              <VoiceOrb diameter={diameter} motion={motion} processing={processing && !printing} />
            </Animated.View>
          </View>
          <Animated.Text
            accessibilityLiveRegion="polite"
            style={[
              styles.caption,
              {
                color: ink,
                marginTop: size * 0.12,
                transform: [
                  { translateY: Animated.add(translateY, captionSpace) },
                ],
              },
            ]}
          >
            {labels[stage]}
          </Animated.Text>
        </Pressable>
      </Animated.View>
    </>
  );
});

const styles = StyleSheet.create({
  transparent: { backgroundColor: 'transparent', flex: 1 },
  // The globe stays 180 units square in the 432 x 288 orbit.
  scene: {
    position: 'absolute',
    height: '160%',
    top: '-30%',
    backgroundColor: 'transparent',
  },
  hat: {
    position: 'absolute',
    width: '62%',
    height: '33%',
    left: '23%',
    top: '4%',
    transform: [{ rotate: '-9deg' }],
  },
  glow: {
    position: 'absolute',
    width: '150%',
    height: '150%',
    left: '-25%',
    top: '-25%',
  },
  still: { position: 'absolute', width: '100%', height: '100%' },
  space: { flexGrow: 1, minHeight: 124, justifyContent: 'center' },
  slogan: {
    fontFamily: 'BagelFatOne-Regular',
    textAlign: 'center',
    paddingBottom: 12,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  target: { alignItems: 'center', justifyContent: 'center' },
  caption: { fontSize: 18, fontWeight: '600', letterSpacing: 0.2 },
});
