import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

async function allowPhotos() {
  if (Platform.OS !== 'android') return true;
  const permissions = [
    Platform.Version >= 33
      ? 'android.permission.READ_MEDIA_IMAGES'
      : 'android.permission.READ_EXTERNAL_STORAGE',
  ];
  if (Platform.Version >= 34)
    permissions.push('android.permission.READ_MEDIA_VISUAL_USER_SELECTED');
  if (
    (await Promise.all(permissions.map(p => PermissionsAndroid.check(p)))).some(
      Boolean,
    )
  )
    return true;
  const result = await PermissionsAndroid.requestMultiple(permissions);
  return Object.values(result).includes(PermissionsAndroid.RESULTS.GRANTED);
}

async function uploadAsset(node) {
  if (Platform.OS !== 'ios')
    return {
      uri: node.image.uri,
      type: node.type,
      fileName: node.image.filename,
    };
  const {
    node: { image },
  } = await CameraRoll.iosGetImageDataById(node.image.uri, {
    convertHeicImages: true,
    quality: 0.9,
  });
  if (!image.filepath) throw new Error('Photo unavailable');
  const ext = image.filename.split('.').pop().toLowerCase();
  return {
    uri: image.filepath.startsWith('/')
      ? 'file://' + image.filepath
      : image.filepath,
    fileName: image.filename,
    type: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext,
  };
}

export default function BillPhotoSheet({ onClose, onPick, onSelect, dark }) {
  const { bottom } = useSafeAreaInsets();
  const [photos, setPhotos] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [selecting, setSelecting] = useState(false);
  const page = useRef({ active: true, busy: false, after: undefined });
  const ink = dark ? '#FFFFFF' : '#15233D';
  const blue = dark ? '#93C6FF' : '#1460D9';

  async function load(state) {
    if (!state.active || state.busy || state.after === null) return;
    state.busy = true;
    setLoading(true);
    try {
      if (!state.after && !(await allowPhotos())) {
        setMessage(
          'Use Gallery to choose a photo without sharing your library.',
        );
        state.after = null;
        return;
      }
      if (!state.active) return;
      const { edges, page_info } = await CameraRoll.getPhotos({
        first: 40,
        after: state.after,
        assetType: 'Photos',
        include: ['filename'],
      });
      if (!state.active) return;
      if (!edges.length && !state.after)
        setMessage('No recent photos. Take a photo or open Gallery.');
      setPhotos(old => old.concat(edges.map(edge => edge.node)));
      state.after = (page_info.has_next_page && page_info.end_cursor) || null;
    } catch {
      state.after = null;
      if (state.active)
        setMessage('Recent photos unavailable. Choose a photo from Gallery.');
    } finally {
      state.busy = false;
      if (state.active) setLoading(false);
    }
  }

  useEffect(() => {
    const state = { active: true, busy: false };
    page.current = state;
    load(state);
    return () => {
      state.active = false;
    };
  }, []);

  async function select(node) {
    setSelecting(true);
    try {
      const asset = await uploadAsset(node);
      if (page.current.active) onSelect(asset);
    } catch {
      if (page.current.active) {
        setSelecting(false);
        setMessage('Could not open this photo. Try Gallery.');
      }
    }
  }

  return (
    <View style={styles.overlay}>
      <Pressable
        accessibilityLabel="Dismiss photos"
        accessibilityRole="button"
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: dark ? '#191F29' : '#F8FAFF',
            paddingBottom: bottom,
          },
        ]}
      >
        <View style={styles.handle} />
        <View style={styles.header}>
          <Pressable
            accessibilityLabel="Close photos"
            accessibilityRole="button"
            onPress={onClose}
            style={styles.icon}
          >
            <Icon name="close" size={22} color={ink} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Browse albums"
            disabled={selecting}
            style={styles.title}
            onPress={() => onPick(false)}
          >
            <Text style={{ color: ink, fontSize: 18, fontWeight: '700' }}>
              Recents
            </Text>
            <Icon name="chevron-down" color={ink} size={20} />
          </Pressable>
          <Pressable
            accessibilityLabel="Gallery"
            accessibilityRole="button"
            disabled={selecting}
            onPress={() => onPick(false)}
            style={styles.icon}
          >
            <Icon name="image-multiple-outline" size={23} color={blue} />
          </Pressable>
        </View>
        {selecting && <ActivityIndicator color={blue} />}
        <FlatList
          data={[null, ...photos]}
          numColumns={4}
          keyExtractor={item => item?.image.uri || 'camera'}
          onEndReached={() => load(page.current)}
          onEndReachedThreshold={0.4}
          renderItem={({ item, index }) =>
            item ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={'Recent photo ' + index}
                disabled={selecting}
                style={styles.tile}
                onPress={() => select(item)}
              >
                <Image
                  resizeMode="cover"
                  source={{ uri: item.image.uri }}
                  style={StyleSheet.absoluteFill}
                />
                <View style={styles.circle} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Camera"
                disabled={selecting}
                onPress={() => onPick(true)}
                style={[styles.tile, styles.camera]}
              >
                <Icon name="camera-outline" size={32} color="white" />
                <Text style={styles.label}>Camera</Text>
              </Pressable>
            )
          }
          ListFooterComponent={
            loading ? (
              <ActivityIndicator style={styles.notice} color={blue} />
            ) : message ? (
              <Text style={[styles.notice, { color: ink }]}>{message}</Text>
            ) : null
          }
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: '#0D192B66',
  },
  sheet: {
    height: '61%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 3,
    backgroundColor: '#97A4B7',
    alignSelf: 'center',
    marginTop: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  title: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  icon: {
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tile: {
    width: '25%',
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  camera: {
    backgroundColor: '#2268E3',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: { fontSize: 12, fontWeight: '600', color: 'white' },
  circle: {
    position: 'absolute',
    right: 6,
    top: 6,
    width: 19,
    height: 19,
    borderWidth: 1.5,
    borderColor: 'white',
    borderRadius: 10,
    backgroundColor: '#18294A44',
  },
  notice: { padding: 24, textAlign: 'center', lineHeight: 21 },
});
