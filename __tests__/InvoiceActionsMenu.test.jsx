import React from 'react';
import renderer, { act } from 'react-test-renderer';
import InvoiceActionsMenu from '../src/components/InvoiceActionsMenu';

let mockFocused;
let mockBack;
const mockRemove = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => mockFocused,
}));
jest.mock('react-native', () => ({
  View: 'View',
  ScrollView: 'ScrollView',
  Pressable: 'Pressable',
  StyleSheet: { create: styles => styles },
  BackHandler: {
    addEventListener: (event, handler) => {
      mockBack = handler;
      return { remove: mockRemove };
    },
  },
}));
jest.mock('react-native-paper', () => ({ Surface: 'Surface' }));
jest.mock('react-native-paper/lib/module/components/Surface', () => 'Surface');

test.each(['blur', 'outside tap', 'Android Back'])(
  'invoice menu closes immediately on %s and stays closed when returning',
  event => {
    mockFocused = true;
    mockRemove.mockClear();
    function Screen() {
      const [open, setOpen] = React.useState(true);
      const close = React.useCallback(() => setOpen(false), []);
      return open ? (
        <InvoiceActionsMenu top={80} onDismiss={close}>
          Share
        </InvoiceActionsMenu>
      ) : null;
    }
    let tree;
    act(() => {
      tree = renderer.create(<Screen />);
    });
    expect(tree.root.findAllByType('Surface')).toHaveLength(1);
    act(() => {
      if (event === 'blur') {
        mockFocused = false;
        tree.update(<Screen />);
      } else if (event === 'outside tap') {
        tree.root.findByType('Pressable').props.onPress();
      } else {
        expect(mockBack()).toBe(true);
      }
    });
    expect(tree.toJSON()).toBeNull();
    expect(mockRemove).toHaveBeenCalledTimes(1);
    mockFocused = true;
    act(() => tree.update(<Screen />));
    expect(tree.toJSON()).toBeNull();
    act(() => tree.unmount());
  },
);
