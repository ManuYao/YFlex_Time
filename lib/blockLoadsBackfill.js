import AsyncStorage from '@react-native-async-storage/async-storage';

import { backfillBlockRows, mergeBackfill, sanitizeBlockRows } from './blockCardShape';
import { BLOCK_LOADS_KEY } from './blockLoads';
import { LOAD_JOURNAL_KEY } from './loadJournal';
import { loadLoadHistory } from './loadHistory';
import { loadPlanning } from './planning';
import { mergeHistory } from './loadSeriesShape';
import { sanitizeEntries } from './loadAdviceShape';

// Rattrapage du passé (11/12/2026) : les charges d'avant le rangement par bloc existent seulement par
// exercice (historique long du Profil + journal du conseil). Une fois, on les rattache aux blocs du
// Planning (règles : lib/blockCardShape.js backfillBlockRows). LOCAL, ne lève jamais, effacé par la
// réinitialisation complète (la clé du drapeau est dans la liste de app/settings.js).
// Changer BACKFILL_VERSION refait le rattrapage une fois (les lignes déjà rangées par bloc ne sont
// jamais remplacées).
export const BLOCK_BACKFILL_KEY = 'flexTimer_blockLoadsBackfill';
const BACKFILL_VERSION = '1';

export const ensureBlockLoadsBackfilled = async () => {
  try {
    if ((await AsyncStorage.getItem(BLOCK_BACKFILL_KEY)) === BACKFILL_VERSION) return;
    const [history, rawJournal, planning, rawBlocks] = await Promise.all([
      loadLoadHistory(),
      AsyncStorage.getItem(LOAD_JOURNAL_KEY),
      loadPlanning(),
      AsyncStorage.getItem(BLOCK_LOADS_KEY),
    ]);
    const journal = rawJournal ? sanitizeEntries(JSON.parse(rawJournal)) : [];
    const { rows } = backfillBlockRows(mergeHistory(history, journal), planning);
    const existing = rawBlocks ? sanitizeBlockRows(JSON.parse(rawBlocks)) : [];
    if (rows.length) await AsyncStorage.setItem(BLOCK_LOADS_KEY, JSON.stringify(mergeBackfill(existing, rows)));
    await AsyncStorage.setItem(BLOCK_BACKFILL_KEY, BACKFILL_VERSION);
  } catch {}
};
