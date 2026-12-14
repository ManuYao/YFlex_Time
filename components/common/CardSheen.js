import { memo, useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { easeCalm } from '../../lib/animations';
import { whenCalm } from '../../lib/calmFrames';
import { slowFactor, useLightLevel } from '../../lib/lightMode';
import { onSplashCleared } from '../../lib/splash';

// Un passage : 1,4 s, un petit temps après que la carte est posée (rythme calme du lot 4).
const SWEEP_MS = 1400;
const DELAY_MS = 260;
// Largeur de la bande de lumière, en part de la taille de l'anneau ; cœur à 18 % de blanc.
const BAND = 0.42;
const PEAK = 0.18;
const TILT = '18deg';

/**
 * CardSheen — UN seul reflet de lumière qui passe derrière l'anneau de la carte active de l'accueil
 * (effet E9 du plan composants/effets, lot 8, 14/12/2026).
 *
 * Joué une fois quand la carte devient l'active (après le glissé, ou au démarrage après l'intro), jamais
 * en boucle. La lumière est une ellipse en dégradé radial qui finit à 0 avant les bords de sa boîte, et son
 * opacité monte puis redescend pendant la traversée : aucun bord visible, aucune découpe. Posée DERRIÈRE
 * l'anneau (premier enfant, `pointerEvents="none"`) : elle ne passe jamais sur un chiffre ni un texte.
 * Position et transparence seulement, sur le fil d'interface. « Réduire les animations » ou mode allégé
 * coupé : rien ; mode allégé ralenti : deux fois plus lent.
 *
 * Props : size (taille de l'anneau), active (carte affichée).
 */
function CardSheen({ size, active }) {
  const still = useStill();
  const slow = slowFactor(useLightLevel());
  const p = useSharedValue(0);
  const run = active && !still && slow != null && size > 0;

  useEffect(() => {
    cancelAnimation(p);
    p.value = 0;
    if (!run) return undefined;
    let stop = null;
    // Après l'intro de démarrage (sinon le reflet passerait caché dessous), puis quand l'écran est calme.
    const off = onSplashCleared(() => {
      stop = whenCalm(() => {
        p.value = withDelay(DELAY_MS * slow, withTiming(1, { duration: SWEEP_MS * slow, easing: easeCalm }));
      });
    });
    return () => {
      off();
      if (stop) stop();
      cancelAnimation(p);
    };
  }, [run, slow]);

  const bandW = size * BAND;
  const anim = useAnimatedStyle(() => ({
    // Monte puis redescend : invisible au départ et à l'arrivée de la traversée.
    opacity: Math.sin(Math.PI * p.value),
    transform: [{ translateX: -bandW + p.value * (size + bandW) }, { rotate: TILT }],
  }));

  if (!run) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.band, { width: bandW, height: size, top: 0, left: 0 }, anim]}
    >
      <Svg width={bandW} height={size}>
        <Defs>
          <RadialGradient id="cardSheen" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={PEAK} />
            <Stop offset="0.55" stopColor="#FFFFFF" stopOpacity={PEAK * 0.35} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx={bandW / 2} cy={size / 2} rx={bandW / 2} ry={size / 2} fill="url(#cardSheen)" />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute' },
});

export default memo(CardSheen);
