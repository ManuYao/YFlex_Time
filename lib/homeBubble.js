// La bulle « retour à l'accueil » : ce qui est gardé sur le téléphone (sa place, l'explication déjà vue) et ce
// qui la cache un moment (une feuille ouverte, une partie en cours). Dessin : components/common/HomeBubble.js.
import { useEffect, useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { BUBBLE_DEFAULT } from './homeBubbleShape';

export const HOME_BUBBLE_KEY = 'flexTimer_homeBubble';

export async function loadHomeBubble() {
  try {
    const raw = await AsyncStorage.getItem(HOME_BUBBLE_KEY);
    const saved = raw ? JSON.parse(raw) : null;
    return { place: saved?.spot ?? BUBBLE_DEFAULT, seen: !!saved?.seenTop, at: saved?.at ?? 0, until: saved?.until ?? 0 };
  } catch {
    return { place: BUBBLE_DEFAULT, seen: false, until: 0 };
  }
}

export function saveHomeBubble(state) {
  AsyncStorage.setItem(HOME_BUBBLE_KEY, JSON.stringify({ spot: state.place === BUBBLE_DEFAULT ? undefined : state.place, seenTop: state.seen, at: state.at, until: state.until })).catch(() => {});
}

let blockers = 0;
const listeners = new Set();
const move = (n) => {
  blockers += n;
  listeners.forEach((fn) => fn());
};

/** Tant que `active` est vrai, la bulle se retire (elle passerait par-dessus une feuille ou un bouton). */
export function useBlockHomeBubble(active) {
  useEffect(() => {
    if (!active) return undefined;
    move(1);
    return () => move(-1);
  }, [active]);
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const isBlocked = () => blockers > 0;

export const useHomeBubbleBlocked = () => useSyncExternalStore(subscribe, isBlocked, isBlocked);
