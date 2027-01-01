import {clearInvoiceProducts} from '../utils/invoiceProductCache';
import {clearNavigation} from '../utils/privateNavigation';
import {readSession, saveSession, clearSession} from '../utils/sessionStorage';
import {clearCatalogue} from '../utils/itemCatalogue';
import { beginPlanRefresh } from '../utils/planRefresh';
// src/context/AuthContext.js
import React, {
  createContext,
  useState,
  useEffect,
  useContext,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { AppState } from 'react-native'; // ✅ FIX: add this import
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { jwtDecode } from 'jwt-decode';
import {
  resetToAuth,
  resetToMainTabs,
  resetToOnboarding,
} from '../navigation/navigation';
import { buildStoreSession } from '../utils/storeSession';
import api, { setAuthHandlers } from '../utils/api';
import {unregisterDevice} from '../utils/notificationDevice';
import SplashScreen from '../screens/SplashScreen';
import { ensureNotificationPermission } from '../utils/permissions';
import OnboardingScreen from '../components/OnboardingScreen';
import { extractErrorMessage } from '../utils/errorHandler';
import { getDeviceHeaders } from '../utils/deviceInfo';

export const roles = {
  OWNER: 'owner',
  MANAGER: 'manager',
  STAFF: 'staff',
};

export const permissions = {
  ALL: 'all',
  CAN_MANAGE_USERS: 'manage_users',
  CAN_MANAGE_STORE: 'manage_store',
  CAN_MANAGE_PRODUCTS: 'manage_products',
  CAN_MANAGE_CATEGORIES: 'manage_categories',
  CAN_CREATE_INVOICES: 'create_invoices',
  CAN_EDIT_INVOICES: 'edit_invoices',
  CAN_CANCEL_INVOICES: 'cancel_invoices',
  CAN_VIEW_INVOICES: 'view_invoices',
  CAN_MANAGE_SETTINGS: 'manage_settings',
  CAN_MANAGE_STOCKS: 'manage_stocks',
  CAN_MANAGE_SUBSCRIPTIONS: 'manage_subscriptions',
  CAN_CREATE_PURCHASES: 'create_purchases',
  CAN_EDIT_PURCHASES: 'edit_purchases',
  CAN_CANCEL_PURCHASES: 'cancel_purchases',
  CAN_VIEW_PURCHASES: 'view_purchases',
  CAN_SEE_REPORTS: 'see_reports',
};

export let isBootstrapping = true; // stays true until splash done
const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [authState, setAuthState] = useState({
    isAuthenticated: false,
    user: null,
    accessToken: null,
    refreshToken: null,
    tempToken: null,
  });
  const authRef = useRef(authState);
  authRef.current = authState;
  const [loading, setLoading] = useState(true);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(false);

  const [subscription, setSubscription] = useState(null);
  const [usage, setUsage] = useState(null);
  const [subLoading, setSubLoading] = useState(false);
  const [planCheck, setPlanCheck] = useState({ storeId: null, status: 'loading' });
  const planRequest = useRef(0);
  const planStatus = planCheck.storeId === authState.user?.store?._id ? planCheck.status : 'loading';

  useEffect(() => {
    setAuthHandlers(updateAuthState, logout);
  }, []);

  // ── Bootstrap ────────────────────────────────────────────────
  useEffect(() => {
    let isMounted = true;
    const loadAuth = async () => {
      const startTime = Date.now();
      const MIN_SPLASH_DURATION = 2000;

      try {
        const onboardingCompleted = await AsyncStorage.getItem(
          '@onboarding_completed',
        );
        if (isMounted) {
          setHasCompletedOnboarding(onboardingCompleted === 'true');
        }

        const storedAuth = await readSession();
        if (storedAuth) {
          const parsedAuth = JSON.parse(storedAuth);
          if (parsedAuth.accessToken) {
            const decoded = jwtDecode(parsedAuth.accessToken);

            if (decoded.exp * 1000 > Date.now()) {
              if (isMounted)
                setAuthState({ ...parsedAuth, isAuthenticated: true });
            } else if (parsedAuth.refreshToken) {
              try {
                const res = await api.post('/auth/refresh-tokens', {
                  refreshToken: parsedAuth.refreshToken,
                });
                if (res.success && res.data) {
                  const updatedAuth = {
                    ...parsedAuth,
                    accessToken: res.data.accessToken,
                    refreshToken: res.data.refreshToken,
                    isAuthenticated: true,
                  };
                  await saveSession(JSON.stringify(updatedAuth));
                  if (isMounted) setAuthState(updatedAuth);
                } else {
                  if (isMounted) setAuthState({ isAuthenticated: false });
                }
              } catch {
                if (isMounted) setAuthState({ isAuthenticated: false });
              }
            } else {
              if (isMounted) setAuthState({ isAuthenticated: false });
            }
          }
        } else {
          if (isMounted) setAuthState({ isAuthenticated: false });
        }
      } catch {
        if (isMounted) setAuthState({ isAuthenticated: false });
      } finally {
        const elapsed = Date.now() - startTime;
        const remaining = Math.max(0, MIN_SPLASH_DURATION - elapsed);
        setTimeout(() => {
          if (isMounted) {
            isBootstrapping = false; // ✅ FIX 1: mark bootstrap done so api.js can trigger logout
            setLoading(false);
          }
        }, remaining);
      }
    };

    loadAuth();
    return () => {
      isMounted = false;
    };
  }, []);

  // ✅ FIX 2: AppState listener — check token when app resumes from background
  useEffect(() => {
    const appStateRef = { current: AppState.currentState };

    const handleAppStateChange = async nextState => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextState === 'active' &&
        authState.isAuthenticated
      ) {
        try {
          const storedAuth = await readSession();
          if (!storedAuth) return logout(false);

          const { accessToken } = JSON.parse(storedAuth);
          if (!accessToken) return logout(false);

          const decoded = jwtDecode(accessToken);
          const isExpired = decoded.exp * 1000 < Date.now();

          if (isExpired) {
            // Let api.js interceptor handle refresh + logout automatically
            await api.get('/auth/me');
          }
        } catch {
          // api.js 401 interceptor handles logout
        }
      }
      appStateRef.current = nextState;
    };

    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [authState.isAuthenticated, authState.user?.store?._id]);

  // ── rest of your existing code unchanged ─────────────────────

  useEffect(() => {
    if (authState.isAuthenticated) {
      ensureNotificationPermission();
      fetchUserProfile();
    }
    // Refresh on session/store changes, not on profile updates.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authState.isAuthenticated, authState.user?.store?._id]);

  useEffect(() => {
    if (authState.isAuthenticated) {
      fetchSubscription();
    } else {
      setSubscription(null);
      setUsage(null);
    }
  }, [authState.isAuthenticated, authState.user?.store?._id]);

  const fetchSubscription = async () => {
    const session = authRef.current;
    const storeId = session.user?.store?._id;
    const request = ++planRequest.current;
    setSubLoading(true);
    // A refresh for the same verified store must not unmount protected screens.
    // Purchase refreshes on focus; unmounting it here would start that refresh again.
    setPlanCheck(previous => beginPlanRefresh(previous, storeId));
    try {
      const response = await api.get('/subscription/get-active-subscriptions');
      if (authRef.current.user?.store?._id !== storeId || request !== planRequest.current) return;
      if (response && response.success !== true) throw new Error('Unable to verify store plan');
      setPlanCheck({ storeId, status: response?.data?.subscription ? 'active' : 'none' });
      if (response?.data && response.data.subscription) {
        setSubscription(response.data.subscription);
        setUsage(response.data.usage);
      } else {
        setSubscription(null);
        setUsage(null);
      }
    } catch (err) {
      if (authRef.current.user?.store?._id === storeId && request === planRequest.current) {
        setPlanCheck({ storeId, status: 'error' });
      }
      if (__DEV__) console.error('[Subscription] Error');
    } finally {
      if (authRef.current.user?.store?._id === storeId && request === planRequest.current) setSubLoading(false);
    }
  };

  const canCreateInvoice = () => {
    if (!subscription) {
      return {
        allowed: false,
        reason: 'no-subscription',
        message: 'No active subscription found. Please subscribe to a plan.',
      };
    }
    const now = new Date();
    const endDate = new Date(subscription.endDate);
    if (now > endDate) {
      return {
        allowed: false,
        reason: 'expired',
        message: 'Your subscription has expired. Please renew your plan.',
      };
    }
    if (usage && subscription.usageLimits?.invoices !== undefined) {
      if (
        subscription?.usageLimits?.unlimited !== true &&
        usage.invoicesUsed >= subscription.usageLimits.invoices
      ) {
        return {
          allowed: false,
          reason: 'limit',
          message:
            'You have reached your invoice limit. Please upgrade your plan.',
        };
      }
    }
    return { allowed: true };
  };

  const fetchUserProfile = async () => {
    const session = authRef.current;
    try {
      const res = await api.get('/auth/me');
      if (res.success && res.data && authRef.current.accessToken === session.accessToken) {
        const profile = res.data.user || res.data;
        const store = res.data.store || profile.store;
        const selectedStore = session.user?.store;
        await updateAuthState({
          ...authRef.current,
          user: {
            ...session.user,
            ...profile,
            store: store?._id === selectedStore?._id ? { ...selectedStore, ...store } : selectedStore || store,
            role: res.data.role || (typeof profile.role === 'object' ? profile.role : session.user?.role),
          },
        });
      }
    } catch (error) {
      if (__DEV__) console.error('[Auth] Failed to fetch user profile');
    }
  };

  const hasPermission = useCallback(requiredPermission => {
    const userRole = authState?.user?.role;
    if (!userRole) return false;
    if (userRole.name === roles.OWNER) return true;
    const userPermissions = userRole.permissions || [];
    return (
      userPermissions.includes(permissions.ALL) ||
      userPermissions.includes(requiredPermission)
    );
  }, [authState?.user?.role]);

  const updateAuthState = async newState => {
    if (typeof newState === 'function') newState = newState(authRef.current);
    if (newState === authRef.current) return;
    const previous = authRef.current.user;
    if (previous && (previous._id !== newState.user?._id ||
        previous.store?._id !== newState.user?.store?._id)) {
      clearCatalogue();
      clearInvoiceProducts();
      await clearNavigation();
    }
    await saveSession(JSON.stringify(newState));
    authRef.current = newState;
    setAuthState(prev => {
      if (JSON.stringify(prev) === JSON.stringify(newState)) return prev;
      return newState;
    });
  };

  const setAuthFromStorage = async () => {
    const storedAuth = await readSession();
    if (storedAuth) {
      const parsedAuth = JSON.parse(storedAuth);
      setAuthState(parsedAuth);
    }
  };

  const sendOtp = async phone => {
    try {
      const res = await api.post('/auth/get-otp', { phone });
      if (res.success)
        Toast.show({ type: 'success', text1: 'Success', text2: res.message });
      return res;
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Failed', text2: err.message });
      return { success: false, message: err.message || 'Failed to send OTP' };
    }
  };

  const verifyOtp = async (phone, otp) => {
    const deviceHeaders = await getDeviceHeaders();
    try {
      const res = await api.post(
        '/auth/verify-otp',
        { phone, otp },
        { headers: deviceHeaders },
      );
      if (res.success) {
        if (res.data?.storeSelectionToken) {
          await updateAuthState({
            isAuthenticated: false, user: null, accessToken: null,
            refreshToken: null, tempToken: null,
            storeSelectionToken: res.data.storeSelectionToken,
            stores: res.data.stores || [],
          });
        } else if (res.data?.user) {
          const newAuthState = buildStoreSession(res.data);
          await updateAuthState(newAuthState);
        } else if (res.data?.tempToken) {
          // ✅ persist tempToken to storage so completeRegistration can read it
          const tempAuthState = {
            isAuthenticated: false,
            user: null,
            accessToken: null,
            refreshToken: null,
            tempToken: res.data.tempToken,
          };
          await saveSession(JSON.stringify(tempAuthState));
          setAuthState(tempAuthState);
        }
      }
      return res;
    } catch (err) {
      return { success: false, message: err.message || 'Failed to verify OTP' };
    }
  };

  const getSelectionConfig = () => {
    const token = authRef.current.storeSelectionToken;
    if (!token) throw new Error('Session expired. Please verify OTP again.');
    return { headers: { Authorization: 'Bearer ' + token }, skipAuthRefresh: true };
  };

  const fetchStores = async (switching = false) => {
    const res = switching
      ? await api.get('/auth/my-stores')
      : await api.get('/auth/stores-for-selection', getSelectionConfig());
    if (!res?.success || !Array.isArray(res.data)) throw new Error(res?.message || 'Unable to load stores.');
    return res.data;
  };

  const selectStore = async (storeId, switching = false) => {
    const config = switching ? {} : getSelectionConfig();
    config.headers = { ...await getDeviceHeaders(), ...config.headers };
    const res = await api.post(switching ? '/auth/switch-store' : '/auth/select-store', { storeId }, config);
    if (!res?.success) throw new Error(res?.message || 'Unable to select store.');
    const session = buildStoreSession(res.data);
    setSubscription(null);
    setUsage(null);
    setPlanCheck({ storeId: session.user?.store?._id, status: 'loading' });
    await updateAuthState(session);
    return res;
  };

  const createStore = async formData => {
    const res = await api.post('/auth/create-store', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    if (!res?.success) throw new Error(res?.message || 'Unable to create store.');
    return res;
  };

  const completeRegistration = async formData => {
    try {
      // Read directly from storage — don't trust stale closure state
      const storedAuth = await readSession();
      const tempToken = storedAuth
        ? JSON.parse(storedAuth).tempToken
        : authState.tempToken;

      if (!tempToken) {
        return {
          success: false,
          message: 'Session expired. Please verify OTP again.',
        };
      }


      const res = await api.post('/auth/register', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
          Authorization: `Bearer ${tempToken}`,
        },
      });

      if (res.success) {
        const newAuthState = {
          isAuthenticated: true,
          user: res.data.user,
          accessToken: res.data.tokens.accessToken,
          refreshToken: res.data.tokens.refreshToken,
          tempToken: null,
        };
        await updateAuthState(newAuthState);
      }
      return res;
    } catch (err) {
      return {
        success: false,
        message:
          err?.response?.data?.message || err.message || 'Registration failed',
      };
    }
  };

  const completeOnboarding = async () => {
    try {
      await AsyncStorage.setItem('@onboarding_completed', 'true');
      setHasCompletedOnboarding(true);
    } catch (error) {
      if (__DEV__) console.error('[Onboarding] Error saving status');
    }
  };

  const sendEmailOtp = async email => {
    try {
      const res = await api.post('/auth/phone-recovery/send-otp', { email });
      if (res.success) {
        // ✅ Store emailVerifyToken from response
        const updatedAuth = {
          ...authState,
          emailVerifyToken: res.data?.token ?? null,
        };
        setAuthState(updatedAuth);
        await saveSession(JSON.stringify(updatedAuth));
        Toast.show({ type: 'success', text1: 'OTP sent to email' });
      }
      return res;
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Failed', text2: err.message });
      return { success: false, message: err.message };
    }
  };

  const verifyEmailOtp = async (email, otp) => {
    try {
      // ✅ Read emailVerifyToken from state and send in header
      const storedAuth = await readSession();
      const emailVerifyToken = storedAuth
        ? JSON.parse(storedAuth).emailVerifyToken
        : authState.emailVerifyToken;

      const res = await api.post(
        '/auth/phone-recovery/verify-otp',
        { email, otp },
        {
          headers: emailVerifyToken
            ? { Authorization: `Bearer ${emailVerifyToken}` }
            : {},
        },
      );

      if (res.success) {
        // ✅ Store changeNumberToken from response for use in changePhoneNumber
        const updatedAuth = {
          ...authState,
          emailVerifyToken: null, // clear used token
          changeNumberToken: res.data?.token ?? null,
        };
        setAuthState(updatedAuth);
        await saveSession(JSON.stringify(updatedAuth));
      }
      return res;
    } catch (err) {
      return { success: false, message: err.message };
    }
  };

  const changePhoneNumber = async newPhone => {
    try {
      // ✅ Read changeNumberToken and send in header
      const storedAuth = await readSession();
      const changeNumberToken = storedAuth
        ? JSON.parse(storedAuth).changeNumberToken
        : authState.changeNumberToken;

      const res = await api.post(
        '/auth/phone-recovery/update-phone',
        { newPhone: newPhone },
        {
          headers: changeNumberToken
            ? { Authorization: `Bearer ${changeNumberToken}` }
            : {},
        },
      );

      if (res.success) {
        // ✅ Clear changeNumberToken after use
        const updatedAuth = {
          ...authState,
          changeNumberToken: null,
          user: {
            ...authState.user,
            phone: newPhone,
          },
        };
        setAuthState(updatedAuth);
        await saveSession(JSON.stringify(updatedAuth));
        Toast.show({ type: 'success', text1: 'Phone number changed!' });
      }
      return res;
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Failed', text2: err.message });
      return { success: false, message: err.message };
    }
  };

  const logout = async (showToast = true) => {
    try {
      await unregisterDevice();
    } catch {
      // A disconnected device must still be able to sign out locally.
    }
    clearCatalogue();
    clearInvoiceProducts();
    const emptyState = {
      isAuthenticated: false,
      user: null,
      accessToken: null,
      refreshToken: null,
      tempToken: null,
    };
    authRef.current = emptyState;
    const clearing = Promise.all([clearSession(), clearNavigation()]);
    setAuthState(emptyState);
    setSubscription(null);
    setUsage(null);
    resetToAuth();
    try {
      await clearing;
    } catch {
      Toast.show({type: 'error', text1: 'Could not fully clear the saved session'});
      return;
    }
    if (showToast) {
      Toast.show({ type: 'info', text1: 'Logged out' });
    }
  };

  const getStoreSetting = (key, defaultValue = null) => {
    return authState?.user?.store?.settings?.[key] ?? defaultValue;
  };

  const getUserPreference = (key, defaultValue = null) => {
    if (!authState?.user?.preferences) return defaultValue;
    if (key.includes('.')) {
      const parts = key.split('.');
      let current = authState.user.preferences;
      for (const part of parts) {
        if (current === null || current === undefined) return defaultValue;
        current = current[part];
      }
      return current ?? defaultValue;
    }
    return authState.user.preferences[key] ?? defaultValue;
  };

  const isStockEnabled = useMemo(() => {
    return authState?.user?.store?.settings?.stockManagement === true;
  }, [authState?.user?.store?.settings]);

  const isPurchaseOrderEnabled = useMemo(() => {
    return authState?.user?.store?.settings?.purchaseOrderManagement === true;
  }, [authState?.user?.store?.settings]);

  const isMrpEnabled = useMemo(() => {
    return authState?.user?.store?.settings?.mrpManagement === true;
  }, [authState?.user?.store?.settings]);

  const isBatchTrackingEnabled = authState?.user?.store?.settings?.batchTracking === true;

  const isNetRateEnabled = useMemo(() => {
    return authState?.user?.store?.settings?.showGstPerUnit === true;
  }, [authState?.user?.store?.settings]);

  const contextValue = {
      authState,
      loading,
      hasCompletedOnboarding,
      updateAuthState,
      setAuthFromStorage,
      sendOtp,
      verifyOtp,
      completeRegistration,
      fetchStores,
      selectStore,
      createStore,
      logout,
      subscription,
      completeOnboarding,
      usage,
      subLoading,
      planStatus,
      fetchSubscription,
      canCreateInvoice,
      hasPermission,
      fetchUserProfile,
      getStoreSetting,
      getUserPreference,
      isStockEnabled,
      isMrpEnabled,
      isBatchTrackingEnabled,
      isNetRateEnabled,
      isPurchaseOrderEnabled,
      sendEmailOtp,
      verifyEmailOtp,
      changePhoneNumber,
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {loading ? (
        <SplashScreen />
      ) : !hasCompletedOnboarding ? (
        <OnboardingScreen />
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
