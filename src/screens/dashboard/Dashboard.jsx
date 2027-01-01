import Reanimated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { openInvoice } from '../../hooks/useInvoiceDocument';
import { TourTarget } from '../../components/TourTarget';
import GraphLoader from '../../components/GraphLoader';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  View,
  InteractionManager,
  StyleSheet,
  Dimensions,
  RefreshControl,
  BackHandler,
  ToastAndroid,
  TouchableOpacity,
  Pressable,
  StatusBar,
  Animated,
  AppState,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Text,
  Card,
  useTheme,
  ActivityIndicator,
  Divider,
  Surface,
  IconButton,
  Chip,
  Icon as PeperIcon,
} from 'react-native-paper';
import { format, subMonths, isSameMonth, formatDistanceToNow } from 'date-fns';
import { BarChart, PieChart, LineChart } from 'react-native-gifted-charts';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import currency from 'currency.js';
import { ListSkeleton, MetricCardSkeleton } from '../../components/Skeletons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import CarouselSlider from '../../components/CarouselSlider';
import { useDashboardData } from '../../hooks/useDashboardData';
import Toast from 'react-native-toast-message';
import { useAuth, permissions } from '../../context/AuthContext';
import Svg, {
  Defs,
  LinearGradient as SvgGradient,
  Path,
  Stop,
} from 'react-native-svg';
import LinearGradient from 'react-native-linear-gradient';
import { useHeaderHeight } from '@react-navigation/elements';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const chartWidth = screenWidth - 80; // Increased padding for better containment
const chartPadding = 40; // Internal padding for charts

// Helper function to calculate amount after discount
// Helper function to calculate amount after discount
const getNetAmount = inv => Number(inv.grandTotal || 0);

const BANNER_KEY = 'dashboardBannerClosedAt';
const BANNER_HIDE_MS = 30 * 60 * 1000;

