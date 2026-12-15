/**
 * Accueil épuré au fil du temps : horloge d'utilisation et coup de pouce « Comment ça marche ? ».
 * Les règles sont dans lib/homeHintsShape.js (pur).
 *
 * Horloge d'utilisation : temps passé app AU PREMIER PLAN depuis l'ouverture en cours (démarrage
 * à froid, ou retour après plus de 30 min ailleurs). Aucune minuterie : on note l'heure aux
 * changements d'état de l'app (événements), le calcul se fait à la lecture. Rien n'est stocké :
 * un démarrage à froid repart toujours de zéro, sans coup de pouce.
 */
import { AppState } from 'react-native';
import { HINTS_AWAY_MS } from './homeHintsShape';

let usedBefore = 0; // ms cumulées des passages au premier plan déjà terminés
let activeSince = AppState.currentState === 'active' ? Date.now() : null;
let leftAt = null;
let boosted = false;
let listening = false;

const listeners = new Set();
function emit() {
  listeners.forEach((fn) => {
    try { fn(); } catch { /* un écouteur ne doit jamais casser les autres */ }
  });
}

function ensureClock() {
  if (listening) return;
  listening = true;
  AppState.addEventListener('change', (state) => {
    const now = Date.now();
    if (state === 'active') {
      if (activeSince != null) return;
      // Longue absence : nouvelle ouverture, l'horloge et le coup de pouce repartent de zéro.
      if (leftAt != null && now - leftAt > HINTS_AWAY_MS) {
        usedBefore = 0;
        boosted = false;
      }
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

/** Vrai tant que le coup de pouce de « Comment ça marche ? » est en cours. */
export function isHintsBoosted() {
  return boosted;
}

export function subscribeHomeHints(fn) {
  ensureClock();
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * « Comment ça marche ? » ouvert : les aides de l'accueil reviennent pour 3 minutes d'utilisation
 * (même chez un habitué), puis le stade normal reprend la main.
 */
export function reactivateHomeHints() {
  ensureClock();
  usedBefore = 0;
  if (activeSince != null) activeSince = Date.now();
  boosted = true;
  emit();
}
