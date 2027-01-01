import { useEffect, useMemo, useState } from 'react';
import { Linking } from 'react-native';
import {loadNavigation, saveNavigation, removeOldNavigation} from '../utils/privateNavigation';
import { restoreTaskNavigation } from '../utils/taskNavigation';

export default function useTaskNavigation(taskSessionId, userId, storeId) {
  const session = useMemo(() => ({ taskSessionId, userId, storeId }), [taskSessionId, userId, storeId]);
  const [loaded, setLoaded] = useState(null);
  useEffect(() => {
    let active = true;
    (async () => {
      let state;
      try {
        await removeOldNavigation();
        const url = await Linking.getInitialURL();
        if (!url && taskSessionId && userId && storeId) {
          state = restoreTaskNavigation(await loadNavigation(), session);
        }
      } catch { /* An invalid snapshot must not prevent startup. */ }
      if (active) setLoaded({ session, state });
    })();
    return () => { active = false; };
  }, [session, taskSessionId, userId, storeId]);
  const save = state => {
    if (!state || !taskSessionId || !userId || !storeId) return;
    let serialized;
    try { serialized = JSON.stringify({ ...session, state }); } catch { return; }
    saveNavigation(serialized);
  };
  return { ready: loaded?.session === session, initialState: loaded?.session === session ? loaded.state : undefined, save };
}
