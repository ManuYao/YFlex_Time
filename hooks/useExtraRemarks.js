import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { EXTRA_REMARKS_KEY, readExtraUsed, writeExtraUsed } from '../lib/extraRemarksShape';

/**
 * Combien de remarques en plus ont déjà été demandées CETTE semaine (lib/extraRemarksShape.js).
 * Le compteur est local et repart à zéro la semaine suivante ; le niveau, lui, n'est jamais touché.
 * `weekNumber` : numéro de semaine continu (weekIndex de lib/profileInsights.js).
 */
export default function useExtraRemarks(weekNumber) {
  const [used, setUsed] = useState(0);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(EXTRA_REMARKS_KEY)
      .then((raw) => {
        if (alive) setUsed(readExtraUsed(raw, weekNumber));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [weekNumber]);

  const request = useCallback(() => {
    const next = used + 1;
    setUsed(next);
    AsyncStorage.setItem(EXTRA_REMARKS_KEY, writeExtraUsed(weekNumber, next)).catch(() => {});
  }, [used, weekNumber]);

  return { used, request };
}
