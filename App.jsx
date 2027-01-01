import DueCollectionReport from './src/screens/report/DueCollectionReport';
import { StartupTourProvider, tourLayout } from './src/components/PageTour';
import React, { createContext, useContext, useEffect, useState } from 'react';
import useTaskNavigation from './src/hooks/useTaskNavigation';
const TaskSessionContext = createContext(null);
import { AccessibilityInfo, AppState, BackHandler, Easing, StatusBar } from 'react-native';
import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { createStackNavigator, useCardAnimation } from '@react-navigation/stack';
import { Provider as PaperProvider } from 'react-native-paper';
import Toast from 'react-native-toast-message';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import AuthNavigator from './src/navigation/AuthNavigator';
import TabNavigator from './src/navigation/TabNavigator';
import AddItem from './src/screens/item/AddItem';
import AddItems from './src/screens/sales/AddItems';
import ItemDetails from './src/screens/item/ItemDetails';
import ItemImport from './src/screens/item/ItemImport';
import VoiceNavigation from './src/screens/dashboard/VoiceNavigation';
import VoiceInvoice from './src/screens/sales/VoiceInvoice';
import AIWallet from './src/screens/dashboard/AIWallet';
import BillDraft from './src/screens/sales/BillDraft';
import NewSale from './src/screens/sales/NewSale';
import AddNewParty from './src/screens/party/AddNewParty';
import PartyList from './src/screens/party/PartyList';
import InvoiceDetail from './src/screens/InvoiceDetail';
import InvoiceChallan from './src/screens/orders/InvoiceChallan';
import DeliveryDocument from './src/screens/orders/DeliveryDocument';
import OrderLoadingSheet from './src/screens/orders/OrderLoadingSheet';
import PrintPreference from './src/screens/print/PrintPreference';
import Profile from './src/screens/profile/Profile';
import PricingCard from './src/screens/plans/pricings';
import ReviewOrder from './src/screens/plans/revieworder';
import PaymentOptions from './src/screens/plans/paymentoptions';
import Settings from './src/screens/menu/settings';
import Notifications from './src/screens/Notifications';
import {InboxProvider} from './src/context/InboxContext';
// import VoiceAgent from './src/components/VoiceAgent';
// import VoiceAuthentication from './src/screens/menu/VoiceAuthentication';
import HelpSupport from './src/screens/menu/help';
import SplashScreen from './src/screens/SplashScreen';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import { ThemeProvider, useThemeContext } from './src/context/ThemeContext';
import { navigationRef } from './src/navigation/navigation';
import { toastConfig } from './src/utils/toastConfig';
import PaymentScreen from './src/screens/plans/paymentscreen';
import PaymentSuccess from './src/screens/payments/PaymentSuccess';
import PaymentFailure from './src/screens/payments/PaymentFailure';
import Transactions from './src/screens/menu/Transactions';
import Orders from './src/screens/orders/Orders';
import Quotations, { QuotationEditor, Proformas } from './src/screens/orders/Quotations';
import QuotationPreview from './src/screens/orders/QuotationPreview';
import NewOrder from './src/screens/orders/NewOrder';
import OrderDetails from './src/screens/orders/OrderDetails';
import PendingOrders from './src/screens/orders/PendingOrders';
import { AppLockProvider } from './src/context/AppLockContext';
import AppLockGate from './src/components/AppLockGate';
import { SubscriptionProvider } from './src/context/SubscriptionContext';
import SalesReport from './src/screens/report/SalesReport';
import ReportScreen from './src/screens/report/ReportScreen';
import ProductReport from './src/screens/report/ProductReport';

