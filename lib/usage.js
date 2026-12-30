// Écriture et lecture du compteur de pages (lib/usageShape.js). Une écriture par changement de zone,
// jamais de minuterie. Ne lève jamais : un compteur perdu ne gêne personne.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { addVisit, readUsageCounts } from './usageShape';

export const USAGE_KEY = 'flexTimer_usage';

let cache = readUsageCounts(null);
let loading = null;
let queue = Promise.resolve();
let lastArea = null;

const load = () => {
  if (!loading) {
    loading = AsyncStorage.getItem(USAGE_KEY)
      .then((raw) => {
        cache = readUsageCounts(raw ? JSON.parse(raw) : null);
      })
      .catch(() => {});
  }
  return loading;
};

/** `area` = null : on est ailleurs, la prochaine ouverture d'une zone comptera. */
export const noteVisit = (area) => {
  const same = area === lastArea;
  lastArea = area;
  if (!area || same) {
    load();
    return;
  }
  queue = queue
    .then(load)
    .then(() => {
      cache = addVisit(cache, area);
      return AsyncStorage.setItem(USAGE_KEY, JSON.stringify(cache));
    })
    .catch(() => {});
};

/** Ce qui est en mémoire (lu au démarrage par le premier changement d'écran). */
export const peekUsage = () => cache;

/** Après la remise à zéro des données. */
export const resetUsage = () => {
  cache = readUsageCounts(null);
  loading = null;
  lastArea = null;
};
