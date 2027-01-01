import React, { useEffect, useState } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ActivityIndicator,
  Button,
  Card,
  Chip,
  Text,
  useTheme,
} from 'react-native-paper';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format, startOfMonth, startOfDay, endOfDay } from 'date-fns';
import Navbar from '../../components/Navbar';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';

const money = value =>
  '₹' +
  Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
const methods = [
  ['', 'All methods'],
  ['cash', 'Cash'],
  ['upi', 'UPI'],
  ['card', 'Card'],
  ['bank_transfer', 'Bank transfer'],
  ['cheque', 'Cheque'],
];
function Filter({ options, value, select }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 6 }}
    >
      {options.map(([key, label]) => (
        <Chip key={key} selected={key === value} onPress={() => select(key)}>
          {label}
        </Chip>
      ))}
    </ScrollView>
  );
}

export default function DueCollectionReport() {
  const { colors } = useTheme();
  const { authState } = useAuth();
  const role = authState?.user?.role?.name || authState?.user?.role;
  const [staff, setStaff] = useState([]);
  const [userId, setUser] = useState('');
  const [paymentMethod, setMethod] = useState('');
  const [dates, setDates] = useState(() => [
    startOfMonth(new Date()),
    new Date(),
  ]);
  const [pick, setPick] = useState(null);
  const [rows, setRows] = useState([]);
  const [expanded, setExpanded] = useState(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    if (!['owner', 'manager'].includes(role)) return;
    const controller = new AbortController();
    api
      .get('/store/users', { signal: controller.signal })
      .then(res => {
        if (!controller.signal.aborted && Array.isArray(res.data))
          setStaff(res.data);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [role]);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setBusy(true);
    setExpanded(null);
    setRows([]);
    setError('');
    const params = {
      startDate: startOfDay(dates[0]).getTime(),
      endDate: endOfDay(dates[1]).getTime(),
      ...(userId && { userId }),
      ...(paymentMethod && { paymentMethod }),
    };
    api
      .get('/invoice/due-collection-report', { params, signal })
      .then(res => {
        const data = res.data?.data ?? res.data;
        if (!res.success || !Array.isArray(data)) throw new Error(res.message);
        if (!signal.aborted) setRows(data);
      })
      .catch(err => {
        if (!signal.aborted)
          setError(
            err.response?.data?.message ||
              err.message ||
              'Could not load collections.',
          );
      })
      .finally(() => {
        if (!signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [dates, userId, paymentMethod, refresh]);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Navbar title="Due Collection Report" showBackButton />
      <FlatList
        data={rows}
        contentContainerStyle={{ padding: 14, gap: 12 }}
        refreshing={busy}
        onRefresh={() => setRefresh(n => n + 1)}
        keyExtractor={(row, index) => String(row.userId || index)}
        ListHeaderComponent={
          <View style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {dates.map((date, i) => (
                <Button
                  key={i}
                  style={{ flex: 1 }}
                  compact
                  mode="outlined"
                  icon="calendar"
                  onPress={() => setPick(i)}
                >
                  {format(date, 'dd MMM yyyy')}
                </Button>
              ))}
            </View>
            <Filter
              options={methods}
              value={paymentMethod}
              select={setMethod}
            />
            {!!staff.length && (
              <Filter
                options={[
                  ['', 'All users'],
                  ...staff
                    .filter(u => u._id)
                    .map(u => [u._id, u.name || u.email]),
                ]}
                value={userId}
                select={setUser}
              />
            )}
            {!busy && !error && (
              <Card
                mode="contained"
                style={{ backgroundColor: colors.primaryContainer }}
              >
                <Card.Content>
                  <Text>Total collected</Text>
                  <Text variant="headlineSmall">
                    {money(
                      rows.reduce(
                        (sum, u) => sum + Number(u.totalCollected || 0),
                        0,
                      ),
                    )}
                  </Text>
                </Card.Content>
              </Card>
            )}
          </View>
        }
        ListEmptyComponent={
          busy ? (
            <ActivityIndicator />
          ) : (
            <View>
              <Text>{error || 'No collections for these filters.'}</Text>
              {!!error && (
                <Button onPress={() => setRefresh(n => n + 1)}>Retry</Button>
              )}
            </View>
          )
        }
        renderItem={({ item, index }) => (
          <Card
            mode="outlined"
            onPress={() => setExpanded(expanded === index ? null : index)}
          >
            <Card.Title
              title={item.userName || 'Unassigned'}
              subtitle={String(item.totalPayments || 0) + ' payments'}
              right={() => (
                <Text style={{ marginRight: 12, color: colors.primary }}>
                  {money(item.totalCollected)} {expanded === index ? '⌃' : '⌄'}
                </Text>
              )}
            />
            {expanded === index && (
              <Card.Content>
                {(item.collections || []).map((c, i) => (
                  <View
                    key={i}
                    style={{
                      borderTopWidth: 1,
                      borderColor: colors.outlineVariant,
                      paddingVertical: 10,
                      gap: 3,
                    }}
                  >
                    <Text variant="titleSmall">
                      {c.invoiceNumber} · {money(c.amount)}
                    </Text>
                    <Text>
                      {[c.customerName, c.customerMobile]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    <Text>
                      {c.date && new Date(c.date).toLocaleString('en-IN')} ·{' '}
                      {methods.find(([key]) => key === c.paymentMethod)?.[1] ||
                        c.paymentMethod}
                    </Text>
                    {!!c.note && <Text>{c.note}</Text>}
                  </View>
                ))}
              </Card.Content>
            )}
          </Card>
        )}
      />
      {pick !== null && (
        <DateTimePicker
          mode="date"
          value={dates[pick]}
          minimumDate={pick === 1 ? dates[0] : undefined}
          maximumDate={pick === 0 ? dates[1] : undefined}
          onChange={(event, date) => {
            if (date && event.type !== 'dismissed')
              setDates(dates.map((old, i) => (i === pick ? date : old)));
            setPick(null);
          }}
        />
      )}
    </SafeAreaView>
  );
}
