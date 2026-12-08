import AsyncStorage from '@react-native-async-storage/async-storage';

import { sanitizeActivityMode, DEFAULT_ACTIVITY_MODE } from './activityViews';

/**
 * Réglage d'« Activité » (Profil › Stats) : « dynamic » = une vue pertinente à la fois (un appui passe
 * à la suivante), « all » = toutes les vues d'un coup, comme avant. Les règles sont dans
 * lib/activityViews.js. Local à l'appareil, purgé par le reset complet (app/settings.js).
 */
export const ACTIVITY_MODE_KEY = 'flexTimer_activityMode';

export const loadActivityMode = async () => {
  try {
    return sanitizeActivityMode(await AsyncStorage.getItem(ACTIVITY_MODE_KEY));
  } catch {
    return DEFAULT_ACTIVITY_MODE;
  }
};

export const saveActivityMode = async (mode) => {
  try {
    await AsyncStorage.setItem(ACTIVITY_MODE_KEY, sanitizeActivityMode(mode));
  } catch {}
};
