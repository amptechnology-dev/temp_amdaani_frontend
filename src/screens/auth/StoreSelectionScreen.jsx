import { TourTarget } from '../../components/TourTarget';
import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Avatar,
  Button,
  Surface,
  Text,
  useTheme,
} from 'react-native-paper';
import { Dropdown } from 'react-native-element-dropdown';
import { useIsFocused } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';

export default function StoreSelectionScreen({ navigation, route }) {
  const { authState, fetchStores, selectStore } = useAuth();
  const switching = route.params?.switching === true;
  const currentId = authState.user?.store?._id;
  const [stores, setStores] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const submitting = useRef(false);
  const fetchRef = useRef(fetchStores);
  fetchRef.current = fetchStores;
  const theme = useTheme();
  const focused = useIsFocused();

  useEffect(() => {
    if (!focused) return;
    let active = true;
    setLoading(true);
    setError('');
    fetchRef
      .current(switching)
      .then(list => {
        if (!active) return;
        setStores(list);
        setSelected(previous =>
          list.some(store => store.storeId === previous)
            ? previous
            : list.find(store => store.storeId === currentId)?.storeId || null,
        );
      })
      .catch(err => {
        if (active) {
          setStores([]);
          setError(err.message);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [focused, switching, currentId, retry]);

  const continueToStore = async () => {
    if (!selected || submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      if (switching && selected === currentId) {
        navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
        return;
      }
      await selectStore(selected, switching);
      // The authenticated navigation tree remounts for the selected store.
    } catch (err) {
      setError(err.message);
      setBusy(false);
      submitting.current = false;
    }
  };

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: theme.colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Button
          compact
          mode="text"
          icon="arrow-left"
          disabled={busy}
          onPress={() => navigation.goBack()}
          style={styles.back}
        >
          Back
        </Button>

        <View style={styles.header}>
          <Avatar.Icon
            size={64}
            icon="storefront-outline"
            color={theme.colors.onPrimaryContainer}
            style={{ backgroundColor: theme.colors.primaryContainer }}
          />
          <Text variant="headlineMedium" style={styles.title}>
            {switching ? 'Switch store' : 'Select your store'}
          </Text>
          <Text
            variant="bodyMedium"
            style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}
          >
            Choose the store whose dashboard you want to open.
          </Text>
        </View>

        {switching && !!authState.user?.store?.name && (
          <View
            style={[
              styles.currentPill,
              { backgroundColor: theme.colors.secondaryContainer },
            ]}
          >
            <Text
              variant="labelMedium"
              style={{ color: theme.colors.onSecondaryContainer }}
            >
              Current store: {authState.user.store.name}
            </Text>
          </View>
        )}

        <Surface
          style={[styles.card, { backgroundColor: theme.colors.surface }]}
          elevation={1}
        >
          <Text
            variant="labelLarge"
            style={{ color: theme.colors.onSurfaceVariant }}
          >
            Store
          </Text>
          {loading ? (
            <View style={styles.loader}>
              <ActivityIndicator />
            </View>
          ) : (
            <>
              <TourTarget hint="Select the store whose records you want to work with."><Dropdown
                style={[
                  styles.dropdown,
                  {
                    borderColor: theme.colors.outline,
                    backgroundColor: theme.colors.surface,
                  },
                ]}
                containerStyle={[
                  styles.dropdownList,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.outlineVariant,
                  },
                ]}
                selectedTextStyle={[
                  styles.dropdownText,
                  { color: theme.colors.onSurface },
                ]}
                placeholderStyle={[
                  styles.dropdownText,
                  { color: theme.colors.onSurfaceVariant },
                ]}
                itemTextStyle={{ color: theme.colors.onSurface }}
                activeColor={theme.colors.surfaceVariant}
                maxHeight={280}
                data={stores}
                labelField="name"
                valueField="storeId"
                value={selected}
                placeholder="Choose a store"
                disable={busy || stores.length === 0}
                onChange={item => setSelected(item.storeId)}
                accessibilityLabel="Choose a store"
              /></TourTarget>
              {!stores.length && !error && (
                <Text
                  variant="bodySmall"
                  style={{ color: theme.colors.onSurfaceVariant }}
                >
                  No stores are available for this account.
                </Text>
              )}
              <TourTarget hint="Reload the store list if a store is missing."><Button
                compact
                mode="text"
                icon="refresh"
                disabled={busy}
                onPress={() => setRetry(v => v + 1)}
                style={styles.refresh}
              >
                Refresh stores
              </Button></TourTarget>
            </>
          )}
        </Surface>

        {!!error && (
          <View
            accessibilityRole="alert"
            style={[
              styles.errorBox,
              { backgroundColor: theme.colors.errorContainer },
            ]}
          >
            <Text
              variant="bodyMedium"
              style={{ color: theme.colors.onErrorContainer }}
            >
              {error}
            </Text>
          </View>
        )}

        <TourTarget hint="Open the selected dashboard or use the other account options here." style={styles.footer}>
          <Button
            mode="contained"
            loading={busy}
            disabled={loading || busy || !selected || !stores.length}
            onPress={continueToStore}
            style={styles.primary}
            contentStyle={styles.primaryContent}
          >
            Open dashboard
          </Button>
          {switching && (
            <Button
              mode="outlined"
              icon="plus"
              disabled={busy}
              onPress={() => navigation.navigate('CreateStore')}
              style={styles.primary}
              contentStyle={styles.primaryContent}
            >
              Create a new store
            </Button>
          )}
          {!switching && (
            <Button
              mode="text"
              disabled={busy}
              onPress={() => navigation.navigate('Login')}
            >
              Verify phone again
            </Button>
          )}
        </TourTarget>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingVertical: 12, gap: 20, flexGrow: 1 },
  back: { alignSelf: 'flex-start', marginLeft: -8 },
  header: { alignItems: 'center', gap: 10, marginTop: 4 },
  title: { fontWeight: '700', textAlign: 'center', marginTop: 6 },
  subtitle: { textAlign: 'center', paddingHorizontal: 12 },
  currentPill: {
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  card: { borderRadius: 16, padding: 18, gap: 12 },
  loader: { height: 56, justifyContent: 'center' },
  dropdown: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 56,
  },
  dropdownList: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  dropdownText: { fontSize: 16 },
  refresh: { alignSelf: 'flex-end' },
  errorBox: { borderRadius: 12, padding: 14 },
  footer: { gap: 12, marginTop: 'auto', paddingTop: 8 },
  primary: { borderRadius: 14 },
  primaryContent: { height: 52 },
});
