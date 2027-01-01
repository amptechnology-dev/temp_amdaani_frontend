/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Animated, Image, Platform, View } from 'react-native';
import RNFS from 'react-native-fs';
import VoiceBillBot from '../src/components/VoiceBillBot';

jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'Svg',
  SvgXml: 'SvgXml',
  Circle: 'Circle',
  Defs: 'Defs',
  RadialGradient: 'RadialGradient',
  Stop: 'Stop',
}));
jest.mock('react-native-fs', () => ({
  readFileRes: jest.fn(),
  readFile: jest.fn(),
}));

const injectJavaScript = jest.fn();
let tree;
async function render(stage, motion = true) {
  const orb = (
    <VoiceBillBot size={150} stage={stage} ink="#14203a" motion={motion} />
  );
  await act(async () => {
    if (tree) tree.update(orb);
    else
      tree = create(orb, {
        createNodeMock: node =>
          node.type === 'WebView' ? { injectJavaScript } : null,
      });
  });
}
afterEach(() => {
  act(() => tree?.unmount());
  tree = null;
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('reduced motion uses the still and the real recorder status', async () => {
  for (const [stage, label] of [
    ['idle', 'Tap to record'],
    ['recording', 'Listening'],
    ['paused', 'Paused'],
    ['preparing', ''],
  ]) {
    await render(stage, false);
    expect(tree.root.findAllByType('WebView')).toHaveLength(0);
    expect(tree.root.findAllByType(Image)).toHaveLength(1);
    expect(tree.root.findAllByType('SvgXml')).toHaveLength(
      stage === 'preparing' ? 1 : 0,
    );
    expect(
      tree.root.findByProps({ accessibilityLiveRegion: 'polite' }).props
        .children,
    ).toBe(label);
  }
});

test('the tap target lifts with the growing orb and docks again on reset', async () => {
  const scale = () =>
    tree.root
      .findByProps({ accessibilityElementsHidden: true })
      .props.style.transform[0].scale.__getValue();
  const position = () =>
    tree.root
      .findAllByType(Animated.View)
      .find(node => node.props.style?.transform?.[0]?.translateY)
      .props.style.transform[0].translateY.__getValue();
  await render('idle', false);
  const spacer = tree.root
    .findAllByType(View)
    .find(node => node.props.onLayout);
  act(() =>
    spacer.props.onLayout({ nativeEvent: { layout: { height: 250 } } }),
  );
  expect(position()).toEqual(0);
  const resting = scale();
  await render('starting', false);
  expect(scale()).toBeGreaterThan(resting);
  const raised = position();
  expect(raised).toBeLessThan(-150);
  await render('recording', false);
  expect(scale()).toBeGreaterThan(resting);
  expect(position()).toBe(raised);
  await render('paused', false);
  expect(scale()).toBe(resting);
  expect(position()).toBeGreaterThan(raised);
  await render('idle', false);
  expect(position()).toEqual(0);
});

test('plays the muted footage continuously while the status changes', async () => {
  const uri = 'http://localhost:8081/assets/voice_orb.mp4';
  jest.spyOn(Image, 'resolveAssetSource').mockReturnValue({ uri });
  await render('idle');
  const globe = tree.root.findByType(Image);
  expect(globe.props.fadeDuration).toBe(0);
  const video = tree.root.findByType('WebView');
  const { source } = video.props;
  expect(source.html).toContain('muted autoplay loop playsinline');
  expect(source.html).toContain(uri);
  expect(video.props.mediaPlaybackRequiresUserAction).toBe(false);
  act(() => video.props.onMessage({ nativeEvent: { data: 'playing' } }));
  expect(tree.root.findByType(Image)).toBe(globe);
  await render('recording');
  expect(injectJavaScript).not.toHaveBeenCalledWith(
    expect.stringContaining('setFlight(true)'),
  );
  await render('preparing');
  expect(injectJavaScript).toHaveBeenLastCalledWith(
    expect.stringContaining('setFlight(true)'),
  );
  expect(video.props.source).toBe(source);
  await render('failed');
  expect(injectJavaScript).toHaveBeenLastCalledWith(
    expect.stringContaining('setFlight(false)'),
  );
  expect(video.props.source).toBe(source);
  expect(tree.root.findByType('WebView').props.source).toBe(source);
  await render('idle');
  expect(tree.root.findByType(Image)).toBe(globe);
  act(() => video.props.onError());
  expect(tree.root.findByType(Image)).toBe(globe);
});

test.each(['android', 'ios'])(
  'loads packaged video offline on %s',
  async os => {
    const previous = Platform.OS;
    try {
      Platform.OS = os;
      const uri =
        os === 'android'
          ? 'src_assets_animations_voice_orb'
          : 'file:///App%20Name/voice_orb.mp4';
      jest.spyOn(Image, 'resolveAssetSource').mockReturnValue({ uri });
      RNFS.readFileRes.mockResolvedValue('YWJj');
      RNFS.readFile.mockResolvedValue('YWJj');
      await render('idle');
      if (os === 'android')
        expect(RNFS.readFileRes).toHaveBeenCalledWith(uri + '.mp4', 'base64');
      else
        expect(RNFS.readFile).toHaveBeenCalledWith(
          '/App Name/voice_orb.mp4',
          'base64',
        );
      expect(tree.root.findByType('WebView').props.source.html).toContain(
        'data:video/mp4;base64,YWJj',
      );
    } finally {
      Platform.OS = previous;
    }
  },
);
