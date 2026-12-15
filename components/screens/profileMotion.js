import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';

import Reveal from '../common/Reveal';
import useStill from '../../hooks/useStill';
import { arrivalGroup, whenCalm, whenRevealed } from '../../lib/calmFrames';
import { MOTION, staggerDelay } from '../../lib/motionRules';

// Effets du Profil, style « Ta couleur » (08/12/2026, demande : « c'est important le visuel et il
// faut que ce soit agréable »). Que des effets JOUÉS UNE FOIS (arrivée des tuiles, chiffres qui
// défilent) : aucune boucle, rien qui tourne en fond (batterie). Tout passe par transform/opacity.
// « Réduire les animations » (Android) ou le mode allégé coupé (niveau 2, téléphone chaud ou
// batterie faible) : tout s'affiche directement à sa place, sans mouvement.

// Lot 4 (09/12/2026) : les valeurs d'arrivée et la lecture de « Réduire les animations » + mode allégé
// vivent maintenant dans lib/motionRules.js, hooks/useStill.js et components/common/Reveal.js, pour que
// TOUTE l'app ait le même rythme que le Profil (la référence). Ce fichier garde ses anciens noms.
export const REVEAL_BASE_MS = MOTION.enter.base;
export const REVEAL_STEP_MS = MOTION.enter.step;

/** Vrai = pas d'effet (réduire les animations, ou mode allégé au niveau « coupé »). */
export const useProfileStill = useStill;

/** Moment où la tuile n° `index` commence à arriver (ms). */
export const revealDelay = (index) => staggerDelay(index);

/**
 * Tuile qui arrive : elle monte de quelques pixels en apparaissant. Jouée au montage seulement
 * (donc aussi à chaque changement de rubrique, qui remonte son contenu).
 */
export const ProfileReveal = Reveal;

/**
 * Joue un petit effet d'arrivée UNE fois (barres, avatar, reflet…) quand l'écran est révélé, pas au montage : monté derrière le
 * squelette, son horloge tournait pendant le montage lourd et l'effet était fini quand on le voyait (retour du 09/12/2026 :
 * « tous les composants de la page ne prennent pas leur temps »). Même file que CountUpText : ordre 2, après la fonte du
 * squelette et la cascade ; les effets montés ensemble partent ensemble (chacun garde son propre décalage `withDelay`).
 * `claim` = durée (ms) pendant laquelle l'effet tient la scène. Rien en mode immobile (les valeurs de départ sont déjà finales).
 */
export function useArrivalPlay(play, claim = 1000) {
  const still = useProfileStill();
  useEffect(() => {
    if (still) return undefined;
    return whenCalm(play, { order: 2, claim, group: arrivalGroup(2) });
    // Joué une fois au montage de l'effet.
  }, [still]);
}

const easeOut = (k) => 1 - Math.pow(1 - k, 3);

/**
 * Chiffre qui défile jusqu'à sa valeur (0 → 87). Seul ce <Text> se redessine, et seulement quand
 * le nombre affiché change. Si la valeur change plus tard (nouvelles données), il repart de
 * l'ancienne valeur au lieu de zéro.
 */
// `order` : 2 = petit effet (après la cascade) ; 1 = part AVEC la cascade des blocs (le chiffre du niveau, premier bloc).
export function CountUpText({ value, delay = 0, duration: fixedDuration, order = 2, format, style, ...rest }) {
  const still = useProfileStill();
  const target = Number.isFinite(value) ? Math.round(value) : 0;
  const fromRef = useRef(still ? target : 0);
  const [shown, setShown] = useState(fromRef.current);

  useEffect(() => {
    const from = fromRef.current;
    if (still || from === target) {
      fromRef.current = target;
      setShown(target);
      return undefined;
    }
    // Petit écart = défilement court ; jamais plus d'une seconde.
    // `duration` (facultatif) : imposée par l'appelant, pour que le chiffre finisse avec l'effet qui l'accompagne.
    const duration = fixedDuration ?? Math.min(1000, 420 + Math.abs(target - from) * 30);
    let raf = null;
    let start = null;
    const step = (t) => {
      if (start == null) start = t;
      const k = Math.min(1, (t - start) / duration);
      const v = Math.round(from + (target - from) * easeOut(k));
      fromRef.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    // Une fois l'écran révélé (file des effets d'arrivée, ordre 2 : après la fonte du squelette et la cascade) ; les
    // chiffres montés ensemble partent ensemble. Avant, ils défilaient derrière le squelette, déjà finis quand on les voyait.
    let timer = null;
    const stop = whenRevealed(
      () => {
        timer = setTimeout(() => {
          raf = requestAnimationFrame(step);
        }, delay);
      },
      { order, claim: delay + duration, group: arrivalGroup(order) }
    );
    return () => {
      stop();
      clearTimeout(timer);
      if (raf != null) cancelAnimationFrame(raf);
    };
  }, [target, still]);

  return (
    <Text style={style} {...rest}>
      {format ? format(shown) : shown}
    </Text>
  );
}
