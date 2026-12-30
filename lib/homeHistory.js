// Écrit une séance Maison dans l'Historique (voir lib/homeWorkoutShape.js).
// Ne lève jamais : une écriture ratée ne doit pas gêner l'écran de fin.
import AsyncStorage from '@react-native-async-storage/async-storage';

import { HISTORY_KEY, notifyHistoryChanged } from './history';
import { buildHomeEntry } from './homeWorkoutShape';

export const recordHomeSession = async (input) => {
  try {
    const entry = buildHomeEntry(input);
    if (!entry) return null;
    const raw = await AsyncStorage.getItem(HISTORY_KEY);
    const list = raw ? JSON.parse(raw) : [];
    list.push(entry);
    await AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    notifyHistoryChanged();
    return entry;
  } catch {
    return null;
  }
};
