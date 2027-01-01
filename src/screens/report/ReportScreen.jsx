import { TourTarget } from '../../components/TourTarget';
import { useNavigation } from '@react-navigation/native';
import React, { useMemo } from 'react';
import { View, StyleSheet, FlatList, useWindowDimensions } from 'react-native';
import { Text, useTheme, TouchableRipple } from 'react-native-paper';
import {
  SafeAreaView,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import Navbar from '../../components/Navbar';
import { useAuth } from '../../context/AuthContext';

const allReportData = [
  {
    id: '1',
    title: 'Sales Report',
    description:
      'Sales performance with totals, discounts, and revenue analysis',
    icon: 'chart-line',
    route: 'SalesReport',
  },
  {
    id: '2',
    title: 'Product Report',
    description: 'Product-wise sales performance and stock movement',
    icon: 'package-variant',
    route: 'ProductReport',
  },
  {
    id: '3',
    title: 'Product Wise Sales',
    description: 'Detailed product-wise sales performance and revenue',
    icon: 'chart-box',
    route: 'ProductWiseSalesReport',
  },
  {
    id: '4',
    title: 'Expense Report',
    description: 'Expense analysis and budget tracking',
    icon: 'cash-multiple',
    route: 'ExpenseHeadReport',
  },
  {
    id: '5',
    title: 'GST Report',
    description:
      'GST summary including tax collected, input credits, and filing details',
    icon: 'cash-multiple',
    route: 'GstReport',
  },
  {
    id: '7',
    title: 'Stock Report',
    description: 'Stock movements and batch-wise quantities',
    icon: 'package-variant',
    route: 'StockReport',
  },
  { id: 'expiry', title: 'Expiry Report', description: 'Batch-wise expiry dates, stock and value', icon: 'calendar-clock', route: 'ExpiryReport' },
  {
    id: '8',
    title: 'Profit & Loss Report',
    description: 'Profit and loss analysis for the selected period',
    icon: 'chart-bar',
    route: 'ProfitLossReport',
  },
  {
    id: '9',
    title: 'Purchase Report',
    description: 'Purchase analysis and vendor performance tracking',
    icon: 'package-variant',
    route: 'PurchaseReport',
  },
  {
    id: '10',
    title: 'Creditors Report',
    description: 'Sundry creditors analysis and outstanding tracking',
    icon: 'package-variant',
    route: 'SundryCreditorsReport',
  },
  {
    id: '11',
    title: 'Debtors Report',
    description: 'Sundry debtors analysis and outstanding tracking',
    icon: 'package-variant',
    route: 'SundryDebtorsReport',
  },
  { id: 'due-collection', title: 'Due Collection Report', description: 'Payments collected by staff and customer', route: 'DueCollectionReport' },
  {id: 'cancelled-sales', title: 'Cancelled Sales Report', description: 'Cancelled sales with customer details', route: 'CancelledSalesReport'},
  {id: 'cancelled-purchases', title: 'Cancelled Purchase Report', description: 'Cancelled purchases with vendor details', route: 'CancelledPurchaseReport'},
];

const REPORT_ACCENTS = {
  DueCollectionReport: ['#0F766E', '#E5F5F1', 'hand-coin-outline'],
  ExpiryReport: ['#B45309', '#FFF3E5', 'calendar-clock'],
  CancelledSalesReport: ['#B91C1C', '#FEE2E2', 'cancel'],
  CancelledPurchaseReport: ['#B45309', '#FFF3E5', 'cancel'],
  SalesReport: ['#2563EB', '#EAF1FF', 'chart-line'],
  ProductReport: ['#7C3AED', '#F1EBFF', 'package-variant-closed'],
  ProductWiseSalesReport: ['#2563EB', '#EAF1FF', 'chart-box-outline'],
  ExpenseHeadReport: ['#B45309', '#FFF3E5', 'wallet-outline'],
  GstReport: ['#0F766E', '#E5F5F1', 'file-document-outline'],
  StockReport: ['#7C3AED', '#F1EBFF', 'warehouse'],
  ProfitLossReport: ['#0F766E', '#E5F5F1', 'chart-bar'],
  PurchaseReport: ['#B45309', '#FFF3E5', 'cart-outline'],
  SundryCreditorsReport: ['#7C3AED', '#F1EBFF', 'account-arrow-right-outline'],
  SundryDebtorsReport: ['#2563EB', '#EAF1FF', 'account-arrow-left-outline'],
};

const ReportScreen = () => {
  const theme = useTheme();
  const navigation = useNavigation();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const cardWidth = (width - insets.left - insets.right - 44) / 2;

  const { isPurchaseOrderEnabled } = useAuth();

  const reportData = useMemo(
    () =>
      allReportData.filter(report => {
        // Batch stock remains available even when stock movement tracking is off.
        if (report.route === 'PurchaseReport' || report.route === 'CancelledPurchaseReport') return isPurchaseOrderEnabled;
        return true;
      }),
    [isPurchaseOrderEnabled],
  );

  const renderReportCard = ({ item }) => {
    const [accent, tint, icon] = REPORT_ACCENTS[item.route];
    return (
      <TouchableRipple
        onPress={() => navigation.navigate(item.route)}
        accessibilityRole="button"
        accessibilityLabel={item.title}
        rippleColor={theme.colors.primary + '18'}
        style={[
          styles.card,
          {
            width: cardWidth,
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
          },
        ]}
      >
        <TourTarget hint="Tap a report card to open its filters and results." style={styles.cardContent}>
          <View style={styles.cardTop}>
            <View
              style={[
                styles.iconContainer,
                {
                  backgroundColor: theme.dark
                    ? theme.colors.surfaceVariant
                    : tint,
                },
              ]}
            >
              <Icon
                name={icon}
                size={23}
                color={theme.dark ? theme.colors.onSurface : accent}
              />
            </View>
            <Icon
              name="arrow-top-right"
              size={18}
              color={theme.colors.onSurfaceVariant}
            />
          </View>
          <Text style={[styles.cardTitle, { color: theme.colors.onSurface }]}>
            {item.title}
          </Text>
        </TourTarget>
      </TouchableRipple>
    );
  };

  const renderHeader = () => (
    <TourTarget hint="Choose a report to explore your business figures." style={styles.header}>
      <Text
        variant="bodyMedium"
        style={[styles.subtitle, { color: theme.colors.onSurfaceVariant }]}
      >
        Generate and export detailed business analytics
      </Text>
    </TourTarget>
  );

  return (
    <SafeAreaView
      style={[styles.container, { backgroundColor: theme.colors.background }]}
      edges={['top', 'left', 'right']}
    >
      <Navbar showBackButton title={'Reports'} help="Reports" />

      <FlatList
        data={reportData}
        numColumns={2}
        columnWrapperStyle={styles.gridRow}
        renderItem={renderReportCard}
        keyExtractor={item => item.id}
        ListHeaderComponent={renderHeader}
        contentContainerStyle={[
          styles.listContainer,
          { paddingBottom: Math.max(insets.bottom, 16) + 16 },
        ]}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.divider} />}
      />
    </SafeAreaView>
  );
};

export default ReportScreen;

const styles = StyleSheet.create({
  container: { flex: 1 },
  listContainer: { paddingHorizontal: 16 },
  header: { paddingTop: 2, paddingBottom: 14, paddingHorizontal: 2 },
  subtitle: { fontSize: 12, lineHeight: 18 },
  gridRow: { gap: 12, alignItems: 'stretch' },
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  cardContent: { padding: 14, paddingBottom: 12, flex: 1 },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
  },
  divider: { height: 12 },
});
