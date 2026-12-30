// La place de l'épingle du bloc emporté quand on l'a déplacée au doigt (demande du 30/12/2026), et l'endroit où
// elle est dessinée en ce moment (la bulle « accueil » ne se pose jamais dessus). Sans déplacement : `place`
// vaut null et l'épingle reste à sa place habituelle.
import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const PILL_PLACE_KEY = 'flexTimer_pillPlace';

let state = { place: null, spot: null };
let loaded = false;
const listeners = new Set();
const emit = (patch) => {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
};

export function loadPillPlace() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(PILL_PLACE_KEY)
    .then((raw) => {
      // Déplacée pendant la lecture : la nouvelle place l'emporte.
      if (raw && !state.place) emit({ place: JSON.parse(raw) });
    })
    .catch(() => {});
}

export function setPillPlace(place) {
  emit({ place });
  AsyncStorage.setItem(PILL_PLACE_KEY, JSON.stringify(place)).catch(() => {});
}

/** `spot` : { x, y } du coin haut gauche de l'épingle affichée, ou null. */
export function setPillSpot(spot) {
  if (state.spot?.x === spot?.x && state.spot?.y === spot?.y) return;
  emit({ spot });
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const get = () => state;
export const usePillPlace = () => useSyncExternalStore(subscribe, get, get);
