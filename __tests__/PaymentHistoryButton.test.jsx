/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import { TouchableOpacity } from 'react-native-gesture-handler';
jest.mock('react-native-gesture-handler', () => ({ TouchableOpacity: 'GestureTouchable' }));
import PaymentHistoryButton from '../src/components/PaymentHistoryButton';

jest.mock('react-native-paper/lib/module/components/Icon', () => 'Icon');
jest.mock('react-native-paper/lib/module/core/theming', () => ({
  useTheme: () => ({ colors: { primary: '#123456' } }),
}));

test.each([false, true])('every press navigates to the selected document (purchase=%s)', purchase => {
  const navigation = { navigate: jest.fn() };
  let renderer;
  act(() => { renderer = create(<PaymentHistoryButton navigation={navigation} documentId="first" purchase={purchase} />); });
  act(() => renderer.root.findByType(TouchableOpacity).props.onPress());
  expect(navigation.navigate).toHaveBeenLastCalledWith(purchase ? 'PurchasePayments' : 'InvoicePayments', {
    [purchase ? 'purchaseId' : 'invoiceId']: 'first',
  });
  for (let index = 0; index < 15; index += 1) {
    const documentId = `invoice-${index}`;
    act(() => renderer.update(<PaymentHistoryButton navigation={navigation} documentId={documentId} purchase={purchase} />));
    act(() => renderer.root.findByType(TouchableOpacity).props.onPress());
    expect(navigation.navigate).toHaveBeenCalledTimes(index + 2);
    expect(navigation.navigate).toHaveBeenLastCalledWith(purchase ? 'PurchasePayments' : 'InvoicePayments', {
      [purchase ? 'purchaseId' : 'invoiceId']: documentId,
    });
  }
  act(() => renderer.unmount());
});
