import { useCallback, useEffect, useRef } from 'react';
import { DeviceEventEmitter, NativeModules, Platform } from 'react-native';

let sequence = 0;

export function usePhoneOtp(sendOtp, setOtp) {
  const current = useRef(null);
  const cancelCode = useCallback(() => {
    current.current?.subscription?.remove();
    current.current = null;
  }, []);
  useEffect(() => cancelCode, [cancelCode]);

  async function requestCode(phone) {
    cancelCode();
    const attempt = {};
    current.current = attempt;
    if (Platform.OS === 'android') {
      try {
        const receive = code => {
          if (current.current !== attempt || !/^[0-9]{6}$/.test(code)) return;
          attempt.subscription?.remove();
          attempt.subscription = null;
          attempt.code = code;
          if (attempt.sent) setOtp(code);
        };
        const native = NativeModules?.PhoneOtp;
        let start;
        if (native) {
          const id = String(++sequence);
          const listener = DeviceEventEmitter.addListener('AmdaaniPhoneOtp', event => {
            if (event.id === id) receive(event.code);
          });
          attempt.subscription = {remove() {
            listener.remove();
            native.stop(id);
          }};
          start = () => native.start(id);
        } else {
          // Older builds only support signed SMS messages.
          const {addListener, getOtp} = require('react-native-otp-verify');
          attempt.subscription = addListener(message => {
            if (typeof message !== 'string') return;
            const codes = message.match(/\b[0-9]{6}\b/g);
            if (codes?.length === 1) receive(codes[0]);
          });
          start = getOtp;
        }
        // An unresponsive retriever must never prevent sending the SMS.
        let timer;
        try {
          await Promise.race([
            start(),
            new Promise(resolve => { timer = setTimeout(resolve, 1200); }),
          ]);
        } finally {
          clearTimeout(timer);
        }
      } catch {
        // Manual entry and keyboard suggestions still work without Play Services.
        attempt.subscription?.remove();
        attempt.subscription = null;
      }
    }
    if (current.current !== attempt) return;
    const result = await sendOtp(phone);
    if (current.current !== attempt) return;
    if (!result?.success) {
      cancelCode();
    } else {
      attempt.sent = true;
      if (attempt.code) setOtp(attempt.code);
    }
    return result;
  }

  return { requestCode, cancelCode };
}