const Dashboard = () => {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const headerHeight = useHeaderHeight();
  const { hasPermission, isPurchaseOrderEnabled } = useAuth();

  const goWithPermission = (perm, screen, msg) => {
    if (hasPermission(perm)) {
      navigation.navigate(screen);
    } else {
      Toast.show({
        type: 'error',
        text1: 'Permission Denied',
        text2: msg,
      });
    }
  };

  const quickActions = [
    {
      key: 'wallet',
      label: 'AI\nWallet',
      icon: 'wallet',
      color: '#1766D6',
      onPress: () => navigation.navigate('AIWallet'),
    },
    {
      key: 'invoice',
      label: 'Create\nInvoice',
      icon: 'receipt',
      color: '#0984E3',
      onPress: () =>
        goWithPermission(
          permissions.CAN_CREATE_INVOICES,
          'NewSale',
          'You do not have permission to create invoices.',
        ),
    },
    {
      key: 'item',
      label: 'Create\nItem',
      icon: 'package-variant',
      color: '#FD9644',
      onPress: () =>
        goWithPermission(
          permissions.CAN_MANAGE_PRODUCTS,
          'AddItem',
          'You do not have permission to create items.',
        ),
    },
    isPurchaseOrderEnabled
      ? {
          key: 'purchase',
          label: 'Create\nPurchase',
          icon: 'cart-plus',
          color: '#E84393',
          onPress: () =>
            goWithPermission(
              permissions.CAN_CREATE_PURCHASES,
              'Purchase',
              'You do not have permission to create purchase orders.',
            ),
        }
      : {
          key: 'customer',
          label: 'Create\nCustomer',
          icon: 'account-plus',
          color: '#00B894',
          onPress: () => navigation.navigate('AddParty'),
        },
    {
      key: 'report',
      label: 'View\nReport',
      icon: 'file-chart',
      color: '#6C5CE7',
      onPress: () => navigation.navigate('Report'),
    },
  ];
  const scrollY = useRef(new Animated.Value(0)).current;
  const bannerH = 100 + headerHeight;

  // banner shows behind the status bar while Dashboard is focused
  useFocusEffect(
    useCallback(() => {
      StatusBar.setBackgroundColor(theme.colors.primary);
      StatusBar.setBarStyle('light-content');
      return () => {
        StatusBar.setBackgroundColor(theme.colors.surface);
        StatusBar.setBarStyle(theme.dark ? 'light-content' : 'dark-content');
      };
    }, [theme]),
  );

  const {
    invoicesData,
    products,
    dueSummary,
    receivedSummary,
    loading,
    refreshing,
    refresh,
  } = useDashboardData();
  const [moreSales, setMoreSales] = useState(false);
  const salesHeight = useSharedValue(0);
  const salesProgress = useSharedValue(0);
  const revealStyle = useAnimatedStyle(() => ({
    height: salesHeight.value * salesProgress.value,
  }));
  const salesRowStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -12 * (1 - salesProgress.value) },
      { scale: 0.96 + 0.04 * salesProgress.value },
    ],
  }));
  const arrowStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: salesProgress.value * 180 + 'deg' }],
  }));
  const toggleSales = () => {
    salesProgress.value = withTiming(moreSales ? 0 : 1, {
      duration: moreSales ? 300 : 380,
      easing: Easing.bezier(0.22, 0.75, 0.22, 1),
    });
    setMoreSales(!moreSales);
  };
  const [bannerMinimized, setBannerMinimized] = useState(false);
  const minimizedRef = useRef(false);

  useEffect(() => {
    const checkBanner = async () => {
      try {
        const savedAt = await AsyncStorage.getItem(BANNER_KEY);
        const minimized =
          !!savedAt && Date.now() - Number(savedAt) < BANNER_HIDE_MS;
        if (savedAt && !minimized) await AsyncStorage.removeItem(BANNER_KEY);
        minimizedRef.current = minimized;
        setBannerMinimized(minimized);
      } catch {}
    };
    checkBanner();

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') checkBanner();
      if (state === 'background' && minimizedRef.current) {
        AsyncStorage.setItem(BANNER_KEY, String(Date.now())).catch(() => {});
      }
    });
    return () => sub.remove();
  }, []);

  const toggleBanner = () => {
    const next = !minimizedRef.current;
    minimizedRef.current = next;
    setBannerMinimized(next);
    (next
      ? AsyncStorage.setItem(BANNER_KEY, String(Date.now()))
      : AsyncStorage.removeItem(BANNER_KEY)
    ).catch(() => {});
  };
  const [exitApp, setExitApp] = useState(false); // 👈 for double back to exit
  const [chartsReady, setChartsReady] = useState(false);
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() =>
      setChartsReady(true),
    );
    return () => task.cancel();
  }, []);


  // Replace your current useEffect with useFocusEffect
  useFocusEffect(
    useCallback(() => {
      const backAction = () => {
        if (exitApp) {
          BackHandler.exitApp();
        } else {
          setExitApp(true);
          ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);

          setTimeout(() => {
            setExitApp(false);
          }, 2000);
        }
        return true;
      };

      const backHandler = BackHandler.addEventListener(
        'hardwareBackPress',
        backAction,
      );

      return () => backHandler.remove();
    }, [exitApp]),
  );

  const onRefresh = () => refresh(true);
  useFocusEffect(
    useCallback(() => {
      // Let the returning screen become interactive before refreshing charts.
      const task = InteractionManager.runAfterInteractions(() => {
        refresh();
      });
      return () => task.cancel();
    }, [refresh]),
  );

  const abbreviateNumber = value => {
    if (value >= 1e7) {
      return (value / 1e7).toFixed(2).replace(/\.00$/, '') + ' Cr'; // Crores
    } else if (value >= 1e5) {
      return (value / 1e5).toFixed(2).replace(/\.00$/, '') + ' L'; // Lakhs
    } else {
      // For values below 1 Lakh, format with Indian commas
      return new Intl.NumberFormat('en-IN').format(value);
    }
  };

  // Utility: Format with currency
  const formatCurrency = (value, { withSymbol = true } = {}) => {
    const formattedValue = abbreviateNumber(value);
    if (typeof formattedValue === 'string' && /[LCr]/.test(formattedValue)) {
      return withSymbol ? `₹ ${formattedValue}` : formattedValue;
    }
    return withSymbol
      ? currency(value, { symbol: '₹', precision: 2, separator: ',' }).format()
      : new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(
          value,
        );
  };

  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const {
    metrics,
    monthlyRevenue,
    weeklyTrend,
    recentActivity,
    topCustomers,
    topProducts,
  } = useMemo(() => {
    const calculateMetrics = () => {
      const today = new Date();

      // ✅ Indian Financial Year: April 1 to March 31
      const currentMonth = today.getMonth() + 1; // 1-based
      const fyStartYear =
        currentMonth >= 4 ? today.getFullYear() : today.getFullYear() - 1;
      const fyStart = new Date(fyStartYear, 3, 1); // April 1
      const fyEnd = new Date(fyStartYear + 1, 2, 31, 23, 59, 59, 999); // March 31

      const annualInvoices = invoicesData.filter(inv => {
        const d = new Date(inv.invoiceDate);
        return d >= fyStart && d <= fyEnd;
      });
      const annualSale = annualInvoices.reduce(
        (s, inv) => s + getNetAmount(inv),
        0,
      );

      // ✅ Last financial year for growth comparison
      const lastFyStart = new Date(fyStartYear - 1, 3, 1);
      const lastFyEnd = new Date(fyStartYear, 2, 31, 23, 59, 59, 999);
      const lastYearInvoices = invoicesData.filter(inv => {
        const d = new Date(inv.invoiceDate);
        return d >= lastFyStart && d <= lastFyEnd;
      });
      const lastYearSale = lastYearInvoices.reduce(
        (s, inv) => s + getNetAmount(inv),
        0,
      );

      const annualGrowth =
        lastYearSale > 0
          ? ((annualSale - lastYearSale) / lastYearSale) * 100
          : 0;

      // Monthly (unchanged)
      const monthlyInvoices = invoicesData.filter(inv =>
        isSameMonth(new Date(inv.invoiceDate), today),
      );
      const monthlySale = monthlyInvoices.reduce(
        (s, inv) => s + getNetAmount(inv),
        0,
      );

      const lastMonth = subMonths(today, 1);
      const lastMonthInvoices = invoicesData.filter(inv =>
        isSameMonth(new Date(inv.invoiceDate), lastMonth),
      );
      const lastMonthSale = lastMonthInvoices.reduce(
        (s, inv) => s + getNetAmount(inv),
        0,
      );

      const monthlyGrowth =
        lastMonthSale > 0
          ? ((monthlySale - lastMonthSale) / lastMonthSale) * 100
          : 0;

      // Weekly (unchanged)
      const weekStart = new Date(today);
      weekStart.setDate(weekStart.getDate() - weekStart.getDay());
      const weeklyInvoices = invoicesData.filter(inv => {
        const invDate = new Date(inv.invoiceDate);
        return invDate >= weekStart && invDate <= today;
      });
      const weeklySale = weeklyInvoices.reduce(
        (s, inv) => s + getNetAmount(inv),
        0,
      );
      const weeklyAvg =
        weeklyInvoices.length > 0 ? weeklySale / weeklyInvoices.length : 0;

      // Today (unchanged)
      const todayInvoices = invoicesData.filter(
        inv =>
          format(new Date(inv.invoiceDate), 'yyyy-MM-dd') ===
          format(today, 'yyyy-MM-dd'),
      );
      const todaySale = todayInvoices.reduce(
        (s, inv) => s + getNetAmount(inv),
        0,
      );
      const todayMax =
        todayInvoices.length > 0
          ? Math.max(...todayInvoices.map(inv => getNetAmount(inv)))
          : 0;

      return {
        annualSale,
        monthlySale,
        weeklySale,
        todaySale,
        annualInvoices: annualInvoices.length,
        monthlyInvoices: monthlyInvoices.length,
        weeklyInvoices: weeklyInvoices.length,
        todayInvoices: todayInvoices.length,
        lastYearSale,
        lastMonthSale,
        annualGrowth,
        monthlyGrowth,
        weeklyAvg,
        todayMax,
      };
    };

    // Monthly revenue chart with proper containment
    const getMonthlyRevenueData = () => {
      const monthlyData = {};
      const months = [];

      for (let i = 5; i >= 0; i--) {
        const month = subMonths(new Date(), i);
        const monthKey = format(month, 'MMM');
        months.push(monthKey);
        monthlyData[monthKey] = 0;
      }

      invoicesData.forEach(inv => {
        const monthKey = format(new Date(inv.invoiceDate), 'MMM');
        if (monthlyData.hasOwnProperty(monthKey)) {
          monthlyData[monthKey] += getNetAmount(inv);
        }
      });

      const maxValue = Math.max(...Object.values(monthlyData));

      return {
        data: months.map((month, index) => ({
          value: monthlyData[month], // ✅ use actual value, no scale
          actual: monthlyData[month],
          label: month,
          frontColor:
            index % 2 === 0 ? theme.colors.primary : theme.colors.secondary,
          spacing: 2,
          labelTextStyle: {
            color: theme.colors.onSurfaceVariant,
            fontSize: 10,
          },
          topLabelComponent: () => (
            <Text
              variant="labelSmall"
              style={{ fontSize: 8, color: theme.colors.primary }}
            >
              {formatCurrency(monthlyData[month], { withSymbol: false })}
            </Text>
          ),
        })),
        maxValue,
      };
    };

    // Weekly trend with proper containment
    const getWeeklyTrendData = () => {
      const weeklyData = {};

      // Initialize last 7 days
      for (let i = 6; i >= 0; i--) {
        const day = new Date();
        day.setDate(day.getDate() - i);
        const dayKey = format(day, 'EEE');
        weeklyData[dayKey] = 0;
      }

      invoicesData
        .filter(inv => {
          const invDate = new Date(inv.invoiceDate);
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
          return invDate >= sevenDaysAgo;
        })
        .forEach(inv => {
          const dayKey = format(new Date(inv.invoiceDate), 'EEE');
          if (weeklyData.hasOwnProperty(dayKey)) {
            weeklyData[dayKey] += getNetAmount(inv);
          }
        });

      const maxValue = Math.max(...Object.values(weeklyData), 0);

      return {
        data: Object.keys(weeklyData).map(day => ({
          value: weeklyData[day], // ✅ use actual value
          label: day,
          dataPointText: abbreviateNumber(weeklyData[day]),
          textShiftY: -10,
          textColor: theme.colors.primary,
          textFontSize: 10,
          textAlign: 'center', // ✅ Center align data point text
        })),
        maxValue,
      };
    };

    const getTopCustomers = () => {
      if (!invoicesData.length) return { sorted: [], percentage: 0 };

      const customerMap = {};
      invoicesData.forEach(inv => {
        const name = inv.customerName;
        const mobile = inv.customerMobile || '';
        const key = `${name}|${mobile}`; // Create a unique key using both name and mobile

        if (!customerMap[key]) {
          customerMap[key] = {
            name: name,
            mobile: mobile,
            count: 0,
            total: 0,
          };
        }
        customerMap[key].count += 1;
        customerMap[key].total += getNetAmount(inv);
      });

      const sorted = Object.values(customerMap)
        .map(({ name, mobile, count, total }) => ({
          customer: name,
          mobile: mobile,
          count,
          total,
        }))
        .sort((a, b) => {
          // Primary: sort by invoice count (desc)
          if (b.count !== a.count) return b.count - a.count;
          // Secondary: when counts equal, sort by total revenue (desc)
          return b.total - a.total;
        }) // rank by invoice count then amount
        .slice(0, 5);

      const totalInvoices = invoicesData.length;
      const top5Count = sorted.reduce((s, c) => s + c.count, 0);
      const percentage =
        totalInvoices > 0 ? (top5Count / totalInvoices) * 100 : 0;

      return { sorted, percentage };
    };

    // 🔹 Top 5 Products/Services
    const getTopProducts = () => {
      if (!products.length) return [];

      return products
        .map(p => ({
          name: p.name,
          qty: p.sellCount || 0,
          revenue: (p.sellCount || 0) * (p.sellingPrice || 0),
          category: p.category?.name || 'Uncategorized',
        }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5);
    };

    // Get recent invoices for activity
    const getRecentActivity = () => {
      return [...invoicesData]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5);
    };

    const metrics = calculateMetrics();
    const monthlyRevenue = getMonthlyRevenueData();
    const weeklyTrend = getWeeklyTrendData();
    const recentActivity = getRecentActivity();
    const topCustomers = getTopCustomers();
    const topProducts = getTopProducts();
    return {
      metrics,
      monthlyRevenue,
      weeklyTrend,
      recentActivity,
      topCustomers,
      topProducts,
    };
    // Formatting functions depend only on their arguments; aggregates depend on data, date and chart colors.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoicesData, products, theme.colors, todayKey]);

  //console.log('annul data ===>', metrics.annualSale);

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <GraphLoader />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      {/* fixed banner behind the page */}
      <View style={styles.uiBannerFixed}>
        {/* ───────── Banner ───────── */}
        <Animated.View
          style={{
            transform: [
              {
                translateY: scrollY.interpolate({
                  inputRange: [0, bannerH],
                  outputRange: [0, -bannerH * 0.25],
                  extrapolate: 'clamp',
                }),
              },
            ],
          }}
        >
          <View style={styles.uiBanner}>
            <View style={[styles.uiBannerTop, { height: 100 + headerHeight }]}>
              <Svg
                width="100%"
                height="100%"
                viewBox="0 0 360 180"
                preserveAspectRatio="none"
              >
                <Defs>
                  <SvgGradient
                    id="businessSky"
                    x1="0%"
                    y1="80%"
                    x2="100%"
                    y2="20%"
                  >
                    <Stop offset="0%" stopColor="#7040DC" />
                    <Stop offset="48%" stopColor="#254ED0" />
                    <Stop offset="100%" stopColor="#129EE6" />
                  </SvgGradient>
                  <SvgGradient
                    id="businessRim"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.1} />
                    <Stop offset="48%" stopColor="#BAEFFF" />
                    <Stop offset="68%" stopColor="#697CFF" />
                    <Stop offset="100%" stopColor="#40E4FF" />
                  </SvgGradient>
                </Defs>
                <Path
                  fill="url(#businessSky)"
                  d="M0 0H360V165Q180 191 0 165Z"
                />
                <Path
                  fill="#42EBFF"
                  opacity={0.32}
                  d="M249 0H360V48Q282 33 249 0"
                />
                <Path
                  d="M237 -5Q270 39 367 57"
                  fill="none"
                  stroke="url(#businessRim)"
                  strokeWidth={14}
                />
                <Path
                  d="M228 -5Q263 45 367 64"
                  fill="none"
                  stroke="#182E96"
                  strokeWidth={3}
                />
                <Path
                  d="M221 -5Q256 50 367 69 M212 -5Q249 55 367 75"
                  fill="none"
                  stroke="white"
                  opacity={0.38}
                />
                <Path
                  d="M-6 89Q29 155 115 172"
                  fill="none"
                  stroke="url(#businessRim)"
                  strokeWidth={7}
                  opacity={0.45}
                />
                <Path
                  d="M-6 98Q30 162 108 173 M-6 76Q24 143 124 172"
                  fill="none"
                  stroke="white"
                  opacity={0.28}
                />
              </Svg>
              <View style={[styles.uiBannerContent, { top: 2 + headerHeight }]}>
                <Text style={styles.uiBannerEyebrow}>TODAY’S BUSINESS</Text>
                <Text style={styles.uiBannerAmount}>
                  {loading ? '—' : formatCurrency(metrics.todaySale)}
                </Text>
                <Text style={styles.uiBannerSub}>
                  {loading
                    ? 'Loading today’s business…'
                    : `${metrics.todayInvoices} invoices today`}
                </Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* real blur that fades in as the page scrolls over the banner */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: scrollY.interpolate({
                inputRange: [0, bannerH * 0.6],
                outputRange: [0, 1],
                extrapolate: 'clamp',
              }),
            },
          ]}
        >
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: 'rgba(255,255,255,0.15)' },
            ]}
          />
        </Animated.View>
      </View>

      <Animated.ScrollView
        style={[styles.container, { backgroundColor: 'transparent' }]}
        contentContainerStyle={{}}
        onScroll={Animated.event(
          [{ nativeEvent: { contentOffset: { y: scrollY } } }],
          { useNativeDriver: true },
        )}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[theme.colors.primary]}
          />
        }
      >
        {/* page starts below the banner, slightly overlapping it */}
        <View style={{ height: bannerH }} />
        <View
          style={[styles.uiSheet, { backgroundColor: theme.colors.background }]}
        >
          {bannerMinimized ? (
            <Pressable
              onPress={toggleBanner}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Show video banner"
              style={[styles.bannerReveal, { backgroundColor: theme.colors.surface }]}
            >
              <Icon name="chevron-down" size={22} color={theme.colors.primary} />
            </Pressable>
          ) : (
            <CarouselSlider
              position="dashboard"
              scrollY={scrollY}
              contentTop={bannerH}
              headerHeight={headerHeight}
              onToggleMinimize={toggleBanner}
            />
          )}
          {
            <>
              {/* Key Metrics Grid */}
              <TourTarget
                hint="Compare sales across the year, month, week and today."
                style={styles.metricsGrid}
              >
                {/* Annual Sale */}
                <Card
                  style={[
                    styles.metricCard,
                    { backgroundColor: theme.colors.surface, marginTop: 12 },
                  ]}
                  onPress={() =>
                    navigation.navigate('SalesReport', { dashboardFlag: true })
                  }
                >
                  <Card.Content style={styles.metricContent}>
                    <TourTarget
                      hint="Check the annual sales figure here."
                      style={styles.metricHeader}
                    >
                      <Icon
                        name="calendar-multiselect"
                        size={20}
                        color={theme.colors.primary}
                      />
                      <Text
                        variant="bodySmall"
                        style={{ color: theme.colors.onSurfaceVariant }}
                      >
                        Annual Sales
                      </Text>
                    </TourTarget>
                    <Text
                      variant="headlineMedium"
                      style={[
                        styles.metricValue,
                        { color: theme.colors.onSurface },
                      ]}
                    >
                      {formatCurrency(metrics.annualSale)}
                    </Text>
                    <Text
                      variant="labelSmall"
                      style={{
                        color:
                          metrics.annualGrowth >= 0
                            ? theme.colors.primary
                            : theme.colors.error,
                      }}
                    >
                      {metrics.annualGrowth >= 0 ? '↑' : '↓'}{' '}
                      {Math.abs(metrics.annualGrowth).toFixed(1)}% vs last year
                      • {metrics.annualInvoices} invoices
                    </Text>
                  </Card.Content>
                </Card>

                {/* Monthly Sale */}
                <Card
                  style={[
                    styles.metricCard,
                    { backgroundColor: theme.colors.surface, marginTop: 12 },
                  ]}
                  onPress={() => {
                    navigation.navigate('SalesReport', {
                      dashboardMonthlyFlag: true,
                    });
                  }}
                >
                  <Card.Content style={styles.metricContent}>
                    <View style={styles.metricHeader}>
                      <Icon
                        name="calendar-month"
                        size={20}
                        color={theme.colors.secondary}
                      />
                      <Text
                        variant="bodySmall"
                        style={{ color: theme.colors.onSurfaceVariant }}
                      >
                        Monthly Sales
                      </Text>
                    </View>
                    <Text
                      variant="headlineMedium"
                      style={[
                        styles.metricValue,
                        { color: theme.colors.onSurface },
                      ]}
                    >
                      {formatCurrency(metrics.monthlySale)}
                    </Text>
                    <Text
                      variant="labelSmall"
                      style={{
                        color:
                          metrics.monthlyGrowth >= 0
                            ? theme.colors.secondary
                            : theme.colors.error,
                      }}
                    >
                      {metrics.monthlyGrowth >= 0 ? '↑' : '↓'}{' '}
                      {Math.abs(metrics.monthlyGrowth).toFixed(1)}% vs last
                      month • {metrics.monthlyInvoices} invoices
                    </Text>
                  </Card.Content>
                </Card>

                <Reanimated.View
                  style={[styles.salesReveal, revealStyle]}
                  pointerEvents={moreSales ? 'auto' : 'none'}
                  accessibilityElementsHidden={!moreSales}
                  importantForAccessibility={
                    moreSales ? 'auto' : 'no-hide-descendants'
                  }
                >
                  <Reanimated.View
                    style={[styles.salesRow, salesRowStyle]}
                    onLayout={event => {
                      salesHeight.value = event.nativeEvent.layout.height;
                    }}
                  >
                    {/* Weekly Sale */}
                    <Card
                      style={[
                        styles.metricCard,
                        { backgroundColor: theme.colors.surface },
                      ]}
                      onPress={() => {
                        navigation.navigate('SalesReport', {
                          dashboardWeeklyFlag: true,
                        });
                      }}
                    >
                      <Card.Content style={styles.metricContent}>
                        <View style={styles.metricHeader}>
                          <Icon
                            name="calendar-week"
                            size={20}
                            color={theme.colors.tertiary}
                          />
                          <Text
                            variant="bodySmall"
                            style={{ color: theme.colors.onSurfaceVariant }}
                          >
                            Weekly Sales
                          </Text>
                        </View>
                        <Text
                          variant="headlineMedium"
                          style={[
                            styles.metricValue,
                            { color: theme.colors.onSurface },
                          ]}
                        >
                          {formatCurrency(metrics.weeklySale)}
                        </Text>
                        <Text
                          variant="labelSmall"
                          style={{ color: theme.colors.tertiary }}
                        >
                          Across {metrics.weeklyInvoices} invoices • Avg{' '}
                          {formatCurrency(metrics.weeklyAvg)}
                        </Text>
                      </Card.Content>
                    </Card>

                    {/* Today’s Sale */}
                    <Card
                      style={[
                        styles.metricCard,
                        { backgroundColor: theme.colors.surface },
                      ]}
                      onPress={() => {
                        navigation.navigate('SalesReport', {
                          dashboardTodayFlag: true,
                        });
                      }}
                    >
                      <Card.Content style={styles.metricContent}>
                        <TourTarget
                          hint="See how much you sold today."
                          style={styles.metricHeader}
                        >
                          <Icon
                            name="calendar-today"
                            size={20}
                            color={theme.colors.error}
                          />
                          <Text
                            variant="bodySmall"
                            style={{ color: theme.colors.onSurfaceVariant }}
                          >
                            Today’s Sales
                          </Text>
                        </TourTarget>
                        <Text
                          variant="headlineMedium"
                          style={[
                            styles.metricValue,
                            { color: theme.colors.onSurface },
                          ]}
                        >
                          {formatCurrency(metrics.todaySale)}
                        </Text>
                        <Text
                          variant="labelSmall"
                          style={{ color: theme.colors.error }}
                        >
                          {metrics.todayInvoices} invoices • Max{' '}
                          {formatCurrency(metrics.todayMax)}
                        </Text>
                      </Card.Content>
                    </Card>
                  </Reanimated.View>
                </Reanimated.View>
                <View style={styles.salesToggleRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded: moreSales }}
                    accessibilityLabel={
                      moreSales
                        ? 'Hide weekly and daily sales'
                        : 'Show weekly and daily sales'
                    }
                    onPress={toggleSales}
                    hitSlop={8}
                    style={styles.salesToggle}
                  >
                    <Text
                      style={{
                        color: theme.colors.primary,
                        fontWeight: '600',
                        fontSize: 13,
                      }}
                    >
                      {moreSales ? 'Less' : 'More'}
                    </Text>
                    <Reanimated.View style={arrowStyle}>
                      <Icon
                        name="chevron-down"
                        size={17}
                        color={theme.colors.primary}
                      />
                    </Reanimated.View>
                  </Pressable>
                </View>
              </TourTarget>

              {/* Quick Access */}
              <TourTarget
                hint="Use these shortcuts to open common tasks without searching the menu."
                style={[
                  styles.quickWrap,
                  {
                    backgroundColor: theme.dark ? '#162747' : '#DFEEFF',
                    borderColor: theme.dark ? '#354A74' : '#CADFFF',
                  },
                ]}
              >
                <View pointerEvents="none" style={styles.quickArt}>
                  <LinearGradient
                    colors={
                      theme.dark
                        ? ['#41358266', '#2762C522', '#34CAFF30']
                        : ['#C6BBFF66', '#FFFFFF22', '#74E6FF66']
                    }
                    start={{ x: 0, y: 1 }}
                    end={{ x: 1, y: 0 }}
                    style={StyleSheet.absoluteFill}
                  />
                  <Svg
                    width="100%"
                    height="100%"
                    viewBox="0 0 360 160"
                    preserveAspectRatio="none"
                  >
                    <Path
                      d="M192 -8 Q245 61 370 72"
                      stroke="#508EFF"
                      strokeOpacity={0.14}
                      strokeWidth={22}
                      fill="none"
                    />
                    <Path
                      d="M192 -8 Q245 61 370 72 M173 -8 Q236 72 370 85"
                      stroke="white"
                      strokeOpacity={0.55}
                      strokeWidth={1.4}
                      fill="none"
                    />
                    <Path
                      d="M209 -8 Q259 49 370 63"
                      stroke="#697CFF"
                      strokeOpacity={0.18}
                      strokeWidth={5}
                      fill="none"
                    />
                    <Path
                      d="M-8 92 Q35 147 166 169"
                      stroke="white"
                      strokeOpacity={0.24}
                      strokeWidth={14}
                      fill="none"
                    />
                  </Svg>
                </View>
                <Text
                  style={[
                    styles.quickTitle,
                    { color: theme.dark ? theme.colors.onSurface : '#142F61' },
                  ]}
                >
                  Quick access
                </Text>
                <View style={styles.quickRow}>
                  {quickActions.map(q => (
                    <TouchableOpacity
                      key={q.key}
                      accessibilityRole="button"
                      accessibilityLabel={q.label.replace('\n', ' ')}
                      activeOpacity={0.8}
                      style={styles.quickCol}
                      onPress={q.onPress}
                    >
                      <View
                        style={[
                          styles.quickTile,
                          {
                            backgroundColor:
                              q.key === 'wallet'
                                ? '#1766D6'
                                : theme.dark
                                ? '#243654'
                                : '#FFFFFFED',
                            borderColor: theme.dark ? '#395079' : '#FFFFFF',
                          },
                        ]}
                      >
                        <Icon
                          name={q.icon}
                          size={25}
                          color={q.key === 'wallet' ? '#FFFFFF' : q.color}
                        />
                      </View>
                      <Text
                        numberOfLines={2}
                        adjustsFontSizeToFit
                        style={[
                          styles.quickLabel,
                          {
                            color: theme.dark
                              ? theme.colors.onSurface
                              : '#213B64',
                          },
                        ]}
                      >
                        {q.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </TourTarget>

              <Card
                mode="elevated"
                style={[
                  styles.chartCard,
                  {
                    backgroundColor: theme.colors.surface,
                    marginTop: 8,
                    borderRadius: 16,
                    elevation: 4,
                    shadowColor: '#000',
                    shadowOpacity: 0.08,
                    shadowOffset: { width: 0, height: 4 },
                    shadowRadius: 6,
                  },
                ]}
              >
                <Card.Content
                  style={{ paddingVertical: 12, paddingHorizontal: 20 }}
                >
                  {/* HEADER */}
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <View style={{ flexShrink: 1 }}>
                      <Text
                        variant="titleMedium"
                        style={{
                          fontWeight: '700',
                          color: theme.colors.onSurface,
                        }}
                      >
                        Customer Due & Received Summary
                      </Text>
                      <Text
                        variant="bodySmall"
                        style={{
                          color: theme.colors.onSurfaceVariant,
                          opacity: 0.8,
                          marginTop: 2,
                        }}
                      >
                        Current Month Overview •{' '}
                        {format(new Date(), 'MMMM yyyy')}
                      </Text>
                    </View>

                    <View
                      style={{
                        backgroundColor: `${theme.colors.primary}15`,
                        borderRadius: 50,
                        padding: 8,
                      }}
                    >
                      <Icon
                        name="account-cash"
                        size={26}
                        color={theme.colors.primary}
                      />
                    </View>
                  </View>

                  {/* Divider with subtle gradient */}
                  <View
                    style={{
                      height: 1,
                      backgroundColor: theme.colors.outlineVariant,
                      opacity: 0.4,
                      marginVertical: 12,
                    }}
                  />

                  {/* METRIC ROW */}
                  <View
                    style={{
                      flexDirection: 'row',
                      justifyContent: 'space-between',
                    }}
                  >
                    {/* DUE SECTION */}
                    <TouchableOpacity
                      onPress={() => {
                        navigation.navigate('PartyList', { defaultTab: 'due' });
                      }}
                      activeOpacity={0.8}
                      style={{ flex: 1, alignItems: 'center' }}
                    >
                      <Chip
                        icon="alert-circle"
                        style={{
                          backgroundColor: `${theme.colors.error}15`,
                          borderColor: `${theme.colors.error}40`,
                          borderWidth: 1,
                          marginBottom: 4,
                        }}
                        textStyle={{
                          color: theme.colors.error,
                          fontWeight: '600',
                          fontSize: 12,
                        }}
                      >
                        Total Outstanding
                      </Chip>
                      <Text
                        variant="headlineSmall"
                        style={{
                          fontSize: 20,
                          fontWeight: '800',
                          color: theme.colors.error,
                        }}
                      >
                        {formatCurrency(dueSummary.totalDue)}
                      </Text>
                      <View style={{ alignSelf: 'flex-start' }}>
                        {dueSummary.totalCustomers > 0 && (
                          <Text
                            variant="bodySmall"
                            style={{
                              color: theme.colors.onSurfaceVariant,
                              opacity: 0.8,
                            }}
                          >
                            {dueSummary.totalCustomers} customers
                          </Text>
                        )}
                        {dueSummary.totalPendingInvoices > 0 && (
                          <Text
                            variant="bodySmall"
                            style={{
                              color: theme.colors.onSurfaceVariant,
                              opacity: 0.8,
                              textAlign: 'left',
                            }}
                          >
                            {dueSummary.totalPendingInvoices} invoices
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>

                    {/* Center divider line */}
                    <View
                      style={{
                        width: 1,
                        backgroundColor: theme.colors.outlineVariant,
                        marginHorizontal: 8,
                        opacity: 0.3,
                      }}
                    />

                    {/* RECEIVED SECTION */}
                    <TouchableOpacity
                      onPress={() => {
                        navigation.navigate('AllTransactions');
                      }}
                      activeOpacity={0.8}
                      style={{ flex: 1, alignItems: 'center' }}
                    >
                      <Chip
                        icon="cash"
                        style={{
                          backgroundColor: `${theme.colors.primary}15`,
                          borderColor: `${theme.colors.primary}40`,
                          borderWidth: 1,
                          marginBottom: 4,
                        }}
                        textStyle={{
                          color: theme.colors.primary,
                          fontWeight: '600',
                          fontSize: 12,
                        }}
                      >
                        Received
                      </Chip>
                      <Text
                        variant="headlineSmall"
                        style={{
                          fontSize: 20,
                          fontWeight: '800',
                          color: theme.colors.primary,
                        }}
                      >
                        {formatCurrency(receivedSummary.totalReceived)}
                      </Text>
                      <Text
                        variant="bodySmall"
                        style={{
                          color: theme.colors.onSurfaceVariant,
                          opacity: 0.8,
                        }}
                      >
                        Received this month
                      </Text>
                    </TouchableOpacity>
                  </View>
                </Card.Content>
              </Card>

              {/* Monthly Revenue Chart */}
              <Card
                style={[
                  styles.chartCard,
                  { backgroundColor: theme.colors.surface, marginTop: 8 },
                ]}
              >
                <Card.Content style={styles.chartCardContent}>
                  <View style={styles.chartHeader}>
                    <Text
                      variant="titleMedium"
                      style={{
                        color: theme.colors.onSurface,
                        fontWeight: 'bold',
                      }}
                    >
                      Monthly Revenue Trend
                    </Text>
                    <Text
                      variant="bodySmall"
                      style={{ color: theme.colors.onSurfaceVariant }}
                    >
                      Last 6 months
                    </Text>
                  </View>

                  <View style={styles.chartContainer}>
                    {chartsReady && (
                      <BarChart
                        data={monthlyRevenue.data}
                        width={chartWidth}
                        height={240}
                        barWidth={28}
                        spacing={20}
                        initialSpacing={15}
                        endSpacing={15}
                        noOfSections={5}
                        maxValue={monthlyRevenue.maxValue * 1.2}
                        yAxisLabelWidth={50}
                        yAxisTextStyle={{
                          color: theme.colors.onSurfaceVariant,
                          fontSize: 10,
                          fontWeight: '500',
                        }}
                        xAxisLabelTextStyle={{
                          color: theme.colors.onSurfaceVariant,
                          fontSize: 10,
                          fontWeight: '500',
                        }}
                        rulesColor={theme.colors.outline}
                        rulesType="solid"
                        xAxisColor={theme.colors.outline}
                        yAxisColor={theme.colors.outline}
                        yAxisLabelTexts={Array.from({ length: 6 }, (_, i) => {
                          const value =
                            ((monthlyRevenue.maxValue * 1.2) / 5) * i;
                          return formatCurrency(value);
                        })}
                        // ✅ Show tooltip on press
                        showTooltipOnPress
                        renderTooltip={item => (
                          <View
                            style={{
                              padding: 6,
                              backgroundColor: theme.colors.surfaceVariant,
                              borderRadius: 6,
                              elevation: 4,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 12,
                                fontWeight: 'bold',
                                color: theme.colors.onSurface,
                              }}
                            >
                              {item.label}
                            </Text>
                            <Text
                              style={{
                                fontSize: 12,
                                color: theme.colors.primary,
                              }}
                            >
                              {formatCurrency(item.actual)}{' '}
                              {/* 👈 Proper formatted currency */}
                            </Text>
                          </View>
                        )}
                        isAnimated={false}
                      />
                    )}
                  </View>
                </Card.Content>
              </Card>

              {/* Weekly Trend Chart - Full Width */}
              <Card
                style={[
                  styles.fullChart,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <Card.Content style={styles.chartCardContent}>
                  <Text
                    variant="titleMedium"
                    style={[
                      styles.chartTitle,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    Weekly Sales Trend
                  </Text>

                  <View style={styles.lineChartContainer}>
                    {chartsReady && (
                      <LineChart
                        data={weeklyTrend.data}
                        width={chartWidth}
                        height={180}
                        color={theme.colors.primary}
                        thickness={4}
                        curved
                        showDataPointLabelText
                        // Axis styles
                        noOfSections={4}
                        maxValue={weeklyTrend.maxValue * 1.2}
                        yAxisLabelWidth={50}
                        yAxisLabelTexts={Array.from({ length: 5 }, (_, i) => {
                          const v = ((weeklyTrend.maxValue * 1.2) / 4) * i;

                          if (v >= 1e7)
                            return (
                              (v / 1e7).toFixed(1).replace(/\.0$/, '') + 'Cr'
                            );
                          if (v >= 1e5)
                            return (
                              (v / 1e5).toFixed(1).replace(/\.0$/, '') + 'L'
                            );
                          if (v >= 1e3)
                            return (
                              (v / 1e3).toFixed(1).replace(/\.0$/, '') + 'K'
                            );
                          return Math.round(v).toString(); // small numbers → whole number
                        })}
                        yAxisTextStyle={{
                          color: theme.colors.onSurfaceVariant,
                          fontSize: 10,
                          fontWeight: '500',
                        }}
                        xAxisLabelTextStyle={{
                          color: theme.colors.onSurfaceVariant,
                          fontSize: 10,
                          fontWeight: '500',
                          textAlign: 'center',
                        }}
                        rulesColor={theme.colors.outline}
                        xAxisColor={theme.colors.outline}
                        yAxisColor={theme.colors.outline}
                        xAxisThickness={1}
                        yAxisThickness={1}
                        // Fill area
                        startFillColor={theme.colors.primaryContainer}
                        endFillColor={theme.colors.surface}
                        startOpacity={0.8}
                        endOpacity={0.1}
                        dataPointsColor={theme.colors.primary}
                        initialSpacing={20}
                        endSpacing={40}
                        showScrollIndicator={false}
                        isAnimated={false}
                      />
                    )}
                  </View>
                </Card.Content>
              </Card>

              {/* Top 5 Customers Section */}
              <Card
                onPress={() => navigation.navigate('PartyList')}
                style={[
                  styles.fullChart,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <Card.Content>
                  <Text
                    variant="titleMedium"
                    style={[
                      styles.activityTitle,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    Top 5 Customers
                  </Text>
                  <Divider
                    style={[
                      styles.divider,
                      { backgroundColor: theme.colors.outline },
                    ]}
                  />

                  {topCustomers.sorted.length > 0 ? (
                    <>
                      {topCustomers.sorted.map((c, i) => (
                        <View key={i} style={styles.rankRow}>
                          <Text
                            style={{
                              color: theme.colors.onSurface,
                              fontSize: 16,
                              alignItems: 'center',
                              justifyContent: 'center',
                              marginRight: 8,
                            }}
                          >
                            {i + 1}.
                          </Text>
                          {c.customer !== '' ? (
                            <View style={{ flexDirection: 'column', flex: 1 }}>
                              <Text
                                variant="bodyMedium"
                                style={{
                                  color: theme.colors.onSurface,
                                  flex: 1,
                                }}
                              >
                                {c.customer}
                              </Text>
                              <Text
                                variant="bodyMedium"
                                style={{
                                  color: theme.colors.onSurface,
                                  flex: 1,
                                }}
                              >
                                {c.mobile}
                              </Text>
                            </View>
                          ) : (
                            <Text
                              variant="bodyMedium"
                              style={{ color: theme.colors.onSurface, flex: 1 }}
                            >
                              {c.mobile || 'Unknown Customer'}
                            </Text>
                          )}
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text
                              variant="bodyMedium"
                              style={{
                                color: theme.colors.primary,
                                fontWeight: 'bold',
                              }}
                            >
                              {c.count} invoices
                            </Text>
                            <Text
                              variant="bodySmall"
                              style={{ color: theme.colors.onSurfaceVariant }}
                            >
                              {formatCurrency(c.total)}
                            </Text>
                          </View>
                        </View>
                      ))}
                      <Text
                        variant="bodySmall"
                        style={{
                          marginTop: 8,
                          textAlign: 'center',
                          color: theme.colors.onSurfaceVariant,
                        }}
                      >
                        Top 5 customers = {topCustomers.percentage.toFixed(1)}%
                        of invoices
                      </Text>
                    </>
                  ) : (
                    <View style={styles.noActivityContainer}>
                      <PeperIcon
                        source="account-outline"
                        size={48}
                        color={theme.colors.onSurfaceVariant}
                      />
                      <Text
                        variant="bodyLarge"
                        style={{ color: theme.colors.onSurfaceVariant }}
                      >
                        No customer data available
                      </Text>
                    </View>
                  )}
                </Card.Content>
              </Card>

              <Card
                onPress={() =>
                  navigation.navigate('Itemlist', { fromMenu: true })
                }
                style={[
                  styles.fullChart,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <Card.Content>
                  <Text
                    variant="titleMedium"
                    style={[
                      styles.activityTitle,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    Top 5 Products / Items
                  </Text>
                  <Divider
                    style={[
                      styles.divider,
                      { backgroundColor: theme.colors.outline },
                    ]}
                  />

                  {topProducts.filter(p => p.revenue > 0).length > 0 ? (
                    topProducts
                      .filter(p => p.revenue > 0)
                      .map((p, i) => (
                        <View key={i} style={styles.rankRow}>
                          <Text
                            variant="bodyMedium"
                            style={{ color: theme.colors.onSurface, flex: 1 }}
                          >
                            {i + 1}. {p.name}
                          </Text>
                          <View style={{ justifyContent: 'flex-end' }}>
                            <Text
                              variant="bodyMedium"
                              style={{
                                color: theme.colors.secondary,
                                fontWeight: 'bold',
                              }}
                            >
                              {formatCurrency(p.revenue)}
                            </Text>
                            <Text
                              variant="labelMedium"
                              style={{ textAlign: 'right' }}
                            >
                              {p.qty} sold
                            </Text>
                          </View>
                        </View>
                      ))
                  ) : (
                    <View style={styles.noActivityContainer}>
                      <PeperIcon
                        source="package-variant"
                        size={48}
                        color={theme.colors.onSurfaceVariant}
                      />
                      <Text
                        variant="bodyLarge"
                        style={{ color: theme.colors.onSurfaceVariant }}
                      >
                        No product data available
                      </Text>
                    </View>
                  )}
                </Card.Content>
              </Card>

              {/* Recent Activity */}
              <Card
                style={[
                  styles.activityCard,
                  { backgroundColor: theme.colors.surface },
                ]}
              >
                <Card.Content>
                  <Text
                    variant="titleMedium"
                    style={[
                      styles.activityTitle,
                      { color: theme.colors.onSurface },
                    ]}
                  >
                    Recent Invoice Activity
                  </Text>
                  <Divider
                    style={[
                      styles.divider,
                      { backgroundColor: theme.colors.outline },
                    ]}
                  />

                  {recentActivity.length > 0 ? (
                    recentActivity.map((invoice, index) => (
                      <TouchableOpacity
                        activeOpacity={0.8}
                        key={invoice._id}
                        style={styles.activityItem}
                        accessibilityRole="button"
                        accessibilityLabel={`Open invoice ${invoice.invoiceNumber}`}
                        onPress={() => openInvoice(navigation, invoice)}
                      >
                        <View style={styles.activityLeft} pointerEvents="none">
                          <View
                            style={[
                              styles.activityIcon,
                              {
                                backgroundColor:
                                  invoice.paymentStatus === 'paid'
                                    ? '#4CAF50'
                                    : '#FF5722',
                              },
                            ]}
                          >
                            <Icon
                              name={
                                invoice.paymentStatus === 'paid'
                                  ? 'check'
                                  : 'clock-outline'
                              }
                              size={16}
                              color="white"
                            />
                          </View>
                          <View style={styles.activityContent}>
                            <Text
                              variant="titleMedium"
                              style={{
                                color: theme.colors.onSurface,
                                fontWeight: 'bold',
                              }}
                            >
                              {invoice.invoiceNumber}
                            </Text>
                            <Text
                              variant="bodyMedium"
                              style={{ color: theme.colors.onSurfaceVariant }}
                            >
                              {invoice.customerName || 'Unknown Customer'}
                            </Text>
                            <Text
                              variant="bodySmall"
                              style={{ color: theme.colors.onSurfaceVariant }}
                            >
                              {formatDistanceToNow(
                                new Date(invoice.createdAt),
                                {
                                  addSuffix: true,
                                },
                              )}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.activityRight} pointerEvents="none">
                          <Text
                            variant="titleMedium"
                            style={{
                              color: theme.colors.primary,
                              fontWeight: 'bold',
                            }}
                          >
                            ₹{Number(invoice.grandTotal).toLocaleString()}
                          </Text>
                          <Chip
                            mode="outlined"
                            compact
                            style={{
                              backgroundColor:
                                invoice.paymentStatus === 'paid'
                                  ? '#E8F5E8'
                                  : '#FFEBEE',
                              borderColor:
                                invoice.paymentStatus === 'paid'
                                  ? '#4CAF50'
                                  : '#FF5722',
                            }}
                            textStyle={{
                              color:
                                invoice.paymentStatus === 'paid'
                                  ? '#4CAF50'
                                  : '#FF5722',
                              fontSize: 10,
                            }}
                          >
                            {invoice.paymentStatus.toUpperCase()}
                          </Chip>
                        </View>
                        {index < recentActivity.length - 1 && (
                          <Divider
                            style={[
                              styles.activityDivider,
                              { backgroundColor: theme.colors.outline },
                            ]}
                          />
                        )}
                      </TouchableOpacity>
                    ))
                  ) : (
                    <View style={styles.noActivityContainer}>
                      <PeperIcon
                        source="invoice-outline"
                        size={48}
                        color={theme.colors.onSurfaceVariant}
                      />
                      <Text
                        variant="bodyLarge"
                        style={{
                          color: theme.colors.onSurfaceVariant,
                          marginTop: 8,
                        }}
                      >
                        No recent activity
                      </Text>
                    </View>
                  )}
                </Card.Content>
              </Card>
            </>
          }
          {/* Bottom padding for better scrolling */}
          <View style={{ height: 68 + Math.max(insets.bottom, 12) + 20 }} />
        </View>
        {/* end of uiSheet */}
      </Animated.ScrollView>

      {/* translucent background under the header once you scroll */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: headerHeight,
          opacity: scrollY.interpolate({
            inputRange: [0, 60],
            outputRange: [0, 1],
            extrapolate: 'clamp',
          }),
        }}
      >
        <View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: `${theme.colors.primary}55` },
          ]}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  // ── Banner ──
  uiBannerFixed: { position: 'absolute', top: 0, left: 0, right: 0 },
  quickWrap: {
    marginHorizontal: 12,
    marginVertical: 10,
    paddingHorizontal: 10,
    paddingTop: 16,
    paddingBottom: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    shadowColor: '#25467A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  quickArt: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 21,
    overflow: 'hidden',
  },
  quickTitle: { fontSize: 18, fontWeight: '700', marginLeft: 5 },
  quickRow: {
    marginTop: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  quickCol: { flex: 1, alignItems: 'center' },
  quickTile: {
    width: '86%',
    maxWidth: 52,
    aspectRatio: 1,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 14,
  },
  uiBanner: { backgroundColor: 'transparent', overflow: 'hidden' },
    bannerReveal: {
    alignSelf: 'center',
    marginTop: 8,
    width: 56,
    height: 26,
    borderRadius: 13,
    elevation: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uiBannerContent: {
    position: 'absolute',
    top: 26,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  uiBannerEyebrow: {
    color: 'rgba(255,255,255,0.85)',
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: '700',
  },
  uiBannerAmount: {
    color: '#fff',
    fontSize: 32,
    fontWeight: '800',
    marginTop: 0,
  },
  uiBannerSub: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 14,
    marginTop: 2,
  },

  uiBannerBottom: {
    paddingHorizontal: 20,
    paddingTop: 0,
    paddingBottom: 38,
    alignItems: 'center',
  },
  uiBannerHeadline: {
    color: '#1d1b20',
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  uiBannerCaption: {
    color: '#49454f',
    fontSize: 14,
    marginTop: 4,
    textAlign: 'center',
  },
  uiBannerButton: {
    marginTop: 10,
    paddingHorizontal: 32,
    paddingVertical: 10,
    borderRadius: 30,
  },
  uiBannerButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  uiSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },

  // ── Existing styles (unchanged) ──
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  headerSurface: {
    marginBottom: 16,
    borderRadius: 0,
    elevation: 4,
  },
  headerContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 20,
  },
  headerTitle: {
    fontWeight: 'bold',
    marginBottom: 4,
  },
  salesReveal: { width: '100%', overflow: 'hidden' },
  // Measure the full row independently of the animated viewport.
  salesRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 3,
  },
  salesToggleRow: {
    width: '100%',
    alignItems: 'center',
    marginTop: -6,
    marginBottom: 4,
  },
  salesToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 28,
    paddingHorizontal: 12,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  metricCard: {
    width: '48%',
    marginBottom: 12,
    elevation: 3,
    borderRadius: 12,
  },
  metricContent: {
    paddingVertical: 12,
  },
  metricHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 6,
  },
  metricValue: {
    fontWeight: 'bold',
    textAlign: 'left',
    marginBottom: 4,
    fontSize: 20,
  },
  chartCard: {
    marginHorizontal: 16,
    marginBottom: 20,
    elevation: 3,
    borderRadius: 12,
    overflow: 'hidden', // Prevent overflow
  },
  fullChart: {
    marginHorizontal: 16,
    marginBottom: 20,
    elevation: 3,
    borderRadius: 12,
    overflow: 'hidden', // Prevent overflow
  },
  chartCardContent: {
    paddingVertical: 16,
  },
  chartHeader: {
    marginBottom: 12,
    alignItems: 'center',
  },
  chartContainer: {
    alignItems: 'center',
    paddingVertical: 6,
    overflow: 'hidden', // Prevent chart overflow
  },
  lineChartContainer: {
    alignItems: 'center',
    paddingVertical: 6,
    overflow: 'hidden', // Prevent chart overflow
  },
  chartNote: {
    textAlign: 'center',
    marginTop: 15,
    fontStyle: 'italic',
  },
  chartTitle: {
    textAlign: 'center',
    marginBottom: 20,
    fontWeight: 'bold',
  },
  pieChartWrapper: {
    alignItems: 'center',
    paddingVertical: 15,
  },
  centerLabel: {
    alignItems: 'center',
  },
  legendContainer: {
    marginTop: 24,
    alignSelf: 'stretch',
    paddingHorizontal: 20,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    justifyContent: 'center',
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    marginRight: 12,
  },
  noDataContainer: {
    height: 200,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rankRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#ddd',
  },

  activityCard: {
    marginHorizontal: 16,
    marginBottom: 20,
    elevation: 3,
    borderRadius: 12,
  },
  activityTitle: {
    fontWeight: 'bold',
    marginBottom: 8,
    textAlign: 'center',
  },
  divider: {
    marginBottom: 16,
  },
  activityItem: {
    paddingVertical: 12,
  },
  activityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  activityIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  activityContent: {
    flex: 1,
  },
  activityRight: {
    alignItems: 'flex-end',
    position: 'absolute',
    right: 0,
    top: 12,
  },
  activityDivider: {
    marginTop: 12,
  },
  noActivityContainer: {
    alignItems: 'center',
    paddingVertical: 40,
  },
});

export default Dashboard;