import { OneSignal, LogLevel } from 'react-native-onesignal';
import NetworkBanner from './src/components/NetworkBanner';
import { PermissionAlertProvider } from './src/context/PermissionAlertProvider';
import PlanTransactions from './src/screens/plans/PlanTransactions';
import OnboardingScreen from './src/components/OnboardingScreen';
import { Printer } from './src/native/Printer';
import Feedback from './src/screens/menu/Feedback';
import DueInvoiceDetails from './src/screens/party/DueInvoiceDetails';
import DueReceivedDetails from './src/screens/party/DueReceivedDetails';
import InvoiceTransactions from './src/screens/sales/InvoiceTransactions';
import ProductWiseSalesReport from './src/screens/report/ProductWiseSales';
import ExpenseHead from './src/screens/menu/ExpenseHead';
import Expenses from './src/screens/menu/Expenses';
import Tutorial from './src/screens/menu/Tutorial';
import ExpenseHeadReport from './src/screens/report/ExpenseHeadReport';
import TagTutorial from './src/screens/menu/TagTutorial';
import OurProduct from './src/screens/OurProduct/OurProduct';
import VendorList from './src/screens/vendor/VendorList';
import AddNewVendor from './src/screens/vendor/AddNewVendor';
import Purchase from './src/screens/Purchase/Purchase';
import AdjustStock from './src/screens/item/Stocks';
import StockTransactionScreen from './src/screens/item/StocksTransactions';
import PurchaseReturn from './src/screens/Purchase/PurchaseReturn';
import PurchaseDetail from './src/screens/PurchaseDetail';
import PurchasePayments from './src/screens/Purchase/PurchasePayments';
import InvoicePayments from './src/screens/sales/InvoicePayments';
import AllTransactions from './src/screens/menu/AllTransactions';
import VendorDueDetails from './src/screens/vendor/VendorDueDetails';
import VendorDuePaidDetails from './src/screens/vendor/VendorDuePaidDetails';
import Item from './src/screens/item/Item';
import UsersList from './src/screens/menu/UserList';
import GstReport from './src/screens/report/GstReport';
import AddPurchaseItems from './src/screens/Purchase/AddPurchaseItems';
import ProfitLossReport from './src/screens/report/ProfitLossReport';
import StockReports from './src/screens/report/StockReports';
import ExpiryReport from './src/screens/report/ExpiryReport';
import UserActivity from './src/screens/menu/UserActivity';
import ActivePlanDetails from './src/screens/menu/ActivePlanDetails';
import PurchaseReport from './src/screens/report/PurchaseReport';
import CancelledReport from './src/screens/report/CancelledReport';
import SundryCreditorsReport from './src/screens/report/SundryCreditorsReport';
import SundryDebtorsReport from './src/screens/report/SundryDebtorsReport';

import { withStorePlan } from './src/components/PlanAccess';
import StoreSelectionScreen from './src/screens/auth/StoreSelectionScreen';
import CreateStoreScreen from './src/screens/auth/CreateStoreScreen';

