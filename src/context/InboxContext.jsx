import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {AppState, DeviceEventEmitter, NativeModules, Platform} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import Toast from 'react-native-toast-message';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {OneSignal} from 'react-native-onesignal';
import {useAuth} from './AuthContext';
import api from '../utils/api';
import {parseInbox, updateInbox} from '../utils/notificationInbox';
import {watchDevice, refreshDevice} from '../utils/notificationDevice';

const Inbox = createContext(null);
const empty = {rows:[], unread:0};
export const useInbox = () => useContext(Inbox);

export function InboxProvider({children}) {
  const {authState} = useAuth();
  const navigation = useNavigation();
  const store = authState.user?.store?._id;
  const user = authState.user?._id;
  const owner = authState.isAuthenticated && store && user ? store + ':' + user : null;
  const [snapshot, setSnapshot] = useState({});
  const dispatch = useRef(null);
  const refresh = useCallback(() => dispatch.current?.(), []);
  const markRead = useCallback(id => dispatch.current?.('read', id), []);
  const remove = useCallback(id => dispatch.current?.('delete', id), []);

  useEffect(() => {
    NativeModules.NotificationInbox?.setOwner(owner);
    if (!owner) return;
    const stop = watchDevice();
    const key = 'serverInbox:' + owner;
    const controller = new AbortController();
    const {signal} = controller;
    let current = empty;
    let queue = AsyncStorage.getItem(key).then(raw => {
      if (signal.aborted || !raw) return;
      const cache = JSON.parse(raw);
      if (!Array.isArray(cache?.rows)) return;
      current = cache;
      setSnapshot({owner,...current});
    }).catch(() => {});
    function sync(action, id) {
      queue = queue.then(async () => {
        if (signal.aborted) return;
        if (action) {
          await updateInbox(api, action, id);
          if (signal.aborted) return;
          const affected = current.rows.find(row => row.id === id);
          const rows = action === 'delete'
            ? current.rows.filter(row => id && row.id !== id)
            : current.rows.map(row => !id || row.id === id ? {...row, read:true} : row);
          current = {rows, unread:id ? Math.max(0,current.unread - (affected && !affected.read ? 1 : 0)) : 0};
        } else {
          const response = await api.get('/notifications', {signal});
          if (signal.aborted) return;
          current = parseInbox(response);
        }
        setSnapshot({owner,...current});
        await AsyncStorage.setItem(key, JSON.stringify(current));
      }).catch(() => {
        if (!signal.aborted) setSnapshot({owner,...current,error:true});
      });
      return queue;
    }
    dispatch.current = sync;
    const seen = new Set();
    let showing = false;
    function showPush({id,title,body}) {
      if (signal.aborted || AppState.currentState !== 'active' || (id && seen.has(id))) return;
      if (id) seen.add(id);
      if (seen.size > 100) seen.delete(seen.values().next().value);
      sync();
      if (!title && !body) return;
      showing = true;
      Toast.show({
        type:'notification', text1:title || 'Amdaani', text2:body,
        visibilityTime:5000, position:'top',
        onHide:() => { showing = false; },
        onPress:() => {
          Toast.hide();
          if (!signal.aborted) navigation.navigate('Notifications');
        },
      });
    }
    const direct = DeviceEventEmitter.addListener('billingPush', message => {
      if (message.owner === owner) showPush(message);
    });
    const onPush = event => {
      const message = event.getNotification();
      const data = message.additionalData || {};
      if ((data.storeId && data.storeId !== store) || (data.userId && data.userId !== user)) {
        event.preventDefault();
        return;
      }
      if (Platform.OS === 'android') message.display();
      showPush({id:data.notificationId || message.notificationId, title:message.title, body:message.body});
    };
    const onClick = event => {
      const id = event.notification.additionalData?.notificationId;
      if (typeof id === 'string' && id) sync('read', id);
      sync();
    };
    OneSignal.Notifications.addEventListener('foregroundWillDisplay', onPush);
    OneSignal.Notifications.addEventListener('click', onClick);
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refreshDevice();
        sync();
      }
    });
    sync();
    return () => {
      controller.abort();
      direct.remove();
      if (showing) Toast.hide();
      stop();
      dispatch.current = null;
      listener.remove();
      OneSignal.Notifications.removeEventListener('foregroundWillDisplay', onPush);
      OneSignal.Notifications.removeEventListener('click', onClick);
    };
  }, [owner, navigation, store, user]);

  const current = owner && owner === snapshot.owner ? snapshot : null;
  return (
    <Inbox.Provider value={{...(current || empty), markRead, remove, refresh, loading:!!owner && !current}}>
      {children}
    </Inbox.Provider>
  );
}
