jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({}) }));
/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Image, Pressable, StyleSheet, Text } from 'react-native';
import Sound from 'react-native-sound';
import VoiceInvoice from '../src/screens/sales/VoiceInvoice';
import api from '../src/utils/api';
const mockSound = {
  startRecorder: jest.fn(),
  pauseRecorder: jest.fn(),
  resumeRecorder: jest.fn(),
  stopRecorder: jest.fn(async () => {}),
};
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('../src/components/BillPhotoSheet', () => 'BillPhotoSheet');
jest.mock('react-native-image-picker', () => ({}));
jest.mock('../src/components/CustomAlert', () => 'CustomAlert');
jest.mock('react-native-nitro-sound', () => ({ createSound: () => mockSound }));
jest.mock('react-native-fs', () => ({
  CachesDirectoryPath: '/cache',
  stat: async () => ({ size: 500 }),
  unlink: jest.fn(async () => {}),
}));
jest.mock('../src/utils/api', () => ({ get: jest.fn(), post: jest.fn() }));
jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/assets/voice_on.wav', () => ({ uri: 'voice_on.wav' }));
jest.mock('../src/assets/voice_off.wav', () => ({ uri: 'voice_off.wav' }));
jest.mock('react-native-sound', () =>
  jest.fn(() => ({
    isLoaded: () => true,
    play: jest.fn(done => done(true)),
    stop: jest.fn(),
    release: jest.fn(),
  })),
);
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-svg', () => ({
  __esModule: true, default: 'Svg', SvgXml: 'SvgXml', Rect: 'Rect', Text: 'SvgText', Path: 'Path', Circle: 'Circle',
  Defs: 'Defs', RadialGradient: 'RadialGradient', Stop: 'Stop',
}));
jest.mock('react-native-linear-gradient', () => 'Gradient');
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('../src/components/VoiceInvoiceArt', () => ({
  VoiceSky: 'VoiceSky',
  InvoiceMark: 'InvoiceMark',
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ dark: false, colors: { surface: "#fff" } }),
}));

let view;
let navigation;
const button = label =>
  view.root.findAllByType(Pressable).find(b => b.props.accessibilityLabel === label);
const textValues = () => view.root.findAllByType(Text).map(node => node.props.children);

const tap = label =>
  act(async () => {
    await button(label).props.onPress();
  });