const PlannedVendorList = withStorePlan(VendorList, 'Vendors');
const PlannedAddNewVendor = withStorePlan(AddNewVendor, 'Vendors');
const PlannedVendorDueDetails = withStorePlan(VendorDueDetails, 'Vendors');
const PlannedVendorDuePaidDetails = withStorePlan(VendorDuePaidDetails, 'Vendors');
const PlannedPurchase = withStorePlan(Purchase, 'Purchase Management');
const PlannedPurchaseReturn = withStorePlan(PurchaseReturn, 'Purchase Management');
const PlannedPurchaseDetail = withStorePlan(PurchaseDetail, 'Purchase Management');
const PlannedPurchasePayments = withStorePlan(PurchasePayments, 'Purchase Management');
const PlannedAddPurchaseItems = withStorePlan(AddPurchaseItems, 'Purchase Management');
const PlannedAddPurchaseItem = withStorePlan(AddItem, 'Purchase Management');
const PlannedUsersList = withStorePlan(UsersList, 'Manage Staff');
const PlannedUserActivity = withStorePlan(UserActivity, 'Manage Staff');
const PlannedAdjustStock = withStorePlan(AdjustStock, 'Stock Management');
const PlannedStockTransactionScreen = withStorePlan(StockTransactionScreen, 'Stock Management');
const PlannedStockReport = withStorePlan(StockReports, 'Stock Management');
const PlannedSalesReport = withStorePlan(SalesReport, 'Reports');
const PlannedReportScreen = withStorePlan(ReportScreen, 'Reports');
const PlannedProductReport = withStorePlan(ProductReport, 'Reports');
const PlannedProductWiseSalesReport = withStorePlan(ProductWiseSalesReport, 'Reports');
const PlannedExpenseHeadReport = withStorePlan(ExpenseHeadReport, 'Reports');
const PlannedGstReport = withStorePlan(GstReport, 'Reports');
const PlannedProfitLossReport = withStorePlan(ProfitLossReport, 'Reports');
const PlannedPurchaseReport = withStorePlan(PurchaseReport, 'Reports');
const PlannedCancelledReport = withStorePlan(CancelledReport, 'Reports');
const PlannedDueCollectionReport = withStorePlan(DueCollectionReport, 'Reports');
const PlannedExpiryReport = withStorePlan(ExpiryReport, 'Reports');
const PlannedBatchStockReport = withStorePlan(StockReports, 'Reports');
const PlannedSundryCreditorsReport = withStorePlan(SundryCreditorsReport, 'Reports');
const PlannedSundryDebtorsReport = withStorePlan(SundryDebtorsReport, 'Reports');
const PlannedTransactions = withStorePlan(Transactions, route => route.params?.purchase ? 'Purchase Management' : null);

const Stack = createStackNavigator();

function VoiceInvoiceRoute(props) {
  const { current } = useCardAnimation();
  return <VoiceInvoice {...props} cardProgress={current.progress} />;
}

const voiceTransition = {
  detachPreviousScreen: false,
  transitionSpec: {
    // VoiceInvoice runs its own staggered entrance.
    open: { animation: 'timing', config: { duration: 0 } },
    close: { animation: 'timing', config: { duration: 680, easing: Easing.inOut(Easing.cubic) } },
  },
  cardStyleInterpolator: ({ current }) => ({
    cardStyle: {
      opacity: current.progress.interpolate({
        inputRange: [0, 0.46, 1],
        outputRange: [0, 1, 1],
      }),
    },
  }),
};

