import { TourTarget } from './TourTarget';
import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Card, Chip, Icon, Text, useTheme } from 'react-native-paper';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { format, isToday, isThisWeek, isThisMonth, isValid } from 'date-fns';
import Navbar from './Navbar';
import api from '../utils/api';

const filters = ['All', 'Today', 'This Week', 'This Month'];
const money = value => `₹${Number(value ?? 0).toLocaleString('en-IN')}`;
const paymentDate = payment => new Date(payment.paymentDate || payment.createdAt);

export default function PaymentHistory({ documentId, type }) {
  const isPurchase = type === 'purchase';
  const title = isPurchase ? 'Purchase' : 'Invoice';
  const theme = useTheme();
  const [document, setDocument] = useState(null);
  const [payments, setPayments] = useState([]);
  const [filter, setFilter] = useState('All');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useFocusEffect(useCallback(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        if (!documentId) throw new Error(`${title} is missing.`);
        const [details, history] = await Promise.all([
          api.get(`/${type}/id/${documentId}`),
          api.get(`/${type}/transactions/${documentId}`),
        ]);
        if (!details?.success || !history?.success) {
          throw new Error(!details?.success ? details?.message : history?.message);
        }
        if (active) {
          setDocument(details.data);
          setPayments(Array.isArray(history.data) ? history.data : []);
        }
      } catch (err) {
        if (active) setError(err?.response?.data?.message || err.message || 'Unable to load payment history.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  // The reload counter intentionally reruns the focused request on refresh/retry.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId, type, title, reload]));

  const visiblePayments = useMemo(() => payments.filter(payment => {
    if (filter === 'All') return true;
    const date = paymentDate(payment);
    if (!isValid(date)) return false;
    if (filter === 'Today') return isToday(date);
    if (filter === 'This Week') return isThisWeek(date);
    return isThisMonth(date);
  }).sort((a, b) => paymentDate(b) - paymentDate(a)), [payments, filter]);

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <Navbar title={`${title} Payments`} />
      <Text style={styles.subtitle}>Track every payment {isPurchase ? 'made for this purchase' : 'received for this invoice'}</Text>
      {loading && !document ? <ActivityIndicator style={styles.empty} /> : (
        <FlatList
          data={visiblePayments}
          keyExtractor={item => item._id}
          contentContainerStyle={styles.list}
          refreshing={loading}
          onRefresh={() => setReload(value => value + 1)}
          ListHeaderComponent={(
            <>
              {!!error && (
                <TourTarget hint="Recorded payments for this document will appear here." style={styles.empty}>
                  <Text accessibilityRole="alert" style={{ color: theme.colors.error }}>{error}</Text>
                  <Button onPress={() => setReload(value => value + 1)}>Retry</Button>
                </TourTarget>
              )}
              {document && (
                <Card mode="outlined" style={styles.card}>
                  <Card.Content>
                    <View style={styles.row}>
                      <Icon source={isPurchase ? "truck-outline" : "file-document-outline"} size={24} color={theme.colors.primary} />
                      <TourTarget hint="Check which document these payments belong to." style={styles.details}>
                        <Text variant="titleMedium">{title} #{document.invoiceNumber || 'N/A'}</Text>
                        <Text variant="bodySmall">{isPurchase ? document.vendorName || 'No vendor' : document.customerName || 'No customer'}</Text>
                      </TourTarget>
                    </View>
                    <TourTarget hint="Compare the bill total, amount paid and remaining balance." style={styles.totals}>
                      {[['Total', document.grandTotal], ['Paid', document.amountPaid], ['Due', document.amountDue]].map(([label, value]) => (
                        <View key={label} style={styles.stat}>
                          <Text variant="titleMedium" style={{ color: theme.colors.primary }}>{money(value)}</Text>
                          <Text variant="bodySmall">{label}</Text>
                        </View>
                      ))}
                    </TourTarget>
                  </Card.Content>
                </Card>
              )}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
                {filters.map(label => <Chip key={label} selected={filter === label} onPress={() => setFilter(label)}>{label}</Chip>)}
              </ScrollView>
            </>
          )}
          ListEmptyComponent={!error && !loading ? <Text style={styles.empty}>No payments in this period.</Text> : null}
          renderItem={({ item }) => {
            const date = paymentDate(item);
            const cancelled = item.status?.toLowerCase() === 'cancelled';
            return (
              <Card mode="outlined" style={styles.card}>
                <Card.Content style={styles.row}>
                  <Icon source={isPurchase ? "arrow-up-circle-outline" : "arrow-down-circle-outline"} size={28} color={isPurchase ? theme.colors.error : theme.colors.primary} />
                  <View style={styles.details}>
                    <Text variant="titleSmall" style={styles.method}>{item.paymentMethod || 'Payment'}</Text>
                    <Text variant="bodySmall">{isValid(date) ? format(date, 'dd MMM yyyy, hh:mm a') : 'Date unavailable'}</Text>
                    {!!item.note && <Text variant="bodySmall">{item.note}</Text>}
                    {cancelled && !!item.cancelReason && <Text variant="bodySmall">Reason: {item.cancelReason}</Text>}
                  </View>
                  <TourTarget hint="Review the amount recorded for this payment." style={styles.paymentAmount}>
                    <Text variant="titleMedium" style={{ color: isPurchase ? theme.colors.error : theme.colors.primary }}>{cancelled ? '' : isPurchase ? '-' : '+'}{money(item.amount)}</Text>
                    <Text variant="labelSmall" style={{ color: cancelled ? theme.colors.error : theme.colors.primary }}>{(item.status || 'unknown').toUpperCase()}</Text>
                  </TourTarget>
                </Card.Content>
              </Card>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  subtitle: { marginHorizontal: 20, marginBottom: 12 },
  list: { padding: 16, paddingBottom: 32 },
  card: { marginBottom: 12, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  details: { flex: 1, gap: 4 },
  totals: { flexDirection: 'row', marginTop: 16, gap: 8 },
  stat: { flex: 1 },
  filters: { gap: 8, paddingBottom: 16 },
  empty: { padding: 24, textAlign: 'center' },
  method: { textTransform: 'capitalize' },
  paymentAmount: { alignItems: 'flex-end', gap: 6, flexShrink: 1 },
});
