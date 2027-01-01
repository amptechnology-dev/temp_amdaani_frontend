import {ensureNotificationPermission} from '../src/utils/permissions';
import {OneSignal} from 'react-native-onesignal';

jest.mock('react-native', () => ({Platform:{OS:'android', Version:34}}));
jest.mock('react-native-permissions', () => ({}));
jest.mock('react-native-toast-message', () => ({}));
jest.mock('../src/context/PermissionAlertProvider', () => ({}));
jest.mock('react-native-onesignal', () => ({
  OneSignal:{
    Notifications:{getPermissionAsync:jest.fn(), requestPermission:jest.fn()},
    User:{pushSubscription:{optIn:jest.fn()}},
  },
}));

beforeEach(() => jest.clearAllMocks());
test('already granted access does not prompt again', async () => {
  OneSignal.Notifications.getPermissionAsync.mockResolvedValue(true);
  expect(await ensureNotificationPermission()).toBe(true);
  expect(OneSignal.Notifications.requestPermission).not.toHaveBeenCalled();
});
test('overlapping calls share a single native request', async () => {
  OneSignal.Notifications.getPermissionAsync.mockResolvedValue(false);
  OneSignal.Notifications.requestPermission.mockResolvedValue(true);
  expect(await Promise.all([ensureNotificationPermission(),ensureNotificationPermission()])).toEqual([true,true]);
  expect(OneSignal.Notifications.requestPermission).toHaveBeenCalledTimes(1);
});
test('declined permission does not subscribe', async () => {
  OneSignal.Notifications.getPermissionAsync.mockResolvedValue(false);
  OneSignal.Notifications.requestPermission.mockResolvedValue(false);
  expect(await ensureNotificationPermission()).toBe(false);
  expect(OneSignal.User.pushSubscription.optIn).not.toHaveBeenCalled();
});