function RootNavigator() {
  const { loading, authState } = useAuth();
  const { theme } = useThemeContext();
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReduceMotion(value);
    });
    const listener = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { active = false; listener.remove(); };
  }, []);
  //   const [showSplash, setShowSplash] = useState(true);

  //   // Show splash for at least 2 seconds
  //   useEffect(() => {
  //     const timer = setTimeout(() => {
  //       setShowSplash(false);
  //     }, 2000);

  //     return () => clearTimeout(timer);
  //   }, []);

  //   // Show splash if either loading or forced splash duration
  // if (loading) {
  //   return <SplashScreen />;
  // }

  return (
    <>
      <StatusBar
        barStyle={theme.dark ? 'light-content' : 'dark-content'}
        backgroundColor={theme.colors.background}
      />
      <InboxProvider>
      <Stack.Navigator screenLayout={tourLayout}
        screenOptions={{
          headerShown: false,
          animationEnabled: !reduceMotion,
          animationTypeForReplace: 'push',
          presentation: 'card',
          transitionSpec: {
            open: { animation: 'timing', config: { duration: 220, easing: Easing.out(Easing.cubic) } },
            close: { animation: 'timing', config: { duration: 180, easing: Easing.inOut(Easing.quad) } },
          },
          cardStyleInterpolator: ({ current }) => ({
            cardStyle: {
              opacity: current.progress,
              transform: [
                {
                  translateX: current.progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [32, 0],
                  }),
                },
              ],
            },
          }),
        }}
        initialRouteName={authState.isAuthenticated ? 'MainTabs' : 'Auth'}
      >
        <Stack.Screen name="Auth" component={AuthNavigator} />
        <Stack.Screen name="SwitchStore" component={StoreSelectionScreen} initialParams={{ switching: true }} />
        <Stack.Screen name="CreateStore" component={CreateStoreScreen} />
        <Stack.Screen name="MainTabs" component={TabNavigator} />
        <Stack.Screen name="ItemImport" component={ItemImport} />
        <Stack.Screen name="VoiceNavigation" component={VoiceNavigation} />
        <Stack.Screen name="AIWallet" component={AIWallet} />
        <Stack.Screen name="AddItem" component={AddItem} options={({ route }) => ({
          presentation: 'card',
          animationEnabled: !route.params?.item && !reduceMotion,
          cardStyle: { backgroundColor: theme.colors.background },
          transitionSpec: {
            open: { animation: 'timing', config: { duration: 240, easing: Easing.out(Easing.cubic) } },
            close: { animation: 'timing', config: { duration: 180, easing: Easing.inOut(Easing.quad) } },
          },
          cardStyleInterpolator: ({ current }) => ({
            cardStyle: {
              opacity: current.progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
              transform: [{ translateX: current.progress.interpolate({ inputRange: [0, 1], outputRange: [32, 0] }) }],
            },
          }),
        })} />
        <Stack.Screen name="ItemDetails" component={ItemDetails} />
        <Stack.Screen name="VoiceInvoice" options={reduceMotion ? { animation: 'none', detachPreviousScreen: false } : voiceTransition}>
          {props => <VoiceInvoiceRoute {...props} reduceMotion={reduceMotion} />}
        </Stack.Screen>
        <Stack.Screen name="BillDraft" component={BillDraft} />
        <Stack.Screen name="NewSale" component={NewSale} />
        <Stack.Screen name="AddParty" component={AddNewParty} />
        <Stack.Screen name="AddItemSales" component={AddItems} />
        <Stack.Screen name="InvoiceDetail" component={InvoiceDetail} options={{ animationEnabled: false }} />
        <Stack.Screen name="InvoiceChallan" component={InvoiceChallan} />
        <Stack.Screen name="DeliveryDocument" component={DeliveryDocument} />
        <Stack.Screen name="OrderLoadingSheet" component={OrderLoadingSheet} />
        <Stack.Screen name="PrintPreference" component={PrintPreference} />
        <Stack.Screen name="PartyList" component={PartyList} />
        <Stack.Screen name="Itemlist" component={Item} />
        <Stack.Screen name="Pricings" component={PricingCard} />
        <Stack.Screen name="ReviewOrder" component={ReviewOrder} />
        <Stack.Screen name="PaymentOptions" component={PaymentOptions} />
        <Stack.Screen name="Settings" component={Settings} />
        <Stack.Screen name="Notifications" component={Notifications} />
        {/* <Stack.Screen name="VoiceAuthentication" component={VoiceAuthentication} /> */}
        <Stack.Screen name="Help" component={HelpSupport} />
        <Stack.Screen name="PaymentScreen" component={PaymentScreen} />
        <Stack.Screen name="PaymentSuccess" component={PaymentSuccess} />
        <Stack.Screen name="PaymentFailure" component={PaymentFailure} />
        <Stack.Screen name="Transactions" component={PlannedTransactions} />
        <Stack.Screen name="Orders" component={Orders} />
        <Stack.Screen name="Proformas" component={Proformas} />
        <Stack.Screen name="Quotations" component={Quotations} />
        <Stack.Screen name="QuotationPreview" component={QuotationPreview} />
        <Stack.Screen name="QuotationEditor" component={QuotationEditor} />
        <Stack.Screen name="NewOrder" component={NewOrder} />
        <Stack.Screen name="OrderDetails" component={OrderDetails} />
        <Stack.Screen name="PendingOrders" component={PendingOrders} />
        <Stack.Screen name="PlanTransactions" component={PlanTransactions} />
        <Stack.Screen name="DueInvoiceDetails" component={DueInvoiceDetails} />
        <Stack.Screen name="DueReceivedDetails" component={DueReceivedDetails} />
        <Stack.Screen name="AllTransactions" component={AllTransactions} />
        <Stack.Screen name="VendorDueDetails" component={PlannedVendorDueDetails} />
        <Stack.Screen name="VendorDuePaidDetails" component={PlannedVendorDuePaidDetails} />
        <Stack.Screen name="Expenses" component={Expenses} />
        <Stack.Screen name="Tutorial" component={Tutorial} />
        <Stack.Screen name="TagTutorial" component={TagTutorial} />
        <Stack.Screen name="ExpenseHeadReport" component={PlannedExpenseHeadReport} />
        <Stack.Screen name="SalesReturn" component={PurchaseReturn} />
        <Stack.Screen name="PurchaseReturn" component={PlannedPurchaseReturn} />
        <Stack.Screen name="PurchaseDetail" component={PlannedPurchaseDetail} />
        <Stack.Screen name="PurchasePayments" component={PlannedPurchasePayments} />
        <Stack.Screen name="InvoicePayments" component={InvoicePayments} />
        <Stack.Screen name="GstReport" component={PlannedGstReport} />
        <Stack.Screen name="UserList" component={PlannedUsersList} />
        <Stack.Screen name="AddPurchaseItems" component={PlannedAddPurchaseItems} />
        <Stack.Screen name="AddPurchaseItem" component={PlannedAddPurchaseItem} />
        <Stack.Screen name="UserActivity" component={PlannedUserActivity} />
        <Stack.Screen name="ActivePlanDetails" component={ActivePlanDetails} />

        <Stack.Screen
          name="InvoiceTransactions"
          component={InvoiceTransactions}
        />
        <Stack.Screen
          name="ProductWiseSalesReport"
          component={PlannedProductWiseSalesReport}
        />
        <Stack.Screen name="Stocks" component={PlannedAdjustStock} />
        <Stack.Screen
          name="StockTransactionScreen"
          component={PlannedStockTransactionScreen}
        />
        <Stack.Screen name="OurProduct" component={OurProduct} />
        <Stack.Screen
          name="Onboarding"
          component={OnboardingScreen}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="Profile"
          component={Profile}
          options={{
            presentation: 'modal',
            animationTypeForReplace: 'push',
            cardStyleInterpolator: ({ current, layouts }) => ({
              cardStyle: {
                transform: [
                  {
                    translateX: current.progress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [-layouts.screen.width, 0],
                    }),
                  },
                ],
              },
            }),
          }}
        />
        <Stack.Screen name="Report" component={PlannedReportScreen} />
        <Stack.Screen name="SalesReport" component={PlannedSalesReport} />
        <Stack.Screen name="ProductReport" component={PlannedProductReport} />
        <Stack.Screen name="ProfitLossReport" component={PlannedProfitLossReport} />
        <Stack.Screen name="Feedback" component={Feedback} />
        <Stack.Screen name="VendorList" component={PlannedVendorList} />
        <Stack.Screen name="AddVendor" component={PlannedAddNewVendor} />
        <Stack.Screen name="Purchase" component={PlannedPurchase} />
        <Stack.Screen name="StockReport" component={PlannedStockReport} />
        <Stack.Screen name="DueCollectionReport" component={PlannedDueCollectionReport} />
        <Stack.Screen name="ExpiryReport" component={PlannedExpiryReport} />
        <Stack.Screen name="BatchStockReport" component={PlannedBatchStockReport} />
        <Stack.Screen name="PurchaseReport" component={PlannedPurchaseReport} />
        <Stack.Screen name="CancelledSalesReport" component={PlannedCancelledReport} />
        <Stack.Screen name="CancelledPurchaseReport" component={PlannedCancelledReport} />

        <Stack.Screen
          name="SundryCreditorsReport"
          component={PlannedSundryCreditorsReport}
        />
        <Stack.Screen
          name="SundryDebtorsReport"
          component={PlannedSundryDebtorsReport}
        />
      </Stack.Navigator>
      </InboxProvider>
      <Toast config={toastConfig} />
    </>
  );
}

