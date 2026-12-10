import { useMemo } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { useAnimatedProps, useDerivedValue } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';

import { accordionFrame } from '../../lib/accordionShape';
import { accordionTones } from '../../lib/pageCurtainShape';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const EMPTY_FRAME = Object.freeze({ shell: '', strips: '' });

/**
 * RIDEAU ACCORDÉON (10/12/2026, images awwwards « Accordion ») : le fond noir percé d'une fenêtre aux bords courbes, et la
 * rangée de bandes claires. Deux tracés SVG seulement, dont la forme (`d`) est recalculée à chaque image par le worklet
 * `accordionFrame` (lib/accordionShape.js, pure et testée) à partir d'UNE progression `prog` (0 fermé → 1 ouvert) pilotée par
 * PageCurtainHost. `dir` (+1 droite / -1 gauche) et `stage` (0 fermeture, 1 ouverture) sont aussi des valeurs partagées.
 * Ne rend rien de permanent : monté seulement pendant une transition.
 */
export default function AccordionCurtain({ W, H, color, prog, dir, stage }) {
  const tone = useMemo(() => accordionTones(color), [color]);
  // Garde-fou : une erreur sur le fil d'interface ferme l'app. Au pire, on ne dessine rien (la transition passe, la page change).
  const frame = useDerivedValue(() => {
    try {
      return accordionFrame(W, H, prog.value, dir.value, stage.value);
    } catch (e) {
      return EMPTY_FRAME;
    }
  }, [W, H]);
  const shellProps = useAnimatedProps(() => ({ d: frame.value.shell }));
  const stripProps = useAnimatedProps(() => ({ d: frame.value.strips }));
  return (
    <Svg width={W} height={H} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Defs>
        {/* Fond de l'app, à peine teinté de la couleur de la page, un peu plus soutenu en haut et en bas (la brume des écrans). */}
        <LinearGradient id="aShell" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={H}>
          <Stop offset="0" stopColor={tone.mist} />
          <Stop offset="0.5" stopColor={tone.shell} />
          <Stop offset="1" stopColor={tone.mist} />
        </LinearGradient>
      </Defs>
      {/* `evenodd` : le rectangle de l'écran MOINS la fenêtre = un trou à travers lequel on voit la page. */}
      <AnimatedPath animatedProps={shellProps} d="" fill="url(#aShell)" fillRule="evenodd" />
      <AnimatedPath animatedProps={stripProps} d="" fill={tone.strip} />
    </Svg>
  );
}
