import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  StyleSheet,
  useWindowDimensions,
  AppState,
  ActivityIndicator,
  Text,
  Animated,
  Pressable,
  Image,
  TouchableOpacity,
  Linking,
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Carousel from 'react-native-reanimated-carousel';
import { useIsFocused } from '@react-navigation/native';
import { WebView } from 'react-native-webview';
import api from '../utils/api';
import { CarouselSkeleton } from './Skeletons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';

const isMedia = url =>
  typeof url === 'string' && /^https?:\/\/[^\s]+$/i.test(url);

const { fs } = ReactNativeBlobUtil;
const videoCache = {}; // video url -> local file
const downloads = {};

const videoPath = uri => {
  let hash = 0;
  for (let i = 0; i < uri.length; i++) hash = (hash * 31 + uri.charCodeAt(i)) | 0;
  const ext = uri.split('?')[0].match(/\.(mp4|webm|mov)$/i)?.[1] || 'mp4';
  return `${fs.dirs.DocumentDir}/banner_${hash}.${ext}`;
};

const findCached = async uri => {
  if (await fs.exists(videoPath(uri))) videoCache[uri] = `file://${videoPath(uri)}`;
};

const downloadVideo = uri => {
  if (videoCache[uri] || downloads[uri]) return;
  const path = videoPath(uri);
  const temp = `${path}.part`;
  downloads[uri] = ReactNativeBlobUtil.config({ path: temp })
    .fetch('GET', uri)
    .then(async res => {
      if (res.info().status !== 200) throw new Error('Download failed');
      await fs.mv(temp, path);
      videoCache[uri] = `file://${path}`;
    })
    .catch(() => fs.unlink(temp).catch(() => {}))
    .finally(() => delete downloads[uri]);
};

function BannerControls({ video, paused, muted, children }) {
  const [opacity] = useState(() => new Animated.Value(1));
  const [hidden, setHidden] = useState(false);
  const [wake, setWake] = useState(0);

  useEffect(() => {
    setHidden(false);
    Animated.timing(opacity, {
      toValue: 1, duration: 120, useNativeDriver: true,
    }).start();
    const timer = video && !paused && setTimeout(() => {
      setHidden(true);
      Animated.timing(opacity, {
        toValue: 0, duration: 260, useNativeDriver: true,
      }).start();
    }, 1800);
    return () => {
      if (timer) clearTimeout(timer);
      opacity.stopAnimation();
    };
  }, [video, paused, muted, wake, opacity]);

  return (
    <>
      {hidden && (
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
          accessibilityLabel="Show video controls" onPress={() => setWake(n => n + 1)} />
      )}
      <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}
        pointerEvents={hidden ? 'none' : 'box-none'}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}>
        {children}
      </Animated.View>
    </>
  );
}

function VideoPreview({ poster, loading }) {
  return (
    <View pointerEvents="none" style={styles.preview}>
      {isMedia(poster) && <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} resizeMode="cover" />}
      {loading && (
        <View style={styles.loadingBadge}>
          <ActivityIndicator size="small" color="#fff" />
          <Text style={styles.loadingLabel}>Loading video...</Text>
        </View>
      )}
    </View>
  );
}

