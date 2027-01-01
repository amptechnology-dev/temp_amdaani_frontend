/* eslint-env jest */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
beforeEach(async () => {
  await AsyncStorage.clear();
});
import renderer, { act } from 'react-test-renderer';
import {
  StartupTourProvider,
  tourPages,
  tabTourLayout,
  tourLayout,
  visibleSteps,
} from '../src/components/PageTour';
import { TourTarget } from '../src/components/TourTarget';

jest.mock('../src/context/AuthContext', () => ({
  permissions: {
    CAN_CREATE_PURCHASES: 'purchase',
    CAN_CREATE_INVOICES: 'sales',
  },
  useAuth: () => ({
    isPurchaseOrderEnabled: true,
    planStatus: 'active',
    hasPermission: () => true,
  }),
}));
let mockFocused = true;
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 16 }),
}));
jest.mock('react-native', () => ({
  View: 'View',
  Text: 'Text',
  Pressable: 'Pressable',
  ScrollView: 'ScrollView',
  StyleSheet: { create: styles => styles },
  BackHandler: { addEventListener: () => ({ remove: jest.fn() }) },
}));

test('uses local coordinates, removes hidden and duplicate rows and sorts by position', () => {
  const frame = { x: 10, y: 24, w: 360, h: 640 };
  const row = { hint: 'Row', x: 24, y: 320, w: 200, h: 40 };
  expect(
    visibleSteps(
      [
        { ...row, y: 440 },
        row,
        { ...row, hint: 'Hidden', x: 370 },
        { ...row, hint: 'Offscreen', y: 660 },
        { ...row, hint: 'Empty', w: 0 },
        { ...row, hint: 'Filter', y: 24 },
      ],
      frame,
    ),
  ).toEqual([
    { hint: 'Filter', left: 10, right: 218, top: 2, bottom: 44 },
    { hint: 'Row', left: 10, right: 218, top: 292, bottom: 340 },
  ]);
});

test('ordinary pages have no tour overlay or launcher', () => {
  const children = <TourTarget hint="Search" />;
  for (const name of ['Auth', 'NewSale', 'Orders', 'Settings']) {
    expect(tourLayout({ route: { name }, children })).toBe(children);
  }
});

test('skips editors outside the store plan or user permissions', () => {
  const base = ['Dashboard', 'Item', 'Invoice', 'Menu'];
  expect(
    tourPages({
      hasPermission: () => false,
      planStatus: 'active',
      isPurchaseOrderEnabled: true,
    }),
  ).toEqual(base);
  expect(
    tourPages({
      hasPermission: () => true,
      planStatus: 'none',
      isPurchaseOrderEnabled: true,
    }),
  ).toEqual([...base, 'NewSale']);
  expect(
    tourPages({
      hasPermission: p => p === 'purchase',
      planStatus: 'active',
      isPurchaseOrderEnabled: true,
    }),
  ).toEqual([...base, 'Purchase']);
});

