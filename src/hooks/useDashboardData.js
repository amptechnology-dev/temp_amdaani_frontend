import { startTransition, useCallback, useEffect, useRef, useState } from 'react';
import { format, startOfMonth } from 'date-fns';
import Toast from 'react-native-toast-message';
import api from '../utils/api';

// Screen-local data is discarded when switching stores remounts navigation.
export function useDashboardData() {
  const [invoicesData, setInvoicesData] = useState([]);
  const [products, setProducts] = useState([]);
  const [dueSummary, setDueSummary] = useState({ totalDue: 0, totalCustomers: 0, totalPendingInvoices: 0 });
  const [receivedSummary, setReceivedSummary] = useState({ totalReceived: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  const inFlight = useRef(null);
  const loaded = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const refresh = useCallback((manual = false) => {
    if (manual) setRefreshing(true);
    if (inFlight.current) return inFlight.current;
    // Subsequent visits retain the last complete results while revalidating.
    if (!loaded.current) setLoading(true);
    const startDate = format(startOfMonth(new Date()), 'yyyy-MM-dd');
    const check = response => {
      if (!response?.success) throw new Error(response?.message || 'Unable to load dashboard data');
      return response;
    };
    const run = async () => {
      const results = await Promise.allSettled([
        api.get('/invoice?limit=50000&status=active').then(check).then(res => {
          if (!Array.isArray(res.data?.docs)) throw new Error('Invalid invoice response');
          if (mounted.current) {
            startTransition(() => setInvoicesData(res.data.docs));
            loaded.current = true;

          }
        }),
        api.get('/product?limit=50000').then(check).then(res => {
          if (!Array.isArray(res.data?.docs)) throw new Error('Invalid product response');
          if (mounted.current) startTransition(() => setProducts(res.data.docs));
        }),
        api.get('/customer/due?limit=20000').then(check).then(res => {
          if (!Array.isArray(res.data?.docs)) throw new Error('Invalid customer response');
          const summary = res.data.docs.reduce((total, customer) => ({
            totalDue: total.totalDue + (Number(customer.totalDue) || 0),
            totalCustomers: total.totalCustomers + 1,
            totalPendingInvoices: total.totalPendingInvoices + (Number(customer.pendingInvoiceCount) || 0),
          }), { totalDue: 0, totalCustomers: 0, totalPendingInvoices: 0 });
          if (mounted.current) startTransition(() => setDueSummary(summary));
        }),
        api.get('/invoice/transactions', { params: { startDate } }).then(check).then(res => {
          if (!Array.isArray(res.data)) throw new Error('Invalid transaction response');
          const totalReceived = res.data.reduce((total, transaction) => total +
            (transaction.status === 'completed' ? Number(transaction.amount) || 0 : 0), 0);
          if (mounted.current) startTransition(() => setReceivedSummary({ totalReceived }));
        }),
      ]);
      if (mounted.current && results.some(result => result.status === 'rejected')) {
        Toast.show({ type: 'error', text1: 'Some dashboard data could not refresh', text2: 'Pull down to retry. Previously loaded values are retained.' });
      }
    };
    inFlight.current = run().finally(() => {
      inFlight.current = null;
      if (mounted.current) { setLoading(false); setRefreshing(false); }
    });
    return inFlight.current;
  }, []);

  return { invoicesData, products, dueSummary, receivedSummary, loading, refreshing, refresh };
}
