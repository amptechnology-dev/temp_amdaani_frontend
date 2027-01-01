import { TourTarget } from '../../components/TourTarget';
import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';
import { useNavigation } from '@react-navigation/native';
import { Alert, Linking } from 'react-native';
import api from '../../utils/api';

const PaymentScreen = ({ route }) => {
  const { paymentUrl, formData, aiPlanId, planId, paymentType } = route.params;
  const navigation = useNavigation();
  const finishing = React.useRef(false);
  const expectedPlan = aiPlanId || planId;
  const expectedType = aiPlanId ? 'ai' : formData.udf3 || paymentType;
  const finishPayment = async url => {
    if (finishing.current) return;
    finishing.current = true;
    try {
      const { searchParams } = new URL(url);
      const txnid = searchParams.get('txnid');
      const status = searchParams.get('status');
      const amount = searchParams.get('amount') || formData.amount;
      if (!expectedPlan || !['ai', 'topup', 'plan'].includes(expectedType) ||
          [formData.udf3, searchParams.get('udf3')].some(type => type && type !== expectedType) ||
          [formData.udf1, searchParams.get('udf1')].some(id => id && id !== expectedPlan) ||
          !/^billing:\/\/payment-success\/?\?/.test(url) || status !== 'success' ||
          txnid !== formData.txnid || !(Number(amount) > 0) ||
          (formData.amount && Number(amount) !== Number(formData.amount))) {
        throw new Error();
      }
      // A gateway posting directly to the verification URL has already
      // delivered its signed result. Never submit that transaction twice.
      if (!/\/subscription\/verify-payment\/?(?:\?|$)/.test(formData.surl || '')) {
        const field = key => searchParams.get(key) || formData[key];
        // The checkout request hash is different from the signed response.
        const hash = searchParams.get('hash');
        const udf1 = expectedPlan;
        const udf2 = field('udf2');
        const udf3 = expectedType;
        const mode = field('mode');
        if (!hash || !mode || !udf2 ||
            (formData.udf2 && udf2 !== formData.udf2)) throw new Error();
        const result = await api.post('/subscription/verify-payment', {
          status, txnid, mode, udf1, udf2, udf3, amount: String(amount),
          productinfo: field('productinfo') || '',
          firstname: field('firstname') || '',
          email: field('email') || '',
          hash,
        });
        if (!result?.success) throw new Error();
      }
      if (!aiPlanId && navigation.isFocused()) {
        navigation.replace('PaymentSuccess', { txnid, amount, status });
      }
    } catch {
      if (!aiPlanId) {
        if (navigation.isFocused()) navigation.replace('PaymentFailure', {
          txnid: formData.txnid, amount: formData.amount, status: 'failure',
        });
        return;
      }
      Alert.alert('Recharge not confirmed', 'Refresh your wallet and check your balance before retrying payment.');
    } finally {
      if (aiPlanId && navigation.isFocused()) navigation.goBack();
    }
  };

  // Generate HTML form that auto-submits
  const htmlContent = `
    <html>
      <body onload="document.forms[0].submit()">
        <form action="${paymentUrl}" method="post">
          ${Object.keys(formData)
      .map(
        key =>
          `<input type="hidden" name="${key}" value="${formData[key]}" />`,
      )
      .join('')}
        </form>
      </body>
    </html>
  `;

  const handleNavigationStateChange = ({ url }) => {
    if (url.startsWith('billing://')) finishPayment(url);
  };

  const handleShouldStartLoadWithRequest = ({ url }) => {
    if (url.startsWith('billing://')) {
      finishPayment(url);
      return false;
    }

    // 🧩 Handle UPI / Intent URLs
    if (url.startsWith('upi:') || url.startsWith('intent:')) {
      try {
        // Open external app (GPay, PhonePe, etc.)
        Linking.openURL(url).catch(err => {
          // console.log('Error opening UPI intent:', err);
        });
      } catch (e) {
        // console.log('Linking error:', e);
      }
      return false;
    }

    return true;
  };

  return (
    <SafeAreaView style={{ flex: 1 }}>
      <TourTarget hint="Follow the payment provider’s instructions here. Check the amount before approving payment." style={{flex:1}}><WebView
        originWhitelist={['*']}
        source={{ html: htmlContent }}
        startInLoadingState
        javaScriptEnabled
        setBuiltInZoomControls
        domStorageEnabled
        setSupportMultipleWindows
        onNavigationStateChange={handleNavigationStateChange}
        onShouldStartLoadWithRequest={handleShouldStartLoadWithRequest}
        mixedContentMode="always"
        renderLoading={() => (
          <View
            style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}
          >
            <ActivityIndicator size="large" color="blue" />
          </View>
        )}
      /></TourTarget>
    </SafeAreaView>
  );
};

export default PaymentScreen;
