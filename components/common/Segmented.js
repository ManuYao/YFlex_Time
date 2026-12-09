import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { fonts } from '../../lib/fonts';
import { MOTION } from '../../lib/motionRules';
import {
  SURFACE_END,
  SURFACE_HIGHLIGHT,
  SURFACE_START,
  softSurface,
  tint,
} from '../../lib/softSurface';

const PAD = 5;
const CELL_H = 42;
// Ressort doux de la pastille (lib/motionRules.js, 09/12/2026 : « tout est pressé »).
const PILL_SPRING = MOTION.select.pill;

/**
 * Segmented — le sélecteur à 2 ou 3 choix « verre doux » (piste D, 08/12/2026) : une piste translucide
 * et une pastille teintée qui GLISSE d'un choix à l'autre (transform seulement, sur le fil d'interface).
 * Le haptique reste à l'appelant (`onChange`), comme pour les autres commandes.
 *
 * Props : options [{ value, label }], value, onChange(value), color (teinte de la pastille, blanc
 * translucide sinon), accessibilityLabel.
 */
function Segmented({ options, value, onChange, color, accessibilityLabel }) {
  const [width, setWidth] = useState(0);
  const n = Math.max(1, options.length);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const cell = width > 0 ? (width - PAD * 2) / n : 0;
  const x = useSharedValue(0);
  // Au premier mesurage la pastille se pose sans glisser ; ensuite elle suit le choix en ressort.
  const placed = useSharedValue(false);

  useEffect(() => {
    if (!(cell > 0)) return;
    if (!placed.value) {
      x.value = index * cell;
      placed.value = true;
    } else {
      x.value = withSpring(index * cell, PILL_SPRING);
    }
  }, [index, cell]);

  const pillStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const [top, bottom] = softSurface(color, 2);

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={styles.track}
    >
      <LinearGradient
        colors={[top, bottom]}
        start={SURFACE_START}
        end={SURFACE_END}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      {cell > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            { width: cell, backgroundColor: color ? tint(color, 0.22) : 'rgba(255,255,255,0.14)' },
            pillStyle,
          ]}
        />
      ) : null}
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange?.(opt.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={opt.label}
            style={styles.cell}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default memo(Segmented);

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: PAD,
    borderRadius: (CELL_H + PAD * 2) / 2,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  pill: {
    position: 'absolute',
    top: PAD,
    left: PAD,
    height: CELL_H,
    borderRadius: CELL_H / 2,
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.10)',
  },
  cell: {
    flex: 1,
    height: CELL_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14.5,
    color: 'rgba(255,255,255,0.66)',
  },
  labelActive: {
    fontFamily: fonts.sansBold,
    color: '#FFFFFF',
  },
});
