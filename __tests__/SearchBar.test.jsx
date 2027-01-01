import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import {
  VoiceSearchbar,
  VoiceSearchInput,
} from '../src/components/VoiceSearch';
import { startVoiceSearch } from '../src/utils/voiceSearch';

jest.mock('../src/utils/voiceSearch', () => ({
  startVoiceSearch: jest.fn(),
  cancelVoiceSearch: jest.fn(),
}));
jest.mock('@react-navigation/native', () => ({
  NavigationContext: require('react').createContext(null),
}));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock(
  'react-native-paper/lib/module/components/IconButton/IconButton',
  () => 'IconButton',
);
jest.mock(
  'react-native-paper/lib/module/components/Searchbar',
  () => 'Searchbar',
);
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () =>
  Object.assign(
    require('react').forwardRef((props, ref) =>
      require('react').createElement('Input', { ...props, ref }),
    ),
    { Icon: 'InputIcon' },
  ),
);
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: { primary: '#1565C0' } }),
}));

test.each([
  [VoiceSearchbar, 'Searchbar'],
  [VoiceSearchInput, 'Input'],
])(
  'long search uses shared shadow, focus and voice controls: %s',
  (Component, tag) => {
    const onFocus = jest.fn(),
      onBlur = jest.fn(),
      onChangeText = jest.fn();
    const right = tag === 'Input' ? <React.Fragment /> : undefined;
    let tree;
    act(() => {
      tree = renderer.create(
        <Component
          {...(tag === 'Input' ? { searchBar: true } : {})}
          value="abc"
          onChangeText={onChangeText}
          onFocus={onFocus}
          onBlur={onBlur}
          right={right}
          style={{ flex: 1, elevation: 0, marginHorizontal: 8 }}
        />,
      );
    });
    const input = () => tree.root.findByType(tag).props;
    const frame = () =>
      StyleSheet.flatten(tree.root.findByType('View').props.style);
    expect(frame()).toMatchObject({
      flex: 1,
      marginHorizontal: 8,
      elevation: 4,
      borderRadius: 14,
    });
    expect(frame().shadowOpacity).toBeGreaterThan(0);
    act(() => input().onFocus({}));
    expect(onFocus).toHaveBeenCalled();
    expect(frame().borderColor).toBe('#1565C0');
    act(() => input().onBlur({}));
    expect(onBlur).toHaveBeenCalled();
    if (tag === 'Input') expect(input().right).toBe(right);
    else {
      input().right().props.onPress();
      expect(onChangeText).toHaveBeenCalledWith('');
    }
    act(() => tree.root.findByType('IconButton').props.onPress());
    expect(startVoiceSearch).toHaveBeenCalled();
    act(() => tree.unmount());
  },
);

test('customer fields retain their form label and inline mic', () => {
  let tree;
  act(() => {
    tree = renderer.create(<VoiceSearchInput label="Customer Mobile" />);
  });
  const { label, left } = tree.root.findByType('Input').props;
  expect(label).toBe('Customer Mobile');
  expect(left.props.icon).toBe('microphone');
  act(() => tree.unmount());
});
