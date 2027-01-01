import React from 'react';
import {act,create} from 'react-test-renderer';
import {AppState, DeviceEventEmitter} from 'react-native';
import Toast from 'react-native-toast-message';
import {OneSignal} from 'react-native-onesignal';
import {InboxProvider} from '../src/context/InboxContext';

const mockNavigation = {navigate:jest.fn()};
jest.mock('@react-navigation/native',()=>({useNavigation:()=>mockNavigation}));
jest.mock('../src/context/AuthContext',()=>({useAuth:()=>({authState:{
  isAuthenticated:true,user:{_id:'user',store:{_id:'store'}},
}})}));
jest.mock('react-native',()=>({
  AppState:{currentState:'active',addEventListener:()=>({remove:jest.fn()})},
  Platform:{OS:'android'}, NativeModules:{},
  DeviceEventEmitter:{addListener:jest.fn(()=>({remove:jest.fn()}))},
}));
jest.mock('react-native-toast-message',()=>({show:jest.fn(),hide:jest.fn()}));
jest.mock('react-native-onesignal',()=>({OneSignal:{Notifications:{
  addEventListener:jest.fn(),removeEventListener:jest.fn(),
}}}));
jest.mock('../src/utils/notificationDevice',()=>({watchDevice:()=>jest.fn()}));
jest.mock('../src/utils/api',()=>({get:async()=>({items:[]})}));
jest.mock('@react-native-async-storage/async-storage',()=>({getItem:async()=>null,setItem:jest.fn()}));

test('foreground push shows in Android and in app, tap opens inbox and duplicate is ignored',async()=>{
  let tree;
  await act(async()=>{tree=create(<InboxProvider />);});
  const foreground=OneSignal.Notifications.addEventListener.mock.calls.find(([key])=>key==='foregroundWillDisplay')[1];
  const direct=DeviceEventEmitter.addListener.mock.calls[0][1];
  const message={title:'Reminder',body:'Renew today',notificationId:'n1',display:jest.fn()};
  await act(async()=>{
    foreground({getNotification:()=>message});
    direct({owner:'store:user',id:'n1',title:'Reminder'});
    direct({owner:'other:user',id:'n2',title:'Private'});
  });
  expect(message.display).toHaveBeenCalledTimes(1);
  expect(Toast.show).toHaveBeenCalledTimes(1);
  expect(Toast.show.mock.calls[0][0].text2).toBe('Renew today');
  Toast.show.mock.calls[0][0].onPress();
  expect(mockNavigation.navigate).toHaveBeenCalledWith('Notifications');
  await act(async()=>{direct({owner:'store:user',id:'n3',title:'New'});});
  expect(Toast.show).toHaveBeenCalledTimes(2);
  AppState.currentState='background';
  direct({owner:'store:user',id:'n4',title:'Background'});
  expect(Toast.show).toHaveBeenCalledTimes(2);
  act(()=>tree.unmount());
});
