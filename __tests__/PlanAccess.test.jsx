/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { BackHandler } from 'react-native';
import { withStorePlan, usePlanAccess } from '../src/components/PlanAccess';

let mockStatus = 'none';
let mockFocused = true;
const mockNavigate = jest.fn();
const mockAction = jest.fn();
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({
  planStatus: mockStatus, fetchSubscription: jest.fn(), authState: { user: { store: { name: 'Second Store' } } },
}) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }), useIsFocused: () => mockFocused }));
jest.mock('react-native-paper/lib/module/components/Dialog/Dialog', () => {
  const Dialog = 'Dialog';
  return { __esModule: true, default: Object.assign(props => require('react').createElement(Dialog, props, props.children), {
    Icon: 'DialogIcon', Title: 'DialogTitle', Content: 'DialogContent', Actions: 'DialogActions',
  }) };
});
jest.mock('react-native-paper/lib/module/components/Portal/Portal', () => 'Portal');
jest.mock('react-native-paper/lib/module/components/ActivityIndicator', () => 'ActivityIndicator');
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Icon', () => 'Icon');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/core/theming', () => ({ useTheme: () => ({ colors: {} }) }));

beforeEach(() => { mockStatus = 'none'; mockFocused = true; jest.clearAllMocks(); });

const Protected = withStorePlan(() => <React.Fragment>Protected content</React.Fragment>, 'Purchase Management');
const nav = { canGoBack: () => true, goBack: jest.fn(), navigate: mockNavigate };

test.each(['none', 'loading', 'error'])('does not mount protected content when plan is %s', status => {
  mockStatus = status;
  let renderer;
  act(() => { renderer = create(<Protected navigation={nav} />); });
  expect(JSON.stringify(renderer.toJSON())).not.toContain('Protected content');
  act(() => renderer.unmount());
});

test('unlocks content after plan verification', () => {
  let renderer;
  act(() => { renderer = create(<Protected navigation={nav} />); });
  mockStatus = 'active';
  act(() => renderer.update(<Protected navigation={nav} />));
  expect(JSON.stringify(renderer.toJSON())).toContain('Protected content');
  act(() => renderer.unmount());
});

test('removes protected content when the next store has no plan', () => {
  mockStatus = 'active';
  let renderer;
  act(() => { renderer = create(<Protected navigation={nav} />); });
  mockStatus = 'loading';
  act(() => renderer.update(<Protected navigation={nav} />));
  expect(JSON.stringify(renderer.toJSON())).not.toContain('Protected content');
  mockStatus = 'none';
  act(() => renderer.update(<Protected navigation={nav} />));
  expect(JSON.stringify(renderer.toJSON())).toContain('Purchase Management is blocked');
  act(() => renderer.unmount());
});

function Entry() {
  const { guard, planModal } = usePlanAccess();
  return <><entry onPress={() => guard('Vendors', mockAction)} />{planModal}</>;
}

test('blocked entry opens upgrade modal and View plans navigates to pricing', () => {
  let renderer;
  act(() => { renderer = create(<Entry />); });
  act(() => renderer.root.findByType('entry').props.onPress());
  expect(mockAction).not.toHaveBeenCalled();
  expect(renderer.root.findByType('Dialog').props.visible).toBe(true);
  expect(JSON.stringify(renderer.toJSON())).toContain('Vendors is blocked');
  act(() => renderer.root.findAllByType('Button').find(node => node.props.children === 'View plans').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('Pricings');
  act(() => renderer.unmount());
});

test('store with a plan opens the feature normally', () => {
  mockStatus = 'active';
  let renderer;
  act(() => { renderer = create(<Entry />); });
  act(() => renderer.root.findByType('entry').props.onPress());
  expect(mockAction).toHaveBeenCalledTimes(1);
  act(() => renderer.unmount());
});


test('clears pending dialogs on blur without flashing when returning', () => {
  let renderer;
  act(() => { renderer = create(<Entry />); });
  act(() => renderer.root.findByType('entry').props.onPress());
  expect(renderer.root.findAllByType('Dialog')).toHaveLength(1);
  mockFocused = false;
  act(() => renderer.update(<Entry />));
  expect(renderer.root.findAllByType('Dialog')).toHaveLength(0);
  mockFocused = true;
  act(() => renderer.update(<Entry />));
  expect(renderer.root.findAllByType('Dialog')).toHaveLength(0);
  act(() => renderer.unmount());
});


test('phone Back dismisses a premium dialog without running its action', () => {
  let onBack;
  const remove = jest.fn();
  const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation((event, callback) => {
    onBack = callback;
    return { remove };
  });
  let renderer;
  act(() => { renderer = create(<Entry />); });
  act(() => renderer.root.findByType('entry').props.onPress());
  act(() => expect(onBack()).toBe(true));
  expect(renderer.root.findAllByType('Dialog')).toHaveLength(0);
  expect(mockAction).not.toHaveBeenCalled();
  expect(remove).toHaveBeenCalled();
  act(() => renderer.unmount());
  spy.mockRestore();
});
