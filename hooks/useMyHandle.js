import { useCallback, useEffect, useMemo, useState } from 'react';

import { fetchMyHandle, claimHandle } from '../lib/handles';
import { cooldownDaysLeft } from '../lib/handleShape';

// Mon identifiant « @Yming » : lu une fois (et au changement de compte), changeable tous les
// 16 jours (la base refuse sinon : reason 'cooldown'). status : 'signedOut' | 'loading' | 'ready'
// | 'unavailable' (SQL de DATA/supabase-identifiant-classement.sql pas encore collé).
export const HANDLE_ERROR_TEXT = {
  taken: 'Cet identifiant est déjà pris. Essaie-en un autre.',
  cooldown: 'Tu as changé ton identifiant il y a moins de 16 jours. Réessaie plus tard.',
  invalid: 'Cet identifiant n’est pas valide.',
  unavailable: 'Les identifiants arrivent bientôt.',
  network: 'Impossible d’enregistrer pour le moment. Vérifie ta connexion.',
};

export function useMyHandle(userId) {
  const [state, setState] = useState({ status: userId ? 'loading' : 'signedOut', handle: '', changedAt: null });

  useEffect(() => {
    let cancelled = false;
    if (!userId) {
      setState({ status: 'signedOut', handle: '', changedAt: null });
      return undefined;
    }
    setState((s) => ({ ...s, status: 'loading' }));
    (async () => {
      const res = await fetchMyHandle(userId);
      if (cancelled) return;
      if (res.ok) setState({ status: 'ready', handle: res.handle, changedAt: res.changedAt });
      else setState({ status: res.reason === 'unavailable' ? 'unavailable' : 'ready', handle: '', changedAt: null });
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const save = useCallback(
    async (text) => {
      const res = await claimHandle(userId, text, { hasHandle: !!state.handle });
      if (res.ok) {
        setState({ status: 'ready', handle: res.handle, changedAt: new Date().toISOString() });
        return { ok: true };
      }
      return { ok: false, reason: HANDLE_ERROR_TEXT[res.reason] || HANDLE_ERROR_TEXT.network };
    },
    [userId, state.handle]
  );

  const daysLeft = cooldownDaysLeft(state.changedAt);
  return useMemo(() => ({ ...state, daysLeft, save }), [state, daysLeft, save]);
}
