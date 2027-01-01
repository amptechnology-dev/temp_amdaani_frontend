import React from 'react';
import {act, create} from 'react-test-renderer';
import DraftCaptureButton from '../src/screens/sales/DraftCaptureButton';
import {editVoiceInvoice, parseVoiceInvoice} from '../src/utils/voiceInvoice';
import {createRecording} from '../src/utils/invoiceRecording';

const mockPlayer = {
  startPlayer:jest.fn(async () => {}), stopPlayer:jest.fn(async () => {}),
  addPlaybackEndListener:jest.fn(), removePlaybackEndListener:jest.fn(),
};
jest.mock('react-native-nitro-sound', () => ({createSound: () => mockPlayer}));
jest.mock('react-native-reanimated', () => ({
  __esModule:true, default:{View:'AnimatedView', Text:'AnimatedText'}, interpolateColor:(_, range, colors) => colors[0],
  useSharedValue: value => require('react').useRef({value}).current,
  useAnimatedStyle: style => style(), withTiming:value => value,
  Easing:{bezier:()=>undefined},
}));
const mockNav = {addListener: jest.fn(() => () => {}), isFocused: () => true, push: jest.fn()};
jest.mock('@react-navigation/native', () => ({useNavigation: () => mockNav}));
jest.mock('react-native-svg', () => ({__esModule:true, default:'Svg', Circle:'Circle', Path:'Path'}));
jest.mock('react-native-linear-gradient', () => 'Gradient');
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/components/PhotoBilling', () => 'Photo');
jest.mock('../src/utils/api', () => ({get: async () => ({success:true,data:{balance:5}})}));
jest.mock('../src/context/AuthContext', () => ({useAuth:()=>({authState:{}})}));
jest.mock('../src/utils/voiceInvoice', () => ({parseVoiceInvoice:jest.fn(),editVoiceInvoice:jest.fn()}));
jest.mock('../src/utils/invoiceRecording', () => ({createRecording:jest.fn()}));

test.each([false,true])('inline capture routes to current draft, purchase=%s', async purchase => {
  const onDraft = jest.fn();
  const audio = {record:jest.fn(), finalize:async () => 'clip', dispose:jest.fn()};
  createRecording.mockReturnValue(audio);
  const result = {items:[{name:'Pen'}]};
  parseVoiceInvoice.mockResolvedValue(result);
  let tree;
  act(() => {tree=create(<DraftCaptureButton purchase={purchase} onDraft={onDraft} />);});
  const photo = tree.root.findByType('Photo');
  expect(photo.props.purchase).toBe(purchase);
  expect(photo.props.onDraft).toBe(onDraft);
  const press = label => act(async () => {
    await tree.root.findByProps({accessibilityLabel:label}).props.onPress();
  });
  await press('Add or edit by voice');
  expect(audio.record).toHaveBeenCalled();
  parseVoiceInvoice.mockClear();
  await press('Stop recording');
  expect(parseVoiceInvoice).not.toHaveBeenCalled();
  await press('Cancel recording');
  expect(onDraft).not.toHaveBeenCalled();
  await press('Add or edit by voice');
  await press('Stop recording');
  await press('Play recording');
  expect(mockPlayer.startPlayer).toHaveBeenCalledWith('clip');
  expect(parseVoiceInvoice).not.toHaveBeenCalled();
  if (purchase) await press('Stop playback');
  await press('Submit recording');
  expect(parseVoiceInvoice).toHaveBeenLastCalledWith(expect.anything(), 'clip', expect.anything(), purchase, !purchase, false);
  expect(mockPlayer.stopPlayer).toHaveBeenCalled();
  expect(onDraft).toHaveBeenCalledWith(result);
  expect(mockNav.push).not.toHaveBeenCalled();
  expect(audio.dispose).toHaveBeenCalled();
  act(()=>tree.unmount());
});

test('sales voice submit uses the latest draft and never starts a new bill', async () => {
  const onDraft = jest.fn();
  const draft = {items:[{name:'Pen',qty:3}]};
  const updated = {voiceEdit:true, items:[]};
  createRecording.mockReturnValue({record:jest.fn(),finalize:async ()=>'file://edit.m4a',dispose:jest.fn()});
  editVoiceInvoice.mockResolvedValue(updated);
  parseVoiceInvoice.mockClear();
  let tree;
  act(() => {tree=create(<DraftCaptureButton editDraft={draft} onDraft={onDraft} />);});
  for (const label of ['Add or edit by voice','Stop recording','Submit recording']) {
    await act(async () => tree.root.findByProps({accessibilityLabel:label}).props.onPress());
  }
  expect(editVoiceInvoice).toHaveBeenCalledWith(expect.anything(),'file://edit.m4a',expect.anything(),draft);
  expect(parseVoiceInvoice).not.toHaveBeenCalled();
  expect(onDraft).toHaveBeenCalledWith(updated);
  act(()=>tree.unmount());
});

test('an empty sale starts with voice parse and applies it without a review prompt', async () => {
  const onDraft = jest.fn();
  const items = [{name:'Pen',qty:2}];
  createRecording.mockReturnValue({record:jest.fn(),finalize:async ()=>'file://first.m4a',dispose:jest.fn()});
  editVoiceInvoice.mockClear();
  parseVoiceInvoice.mockResolvedValue({items,customerName:''});
  let tree;
  act(() => {tree=create(<DraftCaptureButton editDraft={{items:[],customerName:'Sam'}} onDraft={onDraft} />);});
  for (const label of ['Add or edit by voice','Stop recording','Submit recording']) {
    await act(async () => tree.root.findByProps({accessibilityLabel:label}).props.onPress());
  }
  expect(editVoiceInvoice).not.toHaveBeenCalled();
  expect(onDraft).toHaveBeenCalledWith(expect.objectContaining({items,voiceEdit:true,customerName:'Sam',customer:null,customerMobile:''}));
  act(()=>tree.unmount());
});
