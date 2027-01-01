import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../context/AuthContext';

// Refresh once per screen focus, not once per product row or profile render.
export function useRefreshStoreSettings() {
  const { fetchUserProfile } = useAuth();
  const refresh = useRef(fetchUserProfile);
  refresh.current = fetchUserProfile;
  useFocusEffect(useCallback(() => {
    refresh.current();
  }, []));
}
