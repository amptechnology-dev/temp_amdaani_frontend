import React from 'react';
import { act, create } from 'react-test-renderer';
import BillActions from '../src/components/BillActions';

jest.mock('../src/components/VoiceBillButton', () => ({ VoiceButton: 'VoiceButton' }));

test.each([
  ['Automatic Billing', false, false],
  ['Auto Purchase', true, false],
  ['Auto Add', false, true],
])('%s floats beside Create and opens the correct capture mode', (label, purchase, itemMode) => {
  const navigation = { navigate: jest.fn() };
  let tree;
  act(() => {
    tree = create(
      <BillActions navigation={navigation} offset={80} purchase={purchase} itemMode={itemMode}>
        {React.createElement('CreateButton')}
      </BillActions>,
    );
  });
  const button = tree.root.findByType('VoiceButton');
  expect(button.props).toMatchObject({ label, floating: true });
  const row = button.parent.props.style[0];
  expect(row).toMatchObject({ justifyContent: 'center', left: 16, right: 16, paddingHorizontal: 68 });
  expect(tree.root.findByType('CreateButton').parent.props.style).toMatchObject({
    position: 'absolute', right: 0,
  });
  button.props.onPress();
  expect(navigation.navigate).toHaveBeenCalledWith('VoiceInvoice', { purchase, itemMode });
  act(() => tree.unmount());
});
