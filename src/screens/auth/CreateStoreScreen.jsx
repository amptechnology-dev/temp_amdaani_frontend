import { TourTarget } from '../../components/TourTarget';
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Text, TextInput, useTheme } from 'react-native-paper';
import Toast from 'react-native-toast-message';
import { useAuth } from '../../context/AuthContext';

const fields = [
  ['name', 'Store name', true], ['type', 'Store type (for example, retail)', true],
  ['registeredFinancialYear', 'Registered financial year (YYYY-YYYY)', true],
  ['currentFinancialYear', 'Current financial year (YYYY-YYYY)', true],
  ['tagline', 'Tagline'], ['ownershipType', 'Ownership type'],
  ['gstNumber', 'GST number'], ['panNumber', 'PAN number'],
  ['registrationNo', 'Registration number'], ['contactNo', 'Contact number'],
  ['email', 'Email'], ['address[street]', 'Street'], ['address[city]', 'City'],
  ['address[state]', 'State'], ['address[postalCode]', 'Postal code'],
];

export default function CreateStoreScreen({ navigation }) {
  const { createStore } = useAuth();
  const theme = useTheme();
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const submit = async () => {
    if (submitting.current) return;
    if (fields.some(([key, , required]) => required && !form[key]?.trim())) {
      setError('Enter the store name, type, and both financial years.');
      return;
    }
    for (const key of ['registeredFinancialYear', 'currentFinancialYear']) {
      const year = form[key].trim();
      if (!/^\d{4}-\d{4}$/.test(year) || Number(year.slice(5)) !== Number(year.slice(0, 4)) + 1) {
        setError('Use consecutive financial years, for example 2026-2027.');
        return;
      }
    }
    submitting.current = true;
    setBusy(true);
    setError('');
    try {
      const payload = new FormData();
      fields.forEach(([key]) => { if (form[key]?.trim()) payload.append(key, form[key].trim()); });
      await createStore(payload);
      Toast.show({ type: 'success', text1: 'Store created', text2: 'Select it to open its dashboard.' });
      navigation.goBack();
    } catch (err) {
      setError(err.message);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Button icon="arrow-left" disabled={busy} onPress={() => navigation.goBack()}>Back</Button>
          <Text variant="headlineMedium">Create a new store</Text>
          <TourTarget hint="Complete each starred field for the new store."><Text>Fields marked * are required.</Text></TourTarget>
          {fields.map(([key, label, required]) => (
            <TextInput key={key} mode="outlined" label={label + (required ? ' *' : ' (optional)')}
              value={form[key] || ''} disabled={busy}
              keyboardType={key === 'email' ? 'email-address' : key === 'contactNo' ? 'phone-pad' : 'default'}
              autoCapitalize={key === 'email' ? 'none' : 'sentences'}
              onChangeText={value => setForm(previous => ({ ...previous, [key]: value }))} />
          ))}
          {!!error && <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text>}
          <TourTarget hint="Check the business details before creating the store."><Button mode="contained" loading={busy} disabled={busy} onPress={submit}>Create store</Button></TourTarget>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 24, gap: 16 },
});
