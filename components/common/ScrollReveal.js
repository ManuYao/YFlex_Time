import { createContext, useContext, useMemo } from 'react';
import Animated, {
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { resolveScrollReveal, scrollRevealProgress } from '../../lib/motionRules';

/**
 * Apparition au défilement (effet E24, 09/12/2026, exemple Motion `react-text-scroll-word-reveal` + capture du
 * texte qui se révèle ligne après ligne). Un bloc ou une ligne de texte qui ENTRE par le bas de l'écran monte de
 * quelques dp en s'éclaircissant, AU RYTHME DU DOIGT : on le voit se révéler à mesure qu'on descend, et il se
 * recache si on remonte. Ce qui est déjà à l'écran à l'ouverture est posé d'emblée (la cascade d'entrée s'en
 * charge). Position, taille et transparence seulement, sur le fil d'interface ; PAS de flou (voir
 * lib/motionRules.js, `scrollReveal`). Immobile : tout est posé d'emblée.
 *
 * Mode d'emploi :
 *   const scroll = useScrollReveal();
 *   <Animated.ScrollView {...scroll.scrollProps} fadingEdgeLength={SOFT_EDGE}>
 *     <ScrollRevealScope scroll={scroll}>
 *       <ScrollReveal>…un bloc…</ScrollReveal>
 *       <ScrollReveal>…un autre…</ScrollReveal>
 *     </ScrollRevealScope>
 *   </Animated.ScrollView>
 * Les `ScrollReveal` doivent être des ENFANTS DIRECTS du contenu qui défile (ou d'un conteneur collé en haut) :
 * leur position est mesurée dans leur parent. Hors d'un `ScrollRevealScope` ils s'affichent normalement.
 * Règle pure testée : `scrollRevealProgress` (lib/motionRules.js).
 */
const ScrollRevealContext = createContext(null);

export function useScrollReveal() {
  const scrollY = useSharedValue(0);
  const viewH = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  return useMemo(
    () => ({
      scrollY,
      viewH,
      scrollProps: {
        onScroll,
        scrollEventThrottle: 16,
        onLayout: (e) => {
          viewH.value = e.nativeEvent.layout.height;
        },
      },
    }),
    [scrollY, viewH, onScroll]
  );
}

export function ScrollRevealScope({ scroll, children }) {
  return <ScrollRevealContext.Provider value={scroll}>{children}</ScrollRevealContext.Provider>;
}

export default function ScrollReveal({ style, children }) {
  const scroll = useContext(ScrollRevealContext);
  const still = useStill();
  const cfg = resolveScrollReveal({ reduced: still });
  const top = useSharedValue(0);
  const known = useSharedValue(0);
  // On ne capture que les valeurs partagées (pas l'objet entier, qui porte aussi des fonctions JavaScript).
  const scrollY = scroll ? scroll.scrollY : null;
  const viewH = scroll ? scroll.viewH : null;

  const anim = useAnimatedStyle(() => {
    if (!scrollY || !viewH || !cfg.animate) return { opacity: 1 };
    // Tant que la position n'est pas connue (1ʳᵉ image), on garde l'élément caché : pas de clignotement.
    if (known.value === 0 || viewH.value === 0) return { opacity: 0 };
    const raw = scrollRevealProgress(top.value - scrollY.value, viewH.value, cfg.zone);
    const p = raw * raw * (3 - 2 * raw); // départ et arrivée doux
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * cfg.rise }, { scale: cfg.scaleFrom + (1 - cfg.scaleFrom) * p }],
    };
  });

  return (
    <Animated.View
      onLayout={(e) => {
        top.value = e.nativeEvent.layout.y;
        known.value = 1;
      }}
      style={[style, anim]}
    >
      {children}
    </Animated.View>
  );
}
