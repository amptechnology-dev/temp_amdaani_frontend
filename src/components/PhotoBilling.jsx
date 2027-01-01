import {useAuth} from '../context/AuthContext';
import {managesBatches} from '../utils/batchStockPolicy';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  PermissionsAndroid,
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import BillPhotoSheet from './BillPhotoSheet';
import api from '../utils/api';
import { imageInvoiceError, parseImageInvoice } from '../utils/voiceInvoice';
import AICreditAlert, { isCreditMessage } from './AICreditAlert';

export default function PhotoBilling({ navigation, onDraft, initiallyOpen = false, trigger, purchase=false, itemMode=false }) {
  const {authState} = useAuth();
  const batchManaged = managesBatches(authState?.user?.store?.settings);
  const [choosing, setChoosing] = useState(initiallyOpen);
  const [creditMessage, setCreditMessage] = useState('');
  const [photo, setPhoto] = useState(null);
  const [busy, setBusy] = useState(false);
  const pendingPicker = useRef(null);
  const request = useRef(null);
  const theme = useTheme();
  const { height } = useWindowDimensions();

  function close() {
    pendingPicker.current = null;
    request.current?.abort();
    request.current = null;
    setChoosing(false);
    setBusy(false);
    setCreditMessage('');
    setPhoto(null);
  }

  useEffect(() => {
    const unsubscribe = navigation.addListener('blur', close);
    return () => {
      unsubscribe();
      request.current?.abort();
    };
  }, [navigation]);

  async function pick(camera) {
    setChoosing(false);
    try {
      if (camera && Platform.OS === 'android') {
        const permission = await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.CAMERA,
        );
        if (!navigation.isFocused()) return;
        if (permission !== PermissionsAndroid.RESULTS.GRANTED) {
          Alert.alert(
            'Camera access needed',
            'Allow camera access in Settings or choose a photo from Gallery.',
          );
          return;
        }
      }
      const result = camera
        ? await launchCamera({
            mediaType: 'photo',
            cameraType: 'back',
            saveToPhotos: false,
            maxWidth: 2048,
            maxHeight: 2048,
            quality: 0.82,
            assetRepresentationMode: 'compatible',
          })
        : await launchImageLibrary({ mediaType: 'photo', selectionLimit: 1 });
      if (result.didCancel || !navigation.isFocused()) return;
      const asset = result.assets?.[0];
      if (!asset?.uri || result.errorCode) throw new Error();
      // Resizing can leave the original filename paired with a new JPEG URI.
      setPhoto(
        camera && /^image\/jpe?g$/i.test(asset.type)
          ? { ...asset, fileName: 'invoice.jpg', type: 'image/jpeg' }
          : asset,
      );
    } catch {
      if (camera) {
        Alert.alert(
          'Cannot open camera',
          'Check camera access in Settings or choose a photo from Gallery.',
        );
      } else {
        Alert.alert(
          'Cannot open photo',
          'Check photo access and choose another image.',
        );
      }
    }
  }

  async function upload() {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    try {
      const imageDraft = await parseImageInvoice(api, photo, controller.signal, purchase, !itemMode && !purchase, batchManaged);
      if (controller.signal.aborted || !navigation.isFocused()) return;
      setPhoto(null);
      if (onDraft) {
        if (!imageDraft.items.length) {
          Alert.alert('No items found', 'Try a clearer photo of the items and quantities.');
          return;
        }
        onDraft(imageDraft);
      } else if (itemMode) navigation.replace('ItemImport', { draft: imageDraft });
      else if (purchase) navigation.push('Purchase',{purchaseDraft:imageDraft});
      else navigation.navigate('BillDraft', { mode: 'create', imageDraft });
    } catch (error) {
      if (controller.signal.aborted || !navigation.isFocused()) return;
      const message = imageInvoiceError(error);
      if (isCreditMessage(message)) setCreditMessage(message);
      else if (!onDraft && !purchase && !itemMode) {
        setPhoto(null);
        const imageDraft = {fromImage: true, items: [], warnings: [message], unresolved: [], newProducts: []};
        navigation.navigate('BillDraft', {mode: 'create', imageDraft});
      } else Alert.alert('Image bill', message);
    } finally {
      if (request.current === controller) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  function chip(label, icon, onPress) {
    const color = theme.dark ? '#DCEBFF' : '#174EB1';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={onPress}
        style={({ pressed }) => [
          styles.chip,
          theme.dark && styles.dark,
          pressed && styles.pressed,
        ]}
      >
        <Icon name={icon} size={19} color={color} />
        <Text style={{ color, fontWeight: '700', fontSize: 15 }}>{label}</Text>
      </Pressable>
    );
  }

  return (
    <>
      {trigger
        ? trigger(() => setChoosing(true))
        : chip('Add photo', 'camera-plus-outline', () => setChoosing(true))}
      <Modal
        visible={choosing || !!photo}
        transparent
        animationType="slide"
        onDismiss={() => {
          const camera = pendingPicker.current;
          pendingPicker.current = null;
          if (camera !== null && navigation.isFocused()) pick(camera);
        }}
        onRequestClose={() => (creditMessage ? setCreditMessage('') : close())}
      >
        {choosing ? (
          <BillPhotoSheet
            dark={theme.dark}
            onClose={close}
            onPick={camera => {
              if (Platform.OS === 'ios') {
                pendingPicker.current = camera;
                setChoosing(false);
              } else pick(camera);
            }}
            onSelect={asset => {
              setPhoto(asset);
              setChoosing(false);
            }}
          />
        ) : creditMessage ? (
          <AICreditAlert
            message={creditMessage}
            onDismiss={() => setCreditMessage('')}
            onWallet={() => {
              close();
              navigation.navigate('AIWallet');
            }}
          />
        ) : (
          <View
            style={{
              flex: 1,
              justifyContent: 'center',
              padding: 20,
              backgroundColor: '#10183066',
            }}
          >
            <View
              style={{
                backgroundColor: theme.colors.surface,
                padding: 18,
                borderRadius: 20,
                gap: 14,
              }}
            >
              <Text variant="titleMedium">Review photo</Text>
              {photo && (
                <Image
                  source={{ uri: photo.uri }}
                  resizeMode="contain"
                  style={{ height: Math.min(360, height * 0.4) }}
                />
              )}
              <Text>
                {busy
                  ? 'Reading items and quantities…'
                  : itemMode ? 'Upload a product list only. New items are saved immediately. No invoice will be created.' : purchase ? 'Upload this image to review your purchase.' : 'Upload this image to prepare an invoice for review.'}
              </Text>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                }}
              >
                <Button onPress={close}>Cancel</Button>
                <Button
                  mode="contained"
                  loading={busy}
                  disabled={busy}
                  onPress={upload}
                >
                  {busy ? 'Uploading…' : itemMode ? 'Send items' : purchase ? 'Review purchase' : 'Create Invoice'}
                </Button>
              </View>
            </View>
          </View>
        )}
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  chip: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    minHeight: 44,
    borderRadius: 24,
    backgroundColor: '#FFFFFFBF',
    borderWidth: 1,
    borderColor: '#FFFFFFEF',
    shadowColor: '#365CB5',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  dark: { backgroundColor: '#243659EB', borderColor: '#FFFFFF55' },
  pressed: { opacity: 0.7 },
});
