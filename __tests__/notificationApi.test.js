import {parseInbox, updateInbox} from '../src/utils/notificationInbox';
import {watchDevice, unregisterDevice} from '../src/utils/notificationDevice';
import api from '../src/utils/api';
import {OneSignal} from 'react-native-onesignal';

jest.mock('react-native', () => ({Platform:{OS:'android'}}));
jest.mock('../src/utils/api', () => ({post:jest.fn(), patch:jest.fn(), delete:jest.fn()}));
jest.mock('react-native-onesignal', () => ({
  OneSignal:{User:{pushSubscription:{
    addEventListener:jest.fn(), removeEventListener:jest.fn(), getTokenAsync:jest.fn(),
  }}},
}));
beforeEach(() => jest.clearAllMocks());
test('maps raw and wrapped responses and uses server unread count', () => {
  const payload = {items:[{_id:'a',title:'Reminder',createdAt:'2026-12-29T06:30:00.000Z',read:false}], unreadCount:3};
  const result = parseInbox(payload);
  expect(result.unread).toBe(3);
  expect(result.rows[0].id).toBe('a');
  expect(parseInbox({data:payload})).toEqual(result);
  expect(() => parseInbox({success:false})).toThrow();
});
test('single and bulk operations use distinct server routes',async () => {
  await updateInbox(api,'read','a');
  await updateInbox(api,'read');
  await updateInbox(api,'delete','a');
  await updateInbox(api,'delete');
  expect(api.patch.mock.calls).toEqual([['/notifications/a/read'],['/notifications/read-all']]);
  expect(api.delete.mock.calls).toEqual([['/notifications/a'],['/notifications']]);
});
test('registration uses the FCM token, follows rotation and unregisters before sign out',async () => {
  const push = OneSignal.User.pushSubscription;
  push.getTokenAsync.mockResolvedValueOnce('old').mockResolvedValue('new:token');
  const stop = watchDevice();
  await new Promise(resolve => setImmediate(resolve));
  const change = push.addEventListener.mock.calls[0][1];
  change();
  await new Promise(resolve => setImmediate(resolve));
  await unregisterDevice();
  stop();
  expect(api.post.mock.calls.map(call => call.slice(0,2))).toEqual([
    ['/devices',{fid:'old'}],['/devices',{fid:'new:token'}],
  ]);
  expect(api.delete.mock.calls.map(call => call[0])).toEqual(['/devices/old','/devices/new%3Atoken']);
});
