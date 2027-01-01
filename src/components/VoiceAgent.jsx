import { DeviceEventEmitter } from 'react-native';
import React, { useState, useRef, useEffect } from 'react';
import {
  Animated,
  BackHandler,
  Easing,
  useWindowDimensions,
  AccessibilityInfo,
  AppState,
  Platform,
  PermissionsAndroid,
  View,
  Pressable,
} from 'react-native';
import { Text, Switch, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VoiceOrb } from './VoiceBillBot';
import { useAuth } from '../context/AuthContext';
import { useAppLock } from '../context/AppLockContext';
import {
  agentKey,
  agentEnabled,
  setAgentEnabled,
  agentCommand,
  reportsRequest,
  pageShortcut,
} from '../utils/agentCommand';
import { voiceStatus } from '../utils/voiceAuth';
import { navigateByVoice, navigationError } from '../utils/voiceInvoice';
import { openDestination, allowed } from '../utils/voiceDestination';
import { createVoiceCues } from '../utils/voiceCues';
import { startVoiceSearch, cancelVoiceSearch } from '../utils/voiceSearch';
import api from '../utils/api';

export function AgentSwitch({ storageKey }) {
  const { colors } = useTheme();
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(true);
  useEffect(() => {
    let live = true;
    agentEnabled(storageKey)
      .then(value => {
        if (live) setEnabled(value);
      })
      .catch(() => {
        if (live) setError('Unable to read preferences.');
      })
      .finally(() => {
        if (live) setSaving(false);
      });
    return () => {
      live = false;
    };
  }, [storageKey]);
  async function change(value) {
    setSaving(true);
    setError('');
    try {
      if (
        value &&
        Platform.OS === 'android' &&
        (await PermissionsAndroid.request(
          PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
        )) !== 'granted'
      ) {
        setError('Allow microphone access to listen for Amdaani.');
        return;
      }
      await setAgentEnabled(storageKey, value);
      setEnabled(value);
    } catch {
      setError('Unable to save this preference.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        padding: 18,
        borderRadius: 20,
        gap: 10,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Text variant="titleMedium" style={{ flex: 1 }}>
          Listen for “Amdaani”
        </Text>
        <Switch
          accessibilityLabel="Listen for Amdaani"
          disabled={saving || !storageKey}
          value={enabled}
          onValueChange={change}
        />
      </View>
      <Text>
        {enabled
          ? 'Go back to the Dashboard and say “Amdaani, open Reports.” Listening is paused on this screen.'
          : 'Turn this on to use voice navigation after leaving this screen.'}
      </Text>
      <Text style={{ color: colors.onSurfaceVariant }}>
        {Platform.OS === 'android'
          ? 'Wake detection runs on this device while the app is open and unlocked. After activation, command audio goes to Amdaani and may use AI credits.'
          : 'Your speech service may process audio online. Commands may be sent to Amdaani.'}{' '}
        Anyone nearby can trigger navigation. This feature checks enrollment
        only.
      </Text>
      {!!error && <Text style={{ color: colors.error }}>{error}</Text>}
    </View>
  );
}

const paused = [
  'VoiceAuthentication',
  'VoiceNavigation',
  'VoiceInvoice',
  'LockScreen',
  'Auth',
  'Login',
  'Register',
];
export default function VoiceAgent({ navigation, page }) {
  const auth = useAuth();
  const latest = useRef(auth);
  latest.current = auth;
  const { isLocked } = useAppLock();
  const key = agentKey(auth.authState.user);
  const [foreground, setForeground] = useState(
    AppState.currentState === 'active',
  );
  const [passiveError, setPassiveError] = useState(false);
  const [notice, setNotice] = useState('');
  const [motion, setMotion] = useState(false);
  const level = useRef(new Animated.Value(0)).current;
  const dismiss = useRef();
  useEffect(() => {
    let live = true;
    const update = reduced => {
      if (live) setMotion(!reduced);
    };
    AccessibilityInfo.isReduceMotionEnabled()
      .then(update)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      update,
    );
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  const [choices, setChoices] = useState([]);
  const timer = useRef();
  const opacity = useRef(new Animated.Value(1)).current;
  const select = useRef();
  const cues = useRef(null);
  useEffect(() => () => cues.current?.dispose(), []);
  useEffect(() => {
    const sub = AppState.addEventListener('change', s =>
      setForeground(s === 'active'),
    );
    return () => {
      sub.remove();
      clearTimeout(timer.current);
    };
  }, []);
  const [draftRecording, setDraftRecording] = useState(false);
  useEffect(() => {
    const listener = DeviceEventEmitter.addListener('draftRecording', setDraftRecording);
    return () => listener.remove();
  }, []);
  const enabled = !draftRecording && foreground && !isLocked && !!page && !paused.includes(page);
  useEffect(() => {
    setChoices([]);
    if (!enabled || !key) {
      setNotice('');
      return;
    }
    const controller = new AbortController();
    const owner = {};
    let retryDelay = 650;
    let pending,
      preview = false,
      lastLevel = 0;
    function wake() {
      setChoices([]);
      if (!preview && Date.now() > armed) cues.current?.start();
      preview = true;
      show('Listening…', 6500);
    }
    dismiss.current = () => {
      armed = 0;
      preview = false;
      pending?.abort();
      clearTimeout(timer.current);
      setNotice('');
      setChoices([]);
      cancelVoiceSearch(owner);
    };
    let timeout,
      armed = 0,
      sending = false,
      halt = false;
    const valid = () =>
      !controller.signal.aborted &&
      AppState.currentState === 'active' &&
      navigation.getCurrentRoute()?.name === page;
    function show(message, ms = 2500, passive = false) {
      setPassiveError(passive);
      clearTimeout(timer.current);
      opacity.stopAnimation();
      opacity.setValue(1);
      setNotice(message);
      timer.current = setTimeout(() => {
        Animated.timing(opacity, {
          toValue: 0,
          duration: 190,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (finished) setNotice('');
        });
      }, ms - 190);
    }
    function listen(delay = 400) {
      clearTimeout(timeout);
      if (!valid() || sending || halt) return;
      timeout = setTimeout(() => {
        if (!valid() || sending || halt) return;
        startVoiceSearch(owner, {
          passive: true,
          prefer: words => agentCommand(words) !== null,
          onPartial: () => {
            if (valid() && !sending && Date.now() <= armed) show('Listening…', 6500);
          },
          onVolume: value => {
            if (
              !motion ||
              (!preview && Date.now() > armed) ||
              Date.now() - lastLevel < 65
            )
              return;
            lastLevel = Date.now();
            Animated.timing(level, {
              toValue: Math.max(0, Math.min(1, (value + 1) / 11)),
              duration: 105,
              useNativeDriver: true,
            }).start();
          },
          onListening: on => {
            if (!on) {
              preview = false;
              level.setValue(0);
            }
            if (!on) listen(armed > Date.now() ? 100 : retryDelay);
          },
          onError: (message, code) => {
            if (!valid()) return;
            if (
              Platform.OS === 'android' &&
              ['1', '2', '4', '8', '10', '11'].includes(String(code))
            ) {
              if (retryDelay === 650)
                show(
                  'Speech service unavailable. Check your connection. Retrying shortly.',
                  3000,
                  true,
                );
              armed = 0;
              retryDelay = Math.min(30000, Math.max(4000, retryDelay * 2));
              return;
            }
            retryDelay = 650;
            if (
              /permission|unavailable|could not start|allow microphone/i.test(
                message,
              )
            ) {
              halt = true;
              show(
                'Voice assistant paused. Check microphone and speech settings.',
                2500,
                true,
              );
            }
          },
          onResult: handle,
        });
      }, delay);
    }
    function open(option) {
      if (!valid()) return;
      setChoices([]);
      const ok = openDestination(option, {
        navigation,
        agent: true,
        planStatus: latest.current.planStatus,
        hasPermission: latest.current.hasPermission,
        setMessage: message => show(message, 2500, true),
      });
      if (ok) {
        show('Opened ' + (option.title || option.screen), 1400);
        cues.current?.stop();
      }
    }
    select.current = open;
    async function handle(words, audio) {
      if (!valid() || sending) return;
      retryDelay = 650;
      const command = agentCommand(words);
      if (command === null && Date.now() > armed) return;
      if (command !== null && !preview) wake();
      if (command === '' && !audio) {
        armed = Date.now() + 6500;
        show('Listening…', 6500);
        return;
      }
      armed = 0;
      preview = false;
      const text = command ?? words;
      if (!audio && (!text || text.length > 300)) return;
      sending = true;
      if (Platform.OS === 'android') cancelVoiceSearch(owner);
      pending = new AbortController();
      setChoices([]);
      show('Opening…', audio ? 25500 : 12500);
      const deadline = setTimeout(
        () => {
          if (pending.signal.aborted) return;
          pending.abort();
          if (valid()) show('Please try again.', 2500, true);
        },
        audio ? 25000 : 12000,
      );
      try {
        const result =
          !audio && reportsRequest(text)
            ? {
                found: true,
                screen: 'Report',
                title: 'Reports',
                requiresPlan: true,
              }
            : await navigateByVoice(
                api,
                audio ? { audio } : { text },
                pending.signal,
              );
        if (!valid() || pending.signal.aborted) return;
        if (result.found && allowed(result)) open(result);
        else {
          const options = Array.isArray(result.options)
            ? result.options.filter(allowed).slice(0, 4)
            : [];
          setChoices(options);
          show(
            options.length ? 'Which page?' : 'Try another page name.',
            options.length ? 9000 : 2200,
            !options.length,
          );
        }
      } catch (error) {
        if (!valid() || pending.signal.aborted) return;
        const screen = pageShortcut(text);
        const status = error?.response?.status;
        if (
          screen &&
          (status === 404 || status >= 500 || error?.code === 'ERR_NETWORK')
        ) {
          open({ screen });
        } else {
          show(navigationError(error), 4000, true);
        }
      } finally {
        clearTimeout(deadline);
        sending = false;
        listen(1600);
      }
    }
    async function start() {
      try {
        if (!(await agentEnabled(key)) || !valid()) return;
        const status = await voiceStatus(api, controller.signal);
        if (!valid() || !status.enrolled) return;
        if (Platform.OS !== 'android' && !cues.current)
          cues.current = createVoiceCues();
        listen();
      } catch {
        if (valid()) show('Could not check voice registration.', 2500, true);
      }
    }
    start();
    return () => {
      controller.abort();
      pending?.abort();
      level.setValue(0);
      clearTimeout(timeout);
      cancelVoiceSearch(owner);
    };
  }, [enabled, key, navigation, page, opacity, level, motion]);
  if (!enabled || !notice) return null;
  if (passiveError)
    return (
      <Animated.View
        pointerEvents="none"
        style={{
          opacity,
          position: 'absolute',
          bottom: 120,
          alignSelf: 'center',
          maxWidth: '90%',
          padding: 12,
          borderRadius: 14,
          backgroundColor: '#18347A',
        }}
      >
        <Text style={{ color: 'white' }}>{notice}</Text>
      </Animated.View>
    );
  return (
    <AgentGlobe
      choices={choices}
      select={select}
      dismiss={dismiss}
      motion={motion}
      opacity={opacity}
      level={level}
    />
  );
}

function AgentGlobe({ choices, select, dismiss, motion, opacity, level }) {
  const { bottom } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const diameter = Math.round(Math.min(144, width * 0.35, height * 0.36));
  const entry = useRef(new Animated.Value(motion ? 0 : 1)).current;
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss.current?.();
      return true;
    });
    if (motion)
      Animated.timing(entry, {
        toValue: 1,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    else entry.setValue(1);
    return () => {
      back.remove();
      entry.stopAnimation();
    };
  }, [motion, entry, dismiss]);
  return (
    <Animated.View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: Math.max(4, bottom - 12),
        alignItems: 'center',
        zIndex: 500,
        opacity,
        transform: [
          {
            translateY: entry.interpolate({
              inputRange: [0, 1],
              outputRange: [diameter + bottom, 0],
            }),
          },
        ],
      }}
    >
      {choices.length > 0 && (
        <View
          pointerEvents="box-none"
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 8,
            paddingHorizontal: 16,
          }}
        >
          {choices.map(option => (
            <Pressable
              key={option.screen}
              onPress={() => select.current?.(option)}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 12,
                borderRadius: 24,
                backgroundColor: '#18347A',
              }}
            >
              <Text style={{ color: 'white' }}>
                {option.title || option.screen}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
      <Pressable
        accessibilityLabel="Dismiss Amdaani"
        accessibilityRole="button"
        onPress={() => dismiss.current?.()}
      >
        <Animated.View
          pointerEvents="none"
          style={{
            width: diameter,
            height: diameter,
            transform: [
              {
                scale: level.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 1.22],
                }),
              },
            ],
          }}
        >
          <VoiceOrb diameter={diameter} motion={motion} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}
