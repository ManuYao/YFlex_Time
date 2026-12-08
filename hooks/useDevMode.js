import { useSyncExternalStore } from 'react';

import { getDevMode, subscribeDevMode } from '../lib/devMode';

/** `true` si le mode développeur est activé (Paramètres). */
export function useDevMode() {
  return useSyncExternalStore(subscribeDevMode, getDevMode, getDevMode);
}