beforeEach(async () => {
  api.get.mockResolvedValue({success:true,data:{balance:0,freeLeft:1}});
  jest.clearAllMocks();
  const listeners = new Map();
  navigation = { addListener: jest.fn((event, callback) => {
    listeners.set(callback, event);
    return () => listeners.delete(callback);
  }), emit: event => {
    listeners.forEach((key, callback) => {
      if (key === event) callback();
    });
  }, isFocused: () => true, push: jest.fn() };
  await act(async () => {
    view = create(<VoiceInvoice navigation={navigation} />);
  });
});
afterEach(async () => {
  await act(async () => view.unmount());
});
test('the globe is visible and tappable before the slogan finishes entering', async () => {
  await act(async () => {
    view.update(<VoiceInvoice key="fresh" navigation={navigation} reduceMotion={false} />);
  });
  const target = button('Start recording');
  expect(target.props.disabled).toBe(false);
  expect(target.findByType(Image).props.fadeDuration).toBe(0);
  for (let parent = target.parent; parent; parent = parent.parent) {
    const opacity = StyleSheet.flatten(parent.props.style)?.opacity;
    expect(opacity?.__getValue?.() ?? opacity ?? 1).toBe(1);
  }
});
test('reduced motion shows the complete bill and keeps it in place while recording', async () => {
  const expectVisible = () => {
    const window = view.root.findByProps({ testID: 'voice-bill-window' });
    const style = StyleSheet.flatten(window.props.style);
    expect(style.opacity).toBeUndefined();
    expect(style.transform[0].translateY.__getValue()).toBe(0);
  };
  expectVisible();
  await tap('Start recording');
  expectVisible();
  await tap('Pause');
  expectVisible();
});
test('empty wallet opens the credit prompt before any sound or recording', async () => {
  api.get.mockResolvedValueOnce({success:true,data:{balance:0,freeLeft:0,history:[]}});
  navigation.navigate=jest.fn();
  await tap('Start recording');
  const {actions} = view.root.findByType('CustomAlert').props;
  expect(api.get).toHaveBeenCalledWith('/invoice/ai-credit',expect.anything());
  expect(mockSound.startRecorder).not.toHaveBeenCalled();
  expect(Sound.mock.results[0].value.play).not.toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  actions.find(a=>a.label==='Open Wallet').onPress();
  expect(navigation.navigate).toHaveBeenCalledWith('AIWallet');
  api.get.mockResolvedValueOnce({success:true,data:{balance:1,freeLeft:0}});
  await tap('Start recording');
  expect(mockSound.startRecorder).toHaveBeenCalledTimes(1);
});
test('plays the start and stop cues outside the recorded audio', async () => {
  expect(Sound.mock.calls.map(([uri]) => uri)).toEqual(['voice_on.wav', 'voice_off.wav']);
  const [on, off] = Sound.mock.results.map(result => result.value);
  let end;
  on.play.mockImplementationOnce(done => { end = done; });
  await act(async () => { button('Start recording').props.onPress(); });
  expect(on.play).toHaveBeenCalledTimes(1);
  expect(mockSound.startRecorder).not.toHaveBeenCalled();
  await act(async () => end(true));
  expect(mockSound.startRecorder).toHaveBeenCalledTimes(1);
  let paused;
  mockSound.pauseRecorder.mockReturnValueOnce(new Promise(resolve => { paused = resolve; }));
  await act(async () => { button('Pause').props.onPress(); });
  expect(off.play).not.toHaveBeenCalled();
  await act(async () => paused());
  expect(off.play).toHaveBeenCalledTimes(1);
  await tap('Resume');
  expect(on.play).toHaveBeenCalledTimes(2);
  expect(mockSound.resumeRecorder).toHaveBeenCalledTimes(1);
});
test('leaving during the start sound prevents the mic from opening', async () => {
  const on = Sound.mock.results[0].value;
  on.play.mockImplementationOnce(() => {});
  await act(async () => { button('Start recording').props.onPress(); });
  await act(async () => view.unmount());
  expect(on.stop).toHaveBeenCalled();
  expect(on.release).toHaveBeenCalled();
  expect(mockSound.startRecorder).not.toHaveBeenCalled();
});
test('an interrupted cue cannot leave the recorder stuck starting', async () => {
  const on = Sound.mock.results[0].value;
  on.play.mockImplementationOnce(() => {});
  await tap('Start recording');
  expect(on.stop).toHaveBeenCalled();
  expect(mockSound.startRecorder).toHaveBeenCalledTimes(1);
});
test('the orb is the only start control and can pause and resume the recording', async () => {
  const orb = () => view.root.findByProps({testID: 'voice-record-orb'});
  expect(button('Start recording').props.testID).toBe('voice-record-orb');
  expect(orb().props.disabled).toBe(false);
  await tap('Start recording');
  expect(mockSound.startRecorder).toHaveBeenCalledTimes(1);
  await act(async () => orb().props.onPress());
  expect(mockSound.pauseRecorder).toHaveBeenCalledTimes(1);
  await act(async () => orb().props.onPress());
  expect(mockSound.resumeRecorder).toHaveBeenCalledTimes(1);
  expect(api.post).not.toHaveBeenCalled();
});
test('Stop & review keeps the example bills and opens New Sale with the same draft', async () => {
  const items = [
    { product: 'm', name: 'Mobile phone', sellingPrice: 100000, quantity: 10 },
    { product: 'c', name: 'Cover', sellingPrice: 100, quantity: 2, total: 224.5 },
  ];
  api.post.mockResolvedValueOnce({
    success: true,
    data: {
      transcript: 'Ten mobile phones and two covers',
      invoice: { customerName: 'Anita', items, grandTotal: 1000225 },
    },
  });
  const samples = () => view.root.findAllByType('SvgText').map(n => n.props.children);
  expect(samples()).toEqual(expect.arrayContaining(['INVOICE', 'RECEIPT #1024']));
  await tap('Start recording');
  expect(button('Create Invoice')).toBeUndefined();
  expect(api.post).not.toHaveBeenCalled();
  await tap('Stop & review');
  expect(mockSound.pauseRecorder).toHaveBeenCalledTimes(1);
  expect(mockSound.stopRecorder).toHaveBeenCalledTimes(1);
  expect(button('Create Invoice')).toBeUndefined();
  expect(button('Start over')).toBeUndefined();
  expect(navigation.push).toHaveBeenCalledTimes(1);
  expect(samples()).not.toContain('Mobile phone');
  expect(samples()).toContain('RECEIPT #1024');
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(navigation.push).toHaveBeenCalledWith('BillDraft', {
    mode: 'create',
    voiceDraft: expect.objectContaining({
      customerName: 'Anita',
      grandTotal: 1000225,
      items: [
        expect.objectContaining({ name: 'Mobile phone', qty: 10, price: 100000 }),
        expect.objectContaining({ name: 'Cover', qty: 2, price: 100, total: 224.5 }),
      ],
    }),
  });
});
test('displays the credit message from the backend without opening a draft', async () => {
  navigation.navigate = jest.fn();
  const message = 'AI credit sesh. Voice/Image billing use korte recharge ba plan upgrade korun.';
  api.post.mockRejectedValueOnce({response: {status: 402, data: {success:false, message, data:null}}});
  await tap('Start recording');
  await tap('Stop & review');
  expect(textValues()).toContain(message);
  const {title, message: body, actions} = view.root.findByType('CustomAlert').props;
  expect(title).toBe('AI credits');
  expect(body).toBe(message);
  expect(navigation.navigate).not.toHaveBeenCalled();
  actions.find(action => action.label === 'Open Wallet').onPress();
  expect(navigation.navigate).toHaveBeenCalledWith('AIWallet');
  for (const event of ['blur', 'focus']) {
    act(() => navigation.emit(event));
  }
  expect(button('Retry')).toBeDefined();
  expect(navigation.push).not.toHaveBeenCalled();
});
test('returning from the draft restores an idle voice page without another upload', async () => {
  api.post.mockResolvedValueOnce({
    success: true,
    data: { invoice: { items: [{ product: 'p', name: 'Phone', sellingPrice: 100, quantity: 1 }] } },
  });
  await tap('Start recording');
  await tap('Stop & review');
  expect(navigation.push).toHaveBeenCalledTimes(1);
  const emit = event => navigation.emit(event);
  act(() => emit('blur'));
  act(() => emit('focus'));
  expect(button('Start recording').props.disabled).toBe(false);
  expect(textValues()).not.toContain('Phone');
  expect(api.post).toHaveBeenCalledTimes(1);
});
test('pauses and resumes one file, uploads only on confirmation and retries without recording again', async () => {
  await tap('Start recording');
  await tap('Pause');
  await tap('Resume');
  await tap('Pause');
  expect(mockSound.startRecorder).toHaveBeenCalledTimes(1);
  expect(mockSound.resumeRecorder).toHaveBeenCalledTimes(1);
  expect(api.post).not.toHaveBeenCalled();
  api.post.mockRejectedValueOnce({ code: 'ERR_NETWORK' }).mockResolvedValueOnce({
    success: true,
    data: {
      transcript: 'Coca Cola panch ta',
      warnings: ['Medicine cancelled'],
      invoice: { items: [{ product: 'a', name: 'Coca Cola', sellingPrice: 0, quantity: 5 }] },
    },
  });
  await tap('Review bill');
  expect(button('Create Invoice')).toBeUndefined();
  expect(navigation.push).toHaveBeenCalledWith('BillDraft', {
    mode:'create', voiceDraft:expect.objectContaining({items:[],warnings:[expect.any(String)]}),
  });
  navigation.push.mockClear();
  await tap('Retry');
  expect(navigation.push).toHaveBeenCalledTimes(1);
  expect(textValues()).not.toContain('Coca Cola');
  expect(button('Create Invoice')).toBeUndefined();
  expect(api.post).toHaveBeenCalledTimes(2);
  expect(mockSound.stopRecorder).toHaveBeenCalledTimes(1);
  expect(navigation.push).toHaveBeenCalledWith('BillDraft', {
    mode: 'create',
    voiceDraft: expect.objectContaining({
      transcript: 'Coca Cola panch ta',
      warnings: ['Medicine cancelled'],
      items: [expect.objectContaining({ price: 0, qty: 5 })],
    }),
  });
});
test('Review bill while paused opens New Sale with the new product and its warning', async () => {
  const warning = '"Coca-Cola" not found in products, shown as a new item (price not said)';
  api.post.mockResolvedValueOnce({
    success: true,
    message: 'Draft ready',
    data: {
      transcript: 'Coca-Cola 5 pieces',
      warnings: [warning],
      invoice: {
        items: [
          {
            product: null,
            productId: null,
            isNewProduct: true,
            name: 'Coca-Cola',
            quantity: 5,
            sellingPrice: 0,
            total: 0,
          },
        ],
      },
    },
  });
  await tap('Start recording');
  await tap('Pause');
  await tap('Review bill');
  expect(textValues()).not.toContain(warning);
  expect(textValues()).not.toContain('₹0');
  expect(button('Create Invoice')).toBeUndefined();
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(navigation.push).toHaveBeenCalledTimes(1);
  expect(navigation.push).toHaveBeenCalledWith('BillDraft', {
    mode: 'create',
    voiceDraft: expect.objectContaining({
      warnings: [warning],
      items: [expect.objectContaining({ product: null, isNewProduct: true, qty: 5, price: 0 })],
    }),
  });
});
test('a late response after cancellation cannot populate the table or open New Sale', async () => {
  let finish;
  api.post.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  await tap('Start recording');
  let review;
  await act(async () => {
    review = button('Stop & review').props.onPress();
  });
  const printers = () => view.root.findAllByProps({testID:'billing-printers'});
  expect(printers().length).toBeGreaterThan(0);
  expect(view.root.findAllByProps({paper:'invoice'}).length).toBeGreaterThan(0);
  expect(view.root.findAllByProps({paper:'thermal'}).length).toBeGreaterThan(0);
  await tap('Cancel upload');
  expect(printers()).toHaveLength(0);
  expect(api.post.mock.calls[0][2].signal.aborted).toBe(true);
  await act(async () => {
    finish({
      success: true,
      data: {
        invoice: {
          items: [{ product: 'a', name: 'Test item', quantity: 10, sellingPrice: 10 }],
        },
      },
    });
    await review;
  });
  expect(navigation.push).not.toHaveBeenCalled();
  expect(textValues()).not.toContain('Test item');
  expect(textValues()).not.toContain('₹ —');
  expect(button('Start recording')).toBeDefined();
  expect(button('Create Invoice')).toBeUndefined();
});
test('discard closes the recorder without uploading', async () => {
  await tap('Start recording');
  await tap('Pause');
  await tap('Start over');
  expect(mockSound.stopRecorder).toHaveBeenCalled();
  expect(api.post).not.toHaveBeenCalled();
  expect(button('Start recording')).toBeDefined();
});
test('leaving cancels a pending upload', async () => {
  await tap('Start recording');
  api.post.mockReturnValueOnce(new Promise(() => {}));
  await act(async () => {
    button('Stop & review').props.onPress();
  });
  act(() => navigation.emit('blur'));
  expect(api.post.mock.calls[0][2].signal.aborted).toBe(true);
});

