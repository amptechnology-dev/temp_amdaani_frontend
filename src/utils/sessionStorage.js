import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';

const options = {
  service: 'com.amdaani.app.session.v1',
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
};
const marker = 'device-session-v1';
let cached;
let pending = Promise.resolve();

// Serialize migration, token rotation and logout. Never fall back to plaintext writes.
function enqueue(operation) {
  const result = pending.then(operation);
  pending = result.catch(() => {});
  return result;
}

async function persist(value) {
  if (!await Keychain.setGenericPassword('session', value, options)) {
    throw new Error('Could not save sign-in session');
  }
  await AsyncStorage.setItem('auth', marker);
  cached = value;
}

export function readSession() {
  return enqueue(async () => {
    if (cached !== undefined) return cached;
    const local = await AsyncStorage.getItem('auth');
    // Keychain entries can survive reinstall. Only restore with a local marker.
    if (!local) return null;
    if (local !== marker) {
      JSON.parse(local);
      await persist(local);
      return local;
    }
    const entry = await Keychain.getGenericPassword(options);
    if (!entry) return null;
    cached = entry.password;
    return cached;
  });
}

export function saveSession(value) {
  return enqueue(() => persist(value));
}

export function clearSession() {
  return enqueue(async () => {
    cached = null;
    try {
      await AsyncStorage.removeItem('auth');
    } finally {
      await Keychain.resetGenericPassword(options);
    }
  });
}
