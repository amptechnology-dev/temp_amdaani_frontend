import { TourTarget } from '../../components/TourTarget';
import { VoiceSearchbar } from '../../components/VoiceSearch';
import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  FlatList,
  StyleSheet,
  RefreshControl,
  ScrollView,
  useWindowDimensions,
  TouchableOpacity,
} from 'react-native';
import {
  Text,
  Card,
  ActivityIndicator,
  Chip,
  Avatar,
  IconButton,
  useTheme,
  Icon,
} from 'react-native-paper';
import { TabView, SceneMap, TabBar } from 'react-native-tab-view';
import api from '../../utils/api';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { SafeAreaView } from 'react-native-safe-area-context';
import Navbar from '../../components/Navbar';
import { TextSkeleton, TransactionsSkeleton } from '../../components/Skeletons';
import { useNavigation } from '@react-navigation/native';
import ReversePaymentDialog from '../../components/ReversePaymentDialog';
import Toast from 'react-native-toast-message';
dayjs.extend(relativeTime);

const AllTransactions = () => {
  const theme = useTheme();
  const layout = useWindowDimensions();
  const navigation = useNavigation();
  const [paymentToReverse, setPaymentToReverse] = useState(null);

  const [index, setIndex] = useState(0);
  const [routes] = useState([
    { key: 'customers', title: 'Customers' },
    { key: 'vendors', title: 'Vendors' },
    { key: 'expenses', title: 'Expenses' },
  ]);

  // Customer Payments State
  const [customerPayments, setCustomerPayments] = useState([]);
  const [customerLoading, setCustomerLoading] = useState(true);
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [customerFilter, setCustomerFilter] = useState('month');
  const [customerRefreshing, setCustomerRefreshing] = useState(false);

  // Vendor Payments State
  const [vendorPayments, setVendorPayments] = useState([]);
  const [vendorLoading, setVendorLoading] = useState(true);
  const [vendorSearchQuery, setVendorSearchQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState('month');
  const [vendorRefreshing, setVendorRefreshing] = useState(false);

  // Expenses State
  const [expenses, setExpenses] = useState([]);
  const [expenseLoading, setExpenseLoading] = useState(true);
  const [expenseSearchQuery, setExpenseSearchQuery] = useState('');
  const [expenseFilter, setExpenseFilter] = useState('month');
  const [expenseRefreshing, setExpenseRefreshing] = useState(false);

  // Calculate start date based on filter
  const getStartDate = filter => {
    const now = dayjs();
    switch (filter) {
      case 'today':
        return now.startOf('day').format('YYYY-MM-DD');
      case 'week':
        return now.subtract(7, 'day').format('YYYY-MM-DD');
      case 'month':
        return now.subtract(30, 'day').format('YYYY-MM-DD');
      case 'all':
        return now.subtract(10, 'year').format('YYYY-MM-DD');
      default:
        return now.subtract(30, 'day').format('YYYY-MM-DD');
    }
  };

  // Accept filter as param to avoid stale closure; reset loading on each call; send endDate
  const fetchCustomerPayments = async (
    filter = customerFilter,
    preserveOnError = false,
  ) => {
    try {
      setCustomerLoading(true);
      const startDate = getStartDate(filter);
      const endDate = dayjs().format('YYYY-MM-DD');
      const res = await api.get('/invoice/transactions', {
        params: { startDate, endDate },
      });
      if (res.success) {
        setCustomerPayments(res.data || []);
      } else {
        if (!preserveOnError) setCustomerPayments([]);
      }
    } catch (err) {
      console.error(
        'Error fetching customer payments:',
        err?.response?.data || err.message,
      );
      if (!preserveOnError) setCustomerPayments([]);
    } finally {
      setCustomerLoading(false);
    }
  };

  const fetchVendorPayments = async (
    filter = vendorFilter,
    preserveOnError = false,
  ) => {
    try {
      setVendorLoading(true);
      const startDate = getStartDate(filter);
      const endDate = dayjs().format('YYYY-MM-DD');
      const res = await api.get('/purchase/transactions', {
        params: { startDate, endDate },
      });
      console.log('Vendor payments response:', res);
      if (res.success) {
        setVendorPayments(res.data || []);
      } else {
        if (!preserveOnError) setVendorPayments([]);
      }
    } catch (err) {
      console.error(
        'Error fetching vendor payments:',
        err?.response?.data || err.message,
      );
      if (!preserveOnError) setVendorPayments([]);
    } finally {
      setVendorLoading(false);
    }
  };

  // Fetch ALL expense pages once (response is paginated: data.docs / hasNextPage).
  // Date filtering is done on the app side, so changing a chip needs no refetch.
  const fetchExpenses = async () => {
    try {
      setExpenseLoading(true);
      let page = 1;
      let all = [];
      let hasNext = true;
      while (hasNext && page <= 50) {
        const res = await api.get('/expense', {
          params: { page, limit: 100 },
        });
        if (!res?.success) break;
        const docs = res.data?.docs || [];
        all = all.concat(docs);
        hasNext = !!res.data?.hasNextPage;
        page += 1;
      }
      setExpenses(all);
    } catch (err) {
      console.error(
        'Error fetching expenses:',
        err?.response?.data || err.message,
      );
    } finally {
      setExpenseLoading(false);
    }
  };

  useEffect(() => {
    fetchCustomerPayments(customerFilter);
  }, [customerFilter]);

  useEffect(() => {
    fetchVendorPayments(vendorFilter);
  }, [vendorFilter]);

  useEffect(() => {
    fetchExpenses();
  }, []);

  const onCustomerRefresh = async () => {
    setCustomerRefreshing(true);
    await fetchCustomerPayments(customerFilter);
    setCustomerRefreshing(false);
  };

  const onVendorRefresh = async () => {
    setVendorRefreshing(true);
    await fetchVendorPayments(vendorFilter);
    setVendorRefreshing(false);
  };

  const onExpenseRefresh = async () => {
    setExpenseRefreshing(true);
    await fetchExpenses();
    setExpenseRefreshing(false);
  };

  // Process payments for customers
  const processCustomerPayments = (payments, searchQuery) => {
    return payments
      .filter(item => {
        const searchText = searchQuery.trim().toLowerCase();
        const invoiceNum = item.invoice?.invoiceNumber || '';
        return invoiceNum.toLowerCase().includes(searchText);
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  };

  // Process payments for vendors
  const processVendorPayments = (payments, searchQuery) => {
    return payments
      .filter(item => {
        const searchText = searchQuery.trim().toLowerCase();
        const purchaseId = item.purchase?._id || '';
        const vendorName = item.purchase?.vendorName || '';
        const invoiceNumber = item.purchase?.invoiceNumber || '';
        return (
          purchaseId.toLowerCase().includes(searchText) ||
          vendorName.toLowerCase().includes(searchText) ||
          invoiceNumber.toLowerCase().includes(searchText)
        );
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  };

  // Expense head can be an array of { _id, name }
  const getExpenseHeadName = item => {
    const head = item?.head;
    if (Array.isArray(head)) {
      return head
        .map(h => h?.name)
        .filter(Boolean)
        .join(', ');
    }
    return head?.name || '';
  };

  // Process expenses: date filter + search + newest first
  const processExpenses = (list, searchQuery, filter) => {
    const start = dayjs(getStartDate(filter)).startOf('day');
    const end = dayjs().endOf('day');
    const searchText = searchQuery.trim().toLowerCase();

    return list
      .filter(item => {
        const d = dayjs(item.date || item.createdAt);
        if (d.isBefore(start) || d.isAfter(end)) return false;
        if (!searchText) return true;
        return [
          getExpenseHeadName(item),
          item.paidTo,
          item.notes,
          item.invoiceRef,
          item.paymentMethod,
        ].some(v =>
          String(v || '')
            .toLowerCase()
            .includes(searchText),
        );
      })
      .sort(
        (a, b) =>
          new Date(b.date || b.createdAt) - new Date(a.date || a.createdAt) ||
          new Date(b.createdAt) - new Date(a.createdAt),
      );
  };

  const processedCustomerPayments = useMemo(
    () => processCustomerPayments(customerPayments, customerSearchQuery),
    [customerPayments, customerSearchQuery],
  );

  const processedVendorPayments = useMemo(
    () => processVendorPayments(vendorPayments, vendorSearchQuery),
    [vendorPayments, vendorSearchQuery],
  );

  const processedExpenses = useMemo(
    () => processExpenses(expenses, expenseSearchQuery, expenseFilter),
    [expenses, expenseSearchQuery, expenseFilter],
  );

  // Get payment method icon
  const getPaymentMethodIcon = method => {
    switch (method?.toLowerCase()) {
      case 'card':
        return 'credit-card';
      case 'upi':
        return 'cellphone';
      case 'bank transfer':
      case 'bank_transfer':
        return 'bank';
      case 'cash':
        return 'cash';
      case 'cheque':
        return 'checkbook';
      default:
        return 'wallet';
    }
  };

  // Get status config
  const getStatusConfig = status => {
    switch (status?.toLowerCase()) {
      case 'completed':
        return {
          color: theme.colors.success,
          backgroundColor: theme.colors.successContainer,
          textColor: theme.colors.onSuccessContainer,
        };
      case 'pending':
        return {
          color: theme.colors.warning,
          backgroundColor: theme.colors.warningContainer,
          textColor: theme.colors.onWarningContainer,
        };
      case 'failed':
        return {
          color: theme.colors.error,
          backgroundColor: theme.colors.errorContainer,
          textColor: theme.colors.onErrorContainer,
        };
      default:
        return {
          color: theme.colors.outline,
          backgroundColor: theme.colors.surfaceVariant,
          textColor: theme.colors.onSurfaceVariant,
        };
    }
  };

  // Format amount
  const formatAmount = amount => {
    return `₹${Number(amount).toLocaleString('en-IN')}`;
  };

  // Calculate totals
  const customerTotal = useMemo(() => {
    return processedCustomerPayments
      .filter(item => item.status !== 'cancelled')
      .reduce((sum, item) => sum + (item.amount || 0), 0);
  }, [processedCustomerPayments]);

  const vendorTotal = useMemo(() => {
    return processedVendorPayments
      .filter(item => item.status !== 'cancelled')
      .reduce((sum, item) => sum + (item.amount || 0), 0);
  }, [processedVendorPayments]);

  const expenseTotal = useMemo(() => {
    return processedExpenses.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    );
  }, [processedExpenses]);

  // Calculate transaction counts
  const customerCount = useMemo(
    () =>
      processedCustomerPayments.filter(item => item.status !== 'cancelled')
        .length,
    [processedCustomerPayments],
  );

  const vendorCount = useMemo(
    () =>
      processedVendorPayments.filter(item => item.status !== 'cancelled')
        .length,
    [processedVendorPayments],
  );

  const expenseCount = processedExpenses.length;

  const styles = createStyles(theme);

  // Render Payment Card for Customers
  const renderCustomerPaymentCard = item => {
    const statusConfig = getStatusConfig(item.status);
    return (
      <Card
        onPress={() =>
          navigation.navigate('InvoiceDetail', {
            invoiceId: item.invoice?._id,
          })
        }
        mode="contained"
        style={styles.paymentCard}
      >
        <Card.Content style={styles.cardContent}>
          <View style={styles.cardRow}>
            <Avatar.Icon
              size={32}
              icon={getPaymentMethodIcon(item.paymentMethod)}
              style={[
                styles.avatar,
                { backgroundColor: theme.colors.primaryContainer },
              ]}
              color={theme.colors.onPrimaryContainer}
            />

            <View style={styles.detailsContainer}>
              <View style={styles.detailsRow}>
                <Text
                  variant="bodyMedium"
                  numberOfLines={1}
                  style={[
                    styles.invoiceNumber,
                    { color: theme.colors.onSurface },
                  ]}
                >
                  {item.invoice?.invoiceNumber || 'N/A'}
                </Text>
                <TourTarget hint="Review the amount for this entry." style={styles.amountContainer}>
                  <IconButton
                    icon="arrow-down"
                    size={14}
                    iconColor={theme.colors.primary}
                    style={styles.arrowIcon}
                  />
                  <Text
                    variant="bodyLarge"
                    style={[styles.amount, { color: theme.colors.primary }]}
                  >
                    {formatAmount(item.amount)}
                  </Text>
                  {item.status?.toLowerCase() === 'completed' && !!item._id && (
                    <IconButton
                      icon="delete-outline"
                      size={20}
                      iconColor={theme.colors.error}
                      style={styles.reverseIcon}
                      accessibilityLabel={`Reverse payment for ${
                        item.invoice?.invoiceNumber || 'invoice'
                      }`}
                      onPress={event => {
                        event.stopPropagation();
                        setPaymentToReverse({ payment: item, type: 'invoice' });
                      }}
                    />
                  )}
                </TourTarget>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaLeft}>
                  <Text
                    variant="bodySmall"
                    style={[
                      styles.paymentMethod,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                    numberOfLines={1}
                  >
                    {item.paymentMethod}
                  </Text>
                  <Text
                    variant="bodySmall"
                    style={[styles.timeText, { color: theme.colors.outline }]}
                  >
                    {dayjs(item.createdAt).fromNow()}
                  </Text>
                </View>

                {item.status !== 'completed' && (
                  <View
                    style={[
                      styles.statusChip,
                      {
                        backgroundColor: statusConfig.backgroundColor,
                        borderColor: statusConfig.color,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: statusConfig.textColor },
                      ]}
                    >
                      {item.status?.toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        </Card.Content>
      </Card>
    );
  };

  // Render Payment Card for Vendors
  const renderVendorPaymentCard = item => {
    const statusConfig = getStatusConfig(item.status);
    return (
      <Card
        onPress={() =>
          navigation.navigate('PurchaseDetail', {
            purchaseId: item.purchase?._id,
          })
        }
        mode="contained"
        style={styles.paymentCard}
      >
        <Card.Content style={styles.cardContent}>
          <View style={styles.cardRow}>
            <Avatar.Icon
              size={28}
              icon={getPaymentMethodIcon(item.paymentMethod)}
              style={[styles.avatar]}
              color={theme.colors.onErrorContainer}
            />

            <View style={styles.detailsContainer}>
              <View style={styles.detailsRow}>
                <View style={styles.vendorInfo}>
                  <Text
                    variant="bodyMedium"
                    numberOfLines={1}
                    style={[
                      styles.invoiceNumber,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    {item.purchase?.vendorName || 'N/A'}
                  </Text>
                </View>
                <TourTarget hint="Check the supplier bill amount." style={styles.amountContainer}>
                  <IconButton
                    icon="arrow-up"
                    size={14}
                    iconColor={theme.colors.primary}
                    style={styles.arrowIcon}
                  />
                  <Text
                    variant="bodyLarge"
                    style={[styles.amount, { color: theme.colors.primary }]}
                  >
                    {formatAmount(item.amount)}
                  </Text>
                  {item.status?.toLowerCase() === 'completed' && !!item._id && (
                    <IconButton
                      icon="delete-outline"
                      size={20}
                      iconColor={theme.colors.error}
                      style={styles.reverseIcon}
                      accessibilityLabel={`Reverse payment for ${
                        item.purchase?.invoiceNumber || 'purchase'
                      }`}
                      onPress={event => {
                        event.stopPropagation();
                        setPaymentToReverse({
                          payment: item,
                          type: 'purchase',
                        });
                      }}
                    />
                  )}
                </TourTarget>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaLeft}>
                  <Text
                    variant="bodySmall"
                    style={{ color: theme.colors.primary }}
                  >
                    {item.purchase?.invoiceNumber || 'N/A'}
                  </Text>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Text
                      variant="bodySmall"
                      style={[
                        styles.paymentMethod,
                        { color: theme.colors.onSurfaceVariant },
                      ]}
                      numberOfLines={1}
                    >
                      {item.paymentMethod}
                    </Text>
                    <Text
                      variant="bodySmall"
                      style={[styles.timeText, { color: theme.colors.outline }]}
                    >
                      {dayjs(item.createdAt).fromNow()}
                    </Text>
                  </View>
                </View>

                {item.status !== 'completed' && (
                  <View
                    style={[
                      styles.statusChip,
                      {
                        backgroundColor: statusConfig.backgroundColor,
                        borderColor: statusConfig.color,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: statusConfig.textColor },
                      ]}
                    >
                      {item.status?.toUpperCase()}
                    </Text>
                  </View>
                )}
              </View>
            </View>
          </View>
        </Card.Content>
      </Card>
    );
  };

  // Render Expense Card
  const renderExpenseCard = item => {
    const headName = getExpenseHeadName(item) || 'Expense';
    const noteText = [
      item.invoiceRef ? `#${item.invoiceRef}` : '',
      item.notes || '',
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <Card mode="contained" style={styles.paymentCard}>
        <Card.Content style={styles.cardContent}>
          <View style={styles.cardRow}>
            <Avatar.Icon
              size={32}
              icon={getPaymentMethodIcon(item.paymentMethod)}
              style={[
                styles.avatar,
                { backgroundColor: theme.colors.errorContainer },
              ]}
              color={theme.colors.onErrorContainer}
            />

            <View style={styles.detailsContainer}>
              <View style={styles.detailsRow}>
                <View style={styles.vendorInfo}>
                  <Text
                    variant="bodyMedium"
                    numberOfLines={1}
                    style={[
                      styles.invoiceNumber,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    {headName}
                  </Text>
                  {!!item.paidTo && (
                    <Text
                      variant="bodySmall"
                      numberOfLines={1}
                      style={{ color: theme.colors.onSurfaceVariant }}
                    >
                      {item.paidTo}
                    </Text>
                  )}
                </View>
                <View style={styles.amountContainer}>
                  <IconButton
                    icon="arrow-up"
                    size={14}
                    iconColor={theme.colors.error}
                    style={styles.arrowIcon}
                  />
                  <Text
                    variant="bodyLarge"
                    style={[styles.amount, { color: theme.colors.error }]}
                  >
                    {formatAmount(item.amount)}
                  </Text>
                </View>
              </View>

              <View style={styles.metaRow}>
                <View style={styles.metaLeft}>
                  <Text
                    variant="bodySmall"
                    style={[
                      styles.paymentMethod,
                      { color: theme.colors.onSurfaceVariant },
                    ]}
                    numberOfLines={1}
                  >
                    {item.paymentMethod}
                  </Text>
                  <Text
                    variant="bodySmall"
                    style={[styles.timeText, { color: theme.colors.outline }]}
                  >
                    {dayjs(item.date || item.createdAt).format('DD MMM YYYY')}
                  </Text>
                </View>
              </View>

              {!!noteText && (
                <Text
                  variant="bodySmall"
                  numberOfLines={1}
                  style={[styles.expenseNote, { color: theme.colors.outline }]}
                >
                  {noteText}
                </Text>
              )}
            </View>
          </View>
        </Card.Content>
      </Card>
    );
  };

  // Render Overview Header Card  (type: 'customer' | 'vendor' | 'expense')
  const renderOverviewHeader = (type = 'customer') => {
    const config = {
      customer: {
        loading: customerLoading,
        total: customerTotal,
        count: customerCount,
        title: 'Amount Received',
        subtitle: 'Total received from customers',
        icon: 'arrow-down',
        color: theme.colors.primary,
        onColor: theme.colors.onPrimary,
      },
      vendor: {
        loading: vendorLoading,
        total: vendorTotal,
        count: vendorCount,
        title: 'Amount Paid',
        subtitle: 'Total paid to vendors',
        icon: 'arrow-up',
        color: theme.colors.primary,
        onColor: theme.colors.onPrimary,
      },
      expense: {
        loading: expenseLoading,
        total: expenseTotal,
        count: expenseCount,
        title: 'Total Expenses',
        subtitle: 'Total spent on expenses',
        icon: 'wallet-outline',
        color: theme.colors.error,
        onColor: theme.colors.onError,
      },
    }[type];

    const { loading, total, count, title, subtitle, icon, color, onColor } =
      config;

    return (
      <Card style={styles.overviewCard}>
        <Card.Content style={styles.overviewContent}>
          <View style={styles.overviewIconContainer}>
            <Avatar.Icon
              size={44}
              icon={icon}
              style={[styles.overviewIcon, { backgroundColor: color }]}
              color={onColor}
            />
          </View>

          <View style={styles.overviewTextContainer}>
            <Text variant="titleMedium" style={styles.overviewTitle}>
              {title}
            </Text>
            <Text variant="bodyMedium" style={styles.overviewSubtitle}>
              {subtitle}
            </Text>
          </View>

          <TourTarget hint="Check totals for the selected transactions." style={styles.overviewStats}>
            {loading ? (
              <TextSkeleton width={70} />
            ) : (
              <>
                <Text
                  variant="headlineSmall"
                  style={[styles.overviewAmount, { color }]}
                >
                  {formatAmount(total)}
                </Text>
                <Text variant="bodySmall" style={styles.overviewCount}>
                  {count} transaction{count !== 1 ? 's' : ''}
                </Text>
              </>
            )}
          </TourTarget>
        </Card.Content>
      </Card>
    );
  };

  // Render Filter Chips
  const renderFilterChips = (filter, setFilter, loading) => (
    <TourTarget hint="Narrow the current list with these filters." style={styles.chipContainer}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {[
          { key: 'today', label: 'Today' },
          { key: 'week', label: 'This Week' },
          { key: 'month', label: 'This Month' },
          { key: 'all', label: 'All Time' },
        ].map(({ key, label }) => (
          <Chip
            key={key}
            selected={filter === key}
            onPress={loading ? undefined : () => setFilter(key)}
            mode={filter === key ? 'flat' : 'outlined'}
            style={[styles.chip, loading && { opacity: 0.7 }]}
            textStyle={styles.chipText}
            showSelectedOverlay
            disabled={loading}
          >
            {label}
          </Chip>
        ))}
      </ScrollView>
    </TourTarget>
  );

  // Render Loading State
  const renderLoadingState = () => <TransactionsSkeleton count={5} />;

  // Render Empty State  (type: 'customer' | 'vendor' | 'expense')
  const renderEmptyState = (searchQuery, filter, type = 'customer') => {
    const iconName =
      type === 'vendor'
        ? 'arrow-up-bold'
        : type === 'expense'
        ? 'wallet-outline'
        : 'arrow-down-bold';
    const noun =
      type === 'vendor'
        ? 'payments'
        : type === 'expense'
        ? 'expenses'
        : 'receipts';
    const detail =
      type === 'vendor'
        ? 'payments made'
        : type === 'expense'
        ? 'expenses recorded'
        : 'payments received';

    return (
      <View style={styles.emptyContainer}>
        <Avatar.Icon
          icon={iconName}
          size={64}
          style={[
            styles.emptyIcon,
            { backgroundColor: theme.colors.surfaceVariant },
          ]}
          color={theme.colors.onSurfaceVariant}
        />
        <Text
          variant="titleMedium"
          style={[styles.emptyTitle, { color: theme.colors.onSurfaceVariant }]}
        >
          No {noun} found
        </Text>
        <Text
          variant="bodyMedium"
          style={[styles.emptyText, { color: theme.colors.outline }]}
        >
          {searchQuery
            ? 'Try adjusting your search terms'
            : `No ${detail} in the ${filter} period`}
        </Text>
      </View>
    );
  };

  // Customer Tab — defined inside component so it captures updated state
  const CustomersRoute = () => (
    <View style={styles.tabContent}>
      <VoiceSearchbar
        placeholder="Search invoices..."
        value={customerSearchQuery}
        onChangeText={setCustomerSearchQuery}
        style={styles.search}
        mode="bar"
        iconColor={theme.colors.onSurfaceVariant}
        inputStyle={{ color: theme.colors.onSurface }}
        placeholderTextColor={theme.colors.onSurfaceVariant}
        right={props =>
          customerSearchQuery ? (
            <IconButton
              {...props}
              icon="close"
              onPress={() => setCustomerSearchQuery('')}
              iconColor={theme.colors.onSurfaceVariant}
            />
          ) : null
        }
        editable={!customerLoading}
      />

      {renderFilterChips(customerFilter, setCustomerFilter, customerLoading)}

      {renderOverviewHeader('customer')}

      {customerLoading ? (
        renderLoadingState()
      ) : (
        <FlatList
          data={processedCustomerPayments}
          keyExtractor={item => item._id}
          refreshControl={
            <RefreshControl
              refreshing={customerRefreshing}
              onRefresh={onCustomerRefresh}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => renderCustomerPaymentCard(item)}
          ListEmptyComponent={renderEmptyState(
            customerSearchQuery,
            customerFilter,
            'customer',
          )}
          contentContainerStyle={[
            processedCustomerPayments.length === 0 && styles.emptyList,
            styles.listContent,
          ]}
        />
      )}
    </View>
  );

  // Vendors Tab
  const VendorsRoute = () => (
    <View style={styles.tabContent}>
      <VoiceSearchbar
        placeholder="Search vendor / invoice..."
        value={vendorSearchQuery}
        onChangeText={setVendorSearchQuery}
        style={styles.search}
        mode="bar"
        iconColor={theme.colors.onSurfaceVariant}
        inputStyle={{ color: theme.colors.onSurface }}
        placeholderTextColor={theme.colors.onSurfaceVariant}
        right={props =>
          vendorSearchQuery ? (
            <IconButton
              {...props}
              icon="close"
              onPress={() => setVendorSearchQuery('')}
              iconColor={theme.colors.onSurfaceVariant}
            />
          ) : null
        }
        editable={!vendorLoading}
      />

      {renderFilterChips(vendorFilter, setVendorFilter, vendorLoading)}

      {renderOverviewHeader('vendor')}

      {vendorLoading ? (
        renderLoadingState()
      ) : (
        <FlatList
          data={processedVendorPayments}
          keyExtractor={item => item._id}
          refreshControl={
            <RefreshControl
              refreshing={vendorRefreshing}
              onRefresh={onVendorRefresh}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => renderVendorPaymentCard(item)}
          ListEmptyComponent={renderEmptyState(
            vendorSearchQuery,
            vendorFilter,
            'vendor',
          )}
          contentContainerStyle={[
            processedVendorPayments.length === 0 && styles.emptyList,
            styles.listContent,
          ]}
        />
      )}
    </View>
  );

  // Expenses Tab
  const ExpensesRoute = () => (
    <View style={styles.tabContent}>
      <VoiceSearchbar
        placeholder="Search head, paid to, notes, ref..."
        value={expenseSearchQuery}
        onChangeText={setExpenseSearchQuery}
        style={styles.search}
        mode="bar"
        iconColor={theme.colors.onSurfaceVariant}
        inputStyle={{ color: theme.colors.onSurface }}
        placeholderTextColor={theme.colors.onSurfaceVariant}
        right={props =>
          expenseSearchQuery ? (
            <IconButton
              {...props}
              icon="close"
              onPress={() => setExpenseSearchQuery('')}
              iconColor={theme.colors.onSurfaceVariant}
            />
          ) : null
        }
        editable={!expenseLoading}
      />

      {renderFilterChips(expenseFilter, setExpenseFilter, expenseLoading)}

      {renderOverviewHeader('expense')}

      {expenseLoading ? (
        renderLoadingState()
      ) : (
        <FlatList
          data={processedExpenses}
          keyExtractor={item => item._id}
          refreshControl={
            <RefreshControl
              refreshing={expenseRefreshing}
              onRefresh={onExpenseRefresh}
              colors={[theme.colors.primary]}
              tintColor={theme.colors.primary}
            />
          }
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => renderExpenseCard(item)}
          ListEmptyComponent={renderEmptyState(
            expenseSearchQuery,
            expenseFilter,
            'expense',
          )}
          contentContainerStyle={[
            processedExpenses.length === 0 && styles.emptyList,
            styles.listContent,
          ]}
        />
      )}
    </View>
  );

  // renderScene uses useMemo to prevent unnecessary re-creation
  const renderScene = useMemo(
    () =>
      SceneMap({
        customers: CustomersRoute,
        vendors: VendorsRoute,
        expenses: ExpensesRoute,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      customerPayments,
      vendorPayments,
      expenses,
      customerLoading,
      vendorLoading,
      expenseLoading,
      customerSearchQuery,
      vendorSearchQuery,
      expenseSearchQuery,
      customerFilter,
      vendorFilter,
      expenseFilter,
      customerRefreshing,
      vendorRefreshing,
      expenseRefreshing,
    ],
  );

  const renderTabBar = props => {
    const { navigationState } = props;

    const getTabMeta = key => {
      switch (key) {
        case 'vendors':
          return { icon: 'arrow-up-bold', count: vendorCount };
        case 'expenses':
          return { icon: 'wallet-outline', count: expenseCount };
        default:
          return { icon: 'arrow-down-bold', count: customerCount };
      }
    };

    return (
      <View
        style={[
          styles.tabBarContainer,
          { backgroundColor: theme.colors.background },
        ]}
      >
        <TourTarget hint="Switch between transaction types here."
          style={[
            styles.segmentedControl,
            { backgroundColor: theme.colors.background },
          ]}
        >
          {props.navigationState.routes.map((route, i) => {
            const isActive = i === navigationState.index;
            const { icon, count } = getTabMeta(route.key);

            return (
              <TouchableOpacity
                key={route.key}
                style={[
                  styles.segment,
                  {
                    backgroundColor: isActive
                      ? theme.colors.primary
                      : theme.colors.primaryContainer,
                  },
                ]}
                onPress={() => props.jumpTo(route.key)}
                activeOpacity={0.8}
              >
                <View style={styles.segmentContent}>
                  <Icon
                    source={icon}
                    size={16}
                    color={isActive ? '#fff' : theme.colors.onSurfaceVariant}
                  />
                  <Text
                    variant="labelLarge"
                    numberOfLines={1}
                    style={[
                      styles.segmentText,
                      {
                        color: isActive
                          ? '#fff'
                          : theme.colors.onSurfaceVariant,
                      },
                    ]}
                  >
                    {route.title}
                  </Text>
                  {/* Count badge on tab */}
                  {count > 0 && (
                    <View
                      style={[
                        styles.countBadge,
                        {
                          backgroundColor: isActive
                            ? 'rgba(255,255,255,0.25)'
                            : theme.colors.primary,
                        },
                      ]}
                    >
                      <Text style={[styles.countText, { color: '#fff' }]}>
                        {count > 99 ? '99+' : count}
                      </Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          })}
        </TourTarget>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <Navbar title="All Transactions" />
      {paymentToReverse && (
        <ReversePaymentDialog
          key={`${paymentToReverse.type}-${paymentToReverse.payment._id}`}
          payment={paymentToReverse.payment}
          paymentType={paymentToReverse.type}
          onClose={() => setPaymentToReverse(null)}
          onSuccess={data => {
            const paymentId = paymentToReverse.payment._id;
            const documentKey = paymentToReverse.type;
            const isVendor = documentKey === 'purchase';
            const setPayments = isVendor
              ? setVendorPayments
              : setCustomerPayments;
            setPayments(current =>
              current.map(payment => {
                const updated =
                  payment._id === paymentId
                    ? {
                        ...payment,
                        ...data?.payment,
                        status: 'cancelled',
                        [documentKey]: payment[documentKey],
                      }
                    : payment;
                return data?.[documentKey]?._id === updated[documentKey]?._id
                  ? {
                      ...updated,
                      [documentKey]: {
                        ...updated[documentKey],
                        ...data[documentKey],
                      },
                    }
                  : updated;
              }),
            );
            setPaymentToReverse(null);
            Toast.show({
              type: 'success',
              text1: 'Payment reversed successfully',
            });
            if (isVendor) {
              fetchVendorPayments(vendorFilter, true);
            } else {
              fetchCustomerPayments(customerFilter, true);
            }
          }}
        />
      )}
      <TabView
        navigationState={{ index, routes }}
        renderScene={renderScene}
        renderTabBar={renderTabBar}
        onIndexChange={setIndex}
        initialLayout={{ width: layout.width }}
        style={styles.tabView}
        lazy // Only render tab when first visited
      />
    </SafeAreaView>
  );
};

const createStyles = theme =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    tabView: {
      backgroundColor: theme.colors.background,
    },
    tabContent: {
      flex: 1,
      backgroundColor: theme.colors.background,
    },
    overviewCard: {
      marginHorizontal: 16,
      marginVertical: 12,
      borderRadius: 16,
      backgroundColor: theme.colors.surface,
      elevation: 2,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 8,
    },
    overviewContent: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 16,
      paddingHorizontal: 20,
    },
    overviewIconContainer: {
      marginRight: 16,
    },
    overviewIcon: {
      backgroundColor: theme.colors.primary,
    },
    overviewTextContainer: {
      flex: 1,
    },
    overviewTitle: {
      fontWeight: '700',
      color: theme.colors.onSurface,
      marginBottom: 2,
    },
    overviewSubtitle: {
      color: theme.colors.onSurfaceVariant,
      fontSize: 12,
    },
    overviewStats: {
      alignItems: 'flex-end',
    },
    overviewAmount: {
      fontWeight: '700',
      marginBottom: 2,
    },
    overviewCount: {
      color: theme.colors.onSurfaceVariant,
      fontSize: 12,
    },
    search: {
      marginHorizontal: 16,
      marginVertical: 12,
      borderRadius: 12,
      backgroundColor: theme.colors.surface,
      elevation: 1,
    },
    chipContainer: {
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    chip: {
      marginRight: 8,
      borderWidth: 1,
      height: 32,
    },
    chipText: {
      fontSize: 12,
      fontWeight: '600',
    },
    paymentCard: {
      marginHorizontal: 16,
      marginBottom: 8,
      borderRadius: 12,
      backgroundColor: theme.colors.surface,
      elevation: 1,
    },
    cardContent: {
      paddingVertical: 12,
      paddingHorizontal: 16,
    },
    cardRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
    },
    avatar: {
      marginRight: 12,
      alignSelf: 'center',
      backgroundColor: 'transparent',
    },
    detailsContainer: {
      flex: 1,
    },
    detailsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      marginBottom: 6,
    },
    vendorInfo: {
      flex: 1,
      marginRight: 8,
    },
    vendorLabel: {
      fontSize: 11,
      marginBottom: 2,
    },
    invoiceNumber: {
      fontWeight: '600',
      fontSize: 14,
    },
    amountContainer: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    arrowIcon: {
      margin: 0,
      padding: 0,
      marginRight: 2,
    },
    reverseIcon: {
      margin: 0,
      marginLeft: 4,
    },
    amount: {
      fontWeight: '700',
      fontSize: 15,
    },
    metaRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    metaLeft: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      flex: 1,
      gap: 12,
    },
    paymentMethod: {
      textTransform: 'capitalize',
      fontSize: 12,
    },
    timeText: {
      fontSize: 12,
    },
    expenseNote: {
      fontSize: 11,
      fontStyle: 'italic',
      marginTop: 4,
    },
    statusChip: {
      height: 20,
      paddingHorizontal: 6,
      borderRadius: 10,
      borderWidth: 1,
      justifyContent: 'center',
      alignItems: 'center',
      marginLeft: 8,
    },
    statusText: {
      fontSize: 9,
      fontWeight: '700',
    },
    loadingContainer: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingVertical: 40,
    },
    loadingText: {
      marginTop: 12,
      color: theme.colors.onSurfaceVariant,
    },
    emptyContainer: {
      alignItems: 'center',
      justifyContent: 'center',
      paddingVertical: 40,
      paddingHorizontal: 20,
    },
    emptyIcon: {
      marginBottom: 16,
    },
    emptyTitle: {
      marginBottom: 8,
      fontWeight: '600',
      textAlign: 'center',
    },
    emptyText: {
      textAlign: 'center',
      maxWidth: 300,
      lineHeight: 20,
    },
    emptyList: {
      flexGrow: 1,
    },
    listContent: {
      paddingBottom: 20,
      paddingTop: 4,
    },
    tabBarContainer: {
      paddingHorizontal: 16,
      paddingVertical: 4,
    },
    segmentedControl: {
      flexDirection: 'row',
      borderRadius: 12,
      padding: 4,
      gap: 6,
    },
    segment: {
      flex: 1,
      paddingVertical: 10,
      paddingHorizontal: 6,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentContent: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    segmentText: {
      fontSize: 13,
      fontWeight: '600',
    },
    countBadge: {
      height: 20,
      minWidth: 20,
      paddingHorizontal: 4,
      justifyContent: 'center',
      alignItems: 'center',
      borderRadius: 10,
    },
    countText: {
      fontSize: 9,
      fontWeight: '700',
    },
  });

export default AllTransactions;