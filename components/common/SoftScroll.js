import { forwardRef, useCallback, useRef, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';

import { SOFT_EDGE, softEdgesFor, topRoom } from '../../lib/softEdge';

/**
 * Bords doux (25/12/2026) : en haut, la brume progressive même au repos (le contenu descend de quelques
 * points pour rester lisible) ; en bas, seulement s'il reste quelque chose à voir. Voir lib/softEdge.js.
 *
 *  - `SoftScrollView` remplace `ScrollView` (mêmes props ; `fadingEdgeLength` = longueur maximale) ;
 *  - `AnimatedSoftScrollView` remplace `Animated.ScrollView` (le `onScroll` animé continue de marcher) ;
 *  - `useSoftEdges` pour une liste qui ne passe pas par une ScrollView (FlatList, liste déplaçable).
 */
export function useSoftEdges(max = SOFT_EDGE, horizontal = false) {
  const measure = useRef({ offset: 0, viewport: 0, content: 0 });
  const maxRef = useRef(max);
  maxRef.current = max;
  // Pas de brume au repos sur une rangée horizontale : sa première puce resterait à demi effacée.
  const restRef = useRef(max);
  restRef.current = horizontal ? 0 : max;
  // Dès la première image : la brume du haut (sans elle, elle apparaîtrait après coup).
  const last = useRef(null);
  if (last.current === null) last.current = softEdgesFor({ max, rest: restRef.current });
  const [edges, setEdges] = useState(last.current);

  const update = useCallback(() => {
    const next = softEdgesFor({ ...measure.current, max: maxRef.current, rest: restRef.current });
    // Comparé avant d'écrire : un défilement ne redessine rien tant que les bords ne changent pas.
    if (next.start === last.current.start && next.end === last.current.end) return;
    last.current = next;
    setEdges(next);
  }, []);

  const setOffset = useCallback(
    (offset) => {
      measure.current.offset = offset;
      update();
    },
    [update]
  );
  const onScroll = useCallback(
    (e) => {
      const n = e?.nativeEvent;
      if (!n?.contentOffset) return;
      measure.current = {
        offset: horizontal ? n.contentOffset.x : n.contentOffset.y,
        viewport: horizontal ? n.layoutMeasurement.width : n.layoutMeasurement.height,
        content: horizontal ? n.contentSize.width : n.contentSize.height,
      };
      update();
    },
    [horizontal, update]
  );
  const onLayout = useCallback(
    (e) => {
      measure.current.viewport = horizontal ? e.nativeEvent.layout.width : e.nativeEvent.layout.height;
      update();
    },
    [horizontal, update]
  );
  const onContentSizeChange = useCallback(
    (width, height) => {
      measure.current.content = horizontal ? width : height;
      update();
    },
    [horizontal, update]
  );

  return { fadingEdgeLength: edges, setOffset, onScroll, onLayout, onContentSizeChange };
}

// Contenu descendu de `room` points sous la brume, en plus de la marge haute déjà prévue par l'écran.
function withTopRoom(style, room) {
  const flat = StyleSheet.flatten(style) || {};
  const base = flat.paddingTop ?? flat.paddingVertical ?? flat.padding ?? 0;
  return typeof base === 'number' ? [style, { paddingTop: base + room }] : style;
}

const SoftScrollView = forwardRef(function SoftScrollView(
  {
    fadingEdgeLength = SOFT_EDGE,
    horizontal,
    onScroll,
    onLayout,
    onContentSizeChange,
    scrollEventThrottle = 32,
    contentContainerStyle,
    ...props
  },
  ref
) {
  const soft = useSoftEdges(fadingEdgeLength, !!horizontal);
  return (
    <ScrollView
      ref={ref}
      {...props}
      horizontal={horizontal}
      contentContainerStyle={
        horizontal || !fadingEdgeLength
          ? contentContainerStyle
          : withTopRoom(contentContainerStyle, topRoom(fadingEdgeLength))
      }
      scrollEventThrottle={scrollEventThrottle}
      fadingEdgeLength={soft.fadingEdgeLength}
      onScroll={(e) => {
        soft.onScroll(e);
        if (typeof onScroll === 'function') onScroll(e);
      }}
      onLayout={(e) => {
        soft.onLayout(e);
        onLayout?.(e);
      }}
      onContentSizeChange={(w, h) => {
        soft.onContentSizeChange(w, h);
        onContentSizeChange?.(w, h);
      }}
    />
  );
});

export default SoftScrollView;

export const AnimatedSoftScrollView = Animated.createAnimatedComponent(SoftScrollView);
