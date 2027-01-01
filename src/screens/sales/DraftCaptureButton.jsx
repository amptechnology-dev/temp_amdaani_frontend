import {useAuth} from '../../context/AuthContext';
import {managesBatches} from '../../utils/batchStockPolicy';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, DeviceEventEmitter,
  Keyboard, Pressable, StyleSheet, Text, View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { createSound } from 'react-native-nitro-sound';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Svg, { Circle, Path } from 'react-native-svg';
import PhotoBilling from '../../components/PhotoBilling';
import api from '../../utils/api';
import { createRecording } from '../../utils/invoiceRecording';
import { editVoiceInvoice, voiceEditPayload, parseVoiceInvoice, voiceInvoiceError } from '../../utils/voiceInvoice';

const edge = ['#ff75cf', '#9556ff', '#288bff', '#31dbc6', '#ffb256'];
const iconGradient = ['#ffffff', '#faf9ff', '#f5f2ff'];
const bars = Array.from({ length: 26 }, (_, i) => i);

function WaveBar({ samples, index, review }) {
  const motion = useAnimatedStyle(() => ({
    transform: [{ scaleY: withTiming(samples.value[index], {duration: 76}) }],
    backgroundColor: interpolateColor(review.value, [0, 1], ['#ef465d', '#9493ac']),
  }));
  return <Animated.View style={[s.bar, motion]} />;
}

function stopPlayback(current) {
  const player = current?.player;
  if (!player) return;
  current.player = null;
  player.removePlaybackEndListener();
  player.stopPlayer().catch(() => {});
}

