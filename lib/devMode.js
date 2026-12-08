// Mode développeur (08/12/2026) : quand il est ACTIVÉ, les sections « en travaux » pendant une
// maintenance ne sont plus grisées (voir lib/maintenanceLock.js). Désactivé (défaut), l'app se
// comporte comme pour un testeur de la bêta. Réglage local, purgé par le reset complet.
// Petit état partagé (abonnement) : tous les écrans voient le changement tout de suite.
import AsyncStorage from '@react-native-async-storage/async-storage';

export const DEV_MODE_KEY = 'flexTimer_devMode';

let enabled = false;
let loaded = false;
const listeners = new Set();

const emit = () => listeners.forEach((l) => l());

export const getDevMode = () => enabled;
export const subscribeDevMode = (listener) => {
  listeners.add(listener);
  if (!loaded) {
    loaded = true;
    AsyncStorage.getItem(DEV_MODE_KEY)
      .then((raw) => {
        if (raw === '1' && !enabled) {
          enabled = true;
          emit();
        }
      })
      .catch(() => {});
  }
  return () => listeners.delete(listener);
};

export const setDevMode = (value) => {
  enabled = !!value;
  emit();
  if (enabled) AsyncStorage.setItem(DEV_MODE_KEY, '1').catch(() => {});
  else AsyncStorage.removeItem(DEV_MODE_KEY).catch(() => {});
};
