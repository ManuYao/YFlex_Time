import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { useAuth } from '../contexts/AuthContext';
import { countIncomingRequests } from '../lib/follows';

// Combien de demandes de suivi m'attendent (pastille sur le bouton Profil de l'accueil). Relu quand
// l'écran reprend le focus et quand l'app revient au premier plan ; jamais de minuterie (batterie).
// Sans compte, ou si le SQL du suivi n'est pas collé : 0, sans bruit.
export function usePendingRequests() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const [count, setCount] = useState(0);

  const refresh = useCallback(() => {
    if (!userId) {
      setCount(0);
      return undefined;
    }
    let cancelled = false;
    countIncomingRequests(userId).then((res) => {
      if (!cancelled && res.ok) setCount(res.count);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  useFocusEffect(refresh);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  return count;
}