test('item capture opens the catalogue summary without a second save or invoice', async () => {
  navigation.replace = jest.fn();
  await act(async () => {
    view.update(<VoiceInvoice navigation={navigation} route={{params:{itemMode:true}}} />);
  });
  api.post.mockResolvedValueOnce({
    success: true,
    data: { invoice: { items: [{ product: 'p', name: 'Phone', sellingPrice: 100, quantity: 1, isNewProduct: true }] } },
  });
  await tap('Start recording');
  await tap('Stop & send');
  expect(api.post).toHaveBeenCalledTimes(1);
  expect(navigation.replace).toHaveBeenCalledWith('ItemImport', expect.objectContaining({draft:expect.any(Object)}));
  expect(navigation.push).not.toHaveBeenCalled();
});

test('empty sales open New Sale with transcript and warnings', async () => {
  const transcript = '275 taka Finail';
  api.post.mockResolvedValueOnce({success:true,data:{invoice:{items:[]}, transcript, warnings:['Check unit']}});
  await tap('Start recording');
  await tap('Stop & review');
  expect(navigation.push).toHaveBeenCalledWith('BillDraft', {
    mode:'create', voiceDraft:expect.objectContaining({items:[], transcript, warnings:expect.arrayContaining(['Check unit'])}),
  });
});

test('a backend clarification replaces generic advice', async () => {
  const question = 'Which size of notebook?';
  api.post.mockResolvedValueOnce({success:true,data:{invoice:{items:[]}, questions:[{question}]}});
  await tap('Start recording');
  await tap('Stop & review');
  expect(navigation.push).toHaveBeenCalledWith('BillDraft', {
    mode:'create', voiceDraft:expect.objectContaining({warnings:expect.arrayContaining([question])}),
  });
  expect(textValues()).not.toContain('Try saying');
  expect(textValues()).not.toContain('What we heard');
});
