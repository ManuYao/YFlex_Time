import { useEffect, useSyncExternalStore } from 'react';

/**
 * Compte les écrans de section « en travaux » actuellement affichés (components/common/MaintenanceLockedScreen.js).
 * Tant qu'il y en a un, le bandeau « Maintenance » du haut se cache : l'écran porte déjà le même message, et le
 * bandeau recouvrirait sa croix de fermeture (jamais deux éléments l'un sur l'autre).
 */
let count = 0;
const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const snapshot = () => count > 0;

/** À appeler par l'écran verrouillé : il s'annonce tant qu'il est monté. */
export function useAnnounceLockedScreen() {
  useEffect(() => {
    count += 1;
    emit();
    return () => {
      count = Math.max(0, count - 1);
      emit();
    };
  }, []);
}

/** Vrai tant qu'un écran verrouillé est affiché. */
export function useLockedScreenShown() {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}