function App({ taskSessionId } = {}) {
  useEffect(() => {
    // Run auto reconnect once when app starts
    Printer.autoReconnectOnStartup();

    // Optionally, recheck when app returns from background
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        Printer.autoReconnectOnStartup();
      }
    });

    return () => subscription.remove();
  }, []);

  // Enable verbose logging for debugging (remove in production)
  // OneSignal.Debug.setLogLevel(LogLevel.Verbose);
  // Initialize with your OneSignal App ID
  OneSignal.initialize('9407f3f6-b54a-492a-a5c1-eb57a77fb330');
  // Use this method to prompt for push notifications.
  return (
    <TaskSessionContext.Provider value={taskSessionId}>
      <ThemeProvider>
        <StartupTourProvider>
          <AppWithTheme />
        </StartupTourProvider>
      </ThemeProvider>
    </TaskSessionContext.Provider>
  );
}
// const linking = {
//   prefixes: ['billing://'],
//   config: {
//     screens: {
//       PaymentSuccess: 'payment-success',
//       PaymentFailure: 'payment-failure',
//     },
//   },
// };
const linking = {
  prefixes: [
    'billing://',
    'https://amptechnology.in',
    'https://www.amptechnology.in',
  ],
  config: {
    screens: {
      PaymentSuccess: 'payment-success',
      PaymentFailure: 'payment-failure',
      OurProduct: {
        path: 'our-products/:id?', // ← add ":id?" to support optional ID param
        parse: {
          id: id => id ?? null, // safely parse ID
        },
      },
    },
  },
};

