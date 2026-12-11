import { useSyncExternalStore } from 'react';

import { getCarriedState, subscribeCarried } from '../lib/carriedBlock';

/** `{ carried, planningInView }` : le bloc emporté (ou null) et si la page Planning est à l'écran. */
export function useCarriedBlock() {
  return useSyncExternalStore(subscribeCarried, getCarriedState, getCarriedState);
}
