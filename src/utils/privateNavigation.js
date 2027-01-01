import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Keychain from 'react-native-keychain';

const options = {
  service: 'com.amdaani.app.navigation.v1',
  accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
};
let pending = Promise.resolve();
let revision = 0;

// Drop obsolete snapshots instead of queueing a write for every screen change.
export function saveNavigation(serialized) {
  const version = ++revision;
  pending = pending.then(async () => {
    if (version === revision) {
      await Keychain.setGenericPassword('navigation', serialized, options);
    }
  }).catch(() => {});
  return pending;
}

export async function loadNavigation() {
  await pending;
  const entry = await Keychain.getGenericPassword(options);
  return entry ? JSON.parse(entry.password) : null;
}

export function removeOldNavigation() {
  return AsyncStorage.removeItem('@navigation/current-task');
}

export function clearNavigation() {
  ++revision;
  const clear = pending.then(() => Promise.all([
    removeOldNavigation(),
    Keychain.resetGenericPassword(options),
  ]));
  pending = clear.catch(() => {});
  return clear;
}
