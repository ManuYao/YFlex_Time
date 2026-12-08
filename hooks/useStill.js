import { useReducedMotion } from 'react-native-reanimated';

import { useLightLevel } from '../lib/lightMode';
import { isStill } from '../lib/motionRules';

/**
 * Faut-il rester IMMOBILE ? (lot 4, 09/12/2026) — l'UNIQUE endroit qui lit « Réduire les animations »
 * d'Android et le mode allégé (téléphone chaud ou batterie faible, niveau 2 = coupé). Tout effet
 * d'arrivée ou de décor l'appelle au lieu de relire ces deux sources chacun de son côté.
 * Vrai = l'élément s'affiche d'emblée à sa place, sans mouvement.
 * Règle pure : lib/motionRules.js (`isStill`).
 */
export default function useStill() {
  const reduced = useReducedMotion();
  const level = useLightLevel();
  return isStill(reduced, level);
}
