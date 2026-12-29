// Les séances Maison reçues et gardées (fil public ou lien d'un ami), sur le téléphone seulement.
// Effacées par la remise à zéro (app/settings.js). Règles : lib/homeShareShape.js.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { loadHomeCatalog } from './homeCatalog';
import { addSavedHome, readSavedHome, removeSavedHome } from './homeShareShape';

export const HOME_SHARED_KEY = 'flexTimer_homeShared';

// Le catalogue d'abord : sans lui, un exercice venu en ligne serait pris pour un inconnu.
export const loadSavedHome = async () => {
  await loadHomeCatalog();
  try {
    return readSavedHome(JSON.parse((await AsyncStorage.getItem(HOME_SHARED_KEY)) || '[]'));
  } catch {
    return [];
  }
};

// Une écriture après l'autre : deux touchers rapprochés ne s'écrasent pas.
let queue = Promise.resolve();
const write = (change) => {
  const run = queue.then(async () => {
    const result = change(await loadSavedHome());
    await AsyncStorage.setItem(HOME_SHARED_KEY, JSON.stringify(result.list));
    return result;
  });
  queue = run.catch(() => {});
  return run;
};

/** { status: 'added' | 'same' | 'limit', entry } ; 'error' si l'écriture échoue. */
export const saveSharedHome = async (shared, options) => {
  try {
    return await write((list) => addSavedHome(list, shared, options));
  } catch {
    return { status: 'error', entry: null };
  }
};

export const deleteSavedHome = async (key) => {
  try {
    return (await write((list) => ({ list: removeSavedHome(list, key) }))).list;
  } catch {
    return loadSavedHome();
  }
};
