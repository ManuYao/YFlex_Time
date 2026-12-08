import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useMaintenanceState } from './useAPKCheck';
import { haptic } from './useHaptic';
import {
  isSectionLocked,
  MAINTENANCE_UNLOCK_KEY,
  registerTap,
  shouldForgetUnlock,
  withUnlocked,
} from '../lib/maintenanceLock';

// Mémoire du déblocage : { message, sections } (clé dans lib/maintenanceLock.js). Liée au MESSAGE de
// maintenance et effacée à la fin de la maintenance. Purgée aussi par le reset complet.

/**
 * `const { locked, tap } = useMaintenanceLock('profile')` : `locked` = la section est grisée
 * (maintenance annoncée ET section dans MAINTENANCE_LOCKED_SECTIONS ET pas débloquée) ; `tap` =
 * à appeler à chaque appui sur l'écran grisé : au 10ᵉ appui de suite, la section se débloque
 * (vibration de réussite, rien d'autre à l'écran).
 */
export function useMaintenanceLock(section) {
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

  // Maintenance finie (ou autre message) : on oublie le déblocage tout de suite, pour que la
  // prochaine maintenance reparte de zéro (le nettoyage global est dans hooks/useAPKCheck.js).
  useEffect(() => {
    if (!shouldForgetUnlock({ checked, isMaintenance, message, unlocked })) return;
    setUnlocked(null);
    AsyncStorage.removeItem(MAINTENANCE_UNLOCK_KEY).catch(() => {});
  }, [checked, isMaintenance, message, unlocked]);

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
    const next = withUnlocked(unlocked ?? null, section, message);
    setUnlocked(next);
    AsyncStorage.setItem(MAINTENANCE_UNLOCK_KEY, JSON.stringify(next)).catch(() => {});
    haptic.success();
  }, [unlocked, section, message]);

  return { locked, tap };
}