test('runs one continuous startup tour without a launcher or tab replays', async () => {
  jest.useFakeTimers();
  let tree;
  const navigation = {
    navigate: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
    popTo: jest.fn(),
  };
  const screen = (name, loaded = true) => (
    <StartupTourProvider>
      {tourLayout({
        route: { name: 'MainTabs' },
        navigation,
        children: (
          <>
            <TourTarget hint="Shared navigation" />
            {tabTourLayout({
              route: { name },
              navigation,
              children: loaded ? (
                <TourTarget testID="content" hint={name} />
              ) : null,
            })}
          </>
        ),
      })}
    </StartupTourProvider>
  );
  const advance = async ms => {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });
  };
  const has = value =>
    tree.root.findAllByType('Text').some(n => n.children.includes(value));
  try {
    await act(async () => {
      tree = renderer.create(screen('Dashboard', false), {
        createNodeMock: ({ props }) => ({
          measureInWindow: cb =>
            props.onLayout
              ? cb(0, 0, 360, 640)
              : cb(10, props.testID ? 50 : 560, 100, 40),
        }),
      });
    });
    await act(async () => {
      tree.root.findAllByType('View')[0].props.onLayout({
        nativeEvent: { layout: { width: 360, height: 640 } },
      });
    });
    mockFocused = false;
    await act(async () => tree.update(screen('Dashboard', false)));
    mockFocused = true;
    await act(async () => tree.update(screen('Dashboard', false)));
    await advance(8500);
    expect(has('Skip tour')).toBe(true);
    expect(has('Tour')).toBe(false);
    await act(async () => {
      tree.update(screen('Dashboard'));
    });
    await advance(500);
    expect(has('Dashboard')).toBe(true);
    const tap = async value => {
      const button = tree.root
        .findAllByType('Pressable')
        .find(n => n.findByType('Text').children.includes(value));
      await act(async () => {
        await button.props.onPress();
      });
    };
    expect(has('👆')).toBe(true);
    expect(has('Page 1 of 6')).toBe(true);
    expect(has('Items →')).toBe(true);
    await tap('Next');
    expect(has('Shared navigation') && has('👇')).toBe(true);
    await tap('Back');
    expect(has('Dashboard')).toBe(true);
    for (const name of ['Item', 'Invoice', 'Menu']) {
      await tap(name === 'Item' ? 'Items →' : 'Next');
      expect(navigation.navigate).toHaveBeenLastCalledWith(name);
      await act(async () => {
        tree.update(screen(name));
      });
      await advance(700);
      expect(has(name)).toBe(true);
      expect(has('Shared navigation')).toBe(false);
    }
    for (const [name, action] of [
      ['Purchase', 'push'],
      ['NewSale', 'replace'],
    ]) {
      await tap('Next');
      expect(navigation[action]).toHaveBeenCalledWith(name, expect.any(Object));
      const params = navigation[action].mock.calls[0][1];
      await act(async () => {
        tree.update(
          <StartupTourProvider>
            {tourLayout({
              route: { name, params },
              navigation,
              children: <TourTarget hint={name} testID="content" />,
            })}
          </StartupTourProvider>,
        );
      });
      await advance(700);
      expect(has(name)).toBe(true);
    }
    expect(has('Page 6 of 6')).toBe(true);
    await tap('Done');
    expect(navigation.popTo).toHaveBeenCalledWith('MainTabs', {
      screen: 'Dashboard',
    });
    for (const name of ['Invoice', 'Item', 'Menu', 'Dashboard']) {
      await act(async () => {
        tree.update(screen(name));
      });
      await advance(800);
      expect(tree.root.findAllByType('Pressable')).toHaveLength(0);
      expect(has('Tour')).toBe(false);
    }
  } finally {
    act(() => tree.unmount());
    jest.useRealTimers();
  }
});

test('skip persists across launches and only a clean installation starts again', async () => {
  jest.useFakeTimers();
  let tree;
  const navigation = { navigate: jest.fn() };
  const render = (launch, name) => (
    <StartupTourProvider key={launch}>
      {tourLayout({
        route: { name: 'MainTabs' },
        navigation,
        children: tabTourLayout({
          route: { name },
          navigation,
          children: <TourTarget hint="Sales summary" />,
        }),
      })}
    </StartupTourProvider>
  );
  const layout = async () => {
    await act(async () => {
      tree.root.findAllByType('View')[0].props.onLayout({
        nativeEvent: { layout: { width: 360, height: 640 } },
      });
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(800);
    });
  };
  const skip = () =>
    tree.root
      .findAllByType('Pressable')
      .find(node => node.findByType('Text').children.includes('Skip tour'));
  try {
    await act(async () => {
      tree = renderer.create(render(1, 'Dashboard'), {
        createNodeMock: ({ props }) => ({
          measureInWindow: cb =>
            props.onLayout ? cb(0, 0, 360, 640) : cb(16, 80, 300, 70),
        }),
      });
    });
    await layout();
    act(() => skip().props.onPress());
    await act(async () => tree.update(render(1, 'Item')));
    await act(async () => tree.update(render(1, 'Dashboard')));
    await layout();
    expect(skip()).toBeUndefined();
    await act(async () => tree.update(render(2, 'Invoice')));
    await layout();
    expect(skip()).toBeUndefined();
    await act(async () => tree.update(render(2, 'Dashboard')));
    await layout();
    expect(skip()).toBeUndefined();
    await AsyncStorage.clear();
    await act(async () => tree.update(render(3, 'Dashboard')));
    await layout();
    expect(skip()).toBeDefined();
    // Closing the app mid-tour also counts as the first run.
    await act(async () => tree.update(render(4, 'Dashboard')));
    await layout();
    expect(skip()).toBeUndefined();
    expect(navigation.navigate).not.toHaveBeenCalled();
  } finally {
    act(() => tree.unmount());
    jest.useRealTimers();
  }
});
