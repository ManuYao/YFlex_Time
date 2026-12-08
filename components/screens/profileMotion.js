import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { easeImpact } from '../../lib/animations';
import { useLightLevel, LEVEL_OFF } from '../../lib/lightMode';

// Effets du Profil, style « Ta couleur » (08/12/2026, demande : « c'est important le visuel et il
// faut que ce soit agréable »). Que des effets JOUÉS UNE FOIS (arrivée des tuiles, chiffres qui
// défilent) : aucune boucle, rien qui tourne en fond (batterie). Tout passe par transform/opacity.
// « Réduire les animations » (Android) ou le mode allégé coupé (niveau 2, téléphone chaud ou
// batterie faible) : tout s'affiche directement à sa place, sans mouvement.

// Les tuiles arrivent l'une après l'autre, juste après le fondu du squelette (useScreenReady).
export const REVEAL_BASE_MS = 90;
export const REVEAL_STEP_MS = 70;
const REVEAL_MS = 460;
const REVEAL_RISE = 22;

/** Vrai = pas d'effet (réduire les animations, ou mode allégé au niveau « coupé »). */
export function useProfileStill() {
  const reduced = useReducedMotion();
  const level = useLightLevel();
  return reduced || level >= LEVEL_OFF;
}

/** Moment où la tuile n° `index` commence à arriver (ms). */
export const revealDelay = (index) => REVEAL_BASE_MS + Math.max(0, index) * REVEAL_STEP_MS;

/**
 * Tuile qui arrive : elle monte de quelques pixels en apparaissant. Jouée au montage seulement
 * (donc aussi à chaque changement de rubrique, qui remonte son contenu).
 */
export function ProfileReveal({ index = 0, style, children }) {
  const still = useProfileStill();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      p.value = 1;
      return;
    }
    p.value = withDelay(revealDelay(index), withTiming(1, { duration: REVEAL_MS, easing: easeImpact }));
    // Jouée une seule fois, au montage.
  }, []);
  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateY: (1 - p.value) * REVEAL_RISE }, { scale: 0.97 + 0.03 * p.value }],
  }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

const easeOut = (k) => 1 - Math.pow(1 - k, 3);

/**
 * Chiffre qui défile jusqu'à sa valeur (0 → 87). Seul ce <Text> se redessine, et seulement quand
 * le nombre affiché change. Si la valeur change plus tard (nouvelles données), il repart de
 * l'ancienne valeur au lieu de zéro.
 */
export function CountUpText({ value, delay = 0, format, style, ...rest }) {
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
    const duration = Math.min(1000, 420 + Math.abs(target - from) * 30);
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
    const timer = setTimeout(() => {
      raf = requestAnimationFrame(step);
    }, delay);
    return () => {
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
