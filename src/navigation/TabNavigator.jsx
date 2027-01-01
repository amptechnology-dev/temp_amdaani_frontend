import {catalogueKey, loadCatalogue} from '../utils/itemCatalogue';
import { tabTourLayout } from '../components/PageTour';
import React, { useState, useRef, useEffect } from 'react';
import { View, InteractionManager } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Portal, useTheme } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CreateBillSheet from './CreateBillSheet';
import CustomTabBar from './CustomTabBar';
import HomeScreen from '../screens/home/HomeScreen';
import AppHeader, { APP_HEADER_HEIGHT } from '../components/AppHeader';
import Item from '../screens/item/Item';
import Dashboard from '../screens/dashboard/Dashboard';
import Menu from '../screens/menu/Menu';
import { useAuth, permissions } from '../context/AuthContext';
import { useNavigation } from '@react-navigation/native';
import api from '../utils/api';
import {
  loadInvoiceProducts,
  clearInvoiceProducts,
} from '../utils/invoiceProductCache';

const Tab = createBottomTabNavigator();

const TabNavigator = () => {
  const navigation = useNavigation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { authState, hasPermission, fetchSubscription } = useAuth();
  const user = authState?.user;
  const store = authState?.user?.store;
  const [fabOpen, setFabOpen] = useState(false);
  const itemKey = catalogueKey(user);
  useEffect(() => {
    if (itemKey && authState.isAuthenticated) {
      loadCatalogue(itemKey, url => api.get(url)).catch(() => {});
    }
  }, [itemKey, authState.isAuthenticated]);
  const productCacheKey =
    authState.accessToken && store?._id
      ? `${store._id}:${authState.accessToken}`
      : null;
  const canCreateInvoice = hasPermission(permissions.CAN_CREATE_INVOICES);
  useFocusEffect(
    React.useCallback(() => {
      if (!productCacheKey || !canCreateInvoice) return;
      const task = InteractionManager.runAfterInteractions(() => {
        loadInvoiceProducts(productCacheKey, () =>
          api.get('/product?page=1&limit=50'),
        ).catch(() => {});
      });
      return () => task.cancel();
    }, [productCacheKey, canCreateInvoice]),
  );
  useEffect(() => () => clearInvoiceProducts(), [productCacheKey]);

  const refreshPlanRef = useRef(fetchSubscription);
  refreshPlanRef.current = fetchSubscription;
  useFocusEffect(
    React.useCallback(() => {
      refreshPlanRef.current();
    }, []),
  );

  const renderTabHeader = (overlay = false) => (
    <AppHeader
      overlay={overlay}
      statusBarHeight={overlay ? insets.top : undefined}
      title="AMDAANI"
      logoSource={require('../assets/images/amdaani-header.jpg')}
      logoUrl={user?.store?.logoUrl}
      avatarUri={`https://ui-avatars.com/api/?name=${encodeURIComponent(
        store?.name || 'User',
      )}&background=random`}
      showSettings={hasPermission(permissions.CAN_MANAGE_SETTINGS)}
      showAvatar={hasPermission(permissions.CAN_MANAGE_SETTINGS)}
      onSettingsPress={() => navigation.navigate('Settings')}
    />
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <Portal.Host>
      <Tab.Navigator
        screenLayout={tabTourLayout}
        screenOptions={({ route }) => ({
          tabBarStyle: { position: 'absolute' },
          header: () => renderTabHeader(false),
        })}
        tabBar={props => (
          <CustomTabBar {...props} fabOpen={fabOpen} setFabOpen={setFabOpen} />
        )}
      >
        <Tab.Screen
          name="Dashboard"
          component={Dashboard}
          options={{
            headerTransparent: true,
            headerStyle: { height: APP_HEADER_HEIGHT + insets.top },
            header: () => renderTabHeader(true),
          }}
        />
        <Tab.Screen name="Invoice" component={HomeScreen} />
        <Tab.Screen
          name="Add"
          component={() => <View />}
          options={{ tabBarLabel: '' }}
          listeners={{
            tabPress: e => e.preventDefault(),
          }}
        />
        <Tab.Screen name="Item" component={Item} />
        <Tab.Screen
          name="Menu"
          component={Menu}
          options={{
            header: () => (
              <AppHeader
                title={`${user?.store?.name}`}
                tagline={`${user?.store?.tagline}`}
                logoUrl={user?.store?.logoUrl}
                avatarUri={`https://ui-avatars.com/api/?name=${encodeURIComponent(
                  store?.name || 'User',
                )}&background=random`}
                showAvatar={hasPermission(permissions.CAN_MANAGE_SETTINGS)}
                showSettings={hasPermission(permissions.CAN_MANAGE_SETTINGS)}
                onSettingsPress={() => {
                  navigation.navigate('Settings');
                }}
              />
            ),
          }}
        />
      </Tab.Navigator>
      </Portal.Host>

      <CreateBillSheet
        visible={fabOpen}
        close={() => setFabOpen(false)}
        navigation={navigation}
      />
    </View>
  );
};

export default TabNavigator;
