import AsyncStorage from '@react-native-async-storage/async-storage';

import { mergeHistory, sanitizeHistory } from './loadSeriesShape';

// Historique long des charges (2 ans) : sert aux courbes de progression du Profil
// (calculs purs dans lib/loadSeriesShape.js). LOCAL, jamais envoyé, effacé par la
// réinitialisation complète. Le journal du conseil (lib/loadJournal.js) reste à
// part et inchangé (120 jours).
export const LOAD_HISTORY_KEY = 'flexTimer_loadHistory';

export const loadLoadHistory = async () => {
  try {
    const raw = await AsyncStorage.getItem(LOAD_HISTORY_KEY);
    return raw ? sanitizeHistory(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
};

/**
 * Verse des lignes dans l'historique long (même exercice + même jour : la ligne
 * reçue remplace l'ancienne). Appelé avec le journal du conseil juste après
 * chaque séance : la première fois, ça recopie aussi les 120 jours déjà notés.
 * Ne lève jamais.
 */
export const recordLoadHistory = async (entries, now = Date.now()) => {
  try {
    const next = mergeHistory(await loadLoadHistory(), entries, now);
    await AsyncStorage.setItem(LOAD_HISTORY_KEY, JSON.stringify(next));
  } catch {}
};
