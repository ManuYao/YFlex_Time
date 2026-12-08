import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from 'expo-router';

import { useMaintenanceState } from './useAPKCheck';
import { useDevMode } from './useDevMode';
import { setDevMode } from '../lib/devMode';
import { haptic } from './useHaptic';
import {
  isKnownSection,
  isSectionLocked,
  MAINTENANCE_UNLOCK_KEY,
  registerTap,
  resolveLockedSections,
  shouldForgetUnlock,
  withUnlocked,
} from '../lib/maintenanceLock';

// Mémoire du déblocage : { message, sections } (clé dans lib/maintenanceLock.js). Liée au MESSAGE de
// maintenance et effacée à la fin de la maintenance. Purgée aussi par le reset complet.

const readUnlocked = async () => {
  try {
    const raw = await AsyncStorage.getItem(MAINTENANCE_UNLOCK_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

// Socle commun : état de maintenance + mémoire du déblocage. Relue à chaque retour sur l'écran
// (un déblocage fait sur une autre page doit se voir tout de suite sur le menu).
function useMaintenanceCore() {
  const { checked, isMaintenance, message, lockedSections } = useMaintenanceState();
  // undefined = pas encore lu (on reste grisé le temps de la lecture, quelques millisecondes).
  const [unlocked, setUnlocked] = useState(undefined);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      readUnlocked().then((value) => {
        if (!cancelled) setUnlocked(value);
      });
      return () => {
        cancelled = true;
      };
    }, [])
  );

  // Maintenance finie (ou autre message) : on oublie le déblocage tout de suite, pour que la
  // prochaine maintenance reparte de zéro (le nettoyage global est dans hooks/useAPKCheck.js).
  useEffect(() => {
    if (!shouldForgetUnlock({ checked, isMaintenance, message, unlocked })) return;
    setUnlocked(null);
    AsyncStorage.removeItem(MAINTENANCE_UNLOCK_KEY).catch(() => {});
  }, [checked, isMaintenance, message, unlocked]);

  // Liste effective des sections à griser (Gist en priorité, sinon la liste locale) ; mémorisée pour
  // ne pas changer d'identité à chaque rendu.
  const effectiveSections = useMemo(() => resolveLockedSections(lockedSections), [lockedSections]);
  return { checked, isMaintenance, message, lockedSections: effectiveSections, unlocked, setUnlocked };
}

/**
 * `const isLocked = useMaintenanceLocks()` : pour griser plusieurs boutons d'un menu d'un coup.
 * `isLocked('planning')` = la section est grisée (maintenance annoncée ET section dans
 * MAINTENANCE_LOCKED_SECTIONS ET pas débloquée).
 */
export function useMaintenanceLocks() {
  const { checked, isMaintenance, message, lockedSections } = useMaintenanceCore();
  const devMode = useDevMode();
  return useCallback(
    (section) =>
      !devMode && isSectionLocked({ section, isMaintenance, checked, message, unlocked: null, lockedSections }),
    [checked, isMaintenance, message, lockedSections, devMode]
  );
}

/**
 * `const { locked, tap } = useMaintenanceLock('profile')` : `locked` = la section est grisée ;
 * `tap` = à appeler à chaque appui sur l'écran grisé : au 10ᵉ appui de suite, la section se
 * débloque (vibration de réussite, rien d'autre à l'écran).
 */
export function useMaintenanceLock(section) {
  if (typeof __DEV__ !== 'undefined' && __DEV__ && !isKnownSection(section)) {
    console.warn(`[maintenance] section inconnue : "${section}" (à déclarer dans lib/maintenanceLock.js)`);
  }
  const { checked, isMaintenance, message, lockedSections } = useMaintenanceCore();
  const tapRef = useRef({ count: 0, last: 0 });
  const devMode = useDevMode();

  const locked =
    !devMode &&
    isSectionLocked({
      section,
      isMaintenance,
      checked,
      message,
      // Plus de déblocage par section : les 10 appuis activent le MODE DÉVELOPPEUR (Paramètres).
      unlocked: null,
      lockedSections,
    });

  // 10 appuis de suite sur la carte de maintenance = mode développeur activé (toutes les sections
  // en travaux s'ouvrent ; on le coupe dans Paramètres).
  const tap = useCallback(() => {
    const result = registerTap(tapRef.current, Date.now());
    tapRef.current = result.state;
    if (!result.unlock) return;
    setDevMode(true);
    haptic.success();
  }, []);

  return { locked, tap };
}