function VideoBanner({ uri, poster, onFailure, muted, paused }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready || videoCache[uri]) return;
    const timer = setTimeout(() => downloadVideo(uri), 2500);
    return () => clearTimeout(timer);
  }, [ready, uri]);
  const player = React.useRef(null);
  const initialMute = React.useRef(muted).current;
  const initialPaused = React.useRef(paused).current;
  const syncVideo = useCallback(() => {
    player.current?.injectJavaScript(
      `var v=document.querySelector('video');if(v){v.muted=${muted};${
        paused ? 'v.pause()' : 'v.play().catch(()=>{})'
      };}true;`,
    );
  }, [muted, paused]);
  useEffect(syncVideo, [syncVideo]);
    const src = React.useMemo(() => videoCache[uri] || uri, [uri]);
  const source = React.useMemo(
    () => ({
      html: `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
      <style>body{margin:0;background:#101d42}video{width:100%;height:100%;position:absolute;object-fit:contain}</style>
      </head><body><video preload="auto" onloadeddata="window.ReactNativeWebView.postMessage('ready')" onplaying="window.ReactNativeWebView.postMessage('ready')" loop playsinline disablepictureinpicture
      onerror="window.ReactNativeWebView.postMessage('failed')"></video>
      <script>const clip=document.querySelector('video');clip.muted=${initialMute};clip.volume=1;
      clip.src=${JSON.stringify(src).replace(/</g, '\\u003c')};
      if(!${initialPaused})clip.play().catch(e=>{if(e.name!=='AbortError')window.ReactNativeWebView.postMessage('failed')});</script></body></html>`,
      baseUrl: src.startsWith('file://') ? `file://${fs.dirs.DocumentDir}/` : undefined,
    }),
    [src, initialMute, initialPaused],
  );
  return (
    <>
    <WebView
      ref={player}
      onLoad={syncVideo}
      pointerEvents="none"
      source={source}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={({ url }) =>
        url === 'about:blank' ||
        url.startsWith('data:text/html') ||
        url === `file://${fs.dirs.DocumentDir}/`
      }
      allowFileAccess
      allowFileAccessFromFileURLs
      allowsInlineMediaPlayback
      mediaPlaybackRequiresUserAction={false}
      scrollEnabled={false}
      style={styles.video}
      onError={onFailure}
      onMessage={event => {
        if (event.nativeEvent.data === 'ready') setReady(true);
        if (event.nativeEvent.data === 'failed') onFailure();
      }}
    />
    {!ready && <VideoPreview poster={poster} loading={!paused} />}
    </>
  );
}

