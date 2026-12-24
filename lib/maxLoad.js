import AsyncStorage from '@react-native-async-storage/async-storage';

import { sanitizeMaxLoad } from './maxLoadShape';

// Charge maximale de la personne ({ kg, at }). Donnée LOCALE : rien n'est envoyé, rien n'est lié au
// compte. Effacée par la réinitialisation complète (Paramètres).
export const MAX_LOAD_KEY = 'flexTimer_maxLoad';

export const loadMaxLoad = async () => {
  try {
    const raw = await AsyncStorage.getItem(MAX_LOAD_KEY);
    return raw ? sanitizeMaxLoad(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
};

/** Note la charge (`null` = l'effacer). Rend ce qui est maintenant noté. Ne lève jamais. */
export const saveMaxLoad = async (kg, now = Date.now()) => {
  const entry = sanitizeMaxLoad({ kg, at: now });
  try {
    if (entry) await AsyncStorage.setItem(MAX_LOAD_KEY, JSON.stringify(entry));
    else await AsyncStorage.removeItem(MAX_LOAD_KEY);
  } catch {}
  return entry;
};
