/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { Image } from 'react-native';
import CarouselSlider from '../src/components/CarouselSlider';
import api from '../src/utils/api';

jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/utils/api', () => ({ get: jest.fn() }));
jest.mock('../src/components/Skeletons', () => ({
  CarouselSkeleton: 'Skeleton',
}));
jest.mock('react-native-reanimated-carousel', () => 'Carousel');
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));
const ad = {
  position: 'dashboard',
  imageUrl: '',
  videoUrl: 'https://cdn.amptechnology.in/ads/sample.mp4',
  redirectUrl: '',
};
async function render(data, position = 'dashboard', createNodeMock) {
  mockFocused = true;
  api.get.mockResolvedValue({ success: true, data });
  let tree;
  await act(async () => {
    tree = create(<CarouselSlider position={position} />, { createNodeMock });
  });
  return tree;
}
test('plays a dashboard video without an image and stops off screen', async () => {
  const tree = await render([ad, { ...ad, position: 'invoice' }]);
  const video = tree.root.findByType('WebView');
  expect(video.props.source.html).toContain(ad.videoUrl);
  expect(video.props.source.html).toContain('<video loop');
  expect(video.props.source.html).toContain('if(!false)clip.play()');
  expect(video.props.source.html).toContain('clip.muted=false');
  expect(video.props.mediaPlaybackRequiresUserAction).toBe(false);
  mockFocused = false;
  act(() => tree.update(<CarouselSlider position="dashboard" />));
  expect(tree.root.findAllByType('WebView')).toHaveLength(0);
  act(() => tree.unmount());
});
test('failed video uses the image if available', async () => {
  const imageUrl = 'https://example.com/ad.jpg';
  const tree = await render([{ ...ad, imageUrl }]);
  act(() => tree.root.findByType('WebView').props.onError());
  expect(tree.root.findByType(Image).props.source.uri).toBe(imageUrl);
  act(() => tree.unmount());
});
test('dashboard ads and empty media are skipped on invoice screens', async () => {
  const tree = await render([ad, { imageUrl: '' }], null);
  expect(tree.root.findAllByType('WebView')).toHaveLength(0);
  expect(tree.root.findAllByType(Image)).toHaveLength(0);
  act(() => tree.unmount());
});

test('sound control updates playback without reloading or opening the ad', async () => {
  const injectJavaScript = jest.fn();
  const tree = await render([ad], 'dashboard', () => ({ injectJavaScript }));
  const source = tree.root.findByType('WebView').props.source;
  for (const [accessibilityLabel, muted] of [
    ['Mute video', true],
    ['Unmute video', false],
  ]) {
    act(() => tree.root.findByProps({ accessibilityLabel }).props.onPress());
    expect(injectJavaScript).toHaveBeenLastCalledWith(
      expect.stringContaining('v.muted=' + muted),
    );
    expect(tree.root.findByType('WebView').props.source).toBe(source);
  }
  act(() => tree.unmount());
});

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: async () => null, setItem: async () => {},
}));
jest.mock('react-native-blob-util', () => ({
  fs: { dirs: { DocumentDir: '/cache' }, exists: async () => false, unlink: async () => {} },
  config: () => ({ fetch: async () => ({ info: () => ({ status: 404 }) }) }),
}));

test('controls fade during playback, wake on tap and stay visible when paused', async () => {
  const tree = await render([ad]);
  jest.useFakeTimers();
  const tap = accessibilityLabel => act(() => tree.root.findByProps({accessibilityLabel}).props.onPress());
  const hidden = () => tree.root.findAllByProps({accessibilityLabel: 'Show video controls'}).length > 0;
  try {
    tap('Mute video');
    act(() => jest.advanceTimersByTime(2200));
    expect(hidden()).toBe(true);
    tap('Show video controls');
    expect(hidden()).toBe(false);
    tap('Pause video');
    act(() => jest.advanceTimersByTime(3000));
    expect(hidden()).toBe(false);
    tap('Play video');
    act(() => jest.advanceTimersByTime(2200));
    expect(hidden()).toBe(true);
  } finally {
    act(() => tree.unmount());
    jest.useRealTimers();
  }
});
