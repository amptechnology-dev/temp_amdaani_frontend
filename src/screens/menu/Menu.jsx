import { TourTarget } from '../../components/TourTarget';
import { View, FlatList, StyleSheet, TouchableOpacity } from 'react-native';
import React, { useMemo, useRef, useState } from 'react';
import { Text, useTheme } from 'react-native-paper';
import { useAuth, permissions } from '../../context/AuthContext';
import { StackActions, useNavigation } from '@react-navigation/native';
import DeviceInfo from 'react-native-device-info';
import CustomAlert from '../../components/CustomAlert';
import TermsBottomSheet from '../../components/BottomSheet/TermsBottomSheet';
import Svg, { Circle } from 'react-native-svg';
import { getProfileProgress } from '../../utils/profileProgress';
import { handleTabBarScroll } from '../../navigation/CustomTabBar';
import MCIcon from 'react-native-vector-icons/MaterialCommunityIcons';
import PremiumBadge from '../../components/PremiumBadge';
import { usePlanAccess } from '../../components/PlanAccess';
import LinearGradient from 'react-native-linear-gradient';

const COLUMNS = 4;
const APP_VERSION = DeviceInfo.getVersion();

// colourful icon per menu item
const ICON_COLORS = {
  'view-dashboard': '#6C5CE7',
  'package-variant': '#FD9644',
  truck: '#0984E3',
  'account-group': '#00B894',
  'account-multiple': '#A29BFE',
  history: '#E17055',
  'credit-card-multiple': '#E84393',
  'swap-horizontal': '#0984E3',
  cash: '#00B894',
  'file-chart': '#6C5CE7',
  'currency-inr': '#FDCB6E',
  'account-circle': '#0984E3',
  printer: '#636E72',
  'currency-usd': '#00B894',
  'crown-outline': '#F9A825',
  'package-variant-closed': '#FD9644',
  cog: '#636E72',
  'play-circle': '#E84393',
  'message-draw': '#00CEC9',
  'help-circle': '#0984E3',
  'shield-account': '#6C5CE7',
  logout: '#D63031',
  'clipboard-list-outline': '#6C5CE7',
  'plus-circle-outline': '#00B894',
};

