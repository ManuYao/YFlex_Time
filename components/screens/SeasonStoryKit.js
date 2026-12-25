import { createContext, useContext, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { fonts } from '../../lib/fonts';
import { GOLD } from '../../lib/buttonTokens';
import { SOFT_EDGE } from '../../lib/softEdge';
import { getTokens } from '../../lib/tokens';
import SoftScrollView from '../common/SoftScroll';

/* ─────────────────────────────────────────────────────────────────
   Bilan de saison « en histoires » — les petites briques communes
   (maquette 2 validée le 16/12/2026). Les écrans sont dans SeasonStoryScreens.js.
   ────────────────────────────────────────────────────────────────*/

// Textes en blanc sur le fond de la saison : toujours les jetons de l'app (jamais une valeur en dur dans un écran).
export const INK = getTokens('light');

// Les teintes propres au bilan, à UN seul endroit pour pouvoir les changer vite.
export const STORY = Object.freeze({
  gold: GOLD,
  line: 'rgba(255,255,255,0.14)',
  lineSoft: 'rgba(255,255,255,0.10)',
  lineStrong: 'rgba(255,255,255,0.22)',
  fill: 'rgba(255,255,255,0.05)',
  fillSoft: 'rgba(255,255,255,0.06)',
  bar: 'rgba(255,255,255,0.22)',
  tickOff: 'rgba(255,255,255,0.16)',
  card: 'rgba(0,0,0,0.22)',
  text80: 'rgba(255,255,255,0.8)',
  text66: 'rgba(255,255,255,0.66)',
  text50: 'rgba(255,255,255,0.5)',
  tone: { up: '#4FD08A', calm: '#8EC5FF' },
});

// « #RRGGBB » + transparence → rgba() (les intensités de la grille, en une seule teinte : celle de la saison).
export const withAlpha = (hex, a) => {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// Un élément touchable du bilan prévient le cadre (« ce toucher est pour moi, ne change pas d'écran ») :
// toucher à droite ou à gauche change d'écran, sauf quand on touche un bouton, une case ou une médaille.
const StoryTapContext = createContext(null);
export const StoryTapProvider = StoryTapContext.Provider;

/** Entoure un élément touchable : son toucher ne fait jamais avancer l'écran. */
export function Hit({ children, style }) {
  const mark = useContext(StoryTapContext);
  return (
    <View style={style} onTouchStart={mark || undefined}>
      {children}
    </View>
  );
}

// Apparition en cascade, sur le fil d'interface (opacité + léger glissement). Pas de `entering` : il peut figer
// un nœud à opacity 0 quand ses enfants changent juste après une mesure (piège n° 20).
export function Reveal({ delay = 0, children, style, pop = false }) {
  const still = useStill();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      p.value = 1;
      return;
    }
    p.value = withDelay(delay, withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [delay, still, p]);
  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: pop ? [{ scale: 0.88 + 0.12 * p.value }] : [{ translateY: (1 - p.value) * 16 }],
  }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

// Un texte qui change : l'ancien s'efface (0,14 s), le nouveau revient (0,26 s) — même place, rien ne bouge.
export function SwapText({ text, style, numberOfLines }) {
  const still = useStill();
  const [shown, setShown] = useState(text);
  const o = useSharedValue(1);
  useEffect(() => {
    if (text === shown) return;
    if (still) {
      setShown(text);
      return;
    }
    o.value = withTiming(0, { duration: 140 }, (done) => {
      if (done) runOnJS(setShown)(text);
    });
  }, [text]);
  useEffect(() => {
    if (!still) o.value = withTiming(1, { duration: 260 });
  }, [shown]);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.Text style={[style, anim]} numberOfLines={numberOfLines}>
      {shown}
    </Animated.Text>
  );
}

// Une valeur qui va de 0 à 1 une fois à l'arrivée sur l'écran (barres, anneau du niveau) : UNE valeur partagée.
export function useGrow(target = 1, delay = 300, duration = 1100) {
  const still = useStill();
  const v = useSharedValue(still ? target : 0);
  useEffect(() => {
    v.value = still ? target : withDelay(delay, withTiming(target, { duration, easing: Easing.out(Easing.cubic) }));
  }, [target, still]);
  return v;
}

export const Eyebrow = ({ children, color }) => (
  <Text style={[styles.eyebrow, color ? { color } : null]}>{children}</Text>
);

/**
 * Le cadre d'un écran : tout est centré (à l'horizontale et à la verticale). Si le contenu est plus haut que
 * la place (petit téléphone, grande police), il défile au lieu d'être coupé.
 */
export function StoryScreen({ children, gap = 14, style }) {
  return (
    <SoftScrollView
      style={styles.flex}
      contentContainerStyle={[styles.screen, { gap }, style]}
      showsVerticalScrollIndicator={false}
      fadingEdgeLength={SOFT_EDGE}
      overScrollMode="never"
    >
      {children}
    </SoftScrollView>
  );
}

export const plural = (n, one, many) => (n > 1 ? many : one);

export const storyStyles = StyleSheet.create({
  caption: {
    fontFamily: fonts.sansMedium,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    color: STORY.text80,
  },
  captionDim: { fontFamily: fonts.sansMedium, fontSize: 16, lineHeight: 23, textAlign: 'center', color: INK.tertiary },
  headline: { fontFamily: fonts.sansBold, fontSize: 28, lineHeight: 34, letterSpacing: -0.3, textAlign: 'center', color: INK.primary },
  headline26: { fontFamily: fonts.sansBold, fontSize: 26, lineHeight: 31, letterSpacing: -0.3, textAlign: 'center', color: INK.primary },
  mono: { fontFamily: fonts.monoRegular, fontSize: 10, letterSpacing: 2.5, textAlign: 'center', color: STORY.text50 },
  display: { fontFamily: fonts.display, textAlign: 'center', color: INK.primary },
  bold18: { fontFamily: fonts.sansSemibold, fontSize: 18, lineHeight: 24, textAlign: 'center', color: INK.primary },
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: GOLD },
  divider: { height: 1, alignSelf: 'stretch', marginVertical: 4, backgroundColor: STORY.line },
});

const styles = StyleSheet.create({
  flex: { flex: 1, alignSelf: 'stretch' },
  screen: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 20 },
  eyebrow: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    letterSpacing: 3,
    textAlign: 'center',
    textTransform: 'uppercase',
    color: INK.tertiary,
  },
});
