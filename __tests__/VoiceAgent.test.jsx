/* eslint-env jest */
import React from 'react';
import { Animated, AppState, BackHandler } from 'react-native';
import { act, create } from 'react-test-renderer';
import VoiceAgent from '../src/components/VoiceAgent';
import {
  agentCommand,
  reportsRequest,
  agentEnabled,
} from '../src/utils/agentCommand';
import { startVoiceSearch, cancelVoiceSearch } from '../src/utils/voiceSearch';
import { voiceStatus } from '../src/utils/voiceAuth';
import { navigateByVoice } from '../src/utils/voiceInvoice';

jest.mock('../src/components/BillExamples', () => 'BillExamples');
jest.mock('../src/components/VoiceInvoiceArt', () => ({
  VoiceSky: 'VoiceSky',
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 20 }),
}));
const mockWake = jest.fn();
const mockCue = jest.fn();
jest.mock('../src/components/VoiceBillBot', () => ({ VoiceOrb: 'VoiceOrb' }));
let mockPermission = true;
jest.mock('../src/utils/voiceCues', () => ({
  createVoiceCues: () => ({
    start: mockWake,
    stop: mockCue,
    dispose: jest.fn(),
  }),
}));
jest.mock('../src/utils/api', () => ({}));
jest.mock('../src/utils/voiceInvoice', () => ({ navigateByVoice: jest.fn() }));
jest.mock('../src/utils/voiceAuth', () => ({ voiceStatus: jest.fn() }));
jest.mock('../src/utils/voiceSearch', () => ({
  startVoiceSearch: jest.fn(),
  cancelVoiceSearch: jest.fn(),
}));
jest.mock('../src/context/AppLockContext', () => ({
  useAppLock: () => ({ isLocked: false }),
}));
jest.mock('../src/context/AuthContext', () => ({
  permissions: { CAN_SEE_REPORTS: 'reports' },
  useAuth: () => ({
    authState: { user: { _id: 'me' } },
    hasPermission: () => mockPermission,
    planStatus: 'active',
  }),
}));
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async () => '1'),
}));
jest.mock(
  'react-native-paper/lib/module/components/Typography/Text',
  () => 'Text',
);
jest.mock('react-native-paper/lib/module/components/Icon', () => 'Icon');
const nav = {
  getCurrentRoute: () => ({ name: 'Dashboard' }),
  navigate: jest.fn(),
};
let tree;
const initial = AppState.currentState;
beforeEach(() => {
  jest.useFakeTimers();
  jest
    .spyOn(Animated, 'timing')
    .mockImplementation(() => ({ start: cb => cb?.({ finished: true }) }));
  jest.clearAllMocks();
  AppState.currentState = 'active';
  mockPermission = true;
  voiceStatus.mockResolvedValue({ enrolled: true });
});
afterEach(() => {
  if (tree) act(() => tree.unmount());
  tree = null;
  AppState.currentState = initial;
  jest.restoreAllMocks();
  jest.useRealTimers();
});
async function mount() {
  await act(async () => {
    tree = create(<VoiceAgent navigation={nav} page="Dashboard" />);
  });
  act(() => jest.advanceTimersByTime(500));
}
test('name required before command', async () => {
  expect(await agentEnabled('key')).toBe(true);
  expect(agentCommand('talk about Amdaani')).toBeNull();
  expect(agentCommand('Amdaani')).toBe('');
  expect(agentCommand('Aam daa ni open Reports')).toBe('open Reports');
  expect(agentCommand('Hey Amdani, open dashboard')).toBe('open dashboard');
  expect(reportsRequest('GST report this month')).toBe(false);
});
test('Reports shortcut plays one sound then disappears', async () => {
  await mount();
  const { onResult } = startVoiceSearch.mock.calls[0][1];
  await act(async () => {
    await onResult('open reports');
  });
  expect(nav.navigate).not.toHaveBeenCalled();
  await act(async () => {
    await onResult('Amdaani, Reports ka page kholo toh!');
  });
  expect(nav.navigate).toHaveBeenCalledWith('Report', {});
  expect(mockCue).toHaveBeenCalledTimes(1);
  expect(tree.toJSON()).toBeTruthy();
  act(() => jest.advanceTimersByTime(1500));
  expect(tree.toJSON()).toBeNull();
  expect(navigateByVoice).not.toHaveBeenCalled();
});
test('unregistered user never starts listening', async () => {
  voiceStatus.mockResolvedValue({ enrolled: false });
  await mount();
  expect(startVoiceSearch).not.toHaveBeenCalled();
});
test('denied reports do not open', async () => {
  mockPermission = false;
  await mount();
  await act(async () => {
    await startVoiceSearch.mock.calls[0][1].onResult('Amdaani reports');
  });
  expect(nav.navigate).not.toHaveBeenCalled();
  expect(mockCue).not.toHaveBeenCalled();
});
test('command after wake phrase uses backend and pauses on billing', async () => {
  await mount();
  const { onResult } = startVoiceSearch.mock.calls[0][1];
  navigateByVoice.mockResolvedValue({ found: true, screen: 'Menu' });
  await act(async () => {
    await onResult('Amdaani');
  });
  expect(mockWake).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByType('VoiceSky')).toHaveLength(0);
  expect(tree.root.findAllByType('BillExamples')).toHaveLength(0);
  expect(tree.root.findAllByType('Text')).toHaveLength(0);
  expect(tree.root.findByType('VoiceOrb')).toBeTruthy();
  await act(async () => {
    await onResult('menu kholo');
  });
  expect(navigateByVoice).toHaveBeenCalledWith(
    expect.anything(),
    { text: 'menu kholo' },
    expect.anything(),
  );
  expect(nav.navigate).toHaveBeenCalledWith('MainTabs', { screen: 'Menu' });
  act(() => tree.update(<VoiceAgent navigation={nav} page="VoiceInvoice" />));
  expect(cancelVoiceSearch).toHaveBeenCalled();
});

