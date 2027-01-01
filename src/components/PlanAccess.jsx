import React, { useState, useEffect } from 'react';
import { StyleSheet, View, BackHandler } from 'react-native';
import { ActivityIndicator, Button, Dialog, Icon, Portal, Text, useTheme } from 'react-native-paper';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';

function PlanDialog({ feature, onDismiss, onContinue }) {
  const { planStatus, fetchSubscription, authState } = useAuth();
  const navigation = useNavigation();
  const focused = useIsFocused();
  useEffect(() => {
    if (!feature || !focused) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onDismiss();
      return true;
    });
    return () => listener.remove();
  }, [feature, focused, onDismiss]);
  const blocked = planStatus === 'none';
  const loading = planStatus === 'loading';
  if (!feature || !focused) return null;
  return (
    <Portal>
      <Dialog visible={!!feature} onDismiss={onDismiss} dismissableBackButton>
        <Dialog.Icon icon={blocked ? 'crown' : 'store-outline'} />
        <Dialog.Title>{blocked ? `${feature} is blocked` : loading ? 'Checking your plan' : planStatus === 'error' ? 'Unable to check your plan' : 'Your plan is ready'}</Dialog.Title>
        <Dialog.Content>
          {loading ? <ActivityIndicator /> : <Text variant="bodyMedium">
            {blocked
              ? `${authState.user?.store?.name || 'This store'} has no plan. Upgrade to unlock ${feature}.`
              : planStatus === 'error' ? 'Please retry when your connection is available.' : `Continue to ${feature}.`}
          </Text>}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onDismiss}>Close</Button>
          {blocked ? <Button mode="contained" onPress={() => { onDismiss(); navigation.navigate('Pricings'); }}>View plans</Button>
            : planStatus === 'error' ? <Button onPress={fetchSubscription}>Retry</Button>
              : !loading && <Button onPress={onContinue}>Continue</Button>}
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

export function usePlanAccess() {
  const { planStatus } = useAuth();
  const [pending, setPending] = useState(null);
  const focused = useIsFocused();
  useEffect(() => {
    if (!focused) setPending(null);
  }, [focused]);
  return {
    planStatus,
    guard: (feature, action) => {
      if (planStatus === 'active') { setPending(null); action(); }
      else setPending({ feature, action });
    },
    planModal: focused && pending ? <PlanDialog feature={pending.feature} onDismiss={() => setPending(null)}
      onContinue={() => { const action = pending?.action; setPending(null); action?.(); }} /> : null,
  };
}

// Keep protected screen effects and API calls unmounted until the store's plan is verified.
export function withStorePlan(Screen, feature) {
  function ProtectedScreen(props) {
    const { planStatus } = useAuth();
    const theme = useTheme();
    const required = typeof feature === 'function' ? feature(props.route) : feature;
    if (!required || planStatus === 'active') return <Screen {...props} />;
    const close = () => props.navigation.canGoBack()
      ? props.navigation.goBack() : props.navigation.navigate('MainTabs');
    return (
      <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
        <Icon source="crown" size={40} color={theme.colors.primary} />
        <Text variant="titleLarge">{required}</Text>
        <PlanDialog feature={required} onDismiss={close} />
      </View>
    );
  }
  return ProtectedScreen;
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
});
