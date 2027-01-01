import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { DeviceEventEmitter } from 'react-native';
import DraftCapture from '../src/screens/sales/DraftCapture';

const mockPush = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ key: 'draft' }),
  useNavigation: () => ({ push: mockPush }),
}));
jest.mock('react-native-paper', () => ({
  Button: 'Button', Text: 'Text', useTheme: () => ({colors:{}}),
}));

test.each([true, false])('review changes and append a second line, purchase=%s', purchase => {
  const old = {product:'a', name:'Pen', qty:2, sellingPrice:10, price:5, unit:'Piece', barcode:'123'};
  let rows = [old];
  const apply = jest.fn();
  let tree;
  act(() => {
    tree = renderer.create(<DraftCapture purchase={purchase} items={rows}
      setItems={update => { rows = update(rows); }} onApply={apply} />);
  });
  const press = label => act(() => tree.root.findAllByType('Button')
    .find(b => b.props.children === label).props.onPress());
  expect(tree.root.findByType('InlineCapture').props.purchase).toBe(purchase);
  expect(mockPush).not.toHaveBeenCalled();
  act(() => {
    DeviceEventEmitter.emit('draftItems:draft', {items:[
      {...old, qty:3, sellingPrice:14, rate:7},
      {product:'b', name:'Book', qty:1, sellingPrice:24, rate:12},
    ]});
  });
  expect(rows).toEqual([old]);
  press('Set quantity & price');
  expect(rows[0]).toMatchObject({qty:3, barcode:'123', sellingPrice:purchase ? 10 : 14, price:purchase ? 7 : 14});
  press('Add as new item');
  expect(rows[1]).toMatchObject({product:'b', qty:1, price:purchase ? 12 : 24});
  expect(apply).toHaveBeenCalledTimes(2);
  act(() => tree.unmount());
});
jest.mock('react-native-paper/lib/module/components/Button/Button', () => 'Button');
jest.mock('react-native-paper/lib/module/components/Typography/Text', () => 'Text');
jest.mock('react-native-paper/lib/module/core/theming', () => ({useTheme: () => ({colors:{}})}));

jest.mock('../src/screens/sales/DraftCaptureButton', () => 'InlineCapture');

test('inline and preview edits replace the current bill instead of appending items', () => {
  const setItems = jest.fn();
  const onVoiceEdit = jest.fn();
  const draft = {items:[{name:'Biriyani'}]};
  let tree;
  act(() => { tree = renderer.create(<DraftCapture items={draft.items} editDraft={draft}
    setItems={setItems} onVoiceEdit={onVoiceEdit} />); });
  const button = tree.root.findByType('InlineCapture');
  expect(button.props.editDraft).toBe(draft);
  const updated = {voiceEdit:true, items:[{name:'Haji Biriyani'}]};
  act(() => button.props.onDraft(updated));
  expect(setItems).toHaveBeenCalledWith(updated.items);
  act(() => DeviceEventEmitter.emit('draftItems:draft', {...updated,items:[]}));
  expect(setItems).toHaveBeenLastCalledWith([]);
  expect(onVoiceEdit).toHaveBeenCalledTimes(2);
  act(() => tree.unmount());
});
