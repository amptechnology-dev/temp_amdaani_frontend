import {Platform, NativeModules, DeviceEventEmitter} from 'react-native';
import {OneSignal} from 'react-native-onesignal';
import api from './api';

let active;
const devicePath = token => '/devices/' + encodeURIComponent(token);
async function deviceToken() {
  const token = await NativeModules?.NotificationInbox?.fcmToken?.();
  return token || OneSignal.User.pushSubscription.getTokenAsync();
}

// OneSignal exposes the underlying FCM token on Android and an APNs token on iOS.
export function watchDevice() {
  if (Platform.OS !== 'android') return () => {};
  const subscription = OneSignal.User.pushSubscription;
  const session = {pending:Promise.resolve()};
  active = session;
  function sync() {
    session.pending = session.pending.then(async () => {
      if (active !== session) return;
      const token = await deviceToken();
      if (active !== session || !token || token === session.registered) return;
      session.token = token;
      const result = await api.post('/devices', {fid:token}, {timeout:4000, skipAuthRefresh:true});
      if (result?.success === false) return;
      const old = session.registered;
      session.registered = token;
      if (old && old !== token) await api.delete(devicePath(old), {skipAuthRefresh:true,timeout:2500});
    }).catch(() => { /* Retry on the next foreground or subscription change. */ });
  }
  session.sync = sync;
  subscription.addEventListener('change', sync);
  const tokenListener = DeviceEventEmitter?.addListener('billingTokenChanged', sync);
  sync();
  return () => {
    subscription.removeEventListener('change', sync);
    tokenListener?.remove();
    if (active === session) active = null;
  };
}

export function refreshDevice() {
  active?.sync();
}

export async function unregisterDevice() {
  if (Platform.OS !== 'android') return;
  const session = active;
  active = null;
  NativeModules?.NotificationInbox?.setOwner(null);
  const cleanup = async () => {
    await session?.pending;
    const token = session?.token || await deviceToken();
    if (!active && token) await api.delete(devicePath(token), {skipAuthRefresh:true,timeout:3000});
  };
  let timer;
  try {
    await Promise.race([cleanup(), new Promise(resolve => { timer = setTimeout(resolve, 4500); })]);
  } finally {
    clearTimeout(timer);
  }
}
