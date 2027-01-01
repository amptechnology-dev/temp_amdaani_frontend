import React from 'react';
import {act, create} from 'react-test-renderer';
import Form from '../src/components/BottomSheet/HsnCodeCreateBottomSheet';
import api from '../src/utils/api';

jest.mock('../src/utils/api', () => ({put: jest.fn()}));
jest.mock('../src/components/BottomSheet/BaseBottomSheet', () => 'Sheet');
jest.mock('react-native-paper/lib/module/core/theming', () => ({useTheme: () => ({colors:{}})}));
jest.mock('react-native-paper/lib/module/components/TextInput/TextInput', () => Object.assign(() => null,{Icon:'Icon'}));
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/HelperText/HelperText', () => 'HelperText');
jest.mock('react-native-paper/lib/module/components/IconButton/IconButton', () => 'IconButton');
jest.mock('react-native-paper/lib/module/components/Divider', () => 'Divider');
jest.mock('react-native-paper/lib/module/components/Chip/Chip', () => 'Chip');

test('updates a saved HSN by ID and only applies the confirmed response', async () => {
  const apply = jest.fn();
  const close = jest.fn();
  const original = {_id:'abc', code:'04090000', gstRate:5};
  const payload = {code:'04090001', description:'', gstRate:0};
  const updated = {...original,...payload};
  api.put.mockResolvedValueOnce({success:false,message:'Duplicate'})
    .mockResolvedValueOnce({success:true,data:updated});
  let tree;
  await act(async () => {
    tree = create(<Form hsnCode={original} inlineClose={close} onUpdateHsnCode={apply}/>);
  });
  const input = placeholder => tree.root.findByProps({placeholder}).props;
  expect(input('Enter HSN code').value).toBe(original.code);
  await act(async () => {
    input('Enter HSN code').onChangeText(payload.code);
    input('Enter GST rate').onChangeText('0');
  });
  const submit = () => tree.root.findByType('Button').props.onPress();
  await act(submit);
  expect(api.put).toHaveBeenCalledWith('/hsncode/id/abc',payload);
  expect(apply).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  expect(tree.root.findByType('Button').props.disabled).toBe(false);
  await act(submit);
  expect(apply).toHaveBeenCalledWith(updated);
  expect(close).toHaveBeenCalledTimes(1);
  await act(async () => tree.unmount());
});