const Menu = () => {
  const { logout, loading, authState } = useAuth();
  const {
    subscription,
    subLoading: subscriptionLoading,
    hasPermission,
    isPurchaseOrderEnabled,
  } = useAuth();
  const [alertVisible, setAlertVisible] = useState(false);
  const [logoutAlertVisible, setLogoutAlertVisible] = useState(false);
  const [planAlertVisible, setPlanAlertVisible] = useState(false);
  const [planAlertFeature, setPlanAlertFeature] = useState('');


  const theme = useTheme();
  const menuBackground = theme.dark ? '#0D1522' : theme.colors.background;
  const appVersion = APP_VERSION;
  const navigation = useNavigation();
  const termsSheetRef = useRef(null);

  const user = authState?.user;
  const profileProgress = useMemo(() => getProfileProgress(user), [user]);
  const { planStatus, guard, planModal } = usePlanAccess();
  const locked = planStatus === 'none';

  const openTermsBottomSheet = () => {
    termsSheetRef.current?.expand();
  };

  // Helper function to get plan display info
  const getPlanDisplayInfo = () => {
    if (subscriptionLoading && !subscription) {
      return {
        planName: 'Loading...',
        iconColor: theme.colors.onSurfaceVariant,
        textColor: theme.colors.onSurfaceVariant,
        icon: 'crown',
      };
    }

    if (subscription) {
      return {
        planName: `${subscription?.planName} Plan`,
        iconColor:
          subscription?.planName == 'Free'
            ? theme.colors.onSurfaceVariant
            : theme.colors.primary,
        textColor:
          subscription?.planName == 'Free'
            ? theme.colors.onSurfaceVariant
            : theme.colors.primary,
        icon:
          subscription.planName == 'Free' ? 'crown-outline' : 'crown-outline',
      };
    }

    const planName =
      subscription?.planName || subscription?.plan?.name || (locked ? 'No plan' : 'Plan unavailable');

    switch (planName.toLowerCase()) {
      case 'free':
        return {
          planName: 'Free Plan',
          iconColor: theme.colors.onSurfaceVariant,
          textColor: theme.colors.onSurfaceVariant,
          icon: 'crown-outline',
        };
      case 'basic':
        return {
          planName: 'Basic Plan',
          iconColor: theme.colors.primary,
          textColor: theme.colors.primary,
          icon: 'crown',
        };
      case 'premium':
      case 'pro':
        return {
          planName: 'Premium Plan',
          iconColor: '#FFD700',
          textColor: '#FFD700',
          icon: 'crown',
        };
      default:
        return {
          planName: planName,
          iconColor: theme.colors.primary,
          textColor: theme.colors.primary,
          icon: 'crown',
        };
    }
  };

  const planInfo = getPlanDisplayInfo();

  // Handle logout confirmation
  const handleLogout = () => {
    setLogoutAlertVisible(true);
  };

  const confirmLogout = () => {
    setLogoutAlertVisible(false);
    logout();
  };

  // Each section can optionally have a `promo` bar: { text, icon, color, onPress }
  const menuSections = [
    {
      title: 'Overview',
      data: [
        {
          title: 'Switch Store',
          icon: 'swap-horizontal',
          onPress: () => navigation.navigate('SwitchStore'),
        },
        {
          title: 'Dashboard',
          icon: 'view-dashboard',
          onPress: () => navigation.navigate('Dashboard'),
        },
      ],
    },
    {
      title: 'Master',
      data: [
        {
          title: 'Items',
          icon: 'package-variant',
          onPress: () => navigation.navigate('Itemlist', { fromMenu: true }),
        },
        (isPurchaseOrderEnabled || locked) && {
          title: 'Vendors',
          icon: 'truck',
          onPress: () => navigation.navigate('VendorList'),
        },

        {
          title: 'Customer',
          icon: 'account-group',
          onPress: () => navigation.navigate('PartyList'),
        },
        hasPermission(permissions.CAN_MANAGE_USERS) && {
            title: 'Manage Staff',
            icon: 'account-multiple',
            onPress: () => navigation.navigate('UserList'),
          },
      ],
      promo: {
        text: 'Manage products and inventory',
        icon: 'package-variant',
        color: '#FD9644',
        onPress: () => navigation.navigate('Itemlist', { fromMenu: true }),
      },
    },
    {
      title: 'Orders',
      data: [
        {
          title: 'Orders',
          icon: 'clipboard-list-outline',
          onPress: () => navigation.dispatch(StackActions.push('Orders')),
        },
        {
          title: 'New\nOrder',
          icon: 'plus-circle-outline',
          onPress: () => navigation.navigate('NewOrder'),
        },
        {
          title: 'Approved\nOrders',
          icon: 'clipboard-check-outline',
          onPress: () => navigation.navigate('PendingOrders'),
        },
      ],
      promo: {
        text: 'Take, track and invoice orders',
        icon: 'clipboard-list-outline',
        color: '#6C5CE7',
        onPress: () => navigation.dispatch(StackActions.push('Orders')),
      },
    },
    {
      title: 'Billing & Other Expenses',
      data: [
        {
          title: 'Quotations',
          icon: 'file-document-edit-outline',
          onPress: () => navigation.navigate('Quotations'),
        },
        {
          title: 'Proforma Invoice',
          icon: 'file-document-outline',
          onPress: () => navigation.navigate('Proformas'),
        },
        isPurchaseOrderEnabled && {
          title: 'Purchase Management',
          icon: 'credit-card-multiple',
          onPress: () =>
            navigation.navigate('Transactions', { purchase: true }),
        },
        isPurchaseOrderEnabled && hasPermission(permissions.CAN_VIEW_PURCHASES) && {
          title: 'Purchase Return',
          icon: 'file-undo-outline',
          onPress: () => navigation.navigate('PurchaseReturn'),
        },
        {
          title: 'Sales\nInvoices',
          icon: 'swap-horizontal',
          onPress: () => navigation.navigate('Transactions'),
        },
        hasPermission(permissions.CAN_VIEW_INVOICES) && {
          title: 'Sales Return',
          icon: 'file-undo-outline',
          onPress: () => navigation.navigate('SalesReturn'),
        },
        {
          title: 'Other\nExpenses',
          icon: 'cash',
          onPress: () => navigation.navigate('Expenses'),
        },
      ],
      promo: {
        text: 'Create a new sales invoice',
        icon: 'file-document-edit',
        color: '#0984E3',
        onPress: () => navigation.navigate('Transactions'),
      },
    },
    {
      title: 'Reports & Insights',
      data: [
        hasPermission(permissions.CAN_MANAGE_USERS) && {
          title: 'Reports',
          icon: 'file-chart',
          onPress: () => guard('Reports', () => navigation.navigate('Report')),
        },
        isPurchaseOrderEnabled && {
          title: 'All\nTransactions',
          icon: 'currency-inr',
          onPress: () => navigation.navigate('AllTransactions'),
        },
      ],
      promo: hasPermission(permissions.CAN_MANAGE_USERS)
        ? {
            text: 'Sales & performance reports',
            icon: 'chart-line',
            color: '#6C5CE7',
            onPress: () => navigation.navigate('Report'),
          }
        : null,
    },
    {
      title: 'Business Setup',
      data: [
        {
          title: 'Business\nProfile',
          icon: 'account-circle',
          onPress: () => navigation.navigate('Profile'),
        },
        {
          title: 'Print\nPreference',
          icon: 'printer',
          onPress: () => navigation.navigate('PrintPreference'),
        },
      ],
    },
    {
      title: 'Subscriptions',
      data: [
        hasPermission(permissions.CAN_MANAGE_SUBSCRIPTIONS) && {
          title: 'Plans &\nPricing',
          icon: 'currency-usd',
          onPress: () => navigation.navigate('Pricings'),
        },
        {
          title: 'Plan\nDetails',
          icon: 'crown-outline',
          onPress: () => navigation.navigate('ActivePlanDetails'),
        },
        {
          title: 'Our\nProducts',
          icon: 'package-variant-closed',
          onPress: () => navigation.navigate('OurProduct'),
        },
      ],
      promo:
        subscription?.planName === 'Free' &&
        hasPermission(permissions.CAN_MANAGE_SUBSCRIPTIONS)
          ? {
              text: 'Upgrade your plan today',
              icon: 'crown',
              color: '#F9A825',
              onPress: () => navigation.navigate('Pricings'),
            }
          : null,
    },
    {
      title: 'App',
      data: [
        hasPermission(permissions.CAN_MANAGE_USERS) && {
          title: 'User Activity',
          icon: 'history',
          onPress: () => navigation.navigate('UserActivity'),
        },
        {
          title: 'Settings',
          icon: 'cog',
          onPress: () => navigation.navigate('Settings'),
        },
        {
          title: 'How to\nUse',
          icon: 'play-circle',
          onPress: () => navigation.navigate('Tutorial'),
        },
        {
          title: 'Give\nFeedback',
          icon: 'message-draw',
          onPress: () => navigation.navigate('Feedback'),
        },
      ],
    },
    {
      title: 'Support',
      data: [
        {
          title: 'Help &\nSupport',
          icon: 'help-circle',
          onPress: () => navigation.navigate('Help'),
        },
        {
          title: 'Privacy\nPolicy',
          icon: 'shield-account',
          onPress: () => openTermsBottomSheet(),
        },
        {
          title: 'Logout',
          icon: 'logout',
          onPress: handleLogout,
          color: theme.colors.error,
          disabled: loading,
        },
      ],
    },
  ];

  const getProgressColor = () => {
    if (profileProgress < 30) return theme.colors.error;
    if (profileProgress < 70) return theme.colors.tertiary;
    return theme.colors.primary;
  };

  // Split items into rows of 4 for the grid
  const chunk = (arr, size) => {
    const rows = [];
    for (let i = 0; i < arr.length; i += size) {
      rows.push(arr.slice(i, i + size));
    }
    return rows;
  };

  const protectedFeatures = ['Vendors', 'Purchase Management', 'Manage Staff', 'Reports'];
  const featureFor = item => item.title === 'Purchase Return' ? 'Purchase Management' : protectedFeatures.includes(item.title) ? item.title : null;
  // Crown + lock only when the store has no plan
  const showCrown = item => locked && !!featureFor(item);
  const pressItem = item => {
    if (showCrown(item)) {
      setPlanAlertFeature(featureFor(item));
      setPlanAlertVisible(true);
      return;
    }
    item.onPress();
  };
  const getAccent = item =>
    item.color || ICON_COLORS[item.icon] || theme.colors.primary;

  const oneLine = title => title.replace(/\n/g, ' ');

  // ── 4+ items: small square tile + label below (unchanged) ──
  const renderTile = item => {
    const accent = getAccent(item);
    return (
      <TouchableOpacity
        key={item.title}
        activeOpacity={0.8}
        style={styles.mnTileCol}
        onPress={() => pressItem(item)}
        disabled={item.disabled}
      >
        <View
          style={[
            styles.mnTile,
            theme.dark && styles.mnTileDark,
            {
              backgroundColor: '#FFFFFF',
              borderColor: theme.dark ? `${accent}35` : theme.colors.outlineVariant,
            },
          ]}
        >
          <MCIcon name={item.icon} size={theme.dark ? 25 : 34} color={accent} />
          {showCrown(item) ? <PremiumBadge /> : null}
        </View>
        <Text
          numberOfLines={2}
          style={[
            styles.mnTileLabel,
            theme.dark && styles.mnTileLabelDark,
            { color: item.color || theme.colors.onSurface },
          ]}
        >
          {item.title}
        </Text>
      </TouchableOpacity>
    );
  };

  // Full-width action rows for sections with one or two items.
  const renderSingleBanner = (item, compact = false) => {
    const accent = getAccent(item);
    return (
      <TouchableOpacity
        key={item.title}
        activeOpacity={0.85}
        onPress={() => pressItem(item)}
        disabled={item.disabled}
        style={[
          styles.mnBannerSingle,
          compact && styles.mnBannerCompact,
          theme.dark && styles.mnBannerDark,
          { backgroundColor: `${accent}14`, borderColor: `${accent}55` },
        ]}
      >
        {showCrown(item) ? <PremiumBadge /> : null}
        <View style={[styles.mnBannerIcon, theme.dark && styles.mnBannerIconDark, compact && styles.mnBannerCompactIcon, { backgroundColor: '#FFFFFF' }]}>
          <MCIcon name={item.icon} size={theme.dark ? 22 : compact ? 22 : 28} color={accent} />
        </View>
        <Text
          numberOfLines={compact ? 2 : 1}
          style={[
            styles.mnBannerTitle,
            compact && styles.mnBannerCompactTitle,
            { color: item.color || theme.colors.onSurface },
          ]}
        >
          {oneLine(item.title)}
        </Text>
        {!compact && <MCIcon name="chevron-right" size={22} color={accent} />}
      </TouchableOpacity>
    );
  };

  // Promo bar + "More" button
  const renderPromo = promo => {
    if (!promo) return null;
    return (
      <TourTarget hint="Explore more services from this row." style={styles.mnPromoRow}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={promo.onPress}
          style={[
            styles.mnPromoBar,
            theme.dark && styles.mnPromoDark,
            {
              backgroundColor: theme.dark ? '#121F30' : theme.colors.elevation.level2,
              borderColor: theme.dark ? '#22344B' : theme.colors.outlineVariant,
            },
          ]}
        >
          <Text
            numberOfLines={1}
            style={[styles.mnPromoText, theme.dark && styles.mnPromoTextDark, { color: theme.colors.onSurface }]}
          >
            {promo.text}
          </Text>
          <MCIcon name={promo.icon} size={theme.dark ? 23 : 30} color={promo.color} />
        </TouchableOpacity>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={promo.onPress}
          style={[
            styles.mnMoreBtn,
            theme.dark && styles.mnPromoDark,
            {
              borderColor: theme.colors.outlineVariant,
              backgroundColor: theme.dark ? '#142741' : theme.colors.elevation.level1,
            },
          ]}
        >
          <Text style={[styles.mnMoreText, theme.dark && styles.mnPromoTextDark, { color: theme.colors.primary }]}>
            More
          </Text>
          <MCIcon name="arrow-right" size={18} color={theme.colors.primary} />
        </TouchableOpacity>
      </TourTarget>
    );
  };

  // Layout depends on how many items the section has
  const renderSectionBody = items => {
    const count = items.length;

    if (count === 1) {
      return renderSingleBanner(items[0]);
    }

    if (count === 2) {
      return <View style={{ flexDirection: 'row', gap: 10 }}>{items.map(item => renderSingleBanner(item, true))}</View>;
    }

    // Three or more actions share the same compact four-column icon layout.
    const rows = chunk(items, COLUMNS);
    return rows.map((row, rIdx) => (
      <TourTarget hint="Tap a shortcut to open that feature. Scroll down for more tools." key={`row-${rIdx}`} style={styles.mnTileRow}>
        {row.map(renderTile)}
        {/* empty spacers keep the last row aligned to 4 columns */}
        {Array.from({ length: COLUMNS - row.length }).map((_, i) => (
          <View key={`sp-${i}`} style={styles.mnTileCol} />
        ))}
      </TourTarget>
    ));
  };

  // Render each section
  const renderSection = ({ item: section }) => {
    const items = section.data.filter(Boolean);
    if (!items.length) return null;

    return (
      <View
        style={[
          styles.mnSection,
          {
            backgroundColor: menuBackground,
            borderBottomColor: theme.dark ? '#1B2A3D' : theme.colors.outlineVariant,
          },
        ]}
      >
        {section.title ? (
          <Text
            style={[styles.mnSectionTitle, { color: theme.colors.onSurface }]}
          >
            {section.title}
          </Text>
        ) : null}

        {renderSectionBody(items)}

        {renderPromo(section.promo)}
      </View>
    );
  };

  // Header component (profile hero)
  const listHeader = (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={() => navigation.navigate('Profile')}
    >
      <LinearGradient
        colors={[theme.colors.primary, `${theme.colors.primary}AA`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.mnHero}
      >
        <TourTarget hint="Tap your profile to review missing business details." style={styles.mnRingWrap}>
          <View accessibilityLabel={`Profile completion: ${profileProgress}%`} style={styles.profileRing}>
            <Svg width={68} height={68} viewBox="0 0 68 68">
              <Circle cx={34} cy={34} r={30} fill="#fff" stroke="#E0E0E0" strokeWidth={7} />
              <Circle cx={34} cy={34} r={30} fill="none" stroke={getProgressColor()} strokeWidth={7}
                strokeDasharray={2 * Math.PI * 30}
                strokeDashoffset={2 * Math.PI * 30 * (1 - profileProgress / 100)}
                rotation={-90} origin="34, 34" />
            </Svg>
            <View pointerEvents="none" style={styles.profileRingLabel}>
              <Text style={[styles.profilePercent, { color: theme.colors.primary }]}>{profileProgress}%</Text>
            </View>
          </View>
        </TourTarget>

        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text numberOfLines={1} style={styles.mnHeroName}>
            {user?.name || 'User Name'}
          </Text>
          {user?.email ? (
            <View style={styles.mnHeroLine}>
              <MCIcon name="email" size={14} color="#fff" />
              <Text numberOfLines={1} style={styles.mnHeroText}>
                {user?.email}
              </Text>
            </View>
          ) : null}
          <View style={styles.mnHeroLine}>
            <MCIcon name="phone" size={14} color="#fff" />
            <Text style={styles.mnHeroText}>
              {user?.phone || '9876543210'}
            </Text>
          </View>
          <TourTarget as={TouchableOpacity} hint="Open your plan to check limits and validity."
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Pricings')}
            style={styles.mnPlanPill}
          >
            <MCIcon name={planInfo.icon} size={14} color="#fff" />
            <Text style={styles.mnPlanText}>{planInfo.planName}</Text>
          </TourTarget>
        </View>
        <MCIcon name="chevron-right" size={26} color="#fff" />
      </LinearGradient>
    </TouchableOpacity>
  );

  // Footer component
  const listFooter = (
    <Text
      variant="bodySmall"
      style={[styles.versionText, { color: theme.colors.onSurfaceVariant }]}
    >
      App Version {appVersion}
    </Text>
  );

  return (
    <View
      style={[styles.container, { backgroundColor: menuBackground }]}
    >
      {planModal}
      <FlatList
        data={menuSections}
        renderItem={renderSection}
        keyExtractor={item => item.title}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        onScroll={handleTabBarScroll}
        scrollEventThrottle={16}
        ListHeaderComponent={listHeader}
        ListFooterComponent={listFooter}
      />

      {/* Existing alert (keep if needed for other purposes) */}
      {alertVisible && <CustomAlert
        visible={alertVisible}
        onDismiss={() => setAlertVisible(false)}
        title="Discard changes?"
        message="Are you sure you want to discard all changes and exit?"
        type="warning"
        actions={[
          { label: 'No', mode: 'outlined', color: theme.colors.primary, onPress: () => setAlertVisible(false) },
          { label: 'Yes', mode: 'contained', color: theme.colors.error, onPress: () => { setAlertVisible(false); navigation.goBack(); } },
        ]}
      />}
      {/* Plan required alert */}
      {planAlertVisible && <CustomAlert
        visible={planAlertVisible}
        onDismiss={() => setPlanAlertVisible(false)}
        title="Plan required"
        message={`${planAlertFeature} is available with a plan. Choose a plan to unlock it.`}
        type="warning"
        actions={[
          {
            label: 'Cancel',
            mode: 'outlined',
            color: theme.colors.primary,
            onPress: () => setPlanAlertVisible(false),
          },
          {
            label: 'View plans',
            mode: 'contained',
            color: theme.colors.primary,
            onPress: () => {
              setPlanAlertVisible(false);
              navigation.navigate('Pricings');
            },
          },
        ]}
      />}
      {/* Logout Confirmation Alert */}
      {logoutAlertVisible && <CustomAlert
        visible={logoutAlertVisible}
        onDismiss={() => setLogoutAlertVisible(false)}
        title="Confirm Logout"
        message="Are you sure you want to logout from your account?"
        type="warning"
        actions={[
          {
            label: 'No',
            mode: 'outlined',
            color: theme.colors.primary,
            onPress: () => setLogoutAlertVisible(false),
          },
          {
            label: 'Yes',
            mode: 'contained',
            color: theme.colors.error,
            onPress: confirmLogout,
          },
        ]}
      />}
      <TermsBottomSheet ref={termsSheetRef} lazyMount />
    </View>
  );
};

const styles = StyleSheet.create({
  profileRing: { width: 68, height: 68 },
  profileRingLabel: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  profilePercent: { fontSize: 16, fontWeight: '800' },
  mnTileDark: { width: 52, height: 52, borderRadius: 14 },
  mnTileLabelDark: { fontSize: 12, lineHeight: 16, marginTop: 6 },
  mnBannerDark: { minHeight: 50, paddingVertical: 8 },
  mnBannerIconDark: { width: 32, height: 32, borderRadius: 10 },
  mnPromoDark: { height: 44, borderRadius: 12 },
  mnPromoTextDark: { fontSize: 12 },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 110,
  },

  // ── Profile hero ──
  mnHero: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginVertical: 10,
    padding: 16,
    borderRadius: 20,
  },
  mnRingWrap: {
    backgroundColor: '#fff',
    borderRadius: 50,
    padding: 4,
  },
  mnHeroName: { color: '#fff', fontSize: 20, fontWeight: '800' },
  mnHeroLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  mnHeroText: { color: 'rgba(255,255,255,0.92)', fontSize: 13, flexShrink: 1 },
  mnPlanPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  mnPlanText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  // ── Sections ──
  mnSection: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  mnSectionTitle: {
    fontSize: 20,
    fontWeight: '700',
    marginBottom: 10,
    marginLeft: 2,
  },

  // ── Tile grid (4+ items) ──
  mnTileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  mnTileCol: { width: '23.5%', alignItems: 'center' },
  mnTile: {
    width: '100%',
    height: 72,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mnTileLabel: {
    marginTop: 5,
    fontSize: 14,
    fontWeight: '400',
    textAlign: 'center',
    lineHeight: 20,
  },

  // ── Shared row for 2 and 3 items ──
  mnRowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14,
  },

  // ── 1 item: wide banner ──
  mnBannerSingle: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  mnBannerCompact: { flex: 1, minHeight: 60, paddingHorizontal: 8, paddingVertical: 8 },
  mnBannerCompactIcon: { width: 32, height: 32, borderRadius: 9 },
  mnBannerCompactTitle: { fontSize: 12, marginLeft: 8, marginRight: 0 },
  mnBannerIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mnBannerTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    marginLeft: 12,
    marginRight: 8,
  },

  // ── 2 items: two banners ──
  mnBannerHalf: {
    width: '48.5%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
  },
  mnBannerHalfTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
    minHeight: 36,
  },

  // ── View button inside banners ──
  mnViewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 6,
  },
  mnViewText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  // ── 3 items: three button cards ──
  mnThird: {
    width: '31.5%',
    minHeight: 88,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  mnThirdArrow: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mnThirdIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mnThirdLabel: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 18,
  },

  // ── Promo bar + More ──
  mnPromoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 0,
  },
  mnPromoBar: {
    width: '66%',
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    paddingLeft: 16,
    paddingRight: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  mnPromoText: { flex: 1, fontSize: 15, fontWeight: '400', marginRight: 8 },
  mnMoreBtn: {
    width: '31.5%',
    height: 56,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  mnMoreText: { fontSize: 16, fontWeight: '700' },

  versionText: {
    textAlign: 'center',
    marginTop: 12,
    opacity: 0.6,
  },
});

export default Menu;
