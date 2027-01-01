import { useCallback, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const usePrintMode = store => {
  const fallback = store?.settings?.printMode || 'a4';
  const [mode, setMode] = useState(fallback);
  useFocusEffect(useCallback(() => {
    let active = true;
    AsyncStorage.getItem('printMode').then(saved => {
      if (active) setMode(saved || fallback);
    }).catch(() => { if (active) setMode(fallback); });
    return () => { active = false; };
  }, [fallback]));
  return mode;
};
