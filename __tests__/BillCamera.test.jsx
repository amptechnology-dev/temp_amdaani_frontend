/* eslint-env jest */
import NativeFormData from 'react-native/Libraries/Network/FormData';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { CameraRoll } from '@react-native-camera-roll/camera-roll';
import { Platform, PermissionsAndroid } from 'react-native';
import { launchCamera } from 'react-native-image-picker';
import PhotoBilling from '../src/components/PhotoBilling';
import api from '../src/utils/api';

jest.mock('../src/components/CustomAlert', () => 'CustomAlert');
jest.mock('@react-native-camera-roll/camera-roll', () => ({ CameraRoll: {getPhotos: jest.fn(), iosGetImageDataById: jest.fn()} }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ bottom: 0 }) }));
jest.mock('react-native/Libraries/Modal/Modal', () => ({ default: 'Modal' }));
jest.mock('../src/utils/api', () => ({ post: jest.fn() }));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-image-picker', () => ({ launchCamera: jest.fn() }));
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  Button: 'Button', Text: 'Text', useTheme: () => ({ colors: {} }),
}));

afterEach(() => jest.restoreAllMocks());

const original = global.FormData;
beforeAll(() => { global.FormData = NativeFormData; });
afterAll(() => { global.FormData = original; });
jest.setTimeout(30000);
test('camera confirmation uploads the resized JPEG and opens the draft', async () => {
  const navigation = { isFocused: () => true, addListener: () => () => {}, navigate: jest.fn() };

  jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted');
  launchCamera.mockResolvedValue({ assets: [{
    uri: 'file:///cache/resized.jpg', fileName: 'original.heic', type: 'image/jpeg', fileSize: 123456,
  }] });
  api.post.mockResolvedValue({ success: true, data: { invoice: {
    items: [{ product: 'a', name: 'Jam', quantity: 2, sellingPrice: 10 }],
  } } });
  let screen;
  await act(async () => { screen = create(<PhotoBilling navigation={navigation} />); });
  await act(async () => screen.root.findByProps({ accessibilityLabel: 'Add photo' }).props.onPress());
  await act(async () => { await screen.root.findByProps({ accessibilityLabel: 'Camera' }).props.onPress(); });
  if (Platform.OS === 'ios') await act(async () => screen.root.findByType('Modal').props.onDismiss());
  expect(launchCamera).toHaveBeenCalledWith(expect.objectContaining({ maxWidth: 2048, maxHeight: 2048, quality: 0.82 }));
  expect(api.post).not.toHaveBeenCalled();
  await act(async () => { await screen.root.findByProps({ mode: 'contained' }).props.onPress(); });
  expect(api.post.mock.calls[0][1].getParts()).toMatchObject([{
    fieldName: 'image', uri: 'file:///cache/resized.jpg', name: 'invoice.jpg', type: 'image/jpeg',
  }]);
  expect(navigation.navigate).toHaveBeenCalledWith('BillDraft', expect.objectContaining({ imageDraft: expect.objectContaining({ fromImage: true }) }));
  act(() => screen.unmount());
});
test('a recent photo opens review without uploading', async () => {
  api.post.mockClear();
  jest.spyOn(PermissionsAndroid,'check').mockResolvedValue(true);
  const image = {uri:'file:///test.jpg', filename:'test.jpg'};
  CameraRoll.getPhotos.mockResolvedValue({edges:[{node:{image,type:'image/jpeg'}}],page_info:{has_next_page:false}});
  CameraRoll.iosGetImageDataById.mockResolvedValue({node:{image:{...image,filepath:image.uri}}});
  const navigation={addListener:()=>()=>{},isFocused:()=>true};
  let screen;
  await act(async()=>{screen=create(<PhotoBilling navigation={navigation}/>);});
  await act(async()=>screen.root.findByProps({accessibilityLabel:'Add photo'}).props.onPress());
  await act(async()=>screen.root.findByProps({accessibilityLabel:'Recent photo 1'}).props.onPress());
  expect(screen.root.findByProps({mode:'contained'})).toBeTruthy();
  expect(api.post).not.toHaveBeenCalled();
  act(()=>screen.unmount());
});
