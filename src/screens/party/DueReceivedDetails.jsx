import { TourTarget } from '../../components/TourTarget';
import { useCallback, useState } from 'react';
import { View, StyleSheet, FlatList, RefreshControl } from 'react-native';
import {
  Text, Card, Button, Portal, Dialog, TextInput,
  ActivityIndicator, useTheme,
} from 'react-native-paper';
import { useFocusEffect, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import api from '../../utils/api';
import Navbar from '../../components/Navbar';

const fmt = n => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const fmtDate = d =>
  new Date(d).toLocaleString('en-IN', {
    day: '2-digit', month: 'short', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });

const DueReceivedDetails = () => {
  const theme = useTheme();
  const { id } = useRoute().params;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.get(`/invoice/due-received/customers/${id}`);
      if (res.success) setData(res.data);
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: err.response?.data?.message || 'Failed to load details',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const closeDialog = () => { setCancelTarget(null); setReason(''); };

  const submitCancel = async () => {
    if (!reason.trim() || submitting) return;
    setSubmitting(true);
    try {
      const res = await api.put(`/invoice/payment/${cancelTarget._id}/reverse`, {
        reason: reason.trim(),
      });
      if (res.success) {
        Toast.show({ type: 'success', text1: 'Cancelled', text2: res.message });
        closeDialog();
        load();
      }
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: err.response?.data?.message || 'Failed to cancel payment',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const renderItem = ({ item }) => {
    const cancelled = item.status === 'cancelled';
    return (
      <Card style={styles.card} mode="elevated">
        <Card.Content>
          <TourTarget hint="Check a receipt before making any changes." style={styles.row}>
            <Text style={styles.invoice}>#{item.refNumber}</Text>
            <Text style={[styles.amount, { color: cancelled ? '#9CA3AF' : '#059669' }, cancelled && styles.strike]}>
              {cancelled ? '' : '+'}{fmt(item.amount)}
            </Text>
          </TourTarget>
          <View style={styles.row}>
            <Text style={styles.sub}>{item.paymentMethod?.toUpperCase()} · {fmtDate(item.createdAt)}</Text>
            <View style={[styles.pill, { backgroundColor: cancelled ? '#FEE2E2' : '#D1FAE5' }]}>
              <Text style={{ fontSize: 10, fontWeight: '700', color: cancelled ? '#DC2626' : '#059669' }}>
                {cancelled ? 'CANCELLED' : 'COMPLETED'}
              </Text>
            </View>
          </View>
          {!!item.note && <Text style={styles.sub}>Note: {item.note}</Text>}
          {cancelled && (
            <Text style={styles.cancelText}>
              Cancelled: {fmtDate(item.cancelledAt)}{item.cancelReason ? ` · ${item.cancelReason}` : ''}
            </Text>
          )}
          {!cancelled && (
            <Button
              icon="close-circle-outline"
              textColor={theme.colors.error}
              compact
              style={{ alignSelf: 'flex-end', marginTop: 4 }}
              onPress={() => setCancelTarget(item)}
            >
              Cancel
            </Button>
          )}
        </Card.Content>
      </Card>
    );
  };

  const summary = data?.summary;
  const party = data?.party;

  return (
    <>
      <SafeAreaView edges={['top']} style={{ backgroundColor: theme.colors.background }} />
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <Navbar title="Due Received Details" />
        {loading ? (
          <ActivityIndicator style={{ marginTop: 40 }} />
        ) : (
          <FlatList
            data={data?.transactions || []}
            keyExtractor={t => t._id}
            renderItem={renderItem}
            contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />
            }
            ListHeaderComponent={
              <Card style={styles.card} mode="elevated">
                <Card.Content>
                  <Text style={styles.name}>{party?.name}</Text>
                  <Text style={styles.sub}>{party?.mobile}</Text>
                  <View style={[styles.row, { marginTop: 12 }]}>
                    <TourTarget hint="See the total collected from this customer." style={[styles.stat, { backgroundColor: '#ECFDF5' }]}>
                      <Text style={styles.statLabel}>TOTAL RECEIVED</Text>
                      <Text style={[styles.statVal, { color: '#059669' }]}>{fmt(summary?.totalAmount)}</Text>
                    </TourTarget>
                    <TourTarget hint="Check the number of receipts." style={styles.stat}>
                      <Text style={styles.statLabel}>PAYMENTS</Text>
                      <Text style={styles.statVal}>{summary?.paymentCount || 0}</Text>
                    </TourTarget>
                    <TourTarget hint="Review cancelled receipts separately." style={styles.stat}>
                      <Text style={styles.statLabel}>CANCELLED</Text>
                      <Text style={[styles.statVal, { color: '#DC2626' }]}>{summary?.cancelledCount || 0}</Text>
                    </TourTarget>
                  </View>
                </Card.Content>
              </Card>
            }
            ListEmptyComponent={<Text style={{ textAlign: 'center', padding: 24 }}>No transactions</Text>}
          />
        )}

        <Portal>
          <Dialog
            visible={!!cancelTarget}
            onDismiss={closeDialog}
            style={{ backgroundColor: theme.colors.surface, borderRadius: 20 }}
          >
            <Dialog.Title style={{ fontWeight: '700', fontSize: 20 }}>Cancel Receive</Dialog.Title>
            <Dialog.Content>
              <Text style={{ fontSize: 13, color: '#6B7280', marginBottom: 12 }}>
                Please tell us why this received is being cancelled.
              </Text>
              <TextInput
                mode="outlined"
                label="Reason *"
                value={reason}
                onChangeText={setReason}
                maxLength={200}
                multiline
                numberOfLines={4}
                style={{ minHeight: 100, backgroundColor: theme.colors.surface }}
                outlineStyle={{ borderRadius: 12 }}
              />
              <Text style={{ textAlign: 'right', fontSize: 11, marginTop: 6, color: '#6B7280' }}>
                {reason.length}/200
              </Text>
            </Dialog.Content>
            <Dialog.Actions style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 8 }}>
              <Button
                mode="outlined"
                onPress={closeDialog}
                style={{ borderRadius: 10 }}
              >
                Close
              </Button>
              <Button
                mode="contained"
                buttonColor={theme.colors.error}
                textColor="#fff"
                icon="close-circle-outline"
                loading={submitting}
                onPress={submitCancel}
                style={{ borderRadius: 10, opacity: reason.trim() && !submitting ? 1 : 0.5 }}
              >
                Cancel Receive
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  card: { marginBottom: 12, borderRadius: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 },
  name: { fontSize: 18, fontWeight: '700' },
  invoice: { fontSize: 15, fontWeight: '700' },
  amount: { fontSize: 16, fontWeight: '700' },
  strike: { textDecorationLine: 'line-through' },
  sub: { fontSize: 12, color: '#6B7280' },
  cancelText: { fontSize: 12, color: '#DC2626', marginTop: 4 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  stat: { flex: 1, padding: 10, borderRadius: 10, backgroundColor: '#F3F4F6' },
  statLabel: { fontSize: 9, fontWeight: '700', color: '#6B7280' },
  statVal: { fontSize: 18, fontWeight: '800', marginTop: 2 },
});

export default DueReceivedDetails;