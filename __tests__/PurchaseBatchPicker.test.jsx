/* eslint-env jest */
import {Pressable} from 'react-native';
import React from 'react';
import {act, create} from 'react-test-renderer';
import PurchaseBatchPicker from '../src/screens/Purchase/PurchaseBatchPicker';
import api from '../src/utils/api';

jest.mock('../src/utils/api', () => ({get: jest.fn()}));
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () => Object.assign(() => null, {Icon:'Icon'}));
jest.mock('react-native-paper/lib/module/core/theming', () => ({useTheme: () => ({colors:{}})}));

test('typing a prefix suggests stocked batches and selecting passes the full batch', async () => {
  const batch = {batchNo:'B261228-IPGR', quantity:1, sellingPrice:900, gstRate:9};
  api.get.mockResolvedValue({success:true, data:[batch,
    {batchNo:'B261200', quantity:0}, {batchNo:'X261', quantity:3}]});
  const select = jest.fn();
  function Form() {
    const [value, setValue] = React.useState('');
    return <PurchaseBatchPicker item={{product:'product1'}} value={value}
      onSelect={select} onChange={setValue} />;
  }
  let tree;
  await act(async () => {tree = create(<Form />);});
  const suggestions = () => tree.root.findAllByType(Pressable).filter(n => n.props.accessibilityLabel?.startsWith('Select batch ') && n.props.onPress);
  expect(suggestions()).toHaveLength(0);
  const type = text => act(() => tree.root.findByProps({selectTextOnFocus:true}).props.onChangeText(text));
  type('b261');
  expect(suggestions()).toHaveLength(1);
  act(() => suggestions()[0].props.onPress());
  expect(select).toHaveBeenCalledWith(batch);
  expect(suggestions()).toHaveLength(0);
  act(() => tree.root.findByType('Button').props.onPress());
  expect(select).toHaveBeenLastCalledWith(null);
  expect(api.get).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
