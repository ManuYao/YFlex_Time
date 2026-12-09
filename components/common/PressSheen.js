import { StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { easeCalm } from '../../lib/animations';

const BAND = 0.5; // largeur de la bande de lumière, en part de la largeur du bouton
const DURATION = 760;
const FADE = [
  'rgba(255,255,255,0)',
  'rgba(255,255,255,0.10)',
  'rgba(255,255,255,0.26)',
  'rgba(255,255,255,0.10)',
  'rgba(255,255,255,0)',
];
const POSITIONS = [0, 0.3, 0.5, 0.7, 1];

/**
 * PressSheen — un reflet de lumière très doux qui traverse un bouton plein UNE fois quand on le touche
 * (lot 4, 09/12/2026 : « pas forcément un mouvement, mais que ce soit sympa à cliquer dessus »).
 *
 * Le bouton ne bouge pas plus que d'habitude : c'est la lumière qui passe, en 0,76 s, avec des bords
 * qui s'effacent en dégradé (aucun bord net), découpée à la forme du bouton (le bouton a `overflow:
 * hidden`). Déclenchée sur le fil d'interface quand l'appui (`press`, 0 → 1, mené par PressTap) passe
 * 0,3 : aucun rendu JavaScript. Posé UNE fois, jamais en boucle. « Réduire les animations » ou mode
 * allégé coupé : rien (le voile d'enfoncement reste).
 *
 * À poser DANS le bouton (vue en `overflow: 'hidden'`). Props : press (SharedValue), width (px du bouton).
 */
export default function PressSheen({ press, width }) {
  const still = useStill();
  const sheen = useSharedValue(0);
  const bandW = Math.max(40, width * BAND);

  useAnimatedReaction(
    () => press.value > 0.3,
    (on, was) => {
      if (on && !was && !still) {
        sheen.value = 0;
        sheen.value = withTiming(1, { duration: DURATION, easing: easeCalm });
      }
    },
    [still]
  );

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: -bandW + sheen.value * (width + bandW * 2) }, { skewX: '-18deg' }],
  }));

  if (still || !(width > 0)) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.band, { width: bandW }, style]}>
      <LinearGradient colors={FADE} locations={POSITIONS} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Déborde un peu en haut et en bas (la bande est inclinée) ; le bouton la découpe.
  band: { position: 'absolute', top: -6, bottom: -6, left: 0 },
});
