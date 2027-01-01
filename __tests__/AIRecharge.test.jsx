/* eslint-env jest */
import React from 'react';
import { act, create } from 'react-test-renderer';
import PaymentScreen from '../src/screens/plans/paymentscreen';
import api from '../src/utils/api';
const mockReplace = jest.fn();
const mockBack = jest.fn();
jest.mock('../src/utils/api', () => ({ post: jest.fn() }));
jest.mock('../src/components/TourTarget', () => ({ TourTarget: 'Tour' }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'Safe' }));
jest.mock('react-native-webview', () => ({ WebView: 'WebView' }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ replace: mockReplace, goBack: mockBack, isFocused: () => true }),
}));

test.each(['ai', 'topup', 'plan'].flatMap(type => [[type, false], [type, true]]))(
  '%s checkout avoids duplicate verification with gateway callback %s',
  async (type, direct) => {
    jest.clearAllMocks();
    api.post.mockResolvedValue({ success: true });
    const formData = {
      txnid: 'txn',
      amount: '236.00',
      udf2: 'store',
      productinfo: 'Credit',
      firstname: 'Test Store',
      email: 'store@example.org',
      hash: 'request',
      surl: direct ? 'https://example.org/api/subscription/verify-payment' : '',
    };
    const params = {
      paymentUrl: 'https://checkout.example.org',
      formData,
      ...(type === 'ai' ? { aiPlanId: 'ai1' } : { planId: 'ai1', paymentType: type }),
    };
    let tree;
    await act(async () => {
      tree = create(<PaymentScreen route={{ params }} />);
    });
    const web = tree.root.findByType('WebView').props;
    const event = {
      url: 'billing://payment-success?status=success&txnid=txn&mode=UPI&amount=236' +
        (direct ? '' : '&udf3=' + type + '&hash=response'),
    };
    await act(async () => {
      expect(web.onShouldStartLoadWithRequest(event)).toBe(false);
      web.onNavigationStateChange(event);
    });
    expect(api.post).toHaveBeenCalledTimes(direct ? 0 : 1);
    if (!direct)
      expect(api.post).toHaveBeenCalledWith('/subscription/verify-payment', {
        txnid: 'txn',
        amount: '236',
        udf1: 'ai1',
        udf2: 'store',
        udf3: type,
        productinfo: 'Credit',
        firstname: 'Test Store',
        email: 'store@example.org',
        hash: 'response',
        status: 'success',
        mode: 'UPI',
      });
    expect(mockBack).toHaveBeenCalledTimes(type === 'ai' ? 1 : 0);
    if (type !== 'ai') expect(mockReplace).toHaveBeenCalledWith('PaymentSuccess', expect.any(Object));
    act(() => tree.unmount());
  },
);
