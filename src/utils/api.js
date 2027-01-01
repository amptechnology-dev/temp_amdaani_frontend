import {readSession, saveSession, clearSession} from './sessionStorage';
import {invalidateCatalogue} from './itemCatalogue';
import { clearInvoiceProducts } from './invoiceProductCache';
import axios from 'axios';
import Toast from 'react-native-toast-message';
import { isBootstrapping } from '../context/AuthContext';
import { extractErrorMessage } from './errorHandler';
import Config from 'react-native-config';

let updateAuthState = null;
let logoutFn = null;
const BASE_URL = Config.API_BASE_URL;

export const setAuthHandlers = (updateFn, logout) => {
  updateAuthState = updateFn;
  logoutFn = logout;
};

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

// Attach accessToken to every request
api.interceptors.request.use(async config => {
  const storedAuth = await readSession();
  if (storedAuth) {
    const { accessToken } = JSON.parse(storedAuth);
    if (accessToken && !config.headers.Authorization) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
  }
  return config;
});

// ── Single refresh lock ──────────────────────────────────────
let refreshPromise = null;

api.interceptors.response.use(
  response => {
    const {method,url} = response.config || {};
    if (response.data?.data?.newProducts?.length ||
      response.data?.data?.invoice?.items?.some?.(item => item?.isNewProduct) ||
      (method !== 'get' && /^\/?(product|category|batch|invoice|purchase|returns)(?:[/?]|$)/.test(url || '') && !/-(parse|report)/.test(url))) {
      invalidateCatalogue();
    }
    if (response.data?.data?.newProducts?.length || response.data?.data?.invoice?.items?.some?.(item => item?.isNewProduct) || response.config?.method !== 'get' && /\/(?:product|purchase|returns)(?:\/|\?|$)/.test(response.config?.url || '')) {
      clearInvoiceProducts();
    }
    return response.data;
  },
  async error => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && originalRequest && !originalRequest.skipAuthRefresh && !originalRequest._retry) {
      const session = JSON.parse(await readSession() || '{}');
      // A late response from the previous store must not refresh or log out the new session.
      if (originalRequest.headers?.Authorization &&
          originalRequest.headers.Authorization !== `Bearer ${session.accessToken}`) {
        return Promise.reject(error);
      }
      originalRequest._retry = true;

      if (!refreshPromise) {
        refreshPromise = (async () => {
          try {
            const storedAuth = await readSession();
            if (!storedAuth) throw new Error('No auth found');
            const { accessToken, refreshToken } = JSON.parse(storedAuth);

            const res = await axios.post(
              `${BASE_URL}/auth/refresh-tokens`,
              { refreshToken },
              {
                headers: {
                  Authorization: `Bearer ${accessToken}`,
                  'Content-Type': 'application/json',
                },
              },
            );

            if (res.data?.success && res.data?.data) {
              const newTokens = {
                accessToken: res.data.data.accessToken,
                refreshToken: res.data.data.refreshToken,
              };

              const currentAuth = JSON.parse(await readSession() || '{}');
              if (currentAuth.refreshToken !== refreshToken) {
                throw new Error('Session changed during token refresh');
              }
              const updatedAuth = {
                ...JSON.parse(storedAuth),
                ...newTokens,
                isAuthenticated: true,
              };

              if (updateAuthState) await updateAuthState(updatedAuth);
              else await saveSession(JSON.stringify(updatedAuth));

              return newTokens;
            }

            throw new Error('Refresh failed');
          } catch (err) {
            // ✅ FIX: isBootstrapping must be false before logout triggers
            if (err.message === 'Session changed during token refresh') throw err;
            if (!isBootstrapping) {
              const storedAuth = await readSession();
              const wasLoggedIn = JSON.parse(
                storedAuth || '{}',
              )?.isAuthenticated;

              if (logoutFn) await logoutFn(false);
              else await clearSession();

              if (wasLoggedIn) {
                Toast.show({
                  type: 'error',
                  text1: 'Session Expired',
                  text2: 'Please log in again',
                });
              }


            }

            throw err;
          } finally {
            refreshPromise = null;
          }
        })();
      }

      try {
        const newTokens = await refreshPromise;
        originalRequest.headers.Authorization = `Bearer ${newTokens.accessToken}`;
        return api(originalRequest);
      } catch {
        return Promise.reject(error);
      }
    }

    if (
      error.response?.data?.message ===
      'No active subscription found for this store!'
    )
      return;

    const message = extractErrorMessage(error);
    error.message = message;
    return Promise.reject(error);
  },
);

export default api;
