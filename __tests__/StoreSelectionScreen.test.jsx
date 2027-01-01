/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import StoreSelectionScreen from '../src/screens/auth/StoreSelectionScreen';

const mockFetchStores = jest.fn();
const mockSelectStore = jest.fn();
jest.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({
    authState: { user: { store: { _id: 'current', name: 'Current' } } },
    fetchStores: mockFetchStores,
    selectStore: mockSelectStore,
  }),
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('react-native-paper', () => ({
  ActivityIndicator: 'ActivityIndicator', Button: 'Button', Text: 'Text',
  useTheme: () => ({ colors: {} }),
}));
jest.mock('react-native-paper/lib/module/components/ActivityIndicator', () => 'ActivityIndicator');
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: {} }) }));
jest.mock('react-native-paper/lib/module/components/Avatar/Avatar', () => ({ Icon: 'AvatarIcon' }));
jest.mock('react-native-paper/lib/module/components/Surface', () => 'Surface');
jest.mock('react-native-element-dropdown', () => ({ Dropdown: 'Dropdown' }));
jest.mock('@react-navigation/native', () => ({ useIsFocused: () => true }));

beforeEach(() => {
  jest.clearAllMocks();
  mockFetchStores.mockResolvedValue([{ storeId: 'second', name: 'Second' }]);
  mockSelectStore.mockResolvedValue({ success: true });
});

test.each([false, true])('loads and submits the appropriate store flow (switching: %s)', async switching => {
  let renderer;
  await act(async () => {
    renderer = create(<StoreSelectionScreen navigation={{}} route={{ params: { switching } }} />);
  });
  expect(mockFetchStores).toHaveBeenCalledWith(switching);
  const button = () => renderer.root.findAllByType('Button').find(node => node.props.children === 'Open dashboard');
  expect(button().props.disabled).toBe(true);
  act(() => renderer.root.findByType('Dropdown').props.onChange({ storeId: 'second' }));
  await act(async () => { await button().props.onPress(); });
  expect(mockSelectStore).toHaveBeenCalledWith('second', switching);
  act(() => renderer.unmount());
});

test('failed switching preserves the screen and permits retry', async () => {
  mockSelectStore.mockRejectedValue(new Error('Unable to switch'));
  let renderer;
  await act(async () => { renderer = create(<StoreSelectionScreen navigation={{}} route={{ params: { switching: true } }} />); });
  act(() => renderer.root.findByType('Dropdown').props.onChange({ storeId: 'second' }));
  const button = () => renderer.root.findAllByType('Button').find(node => node.props.children === 'Open dashboard');
  await act(async () => { await button().props.onPress(); });
  expect(button().props.disabled).toBe(false);
  expect(renderer.root.findAllByType('Text').some(node => node.props.children === 'Unable to switch')).toBe(true);
  act(() => renderer.unmount());
});
