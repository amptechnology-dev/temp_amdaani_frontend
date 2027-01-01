import React from 'react';
import { useWindowDimensions } from 'react-native';
import CustomAlert from './CustomAlert';

export const isCreditMessage = message => /\bai[\s_-]*credits?\b/i.test(message);

export default function AICreditAlert({ message, onDismiss, onWallet }) {
  const { width, fontScale } = useWindowDimensions();
  return (
    <CustomAlert
      inline
      visible
      stacked={width < 350 || fontScale > 1.15}
      icon="wallet-outline"
      title="AI credits"
      message={message}
      onDismiss={onDismiss}
      actions={[
        { label: 'Dismiss', mode: 'outlined', onPress: onDismiss },
        { label: 'Open Wallet', mode: 'contained', onPress: onWallet },
      ]}
    />
  );
}