// separate wrapper to consume theme context
function AppWithTheme() {
  const { theme } = useThemeContext();
  return (
    <PaperProvider theme={theme}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <BottomSheetModalProvider>
          <PermissionAlertProvider>
            <AuthProvider>
              <AuthAwareApp />
              <NetworkBanner />
              <Toast config={toastConfig} />
            </AuthProvider>
          </PermissionAlertProvider>
        </BottomSheetModalProvider>
      </GestureHandlerRootView>
    </PaperProvider>
  );
}

function AuthAwareApp() {
  const { authState } = useAuth();
  const navRef = useNavigationContainerRef();
  // const [agentPage,setAgentPage]=useState(null);
  const taskSessionId = useContext(TaskSessionContext);
  const taskNavigation = useTaskNavigation(taskSessionId, authState.user?._id, authState.user?.store?._id);

  useEffect(() => {
    const backAction = () => {
      if (!navRef.isReady()) return false;

      const state = navRef.getRootState();
      const currentRoute = navRef.getCurrentRoute()?.name;

      // 🧠 If app was opened via deep link (cold start) and only 1 route is present
      if (state.routes.length === 1 && currentRoute === 'OurProduct') {
        // Go back to MainTabs instead of exiting or crashing
        navRef.reset({
          index: 0,
          routes: [{ name: 'MainTabs' }],
        });
        return true;
      }

      return false; // allow normal back
    };

    const backHandler = BackHandler.addEventListener(
      'hardwareBackPress',
      backAction,
    );
    return () => backHandler.remove();
  }, [navRef]);

  if (authState.isAuthenticated && !taskNavigation.ready) return null;

  return authState.isAuthenticated ? (
    <AppLockProvider>
      <AppLockGate>
        <NavigationContainer key={authState.user?.store?._id || 'session'} ref={navRef} linking={linking} initialState={taskNavigation.initialState} onStateChange={state=>{ taskNavigation.save(state); }} onReady={() => {taskNavigation.save(navRef.getRootState());}}>
          <RootNavigator />
        </NavigationContainer>
        {/* <VoiceAgent navigation={navRef} page={agentPage} /> */}
      </AppLockGate>
    </AppLockProvider>
  ) : (
    <NavigationContainer ref={navRef} linking={linking}>
      <RootNavigator />
    </NavigationContainer>
  );
}

export default App;
