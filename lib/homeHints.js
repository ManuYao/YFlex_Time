/**
 * Accueil épuré au fil du temps : stockage, horloge d'utilisation et signal « Comment ça marche ? ».
 * Les règles sont dans lib/homeHintsShape.js (pur).
 *
 * Horloge d'utilisation : temps passé app AU PREMIER PLAN depuis l'ouverture en cours (démarrage
 * à froid, ou retour après plus de 30 min ailleurs). Aucune minuterie : on note l'heure aux
 * changements d'état de l'app (événements), le calcul se fait à la lecture.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { HINTS_AWAY_MS } from './homeHintsShape';

export const HOME_HINTS_RESET_KEY = 'flexTimer_homeHintsReset';

let usedBefore = 0; // ms cumulées des passages au premier plan déjà terminés
let activeSince = AppState.currentState === 'active' ? Date.now() : null;
let leftAt = null;
let listening = false;

function ensureClock() {
  if (listening) return;
  listening = true;
  AppState.addEventListener('change', (state) => {
    const now = Date.now();
    if (state === 'active') {
      if (activeSince != null) return;
      // Longue absence : c'est une nouvelle ouverture, l'horloge repart de zéro.
      if (leftAt != null && now - leftAt > HINTS_AWAY_MS) usedBefore = 0;
      activeSince = now;
      leftAt = null;
      emit();
    } else if (activeSince != null) {
      usedBefore += now - activeSince;
      activeSince = null;
      leftAt = now;
    }
  });
}

/** Temps d'utilisation de l'ouverture en cours, en ms. */
export function usedMsNow() {
  ensureClock();
  return usedBefore + (activeSince != null ? Date.now() - activeSince : 0);
}

const listeners = new Set();
function emit() {
  listeners.forEach((fn) => {
    try { fn(); } catch { /* un écouteur ne doit jamais casser les autres */ }
  });
}
export function subscribeHomeHints(fn) {
  ensureClock();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export async function loadHintsReset() {
  try {
    const raw = await AsyncStorage.getItem(HOME_HINTS_RESET_KEY);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

/**
 * « Comment ça marche ? » ouvert : les aides de l'accueil reviennent et le cercle repart de zéro
 * (ancienneté comptée depuis aujourd'hui, horloge d'utilisation remise à zéro).
 */
export async function reactivateHomeHints() {
  usedBefore = 0;
  if (activeSince != null) activeSince = Date.now();
  try {
    await AsyncStorage.setItem(HOME_HINTS_RESET_KEY, String(Date.now()));
  } catch { /* au pire les aides restent comme avant */ }
  emit();
}
