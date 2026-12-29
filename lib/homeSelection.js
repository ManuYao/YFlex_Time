// Les exercices choisis pour la séance Maison, rangés par zones et niveau (selectionKey).
// Sur le téléphone seulement, effacés par la remise à zéro (app/settings.js).
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'flexTimer_homeSelection';

const readAll = async () => {
  try {
    const data = JSON.parse((await AsyncStorage.getItem(KEY)) || '{}');
    return data && typeof data === 'object' && !Array.isArray(data) ? data : {};
  } catch {
    return {};
  }
};

export const loadHomeSelection = async (key) => (await readAll())[key] || null;

// Une écriture après l'autre : deux touchers rapprochés ne s'écrasent pas.
let queue = Promise.resolve();

/** `items` vide ou absent = revenir à la proposition. */
export const saveHomeSelection = (key, items) => {
  queue = queue
    .then(async () => {
      const data = await readAll();
      if (items?.length) data[key] = items;
      else delete data[key];
      await AsyncStorage.setItem(KEY, JSON.stringify(data));
    })
    .catch(() => {});
  return queue;
};
