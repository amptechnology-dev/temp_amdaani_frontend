jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(), setItem: jest.fn(), removeItem: jest.fn(),
}));
jest.mock('react-native-keychain', () => ({
  ACCESSIBLE: {WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'local'},
  STORAGE_TYPE: {AES_GCM_NO_AUTH: 'aes'},
  getGenericPassword: jest.fn(), setGenericPassword: jest.fn(),
  resetGenericPassword: jest.fn(),
}));

const session = JSON.stringify({accessToken:'test-access', refreshToken:'test-refresh'});
let storage, secure, auth;
beforeEach(() => {
  jest.resetModules();
  storage = require('@react-native-async-storage/async-storage');
  secure = require('react-native-keychain');
  auth = require('../src/utils/sessionStorage');
  secure.setGenericPassword.mockResolvedValue(true);
});

test('concurrent startup reads migrate only once and remove the old JSON', async () => {
  storage.getItem.mockResolvedValue(session);
  expect(await Promise.all([auth.readSession(), auth.readSession()])).toEqual([session,session]);
  expect(secure.setGenericPassword).toHaveBeenCalledTimes(1);
  expect(secure.setGenericPassword).toHaveBeenCalledWith('session', session,
    expect.objectContaining({accessible:'local', storage:'aes'}));
  expect(storage.setItem).toHaveBeenCalledWith('auth','device-session-v1');
});

test('restores protected session only for this installation', async () => {
  storage.getItem.mockResolvedValueOnce(null).mockResolvedValueOnce('device-session-v1');
  secure.getGenericPassword.mockResolvedValue({password:session});
  expect(await auth.readSession()).toBeNull();
  expect(secure.getGenericPassword).not.toHaveBeenCalled();
  expect(await auth.readSession()).toBe(session);
});

test('does not write plaintext when secure storage fails', async () => {
  secure.setGenericPassword.mockResolvedValue(false);
  await expect(auth.saveSession(session)).rejects.toThrow();
  expect(storage.setItem).not.toHaveBeenCalled();
});

test('logout clears both stores after pending writes and invalidates memory', async () => {
  await Promise.all([auth.saveSession(session), auth.clearSession()]);
  expect(storage.removeItem).toHaveBeenCalledWith('auth');
  expect(secure.resetGenericPassword).toHaveBeenCalled();
  expect(await auth.readSession()).toBeNull();
});

test('navigation writes no route data to AsyncStorage and cancels queued saves on logout', async () => {
  const nav = require('../src/utils/privateNavigation');
  const snapshot = JSON.stringify({state:{routes:[{name:'Purchase'}]}});
  await nav.saveNavigation(snapshot);
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(secure.setGenericPassword).toHaveBeenCalledWith('navigation',snapshot,
    expect.objectContaining({service:'com.amdaani.app.navigation.v1'}));
  secure.getGenericPassword.mockResolvedValue({password:snapshot});
  expect(await nav.loadNavigation()).toEqual(JSON.parse(snapshot));
  await Promise.all([nav.saveNavigation(snapshot), nav.clearNavigation()]);
  expect(secure.setGenericPassword).toHaveBeenCalledTimes(1);
  expect(secure.resetGenericPassword).toHaveBeenCalled();
  expect(storage.removeItem).toHaveBeenCalledWith('@navigation/current-task');
});
