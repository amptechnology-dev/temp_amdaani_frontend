import { VoiceSearchbar } from './VoiceSearch';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Linking, Modal, PermissionsAndroid, Platform, StyleSheet, View } from 'react-native';
import { Button, IconButton, List, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import Contacts from 'react-native-contacts';
import { contactPhoneRows, filterPhoneContacts } from '../utils/phoneContacts';

export default function VendorContactSuggestions({ number = '', focused, onSelect, compact = false, inline = false }) {
  const theme = useTheme();
  const [contacts, setContacts] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [visible, setVisible] = useState(false);
  const [query, setQuery] = useState('');
  const pending = useRef(false);
  const attempted = useRef(false);
  const suggestions = useMemo(() => filterPhoneContacts(contacts, number).slice(0, 5), [contacts, number]);
  const matches = useMemo(() => filterPhoneContacts(contacts, query), [contacts, query]);

  const loadContacts = useCallback(async () => {
    if (pending.current) return;
    pending.current = true;
    setLoading(true);
    setMessage('');
    setBlocked(false);
    try {
      const permission = Platform.OS === 'android'
        ? await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.READ_CONTACTS)
        : await Contacts.requestPermission();
      if (permission !== 'granted' && permission !== 'authorized' && permission !== 'limited') {
        setContacts([]);
        setLoaded(false);
        setBlocked(permission === 'never_ask_again' || Platform.OS === 'ios');
        setMessage('Allow contacts access to choose a saved number. You can also enter it manually.');
        return;
      }
      const rows = contactPhoneRows(await Contacts.getAllWithoutPhotos());
      setContacts(rows);
      setLoaded(true);
      if (!rows.length) setMessage('No saved phone numbers are available. You can enter a number manually.');
    } catch {
      setMessage('Could not load phone contacts. Please try again or enter the number manually.');
    } finally {
      pending.current = false;
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    if (focused && !attempted.current) {
      attempted.current = true;
      loadContacts();
    }
  }, [focused, loadContacts]);
  const select = contact => {
    onSelect(contact);
    setVisible(false);
  };
  const row = contact => (
    <List.Item key={contact.key} title={contact.name} description={`${contact.number}${contact.label ? ` · ${contact.label}` : ''}`}
      onPress={() => select(contact)} accessibilityLabel={`Use ${contact.name}, ${contact.number}`} />
  );
  if (inline) {
    if (!focused) return null;
    if (loading) return <Text>Loading contacts…</Text>;
    if (message) return <Text style={styles.message}>{message}</Text>;
    return <View>{suggestions.map(row)}</View>;
  }
  const openContacts = () => {
    setQuery('');
    setVisible(true);
    loadContacts();
  };
  return (
    <View>
      {compact ? (
        <IconButton icon="contacts-outline" mode="contained" containerColor={theme.colors.primary}
          iconColor={theme.colors.onPrimary} accessibilityLabel="Choose customer from phone contacts"
          disabled={loading} onPress={openContacts} style={{ margin: 0, borderRadius: 14 }} />
      ) : (
        <Button icon="contacts-outline" loading={loading} disabled={loading} onPress={openContacts}>
          Choose from phone contacts
        </Button>
      )}
      {focused && loaded && number.length > 0 && suggestions.map(row)}
      <Modal visible={visible} animationType="slide" onRequestClose={() => setVisible(false)}>
        <SafeAreaView style={[styles.modal, { backgroundColor: theme.colors.background }]}>
          <View style={styles.header}>
            <Text variant="titleLarge">Phone contacts</Text>
            <Button onPress={() => setVisible(false)}>Done</Button>
          </View>
          <VoiceSearchbar placeholder="Search name or number" value={query} onChangeText={setQuery} />
          {!!message && <Text style={styles.message}>{message}</Text>}
          {blocked ? <Button onPress={() => Linking.openSettings()}>Open settings</Button> :
            !!message && <Button loading={loading} onPress={loadContacts}>Try again</Button>}
          <FlatList data={matches} keyExtractor={item => item.key} renderItem={({ item }) => row(item)}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={styles.message}>{loading ? 'Loading contacts…' : loaded && !message ? 'No matching contacts' : ''}</Text>} />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  modal: { flex: 1, padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  message: { paddingVertical: 16 },
});
