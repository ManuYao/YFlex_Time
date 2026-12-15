import AsyncStorage from '@react-native-async-storage/async-storage';

import { addBlockRows, sanitizeBlockRows } from './blockCardShape';

// Charges PAR BLOC (retour du 11/12/2026) : ce que fait CHAQUE bloc du Planning, indépendamment des
// autres blocs et des autres jours. Sert aux courbes de la fiche d'un bloc ; le Profil garde son
// historique par exercice (lib/loadHistory.js), tous blocs confondus. LOCAL, jamais envoyé, effacé
// par la réinitialisation complète (app/settings.js). Calculs purs : lib/blockCardShape.js.
export const BLOCK_LOADS_KEY = 'flexTimer_blockLoads';

export const loadBlockLoads = async () => {
  try {
    const raw = await AsyncStorage.getItem(BLOCK_LOADS_KEY);
    return raw ? sanitizeBlockRows(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
};

/**
 * Note les exercices d'une séance, chacun avec son bloc (`items` : { blockId, label, category, weight }).
 * Même bloc + même exercice + même jour : la ligne reçue remplace l'ancienne. Ne lève jamais.
 */
export const recordBlockLoads = async (items, now = Date.now()) => {
  try {
    const next = addBlockRows(await loadBlockLoads(), items, now);
    await AsyncStorage.setItem(BLOCK_LOADS_KEY, JSON.stringify(next));
  } catch {}
};
