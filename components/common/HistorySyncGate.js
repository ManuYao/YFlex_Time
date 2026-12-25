import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '../../contexts/AuthContext';
import { syncHistory } from '../../lib/historySync';
import { onHistoryChanged } from '../../lib/history';
import { whenCalm } from '../../lib/calmFrames';

// Déclenche la synchronisation de l'historique : à la connexion, au retour au
// premier plan, quand l'app part en arrière-plan avec un changement en attente
// (fin de séance, suppression), et au plus tard 5 min après un changement local.
// Ne rend rien.
//
// 14/12 : avant, la synchro partait 2 s après chaque séance, pile quand l'écran de fin
// se ferme et que l'accueil se construit : elle relisait et réécrivait tout l'historique
// au pire moment (retours « ça rame après une longue séance »). L'historique est de toute
// façon enregistré sur le téléphone : la synchro peut attendre un moment calme.
const FOREGROUND_MIN_GAP_MS = 30 * 1000;
const CHANGE_DEBOUNCE_MS = 5 * 60 * 1000;

export default function HistorySyncGate() {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const lastRunRef = useRef(0);

  useEffect(() => {
    if (!userId) return undefined;

    const run = () => {
      lastRunRef.current = Date.now();
      syncHistory();
    };
    run();

    let timer = null;
    let stopCalm = null;
    let pending = false;
    const offChange = onHistoryChanged(() => {
      pending = true;
      clearTimeout(timer);
      // Le filet de 5 min attend aussi un moment calme : jamais en plein défilement.
      timer = setTimeout(() => {
        if (stopCalm) stopCalm();
        stopCalm = whenCalm(() => {
          stopCalm = null;
          pending = false;
          run();
        });
      }, CHANGE_DEBOUNCE_MS);
    });
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' && pending) {
        // L'app part en arrière-plan : plus d'écran à gêner, on synchronise tout de suite.
        clearTimeout(timer);
        if (stopCalm) {
          stopCalm();
          stopCalm = null;
        }
        pending = false;
        run();
        return;
      }
      if (state === 'active' && Date.now() - lastRunRef.current > FOREGROUND_MIN_GAP_MS) run();
    });

    return () => {
      clearTimeout(timer);
      if (stopCalm) stopCalm();
      offChange();
      sub.remove();
    };
  }, [userId]);

  return null;
}