export default function DraftCaptureButton({ purchase = false, onDraft, editDraft }) {
  const latestDraft = useRef(editDraft);
  latestDraft.current = editDraft;
  const {authState} = useAuth();
  const batchManaged = managesBatches(authState?.user?.store?.settings);
  const navigation = useNavigation();
  const task = useRef(null);
  const [stage, setStage] = useState('idle');
  const [seconds, setSeconds] = useState(0);
  const [playing, setPlaying] = useState(false);
  const recording = stage === 'recording';
  const idle = stage === 'idle';
  const ready = stage === 'ready';
  const expanded = useSharedValue(0);
  const review = useSharedValue(0);
  const samples = useSharedValue(bars.map(() => 0.12));

  useEffect(() => {
    const easing = Easing.bezier(0.22, 0.82, 0.24, 1);
    expanded.value = withTiming(idle ? 0 : 1, {duration: idle ? 220 : 320, easing});
    review.value = withTiming(ready ? 1 : 0, {duration: ready ? 290 : 190, easing});
  }, [expanded, review, idle, ready]);

  // Change the pill's bounds independently of its contents so icons never stretch.
  const shell = useAnimatedStyle(() => ({
    height: 51 + 17 * expanded.value,
    marginRight: 10 * (1 - expanded.value),
    marginLeft: 10 * (1 - expanded.value) + 50 * review.value,
  }));
  const resting = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - expanded.value * 2.4),
    transform: [{translateY: 6 * expanded.value}],
  }));
  const active = useAnimatedStyle(() => ({
    opacity: Math.min(1, expanded.value * 1.6),
    transform: [{translateX: 18 * (1 - expanded.value)}],
  }));
  const dismiss = useAnimatedStyle(() => ({
    opacity: expanded.value,
    transform: [{scale: 0.75 + 0.25 * expanded.value}, {translateX: 6 * (1 - review.value)}],
  }));
  const playMotion = useAnimatedStyle(() => ({
    opacity: review.value, transform: [{translateX: -14 * (1 - review.value)}],
  }));
  const clockMotion = useAnimatedStyle(() => ({
    color: interpolateColor(review.value, [0, 1], ['#c63048', '#54516e']),
  }));
  const stopMotion = useAnimatedStyle(() => ({
    opacity: 1 - review.value, transform: [{scale: 1 - 0.4 * review.value}],
  }));
  const sendMotion = useAnimatedStyle(() => ({
    opacity: review.value, transform: [{scale: 0.6 + 0.4 * review.value}],
  }));

  const release = useCallback(() => {
    const current = task.current;
    if (!current) return;
    task.current = null;
    current.controller.abort();
    stopPlayback(current);
    clearInterval(current.timer);
    current.audio?.dispose();
    DeviceEventEmitter.emit('draftRecording', false);
  }, []);

  useEffect(() => {
    const cancel = () => {
      release();
      setStage('idle');
    };
    const blur = navigation.addListener('blur', cancel);
    const state = AppState.addEventListener('change', value => {
      if (value !== 'background') return;
      if (task.current?.player) {
        stopPlayback(task.current);
        setPlaying(false);
      }
      if (task.current?.audio?.active) cancel();
    });
    return () => {
      blur();
      state.remove();
      release();
    };
  }, [navigation, release]);

  function cancelCapture() {
    setStage('idle');
    release();
  }

  function fail(current, error) {
    if (task.current !== current) return;
    release();
    setStage('idle');
    Alert.alert('Voice billing', error.code === 'permission'
      ? 'Allow microphone access to record your bill.'
      : error.code === 'audio_limit' ? error.message : voiceInvoiceError(error));
  }

  async function start() {
    if (task.current) return;
    Keyboard.dismiss();
    const current = { controller: new AbortController() };
    task.current = current;
    const { signal } = current.controller;
    setPlaying(false);
    setStage('starting');
    setSeconds(0);
    samples.value = bars.map(() => 0.12);
    DeviceEventEmitter.emit('draftRecording', true);
    try {
      const credit = await api.get('/invoice/ai-credit', { signal });
      if (signal.aborted) return;
      if (!credit?.success || !(Number(credit.data?.balance) > 0 || Number(credit.data?.freeLeft) > 0)) {
        release();
        setStage('idle');
        Alert.alert('AI Wallet', credit?.success ? 'Add AI credits to continue.' : 'Unable to check AI credits.', [
          { text: 'Cancel' }, { text: 'Open wallet', onPress: () => navigation.navigate('AIWallet') },
        ]);
        return;
      }
      const history = bars.map(() => 0.12);
      current.audio = createRecording(undefined, db => {
        if (signal.aborted || current.stopping) return;
        history.shift();
        history.push(Math.min(1, Math.max(0.12, (Number(db ?? -60) + 60) / 55)));
        samples.value = history.slice();
      });
      await current.audio.record();
      if (signal.aborted) return;
      setStage('recording');
      const started = Date.now();
      current.timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    } catch (error) {
      fail(current, error);
    }
  }

  async function stop() {
    const current = task.current;
    if (!recording || !current || current.stopping) return;
    current.stopping = true;
    clearInterval(current.timer);
    setStage('stopping');
    const { signal } = current.controller;
    try {
      current.uri = await current.audio.finalize();
      if (signal.aborted) return;
      setStage('ready');
    } catch (error) {
      fail(current, error);
    }
  }

  async function submit(current) {
    if (!current?.uri || current.sending || current !== task.current) return;
    current.sending = true;
    stopPlayback(current);
    setPlaying(false);
    setStage('sending');
    const { signal } = current.controller;
    const uri = current.uri;
    try {
      if (signal.aborted) return;
      const inlineSale = !purchase && !!editDraft;
      const editing = inlineSale && editDraft.items.length > 0;
      const draft = editing
        ? await editVoiceInvoice(api, uri, signal, editDraft)
        : await parseVoiceInvoice(api, uri, signal, purchase, !purchase, batchManaged);
      if (signal.aborted || !navigation.isFocused()) return;
      release();
      setStage('idle');
      if (inlineSale && editDraft !== latestDraft.current &&
          (!latestDraft.current || JSON.stringify(voiceEditPayload(editDraft)) !==
            JSON.stringify(voiceEditPayload(latestDraft.current)))) {
        Alert.alert('Draft changed', 'Your manual changes were kept. Please record the edit again.');
        return;
      }
      if (!draft.voiceEdit && !draft.items.length) {
        Alert.alert('No items found', 'Say the item name, quantity and price.');
        return;
      }
      if (inlineSale && !editing) {
        // Apply the first recording directly while retaining manually entered details.
        const first = {...draft, voiceEdit: true};
        for (const field of ['invoiceNumber', 'invoiceDate', 'remarks', 'paymentNote',
          'discountTotal', 'additionalChargesTotal']) {
          if (editDraft[field]) first[field] = editDraft[field];
        }
        if (editDraft.paymentMethod && editDraft.paymentMethod !== 'cash') {
          first.paymentMethod = editDraft.paymentMethod;
        }
        if (editDraft.customer || editDraft.customerName || editDraft.customerMobile) {
          first.customer = editDraft.customer ?? null;
          for (const field of ['customerName', 'customerMobile', 'customerAddress',
            'customerGstNumber', 'customerCity', 'customerState', 'customerPostalCode',
            'deliveryAddress']) {
            first[field] = editDraft[field] ?? '';
          }
        }
        onDraft(first);
      } else {
        onDraft(draft);
      }
    } catch (error) {
      fail(current, error);
    }
  }


  async function togglePlayback() {
    const current = task.current;
    if (!ready || !current?.uri || current.sending) return;
    if (current.player) {
      stopPlayback(current);
      setPlaying(false);
      return;
    }
    try {
      const player = createSound();
      current.player = player;
      player.addPlaybackEndListener(() => {
        if (current.player !== player) return;
        stopPlayback(current);
        setPlaying(false);
      });
      setPlaying(true);
      await player.startPlayer(current.uri);
      if (current.player !== player) await player.stopPlayer().catch(() => {});
    } catch {
      if (task.current !== current || current.sending) return;
      stopPlayback(current);
      setPlaying(false);
      Alert.alert('Playback unavailable', 'You can still submit or discard this recording.');
    }
  }

  const busy = stage === 'starting' || stage === 'sending';
  return (
    <View style={s.row}>
      <Animated.View style={[s.shell, shell]}>
        {[3, 1].map(spread => (
          <LinearGradient key={spread} pointerEvents="none" colors={edge}
            start={{x:0,y:0}} end={{x:1,y:0}}
            style={{ position:'absolute', left:-spread, right:-spread, top:-spread,
              bottom:-spread, borderRadius:40, opacity:0.06 / Math.sqrt(spread) }} />
        ))}
        <LinearGradient colors={edge} start={{x:0,y:0}} end={{x:1,y:0}} style={s.rim}>
          <View style={s.face}>
            <Animated.View style={[s.layer, resting]} pointerEvents={idle ? 'auto' : 'none'}
              accessibilityElementsHidden={!idle} importantForAccessibility={idle ? 'auto' : 'no-hide-descendants'}>
              <Text numberOfLines={2} textBreakStrategy="balanced" style={s.label}>CLICK TO EDIT BY VOICE OR IMAGE</Text>
              <Icon name="arrow-right" size={17} color="#726b88" accessible={false} />
              <View style={s.divider} />
              <Pressable accessibilityRole="button" accessibilityLabel="Add or edit by voice"
                onPress={start} style={captureActionStyle}>
                <LinearGradient colors={iconGradient} style={s.captureKey}>
                  {/* Voiceprint by Remix Design, Apache 2.0. Adapted from https://www.svgrepo.com/svg/347628/voiceprint/ */}
                  <Svg width={22} height={22} viewBox="0 0 24 24">
                    <Path fill="#000" d="M5 7h2v10H5V7zm-4 3h2v4H1v-4zm8-8h2v18H9V2zm4 2h2v18h-2V4zm4 3h2v10h-2V7zm4 3h2v4h-2v-4z" />
                  </Svg>
                </LinearGradient>
              </Pressable>
              <PhotoBilling navigation={navigation} purchase={purchase} onDraft={onDraft}
                trigger={open => (
                  <Pressable accessibilityRole="button" accessibilityLabel="Add or edit by image"
                    onPress={() => { Keyboard.dismiss(); open(); }} style={captureActionStyle}>
                    <LinearGradient colors={iconGradient} style={s.captureKey}>
                      {/* Image by artcoholic, MIT. Adapted from https://www.svgrepo.com/svg/378633/image/ */}
                      <Svg width={21} height={21} viewBox="0 0 24 24" pointerEvents="none">
                        <Path fill="none" stroke="#000" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M2 6C2 3.79086 3.79086 2 6 2H18C20.2091 2 22 3.79086 22 6V18C22 20.2091 20.2091 22 18 22H6C3.79086 22 2 20.2091 2 18V6Z" />
                        <Circle fill="none" stroke="#000" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" cx={8.5} cy={8.5} r={2.5} />
                        <Path fill="none" stroke="#000" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" d="M14.5262 12.6211L6 22H18.1328C20.2686 22 22 20.2686 22 18.1328V18C22 17.5335 21.8251 17.3547 21.5099 17.0108L17.4804 12.615C16.6855 11.7479 15.3176 11.7507 14.5262 12.6211Z" />
                      </Svg>
                    </LinearGradient>
                  </Pressable>
                )} />

            </Animated.View>
            <Animated.View style={[s.layer, active]} pointerEvents={idle ? 'none' : 'auto'}
              accessibilityElementsHidden={idle} importantForAccessibility={idle ? 'no-hide-descendants' : 'auto'}>
              <Animated.View style={playMotion} pointerEvents={ready ? 'auto' : 'none'}>
                <Pressable accessible={ready} disabled={!ready} accessibilityRole="button"
                  accessibilityLabel={playing ? 'Stop playback' : 'Play recording'} onPress={togglePlayback} style={s.action}>
                  <View style={[s.circle, {backgroundColor:'#f0effb'}]}>
                    <Icon name={playing ? 'stop' : 'play'} color="#413f69" size={22} />
                  </View>
                </Pressable>
              </Animated.View>
              <View style={s.wave}>
                {bars.map(i => <WaveBar key={i} samples={samples} index={i} review={review} />)}
              </View>
              <Animated.Text style={[s.time, clockMotion]}>{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</Animated.Text>
              <View style={s.action}>
                {busy && <ActivityIndicator color="#1969da" size="small" />}
                {!busy && <>
                  <Animated.View style={[s.overlay, stopMotion]} pointerEvents={recording ? 'auto' : 'none'}>
                    <Pressable accessible={recording} disabled={!recording} accessibilityRole="button" accessibilityLabel="Stop recording" onPress={stop} style={s.action}>
                      <View style={[s.circle,{backgroundColor:'#ffe2e7'}]}><View style={s.square} /></View>
                    </Pressable>
                  </Animated.View>
                  <Animated.View style={[s.overlay, sendMotion]} pointerEvents={ready ? 'auto' : 'none'}>
                    <Pressable accessible={ready} disabled={!ready} accessibilityRole="button" accessibilityLabel="Submit recording" onPress={() => submit(task.current)} style={s.action}>
                      <View style={[s.circle,{backgroundColor:'#176ce4'}]}>
                        <Icon name="arrow-up" size={23} color="white" />
                      </View>
                    </Pressable>
                  </Animated.View>
                </>}
              </View>
            </Animated.View>
          </View>
        </LinearGradient>
      </Animated.View>
      {!idle && <Animated.View style={[s.dismiss, dismiss]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancel recording"
          onPressIn={cancelCapture} onPress={cancelCapture} hitSlop={3} style={s.action}>
          <View pointerEvents="none" style={[s.circle, s.cancel]}>
            <Icon name="close" size={22} color="#30394e" />
          </View>
        </Pressable>
      </Animated.View>}
    </View>
  );
}

function captureActionStyle({ pressed }) {
  return [s.action, pressed && s.pressed];
}

const s = StyleSheet.create({
  divider: { width: 1, height: 24, marginHorizontal: 5, backgroundColor: '#e7e3ef' },
  captureKey: {
    width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#e6e1f2', backgroundColor: '#fff',
  },
  pressed: { transform:[{translateY:1},{scale:0.92}], opacity:0.82 },
  row: { paddingVertical:5, justifyContent:'center' },
  shell: { height:51 },
  rim: { flex:1, padding:1.5, borderRadius:40 },
  face: { flex:1, backgroundColor:'#fff', borderRadius:40, overflow:'hidden' },
  layer: { ...StyleSheet.absoluteFillObject, flexDirection:'row', alignItems:'center', paddingHorizontal:2 },
  overlay: { ...StyleSheet.absoluteFillObject },
  action: { width:44, height:48, justifyContent:'center', alignItems:'center' },
  dismiss: { position:'absolute', left:0 },
  cancel: { backgroundColor:'#fff', borderWidth:1, borderColor:'#e3e1f5', elevation:2 },
  circle: { height:36, width:36, borderRadius:18, alignItems:'center', justifyContent:'center' },
  label: { flex:1, color:'#15295b', fontWeight:'700', fontSize:11, lineHeight:15, includeFontPadding:false, textAlign:'center' },
  wave: { flex:1, marginHorizontal:8, flexDirection:'row', justifyContent:'space-between', overflow:'hidden' },
  bar: { width:2.5, height:28, borderRadius:2 },
  time: { color:'#c63048', fontWeight:'600', fontVariant:['tabular-nums'], fontSize:13 },
  square: { width:14, height:14, borderRadius:3, backgroundColor:'#e33249' },
});
