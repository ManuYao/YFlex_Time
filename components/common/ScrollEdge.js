import { useMemo } from 'react';
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { listEdge } from '../../lib/motionRules';

/**
 * Effet de DÉFILEMENT d'une liste (30/12/2026) : rien ne joue à l'ouverture. Pendant qu'on fait glisser, une ligne qui
 * arrive par un bord grandit et s'éclaircit, une ligne qui sort par l'autre rapetisse et s'efface, au rythme du doigt,
 * dans les deux sens. Aux deux bouts de la liste, tout est plein. Règle pure testée : `listEdge` (lib/motionRules.js).
 *
 *   const edges = useScrollEdges();
 *   <AnimatedSoftScrollView {...edges.scrollProps}>
 *     <ScrollEdgeRow edges={edges}>…</ScrollEdgeRow>      (enfant DIRECT du contenu qui défile)
 *   </AnimatedSoftScrollView>
 */
export function useScrollEdges() {
  const scrollY = useSharedValue(0);
  const viewH = useSharedValue(0);
  const contentH = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  return useMemo(
    () => ({
      scrollY,
      viewH,
      contentH,
      scrollProps: {
        onScroll,
        scrollEventThrottle: 16,
        onLayout: (e) => {
          viewH.value = e.nativeEvent.layout.height;
        },
        onContentSizeChange: (w, h) => {
          contentH.value = h;
        },
      },
    }),
    [scrollY, viewH, contentH, onScroll]
  );
}

export function ScrollEdgeRow({ edges, children }) {
  const still = useStill();
  const top = useSharedValue(0);
  const height = useSharedValue(0);
  // Des valeurs partagées seulement dans la fonction du fil d'interface (jamais l'objet entier).
  const { scrollY, viewH, contentH } = edges;

  const anim = useAnimatedStyle(() => {
    const e = still
      ? { opacity: 1, scale: 1, shift: 0 }
      : listEdge(top.value, height.value, scrollY.value, viewH.value, contentH.value);
    return { opacity: e.opacity, transform: [{ translateY: e.shift }, { scale: e.scale }] };
  });

  return (
    <Animated.View
      onLayout={(e) => {
        top.value = e.nativeEvent.layout.y;
        height.value = e.nativeEvent.layout.height;
      }}
      style={anim}
    >
      {children}
    </Animated.View>
  );
}