const CarouselSlider = ({
  height: requestedHeight,
  borderRadius = 12,
  position,
  scrollY,
  contentTop = 0,
  headerHeight = 0,
  minimized = false,
  onToggleMinimize,
}) => {
  const { width, height: screenHeight } = useWindowDimensions();
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const dashboard = position === 'dashboard';
  const boxWidth = minimized ? 180 : width;
  const height =
    requestedHeight ??
    (dashboard ? Math.round(((boxWidth - 20) * 9) / 16) : 120);
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(
    AppState.currentState !== 'background',
  );
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [minimized]);
  const [visible, setVisible] = useState(!scrollY);
  const offset = React.useRef(0);
  const bounds = React.useRef(null);
  const checkVisibility = useCallback(() => {
    if (!scrollY || !bounds.current) return;
    const top = contentTop + bounds.current.y - offset.current;
    const shown =
      Math.min(screenHeight - 80, top + bounds.current.height) -
      Math.max(headerHeight, top);
    setVisible(bounds.current.height > 0 && shown >= bounds.current.height / 2);
  }, [contentTop, headerHeight, screenHeight, scrollY]);
  useEffect(() => {
    if (!scrollY) return;
    checkVisibility();
    const id = scrollY.addListener(({ value }) => {
      offset.current = value;
      checkVisibility();
    });
    return () => scrollY.removeListener(id);
  }, [scrollY, checkVisibility]);
  const playing = focused && foreground && visible;
  useEffect(() => {
    const sub = AppState.addEventListener('change', state =>
      setForeground(state === 'active'),
    );
    return () => sub.remove();
  }, []);
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);

    const fetchAds = useCallback(async () => {
    const key = `bannerAds_${position || 'default'}`;
    const show = async rows => {
      await Promise.all(
        rows.filter(ad => isMedia(ad.videoUrl)).map(ad => findCached(ad.videoUrl).catch(() => {})),
      );
      setAds(rows);
      setLoading(false);
    };
    try {
      const saved = await AsyncStorage.getItem(key);
      if (saved) await show(JSON.parse(saved));
    } catch {}
    try {
      const res = await api.get('/ads?isActive=true&running=true');
      if (res.success && Array.isArray(res.data)) {
        const rows = res.data.filter(
          ad =>
            ad &&
            (position
              ? !ad.position || ad.position === position || ad.position === 'all'
              : ad.position !== 'dashboard') &&
            (isMedia(ad.videoUrl) || isMedia(ad.imageUrl)),
        );
        await show(rows);
        await AsyncStorage.setItem(key, JSON.stringify(rows));
      }
    } catch {
      // Offline or request failed: keep showing the saved ads.
    } finally {
      setLoading(false);
    }
  }, [position]);

  useEffect(() => {
    fetchAds();
  }, [fetchAds]);

  const renderItem = useCallback(
    ({ item, index }) => {
      const link = isMedia(item.redirectUrl) ? item.redirectUrl : null;
      const showVideo = isMedia(item.videoUrl) && playing && index === active;
      const failed = () => {
                if (videoCache[item.videoUrl]) {
          delete videoCache[item.videoUrl];
          fs.unlink(videoPath(item.videoUrl)).catch(() => {});
        }
        setActive(0);
        setAds(rows =>
          rows.flatMap(row => {
            if (row !== item) return [row];
            return showVideo && isMedia(row.imageUrl)
              ? [{ ...row, videoUrl: '' }]
              : [];
          }),
        );
      };
      return (
        <View style={[styles.slide, { borderRadius }]}>
          <TouchableOpacity
            accessible
            accessibilityLabel={item.title || 'Advertisement'}
            accessibilityRole={link ? 'link' : 'image'}
            disabled={!link}
            activeOpacity={0.7}
            style={styles.media}
            onPress={() => Linking.openURL(link).catch(() => {})}
          >
            {showVideo ? (
              <VideoBanner
                key={item.videoUrl}
                poster={item.imageUrl}
                muted={muted}
                paused={paused}
                uri={item.videoUrl}
                onFailure={failed}
              />
            ) : isMedia(item.imageUrl) ? (
              <Image
                source={{ uri: item.imageUrl }}
                style={styles.image}
                resizeMode="cover"
                onError={isMedia(item.videoUrl) ? undefined : failed}
              />
            ) : <VideoPreview />}
          </TouchableOpacity>
          <BannerControls key={item.videoUrl || 'image'} video={showVideo} paused={paused} muted={muted}>
            {onToggleMinimize && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={
                  minimized ? 'Expand banner' : 'Minimize banner'
                }
                style={styles.close}
                hitSlop={8}
                onPress={onToggleMinimize}
              >
                <Icon
                  name={minimized ? 'arrow-expand' : 'close'}
                  size={18}
                  color="#fff"
                />
              </TouchableOpacity>
            )}
            {showVideo && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={paused ? 'Play video' : 'Pause video'}
                style={[styles.pause, minimized && styles.pauseSmall]}
                hitSlop={6}
                onPress={() => setPaused(value => !value)}
              >
                <Icon
                  name={paused ? 'play' : 'pause'}
                  size={minimized ? 22 : 30}
                  color="#fff"
                />
              </TouchableOpacity>
            )}
            {showVideo && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={muted ? 'Unmute video' : 'Mute video'}
                style={styles.sound}
                hitSlop={6}
                onPress={() => setMuted(value => !value)}
              >
                <Icon
                  name={muted ? 'volume-off' : 'volume-high'}
                  size={20}
                  color="#fff"
                />
              </TouchableOpacity>
            )}
          </BannerControls>
        </View>
      );
    },
    [active, playing, borderRadius, muted, paused, minimized, onToggleMinimize],
  );

  return (
    <View
      style={minimized && { width: boxWidth, alignSelf: 'flex-end' }}
      onLayout={event => {
        bounds.current = event.nativeEvent.layout;
        checkVisibility();
      }}
    >
      {loading ? (
        <CarouselSkeleton
          height={height}
          borderRadius={borderRadius}
          slides={3}
        />
      ) : ads.length === 1 ? (
        <View style={{ height, marginVertical: 6 }}>
          {renderItem({ item: ads[0], index: 0 })}
        </View>
      ) : ads.length > 1 ? (
        <Carousel
          key={`${ads.length}-${boxWidth}`}
          loop
          autoFillData={false}
          width={boxWidth}
          height={height}
          autoPlay={playing && !paused}
          autoPlayInterval={8000}
          onSnapToItem={index => {
            setActive(index);
            setPaused(false);
          }}
          scrollAnimationDuration={500}
          data={ads}
          mode="parallax"
          modeConfig={{
            parallaxScrollingScale: dashboard ? 1 : 0.9,
            parallaxScrollingOffset: dashboard ? 0 : 60,
            parallaxAdjacentItemScale: 0.8,
          }}
          renderItem={renderItem}
        />
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  video: { flex: 1, backgroundColor: '#101d42' },
  preview: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#182c63',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 12,
  },
  loadingBadge: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: '#101935e6',
    borderRadius: 20, paddingVertical: 7, paddingHorizontal: 12,
  },
  loadingLabel: { color: '#fff', fontSize: 13, marginLeft: 8 },
  media: { flex: 1 },
  sound: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pause: {
    position: 'absolute',
    top: '50%',
    left: '50%',
    marginTop: -26,
    marginLeft: -26,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseSmall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginTop: -18,
    marginLeft: -18,
  },
  close: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slide: {
    flex: 1,
    marginHorizontal: 10,
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
});

export default CarouselSlider;
