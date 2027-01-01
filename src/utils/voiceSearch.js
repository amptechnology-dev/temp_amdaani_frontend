import {
  PermissionsAndroid,
  Platform,
  DeviceEventEmitter,
  NativeModules,
} from 'react-native';
let Voice;
let nextId = 0;

export function localCommand(raw) {
  // Normalize only at the beginning. Keep an unknown prefix from becoming a wake word.
  return raw
    .replace(
      /^(?:(?:hey|okay) )?(?:(?:am|arm|ah m) (?:danny|donnie|dani|don knee))(?= |$)/i,
      'Amdaani',
    )
    .replace(/\[unk\]/g, ' ')
    .replace(/\bg s t\b/g, 'GST')
    .replace(/\s+/g, ' ')
    .trim();
}

let session = null;
let cleanup = Promise.resolve();

export function cancelVoiceSearch(owner) {
  if (!session || session.owner !== owner) return;
  const previous = session;
  session = null;
  clearTimeout(previous.timer);
  previous.onListening(false);
  previous.subscription?.remove();
  cleanup = cleanup
    .then(() =>
      previous.subscription
        ? NativeModules.AmdaaniWake.stop()
        : Voice?.destroy(),
    )
    .catch(() => {});
}

export async function startVoiceSearch(
  owner,
  {
    onResult,
    onListening,
    onError,
    locale = 'en-IN',
    passive = false,
    prefer,
    onPartial,
    onVolume,
  },
) {
  if (session && passive) {
    onListening(false);
    return;
  }
  if (session) {
    if (session.owner === owner) {
      cancelVoiceSearch(owner);
      return;
    }
    cancelVoiceSearch(session.owner);
  }
  const current = { owner, onListening };
  session = current;
  onListening(true);
  const fail = (message, code) => {
    if (session !== current) return;
    if (passive && code) onError(message, code);
    else onError(message);
    cancelVoiceSearch(owner);
  };
  try {
    await cleanup;
    if (session !== current) return;
    if (Platform.OS === 'android') {
      const permission = PermissionsAndroid.PERMISSIONS.RECORD_AUDIO;
      const granted = passive
        ? (await PermissionsAndroid.check(permission))
          ? 'granted'
          : 'denied'
        : await PermissionsAndroid.request(permission);
      if (session !== current) return;
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        fail('Allow microphone access in phone settings to use voice search.');
        return;
      }
    }
    if (passive && Platform.OS === 'android') {
      const engine = NativeModules.AmdaaniWake;
      if (!engine)
        return fail(
          'Offline voice navigation unavailable. Update the Android app.',
        );
      const id = ++nextId;
      current.subscription = DeviceEventEmitter.addListener(
        'AmdaaniSpeech',
        event => {
          if (session !== current || event.id !== id) return;
          if (event.kind === 'error')
            return fail('Offline voice navigation unavailable.');
          const words = localCommand(event.text);
          if (event.kind === 'final' && event.audio)
            return onResult(words, event.audio);
          if (!words) return;
          if (event.kind === 'partial') onPartial?.(words);
          else if (event.kind === 'final') onResult(words);
        },
      );
      engine.start(id);
      return;
    }
    const voiceModule = require('@react-native-voice/voice');
    Voice = voiceModule.default || voiceModule;
    if (!(await Voice.isAvailable())) {
      fail(
        'Speech recognition is unavailable on this phone. You can still type instead.',
      );
      return;
    }
    if (session !== current) return;
    const selectWords = values =>
      (
        (prefer && values?.find(value => value && prefer(value))) ||
        values?.find(value => value?.trim())
      )?.trim();
    Voice.onSpeechPartialResults = event => {
      if (session !== current || !onPartial) return;
      const words = selectWords(event.value);
      if (words) onPartial(words);
    };
    Voice.onSpeechVolumeChanged = event => {
      if (session === current && Number.isFinite(event.value))
        onVolume?.(event.value);
    };
    Voice.onSpeechResults = event => {
      if (session !== current) return;
      const words = selectWords(event.value);
      if (!words)
        return fail('No speech recognized. Tap the microphone to try again.');
      onResult(words);
      cancelVoiceSearch(owner);
    };
    Voice.onSpeechError = event =>
      fail(
        'Could not hear your search. Check speech services and try again, or type your search.',
        event?.error?.code,
      );
    await Voice.start(locale, {
      REQUEST_PERMISSIONS_AUTO: false,
      EXTRA_PARTIAL_RESULTS: !!onPartial,
    });
    if (session === current)
      current.timer = setTimeout(
        () => fail('Voice search timed out. Please try again.'),
        20000,
      );
  } catch {
    fail(
      'Voice search could not start. Check microphone permission and speech services.',
    );
  }
}

export function voiceSearchText(text, keyboardType, maxLength) {
  const numeric = ['phone-pad', 'number-pad', 'numeric'].includes(keyboardType);
  const value = numeric ? text.replace(/\D/g, '') : text;
  return typeof maxLength === 'number' ? value.slice(0, maxLength) : value;
}
