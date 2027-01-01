import Voice from '@react-native-voice/voice';
import { PermissionsAndroid, Platform, NativeModules, DeviceEventEmitter } from 'react-native';
import { startVoiceSearch, cancelVoiceSearch, voiceSearchText } from '../src/utils/voiceSearch';

jest.mock('@react-native-voice/voice', () => ({
  destroy: jest.fn().mockResolvedValue(),
  start: jest.fn().mockResolvedValue(),
  isAvailable: jest.fn().mockResolvedValue(1),
}));
const callbacks = () => ({ onResult: jest.fn(), onListening: jest.fn(), onError: jest.fn() });
let owner;
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  Platform.OS = 'android';
  jest.spyOn(PermissionsAndroid, 'request').mockReset().mockResolvedValue('granted');
  owner = {};
});
afterEach(async () => {
  cancelVoiceSearch(owner);
  await Promise.resolve();
  jest.useRealTimers();
});

test('recognized words update only the active field once', async () => {
  const cb = callbacks();
  await startVoiceSearch(owner, cb);
  Voice.onSpeechResults({ value: ['  rice  '] });
  Voice.onSpeechResults({ value: ['rice again'] });
  expect(cb.onResult).toHaveBeenCalledTimes(1);
  expect(cb.onResult).toHaveBeenCalledWith('rice');
  expect(cb.onListening).toHaveBeenLastCalledWith(false);
});

test('switching fields ignores a previous field result', async () => {
  const first = callbacks(),
    second = callbacks();
  await startVoiceSearch(owner, first);
  const oldResult = Voice.onSpeechResults;
  const next = {};
  await startVoiceSearch(next, second);
  oldResult({ value: ['stale'] });
  Voice.onSpeechResults({ value: ['fresh'] });
  expect(first.onResult).not.toHaveBeenCalled();
  expect(second.onResult).toHaveBeenCalledWith('fresh');
});

test('cancel while permission is pending prevents recognition from starting', async () => {
  let resolve;
  PermissionsAndroid.request.mockReturnValueOnce(
    new Promise(done => {
      resolve = done;
    }),
  );
  const cb = callbacks();
  const pending = startVoiceSearch(owner, cb);
  for (let i = 0; i < 10 && !resolve; i++) await Promise.resolve();
  cancelVoiceSearch(owner);
  resolve('granted');
  await pending;
  expect(Voice.start).not.toHaveBeenCalled();
});

test('permission denial and recognition errors keep the typed search unchanged', async () => {
  const cb = callbacks();
  PermissionsAndroid.request.mockResolvedValueOnce('denied');
  await startVoiceSearch(owner, cb);
  expect(Voice.start).not.toHaveBeenCalled();
  expect(cb.onError).toHaveBeenCalled();
  await startVoiceSearch(owner, cb);
  Voice.onSpeechError({ error: { message: 'No match' } });
  expect(cb.onResult).not.toHaveBeenCalled();
});

test('recognition timeout releases the microphone and numeric fields keep digits', async () => {
  const cb = callbacks();
  await startVoiceSearch(owner, cb);
  jest.advanceTimersByTime(20000);
  expect(cb.onError).toHaveBeenCalled();
  expect(cb.onListening).toHaveBeenLastCalledWith(false);
  expect(voiceSearchText('98765 43210', 'phone-pad', 10)).toBe('9876543210');
  expect(voiceSearchText('Rice flour', undefined, 4)).toBe('Rice');
});

test('passive listening never interrupts an active manual search', async () => {
  const search = callbacks();
  await startVoiceSearch(owner, search);
  const agent = { ...callbacks(), passive: true };
  await startVoiceSearch({}, agent);
  expect(agent.onListening).toHaveBeenCalledWith(false);
  expect(Voice.start).toHaveBeenCalledTimes(1);
  Voice.onSpeechResults({ value: ['Keyboard'] });
  expect(search.onResult).toHaveBeenCalledWith('Keyboard');
  expect(agent.onResult).not.toHaveBeenCalled();
});

test('partial speech and levels reach only the listening agent', async () => {
  const onVolume=jest.fn(),onPartial=jest.fn();
  await startVoiceSearch(owner,{...callbacks(),onVolume,onPartial});
  Voice.onSpeechPartialResults({value:['Amdaani']});
  Voice.onSpeechVolumeChanged({value:7});
  cancelVoiceSearch(owner);
  Voice.onSpeechVolumeChanged({value:10});
  expect(onPartial).toHaveBeenCalledWith('Amdaani');
  expect(onVolume).toHaveBeenCalledWith(7);
  expect(onVolume).toHaveBeenCalledTimes(1);
});

test('Android wake listening stays local across utterances and releases before manual search', async () => {
  jest.spyOn(PermissionsAndroid,'check').mockResolvedValueOnce(true);
  const engine = {start: jest.fn(), stop: jest.fn()};
  NativeModules.AmdaaniWake = engine;
  const cb = callbacks();
  const onPartial = jest.fn();
  await startVoiceSearch(owner,{...cb, passive:true,onPartial});
  jest.advanceTimersByTime(60000);
  expect(engine.start).toHaveBeenCalledTimes(1);
  expect(Voice.start).not.toHaveBeenCalled();
  const id = engine.start.mock.calls[0][0];
  const emit = (kind,text) => DeviceEventEmitter.emit('AmdaaniSpeech',{id,kind,text});
  emit('partial','arm danny');
  emit('final','am danny [unk] open reports');
  expect(onPartial).toHaveBeenCalledWith('Amdaani');
  expect(cb.onResult).toHaveBeenCalledWith('Amdaani open reports');
  const field = {};
  await startVoiceSearch(field,callbacks());
  expect(engine.stop).toHaveBeenCalledTimes(1);
  expect(Voice.start).toHaveBeenCalledTimes(1);
  emit('final','arm danny dashboard');
  expect(cb.onResult).toHaveBeenCalledTimes(1);
  cancelVoiceSearch(field);
  PermissionsAndroid.check.mockRestore();
  delete NativeModules.AmdaaniWake;
});

test('leading wake pronunciations and negative controls', () => {
  const {localCommand} = require('../src/utils/voiceSearch');
  for(const name of ['am donnie','ah m danny','arm don knee','am dani']) {
    expect(localCommand(name+' open reports')).toBe('Amdaani open reports');
  }
  for(const raw of ["i'm danny","um danny","m donnie","am done he","i'm go to [unk]",'open reports','[unk]','home purchase this','help purchase this','talk about am danny']) {
    expect(localCommand(raw)).not.toMatch(/^Amdaani/);
  }
});
