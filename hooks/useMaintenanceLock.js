import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useMaintenanceState } from './useAPKCheck';
import { haptic } from './useHaptic';
import { isKnownSection, isSectionLocked, registerTap, withUnlocked } from '../lib/maintenanceLock';

// Mémoire du déblocage : { message, sections }. Liée au MESSAGE de maintenance, donc remise à zéro
// par une nouvelle maintenance (voir lib/maintenanceLock.js). Purgée par le reset complet.
export const MAINTENANCE_UNLOCK_KEY = 'flexTimer_maintenanceUnlock';

/**
 * `const { locked, tap } = useMaintenanceLock('profile')` : `locked` = la section est grisée
 * (maintenance annoncée ET section dans MAINTENANCE_LOCKED_SECTIONS ET pas débloquée) ; `tap` =
 * à appeler à chaque appui sur l'écran grisé : au 10ᵉ appui de suite, la section se débloque
 * (vibration de réussite, rien d'autre à l'écran).
 */
export function useMaintenanceLock(section) {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && !isKnownSection(section)) {
    console.warn(`[maintenance] section inconnue : "${section}" (à déclarer dans lib/maintenanceLock.js)`);
  }
  const { checked, isMaintenance, message } = useMaintenanceState();
  // undefined = pas encore lu (on reste grisé le temps de la lecture, quelques millisecondes).
  const [unlocked, setUnlocked] = useState(undefined);
  const tapRef = useRef({ count: 0, last: 0 });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(MAINTENANCE_UNLOCK_KEY);
        if (!cancelled) setUnlocked(raw ? JSON.parse(raw) : null);
      } catch {
        if (!cancelled) setUnlocked(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const locked = isSectionLocked({
    section,
    isMaintenance,
    checked,
    message,
    unlocked: unlocked ?? null,
  });

  const tap = useCallback(() => {
    const result = registerTap(tapRef.current, Date.now());
    tapRef.current = result.state;
    if (!result.unlock) return;
    // On relit la mémoire AU MOMENT du déblocage : deux sections d'un même écran (Historique et
    // Planning, dans un pager) ont chacune leur copie, et la plus ancienne effacerait l'autre.
    (async () => {
      let previous = null;
      try {
        const raw = await AsyncStorage.getItem(MAINTENANCE_UNLOCK_KEY);
        previous = raw ? JSON.parse(raw) : null;
      } catch {
        previous = null;
      }
      const next = withUnlocked(previous, section, message);
      setUnlocked(next);
      AsyncStorage.setItem(MAINTENANCE_UNLOCK_KEY, JSON.stringify(next)).catch(() => {});
      haptic.success();
    })();
  }, [section, message]);

  return { locked, tap };
}