jest.mock(
  'react-native-paper/lib/module/components/Switch/Switch',
  () => 'Switch',
);
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: {} }),
}));

test('only a final wake shows the globe and dismissal blocks a late command', async () => {
  await mount();
  const { onPartial, onResult } = startVoiceSearch.mock.calls[0][1];
  act(() => {
    onPartial('Amdaani');
    onPartial('Amdaani open');
  });
  expect(mockWake).not.toHaveBeenCalled();
  expect(tree.root.findAllByType('VoiceOrb')).toHaveLength(0);
  await act(async () => { await onResult('Amdaani'); });
  expect(mockWake).toHaveBeenCalledTimes(1);
  expect(tree.root.findByType('VoiceOrb')).toBeTruthy();
  let finish, task;
  navigateByVoice.mockImplementationOnce(
    () =>
      new Promise(resolve => {
        finish = resolve;
      }),
  );
  act(() => {
    task = onResult('Amdaani open dashboard');
  });
  act(() =>
    tree.root
      .findByProps({ accessibilityLabel: 'Dismiss Amdaani' })
      .props.onPress(),
  );
  await act(async () => {
    finish({ found: true, screen: 'Dashboard' });
    await task;
  });
  expect(nav.navigate).not.toHaveBeenCalled();
  expect(tree.toJSON()).toBeNull();
});

test('Android back dismisses the floating globe', async () => {
  const sub = jest.spyOn(BackHandler, 'addEventListener');
  await mount();
  await act(async () => {
    await startVoiceSearch.mock.calls[0][1].onResult('Amdaani');
  });
  const handler = sub.mock.calls.find(
    ([event]) => event === 'hardwareBackPress',
  )[1];
  act(() => {
    expect(handler()).toBe(true);
  });
  expect(tree.toJSON()).toBeNull();
});
test('passive microphone errors do not open the full assistant', async () => {
  await mount();
  act(() =>
    startVoiceSearch.mock.calls[0][1].onError(
      'Speech recognition is unavailable',
    ),
  );
  expect(tree.root.findAllByType('VoiceSky')).toHaveLength(0);
});

test('missing navigation endpoint still opens a named tab', async () => {
  await mount();
  navigateByVoice.mockRejectedValueOnce({ response: { status: 404 } });
  await act(async () => {
    await startVoiceSearch.mock.calls[0][1].onResult(
      'Amdaani invoice ka page kholo',
    );
  });
  expect(nav.navigate).toHaveBeenCalledWith('MainTabs', { screen: 'Invoice' });
});

test('a spoken command uses the original audio even when local words are missing', async () => {
  await mount();
  const { onResult } = startVoiceSearch.mock.calls[0][1];
  navigateByVoice.mockResolvedValueOnce({ found: true, screen: 'Dashboard' });
  await act(async () => {
    await onResult('Amdaani', 'encoded-wav');
  });
  expect(navigateByVoice).toHaveBeenCalledWith(
    {},
    { audio: 'encoded-wav' },
    expect.anything(),
  );
  expect(nav.navigate).toHaveBeenCalledWith('MainTabs', {
    screen: 'Dashboard',
  });
});

test('after wake, an unknown phrase still submits audio during the listening window', async () => {
  await mount();
  const { onResult } = startVoiceSearch.mock.calls[0][1];
  navigateByVoice.mockResolvedValueOnce({ found: true, screen: 'Report' });
  await act(async () => {
    await onResult('Amdaani');
    await onResult('', 'command-wav');
  });
  expect(navigateByVoice).toHaveBeenCalledTimes(1);
  expect(nav.navigate).toHaveBeenCalledWith('Report', {});
});
