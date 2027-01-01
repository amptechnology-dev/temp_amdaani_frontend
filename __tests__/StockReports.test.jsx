import React from 'react';
import {act, create} from 'react-test-renderer';
import StockReports from '../src/screens/report/StockReports';

let mockStock = true;
jest.mock('../src/context/AuthContext', () => ({useAuth: () => ({isStockEnabled: mockStock})}));
jest.mock('../src/screens/report/StockReport', () => ({tabs}) => require('react').createElement('Stock', {}, tabs));
jest.mock('../src/screens/report/BatchStockReport', () => ({tabs}) => require('react').createElement('Batches', {}, tabs));
jest.mock('react-native-paper/lib/module/components/TouchableRipple/TouchableRipple', () => 'Tab');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/core/theming', () => ({useTheme: () => ({colors:{}})}));

test.each([['StockReport',true,'Stock'],['BatchStockReport',true,'Batches'],['StockReport',false,'Batches']])(
  '%s with movement tracking %s opens %s', (name,enabled,initial) => {
    mockStock = enabled;
    let tree;
    act(() => {tree = create(<StockReports route={{name}} />);});
    expect(tree.root.findByType(initial)).toBeTruthy();
    const tabs = () => tree.root.findAllByProps({accessibilityRole:'tab'});
    expect(tabs()).toHaveLength(enabled ? 2 : 0);
    if (enabled) {
      act(() => tabs()[1].props.onPress());
      expect(tree.root.findByType('Batches')).toBeTruthy();
      expect(tabs()[1].props.accessibilityState.selected).toBe(true);
      act(() => tabs()[0].props.onPress());
      expect(tree.root.findByType('Stock')).toBeTruthy();
    }
    act(() => tree.unmount());
  },
);
