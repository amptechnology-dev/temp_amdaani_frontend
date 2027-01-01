/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { usePhoneOtp } from '../src/screens/auth/usePhoneOtp';
import { addListener, getOtp } from 'react-native-otp-verify';

jest.mock('react-native', () => ({ Platform: { OS: 'android' }, NativeModules: {}, DeviceEventEmitter: {addListener: jest.fn()} }));
jest.mock('react-native-otp-verify', () => ({
  getOtp: jest.fn(),
  addListener: jest.fn(() => ({ remove: jest.fn() })),
}));

test('captures early SMS, rearms on resend and ignores stale or ambiguous codes', async () => {
  const fill = jest.fn();
  const send = jest.fn().mockResolvedValue({ success: true });
  let hook, tree;
  function Form() {
    hook = usePhoneOtp(send, fill);
    return null;
  }
  act(() => { tree = create(<Form />); });
  send.mockImplementationOnce(async () => {
    addListener.mock.calls[0][0]('<#> Amdaani OTP 012345\nAbCdEfGh123');
    expect(fill).not.toHaveBeenCalled();
    return { success: true };
  });
  await hook.requestCode('phone');
  expect(fill).toHaveBeenCalledWith('012345');
  await hook.requestCode('phone');
  expect(getOtp).toHaveBeenCalledTimes(2);
  const receive = addListener.mock.calls[1][0];
  addListener.mock.calls[0][0]('111111');
  receive('Timeout Error.');
  receive('1234567890');
  receive('123456 123457');
  expect(fill).toHaveBeenCalledTimes(1);
  receive('Your code is 654321.');
  expect(fill).toHaveBeenLastCalledWith('654321');
  getOtp.mockRejectedValueOnce(new Error('Unavailable'));
  await hook.requestCode('phone');
  expect(send).toHaveBeenCalledTimes(3);
  act(() => tree.unmount());
  addListener.mock.calls[2][0]('123456');
  expect(fill).toHaveBeenCalledTimes(2);
});

test('fills only the current Android request and keeps the leading zero', async () => {
  const {NativeModules, DeviceEventEmitter} = require('react-native');
  const native = {start: jest.fn().mockResolvedValue(true), stop: jest.fn()};
  NativeModules.PhoneOtp = native;
  const remove = jest.fn();
  DeviceEventEmitter.addListener.mockReturnValue({remove});
  const fill = jest.fn();
  const send = jest.fn().mockResolvedValue({success:true});
  let hook, tree;
  function Form() {
    hook = usePhoneOtp(send, fill);
    return null;
  }
  act(() => { tree = create(<Form />); });
  try {
    await hook.requestCode('phone');
    await hook.requestCode('phone');
    const [[oldId], [id]] = native.start.mock.calls;
    expect(native.stop).toHaveBeenCalledWith(oldId);
    const receive = DeviceEventEmitter.addListener.mock.calls[1][1];
    receive({id:oldId, code:'999999'});
    receive({id, code:'123'});
    expect(fill).not.toHaveBeenCalled();
    receive({id, code:'012345'});
    expect(fill).toHaveBeenCalledWith('012345');
    expect(remove).toHaveBeenCalledTimes(2);
  } finally {
    act(() => tree.unmount());
    delete NativeModules.PhoneOtp;
  }
});
