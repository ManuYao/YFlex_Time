import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { easeImpact } from '../../lib/animations';

/**
 * Barre horizontale découpée en parts (« 100 % empilé ») : chaque part est
 * proportionnelle à sa valeur, séparée de la suivante par un petit vide. La
 * barre se déroule de gauche à droite à l'apparition.
 *
 *  - `segments` : [{ key, value, color, opacity }] (les parts à 0 sont ignorées).
 *  - `activeKey` : une part mise en avant, les autres atténuées.
 */
export default function StackBar({ segments, height = 14, gap = 3, activeKey = null, delay = 0, style }) {
  const parts = segments.filter((s) => s.value > 0);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const [width, setWidth] = useState(0);
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = withDelay(delay, withTiming(1, { duration: 640, easing: easeImpact }));
  }, []);
  const growStyle = useAnimatedStyle(() => ({ width: `${grow.value * 100}%` }));

  return (
    <View
      style={[styles.track, { height, borderRadius: height / 2 }, style]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.View style={[styles.clip, { borderRadius: height / 2 }, growStyle]}>
        {total > 0 && width > 0 ? (
          <View style={[styles.row, { gap, width }]}>
            {parts.map((p) => {
              const dimmed = activeKey != null && activeKey !== p.key;
              return (
                <View
                  key={p.key}
                  style={{
                    flexGrow: p.value / total,
                    flexBasis: 0,
                    backgroundColor: p.color,
                    opacity: dimmed ? 0.22 : p.opacity ?? 1,
                  }}
                />
              );
            })}
          </View>
        ) : null}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { alignSelf: 'stretch', overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.06)' },
  clip: { height: '100%', overflow: 'hidden' },
  // Largeur posée par le parent animé : la rangée garde sa vraie largeur finale
  // pour que les parts ne se tassent pas pendant le déroulé.
  row: { flexDirection: 'row', height: '100%' },
});
