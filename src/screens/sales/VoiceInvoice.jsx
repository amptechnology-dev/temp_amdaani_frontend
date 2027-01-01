import {useAuth} from '../../context/AuthContext';
import {managesBatches} from '../../utils/batchStockPolicy';
import React, { useMemo, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  AppState,
  Modal,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import PhotoBilling from '../../components/PhotoBilling';
import VoiceBillBot, {BillSlogan} from '../../components/VoiceBillBot';
import { VoiceSky } from '../../components/VoiceInvoiceArt';
import api from '../../utils/api';
import {
  parseVoiceInvoice,
  voiceInvoiceError,
  backendInvoiceError,
} from '../../utils/voiceInvoice';
import { createRecording } from '../../utils/invoiceRecording';
import { createVoiceCues } from '../../utils/voiceCues';
import AICreditAlert, { isCreditMessage } from '../../components/AICreditAlert';
import PrinterLoop from '../../components/PrinterLoop';
import BillExamples from '../../components/BillExamples';

const hints = {
  checking: 'Checking AI credits…',
  idle: 'Say each item, its quantity and its rate.',
  recording: 'Choose Stop & review to open New Sale.',
  paused: 'Resume to add more, or review your bill.',
  starting: 'Getting the microphone ready…',
  stopping: 'Pausing recording…',
  preparing: 'Matching items and calculating totals…',
  review: 'Opening New Sale…',
};

function useMotion() {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    let active = true;
    const update = reduced => {
      if (active) setEnabled(!reduced);
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', update);
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  return enabled;
}

function BillEntrance({ progress, compact, children }) {
  const [height, setHeight] = useState(320);
  // Slide the clipping edge down faster than the paper so the heading appears first.
  // The slot reserves the full height throughout, keeping the globe in place.
  const [windowStyle, paperStyle] = useMemo(() => {
    const slide = from => ({
      transform: [{
        translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }),
      }],
    });
    return [slide(-height), slide(height * 0.74)];
  }, [progress, height]);

  return (
    <View
      style={styles.receiptSlot}
      onLayout={event => setHeight(event.nativeEvent.layout.height)}
    >
      <Animated.View testID="voice-bill-window" style={[styles.receiptWindow, windowStyle]}>
        <Animated.View style={[styles.intro, compact && styles.smallIntro, paperStyle]}>
          {children}
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function BillingResponse({error, dark, itemMode}) {
  const empty = typeof error === 'object';
  const ink = dark ? '#F4F8FF' : '#132747';
  const blue = dark ? '#9EC9FF' : '#1857B4';
  const muted = dark ? '#CBD8EA' : '#4A5E78';
  const tip = empty
    ? error.reason || (itemMode
      ? 'Say the item name, unit and selling price.'
      : 'Say the item name first, then the quantity and price per item.')
    : error;
  return (
    <View accessibilityLiveRegion="polite" style={[styles.response, {
      backgroundColor: dark ? '#18253C' : '#FFFFFF',
      borderColor: dark ? '#344867' : '#DFE9FA',
    }]}>
      <View style={styles.row}>
        <View style={[styles.statusIcon, {backgroundColor: dark ? '#433525' : '#FFF3DD'}]}>
          <Icon name="alert-circle-outline" size={23} color={dark ? '#FFCB78' : '#AC5B00'} />
        </View>
        <Text accessibilityRole="header" style={[styles.responseTitle, {color: ink}]}>
          {empty ? 'No items to review' : 'Something needs attention'}
        </Text>
      </View>
      {!!error.excerpt && (
        <View style={[styles.heard, {backgroundColor: dark ? '#223654' : '#EFF5FF'}]}>
          <View style={styles.row}>
            <Icon name="waveform" size={18} color={blue} />
            <Text style={[styles.heardLabel, {color: blue}]}>What we heard</Text>
          </View>
          <Text selectable style={[styles.heardText, {color: ink}]}>{error.excerpt}</Text>
        </View>
      )}
      <Text style={[styles.responseTip, {color: muted}]}>{tip}</Text>
      {empty && !error.reason && (
        <View style={[styles.example, {borderColor: dark ? '#354966' : '#E1E9F4'}]}>
          <Text style={[styles.exampleLabel,{color: blue}]}>Try saying</Text>
          <Text style={[styles.responseTip,{color: ink,fontWeight:'600'}]}>
            {itemMode ? '“Notebook, per piece, 80 rupees.”' : '“Notebook, three pieces, 80 rupees each.”'}
          </Text>
        </View>
      )}
    </View>
  );
}

function InvoicePreview({ itemMode, purchase, progress, stage, compact, dark, muted, error, time }) {
  const itemHint = {
    idle: 'Say the item name, unit and selling price. New items are saved when you send.',
    paused: 'Paused · ' + time + ' · Send to save new items.',
    preparing: 'Checking your catalogue…',
    review: 'Opening item summary…',
  };
  if (error) return <BillingResponse error={error} dark={dark} itemMode={itemMode} />;
  const timed = ['recording', 'paused', 'stopping'].includes(stage);
  return (
    <BillEntrance progress={progress} compact={compact}>
      <BillExamples />
      <Text accessibilityLiveRegion="polite" style={[
        styles.hint, compact && styles.smallHint,
        { color: muted },
      ]}>
        {(itemMode && itemHint[stage]) || (timed
          ? (stage === 'paused' ? 'Paused' : 'Recording') + ' · ' + time
          : purchase && stage === 'review' ? 'Opening purchase…' : hints[stage])}
      </Text>
    </BillEntrance>
  );
}

function Action({ label, icon, onPress, primary, disabled, ink, glass, compact }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      android_disableSound
      style={({ pressed }) => [
        styles.action,
        primary ? styles.blue : glass,
        compact && styles.smallAction,
        pressed && styles.pressed,
      ]}
    >
      {primary || compact ? (
        <Icon name={icon} size={20} color={primary ? 'white' : ink} />
      ) : (
        <LinearGradient
          colors={['#4699FF', '#354DEA']}
          style={styles.mic}
        >
          <Icon name={icon} size={24} color="white" />
        </LinearGradient>
      )}
      <Text
        style={[
          styles.actionText,
          compact && styles.smallActionText,
          { color: primary ? 'white' : ink },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function useVoiceEntrance(reduceMotion, cardProgress) {
  const [layers] = useState(() =>
    Array.from({ length: 5 }, () => new Animated.Value(reduceMotion ? 1 : 0)),
  );
  const [ready, setReady] = useState(reduceMotion);
  useEffect(() => {
    if (reduceMotion) {
      layers.forEach(layer => layer.setValue(1));
      setReady(true);
      return;
    }
    const [sky, header, bill, slogan, controls] = layers;
    const glide = Easing.inOut(Easing.cubic);
    const enter = (value, delay, duration, easing) =>
      Animated.timing(value, {
        toValue: 1,
        delay,
        duration,
        easing,
        useNativeDriver: true,
        isInteraction: false,
      });
    const entrance = Animated.parallel([
      enter(sky, 0, 2100, Easing.linear),
      enter(header, 240, 620, glide),
      enter(bill, 480, 950, Easing.bezier(0.32, 0, 0.22, 1)),
      enter(slogan, 1100, 1180, glide),
      enter(controls, 1720, 1000, glide),
    ]);
    entrance.start();
    // Defer the photo picker until the slogan is visible.
    const timer = setTimeout(() => setReady(true), 1500);
    return () => {
      clearTimeout(timer);
      entrance.stop();
    };
  }, [layers, reduceMotion]);

  const styles = useMemo(() => {
    const [sky, header, bill, slogan, controls] = layers;
    // Drive the exit from the stack so back gestures can also be reversed.
    const exit = (layer, end, start) =>
      !cardProgress || reduceMotion ? layer : Animated.multiply(layer, cardProgress.interpolate({
        inputRange: [end, start], outputRange: [0, 1], extrapolate: 'clamp',
      }));
    return {
      sky,
      header: { opacity: exit(header, 0.34, 0.75) },
      bill: exit(bill, 0.36, 0.94),
      slogan: { opacity: exit(slogan, 0.35, 1) },
      controls: { opacity: exit(controls, 0.55, 1) },
    };
  }, [layers, cardProgress, reduceMotion]);
  return { ...styles, ready };
}

export default function VoiceInvoice({ navigation, route, reduceMotion = true, cardProgress }) {
  const {authState} = useAuth();
  const batchManaged = managesBatches(authState?.user?.store?.settings);
  const itemMode = route?.params?.itemMode === true;
  const purchase = !itemMode && route?.params?.purchase === true;
  const entry = useVoiceEntrance(reduceMotion, cardProgress);
  const openPhoto = !purchase && !itemMode && route?.params?.openPhoto === true;
  useEffect(() => {
    if (openPhoto && entry.ready) navigation.setParams({ openPhoto: false });
  }, [entry.ready, navigation, openPhoto]);
  const { dark } = useTheme();
  const motion = useMotion();
  const { width, height, fontScale } = useWindowDimensions();
  const compact = height < 750 || width < 370 || fontScale > 1.15;
  const session = useRef(null);
  const [creditMessage, setCreditMessage] = useState('');
  const creditCheck = useRef(null);
  const cues = useRef(null);
  const [stage, setStage] = useState('idle');
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [seconds, setSeconds] = useState(0);
  const listening = stage === 'recording';
  const busy = stage === 'preparing';
  const printing = !itemMode && (busy || stage === 'review');
  const [viewport, setViewport] = useState(height * 0.84);
  const [stageTop, setStageTop] = useState(0);
  const scroll = useRef(null);
  const exit = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (printing) scroll.current?.scrollTo({y: 0, animated: false});
    const animation = Animated.timing(exit, {
      toValue: printing ? 1 : 0, duration: motion ? 380 : 0,
      easing: Easing.inOut(Easing.cubic), useNativeDriver: true, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [printing, motion, exit]);
  const available = Math.max(200, viewport - 120);
  const paused = stage === 'paused';
  const failed = stage === 'failed';
  const locked = busy || stage === 'checking' || stage === 'stopping' || stage === 'starting';

  const releaseSession = React.useCallback(() => {
    creditCheck.current?.abort();
    creditCheck.current = null;
    const current = session.current;
    session.current = null;
    current?.request?.abort();
    current?.dispose();
  }, []);

  const discard = React.useCallback(() => {
    releaseSession();
    setStage('idle');
    setDraft(null);
    setError('');
    setSeconds(0);
  }, [releaseSession]);

  useEffect(() => {
    cues.current = createVoiceCues();
    // Stop audio immediately without resetting the visible bill mid-transition.
    // Keep a finished recording available for Retry after visiting the wallet.
    const blur = navigation.addListener('blur', () => {
      if (!session.current?.finalized || session.current.request) releaseSession();
    });
    const focus = navigation.addListener('focus', () => {
      if (!session.current?.finalized) discard();
    });
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'background' && (creditCheck.current || session.current?.active)) discard();
    });
    return () => {
      blur();
      focus();
      subscription.remove();
      releaseSession();
      cues.current.dispose();
    };
  }, [navigation, discard, releaseSession]);

  useEffect(() => {
    if (!listening) return;
    const interval = setInterval(() => setSeconds(n => n + 1), 1000);
    return () => clearInterval(interval);
  }, [listening]);

  async function record(restart = false) {
    if (locked || draft || (failed && restart !== true) || creditCheck.current || session.current?.pending || session.current?.request) return;
    if (!session.current) {
      const controller = new AbortController();
      creditCheck.current = controller;
      setError('');
      setStage('checking');
      try {
        const result = await api.get('/invoice/ai-credit', { signal: controller.signal });
        if (controller.signal.aborted || !navigation.isFocused()) return;
        const credits = [result?.data?.balance, result?.data?.freeLeft];
        if (!result?.success || !credits.every(value =>
          (typeof value === 'number' || (typeof value === 'string' && value.trim())) &&
          Number.isFinite(Number(value))
        )) {
          throw Object.assign(new Error('Invalid credit response'), { response: { data: result } });
        }
        if (!credits.some(value => Number(value) > 0)) {
          setStage('idle');
          setCreditMessage('You’ve used all your AI credits. Recharge your wallet or upgrade your plan to continue.');
          return;
        }
      } catch (err) {
        if (controller.signal.aborted || !navigation.isFocused()) return;
        setStage('idle');
        const message = backendInvoiceError(err);
        if (isCreditMessage(message)) setCreditMessage(message);
        else
          setError('Couldn’t check AI credits. Tap the globe to try again.');
        return;
      } finally {
        if (creditCheck.current === controller) creditCheck.current = null;
      }
    }
    const current = session.current || createRecording(cues.current);
    session.current = current;
    setError('');
    setStage(listening ? 'stopping' : 'starting');
    try {
      if (listening) await current.pause();
      else await current.record();
      if (session.current === current) setStage(listening ? 'paused' : 'recording');
    } catch (err) {
      if (session.current !== current) return;
      discard();
      setError(
        err.code === 'permission'
          ? 'Allow microphone access to record your bill.'
          : 'Recording failed. Check your microphone and try again.',
      );
    }
  }
  async function reviewBill() {
    const current = session.current;
    if ((!listening && !paused && !failed) || !current || current.pending || current.request) return;
    const controller = new AbortController();
    current.request = controller;
    setStage('preparing');
    setError('');
    try {
      if (listening) await current.pause();
      if (controller.signal.aborted) return;
      const uri = await current.finalize();
      if (controller.signal.aborted) return;
      const voiceDraft = await parseVoiceInvoice(api, uri, controller.signal, purchase, !itemMode && !purchase, batchManaged);
      if (!controller.signal.aborted && navigation.isFocused()) {
        setDraft(voiceDraft);
        setStage('review');
        session.current = null;
        current.dispose();
        if (itemMode) navigation.replace('ItemImport', { draft: voiceDraft });
        else if (purchase) navigation.push('Purchase', { purchaseDraft: voiceDraft });
        else navigation.push('BillDraft', { voiceDraft: {...voiceDraft, freshVoiceSale: true}, mode: 'create' });
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err.code === 'empty_draft') {
        setStage('failed');
        current.emptyDraft = true;
        setError(err.feedback || voiceInvoiceError(err));
        return;
      }
      if (err.code === 'audio_limit') { discard(); setError(err.message); return; }
      if (!current.finalized) {
        discard();
        setError('Could not save the recording. Please record again.');
      } else {
        setStage('failed');
        const message = backendInvoiceError(err) || voiceInvoiceError(err);
        setError(message);
        if (navigation.isFocused()) {
          if (isCreditMessage(message)) setCreditMessage(message);
          else if (!purchase && !itemMode) {
            const voiceDraft = {items: [], warnings: [message], unresolved: [], newProducts: []};
            navigation.push('BillDraft', {mode: 'create', voiceDraft});
          }
        }
      }
    } finally {
      current.request = null;
    }
  }
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  const ink = dark ? '#FCFBFF' : '#14203A';
  const muted = dark ? '#D5DFF8' : '#465370';
  const glass = dark ? styles.darkGlass : styles.glass;
  const recordLabel = listening ? 'Pause' : paused ? 'Resume' : 'Start recording';
  const size = Math.min(
    compact ? 136 : 176,
    width * 0.43,
    Math.max(90, height * (compact ? 0.175 : 0.2)),
  );
  return (
    <View style={[styles.screen, { backgroundColor: dark ? '#0C1225' : '#FFFFFF' }]}>
      <VoiceSky dark={dark} listening={listening || busy} motion={motion} spread={entry.sky} />
      <SafeAreaView style={styles.screen}>
        <Animated.View style={[styles.header, entry.header]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close voice invoice"
            onPress={() => navigation.goBack()}
            style={({ pressed }) => [styles.close, glass, pressed && styles.pressed]}
          >
            <Icon name="chevron-left" color={ink} size={27} />
          </Pressable>
          <Text
            accessibilityRole="header"
            style={[styles.title, compact && styles.smallTitle, { color: ink }]}
          >
            {itemMode ? 'Add items' : purchase ? 'Automatic Purchase' : 'Automatic Billing'}
          </Text>
        </Animated.View>
        <ScrollView
          ref={scroll}
          scrollEnabled={!printing}
          onLayout={event => setViewport(event.nativeEvent.layout.height)}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={{width:'100%', alignItems:'center', flexGrow:0.07,
            transform:[{translateY: Animated.multiply(exit, -Math.max(stageTop, 500))}]}}
            accessibilityElementsHidden={printing}
            importantForAccessibility={printing ? 'no-hide-descendants' : 'auto'}>
          <InvoicePreview itemMode={itemMode} purchase={purchase} progress={entry.bill} stage={stage} compact={compact}
            dark={dark} muted={muted} error={error} time={time} />
          </Animated.View>
          <View style={styles.stage} onLayout={event => setStageTop(event.nativeEvent.layout.y)}>
            <VoiceBillBot
              printerDock={printing ? stageTop - available * 0.84 : null}
              itemMode={itemMode}
              introStyle={entry.slogan}
              photoAction={entry.ready && stage === 'idle' ? <PhotoBilling initiallyOpen={openPhoto} itemMode={itemMode} purchase={purchase} navigation={navigation} /> : null}
              size={size}
              stage={printing ? 'preparing' : stage}
              ink={ink}
              motion={motion}
              onPress={record}
              actionLabel={recordLabel}
              disabled={locked || failed || !!draft}
            />
          </View>
          {printing && (
            <Animated.View pointerEvents="none" style={{
              position:'absolute', top:0, height:available * 0.26, width:'100%',
              justifyContent:'center', alignItems:'center',
              opacity:exit.interpolate({inputRange:[0,0.55,1],outputRange:[0,0,1]}),
            }}>
              <Text testID="processing-slogan" maxFontSizeMultiplier={1.15}
                style={{textAlign:'center', fontSize:Math.min(size < 145 ? 30 : 36, available * 0.069)}}>
                <BillSlogan ink={ink} />
              </Text>
            </Animated.View>
          )}
          {printing && <PrinterLoop width={width} height={available} motion={motion} />}
        </ScrollView>
        <Animated.View
          pointerEvents={stage !== 'idle' ? 'box-none' : 'none'}
          style={[styles.footer, stage === 'idle' && entry.controls, compact && styles.smallFooter]}
        >
          {locked ? (
            <View style={[styles.row, { minHeight: compact ? 54 : 62 }]}>
              {busy ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Cancel upload"
                  onPress={discard}
                  android_disableSound
                  style={({ pressed }) => [
                    styles.action, styles.blue, compact && styles.smallAction,
                    pressed && styles.pressed,
                  ]}
                >
                  <Icon name="close" size={21} color="white" />
                  <Text style={[styles.actionText, compact && styles.smallActionText, { color: 'white' }]}>
                    Cancel and discard
                  </Text>
                </Pressable>
              ) : <ActivityIndicator color={ink} />}
            </View>
          ) : (
            <View style={[styles.actions, { minHeight: compact ? 54 : 62 }]}>
              {(listening || paused) && (
                <Action
                  compact={compact}
                  label={recordLabel}
                  icon={listening ? 'pause' : 'play'}
                  onPress={record}
                  ink={ink}
                  glass={glass}
                />
              )}
              {(listening || paused || failed) && (
                <Action
                  compact={compact}
                  label={failed ? (session.current?.emptyDraft ? 'Record again' : 'Retry') : itemMode ? (listening ? 'Stop & send' : 'Send items') : listening ? 'Stop & review' : 'Review bill'}
                  icon={listening ? 'stop' : failed ? (session.current?.emptyDraft ? 'microphone' : 'refresh') : 'receipt'}
                  onPress={failed && session.current?.emptyDraft ? () => { discard(); record(true); } : reviewBill}
                  primary
                />
              )}
            </View>
          )}
          {paused || failed ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Start over"
              onPress={discard}
              hitSlop={10}
            >
              <Text style={[styles.footnote, { color: ink }]}>Start over</Text>
            </Pressable>
          ) : (
            <Text style={[styles.footnote, { color: muted }]}>
              {busy
                ? itemMode ? 'Checking items…' : purchase ? 'Preparing your purchase…' : 'Preparing your invoice…'
                : locked || draft
                ? 'Please wait…'
                : itemMode ? 'Use product details only. No invoice will be created.' : 'Review sends your recording for transcription.'}
            </Text>
          )}
        </Animated.View>
      </SafeAreaView>
      {!!creditMessage && (
        <Modal visible transparent statusBarTranslucent navigationBarTranslucent animationType="none" onRequestClose={() => setCreditMessage('')}>
          <AICreditAlert
            message={creditMessage}
            onDismiss={() => setCreditMessage('')}
            onWallet={() => {
              setCreditMessage('');
              navigation.navigate('AIWallet');
            }}
          />
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
  },
  glass: { backgroundColor: '#FFFFFFD9', borderColor: '#FFFFFF', borderWidth: 1 },
  darkGlass: { backgroundColor: '#172344DB', borderColor: '#FFFFFF38', borderWidth: 1 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.97 }] },
  // The idle globe rests in the empty action area and lifts above the controls on tap.
  scroll: { flex: 1, marginBottom: -112 },
  content: { paddingBottom: 20, flexGrow: 1, alignItems: 'center' },
  title: { flex: 1, fontSize: 19, fontWeight: '600', letterSpacing: -0.45, marginHorizontal: 12 },
  smallTitle: { fontSize: 16, marginHorizontal: 8 },
  response: {
    width: '90%', maxWidth: 460, marginVertical: 16, padding: 18, gap: 15,
    borderRadius: 22, borderWidth: 1, shadowColor: '#263F70',
    shadowOffset: {width: 0, height: 6}, shadowOpacity: 0.1, shadowRadius: 14, elevation: 3,
  },
  statusIcon: {width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center'},
  responseTitle: {flex: 1, marginLeft: 10, fontWeight: '700', fontSize: 19, lineHeight: 25},
  heard: {padding: 14, borderRadius: 14, gap: 7},
  heardLabel: {marginLeft: 7, fontSize: 13, fontWeight: '700'},
  heardText: {fontSize: 17, lineHeight: 24, fontWeight: '500'},
  responseTip: {fontSize: 15, lineHeight: 22},
  example: {borderTopWidth: 1, paddingTop: 12, gap: 4},
  exampleLabel: {fontSize: 13, fontWeight: '700'},
  receiptSlot: { width: '100%', maxWidth: 480, flexGrow: 0.07, overflow: 'hidden' },
  receiptWindow: { flexGrow: 1, overflow: 'hidden' },
  intro: {
    paddingHorizontal: 24,
    paddingTop: 12,
    justifyContent: 'center',
    flexGrow: 1,
  },
  smallIntro: { paddingTop: 4, paddingHorizontal: 16 },
  row: { flexDirection: 'row', alignItems: 'center' },
  hint: { fontSize: 14, textAlign: 'center', marginTop: 23 },
  smallHint: { fontSize: 13, marginTop: 17 },
  transcript: {
    position: 'absolute',
    width: '89%',
    maxWidth: 440,
    bottom: 8,
  },
  thread: { gap: 9, paddingVertical: 5, paddingHorizontal: 3 },
  bubble: { maxWidth: '88%', borderRadius: 18, paddingHorizontal: 15, paddingVertical: 10, gap: 3 },
  outgoing: { alignSelf: 'flex-end', backgroundColor: '#215BDF', borderBottomRightRadius: 5 },
  incoming: { alignSelf: 'flex-start', borderBottomLeftRadius: 5 },
  chatStatus: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 18,
  },
  stage: { width: '100%', flexGrow: 1, alignItems: 'center' },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 16,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 10,
  },
  action: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingLeft: 8,
    paddingRight: 22,
    borderRadius: 36,
    elevation: 4,
    shadowColor: '#353B9B',
    shadowOffset: { width: 0, height: 7 },
    shadowRadius: 14,
    shadowOpacity: 0.17,
  },
  smallAction: { paddingHorizontal: 13, minHeight: 54, gap: 5 },
  smallActionText: { fontSize: 15 },
  smallFooter: { paddingTop: 9, paddingBottom: 14, gap: 12 },
  mic: { width: 44, height: 44, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  blue: { backgroundColor: '#215BDF', paddingLeft: 18, paddingRight: 20, gap: 7 },
  actionText: { fontSize: 17, letterSpacing: -0.25, fontWeight: '600' },
  footnote: { fontSize: 14, fontWeight: '400', textAlign: 'center' },
});
