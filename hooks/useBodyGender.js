import { useSyncExternalStore } from 'react';

import { effectiveBodyGender } from '../lib/bodyGenderShape';
import { getBodyGenderState, subscribeBodyGender } from '../lib/bodyGender';

/**
 * Le corps à montrer : 'homme' ou 'femme' ('homme' tant que rien n'est choisi). Suit le réglage en
 * direct. Pour le corps qu'on touche (BodyMap) comme pour les vidéos du personnage.
 */
export default function useBodyGender() {
  return effectiveBodyGender(useSyncExternalStore(subscribeBodyGender, getBodyGenderState));
}

/** Le choix fait, ou null si la personne n'a pas encore répondu (pour les écrans de choix). */
export function useBodyGenderChoice() {
  return useSyncExternalStore(subscribeBodyGender, getBodyGenderState).choice;
}
