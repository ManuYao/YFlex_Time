import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';

/**
 * Duel en miroir (« papillon ») : deux éléments face à face, une mesure par
 * ligne. Le libellé au centre, la barre de gauche pousse vers la gauche, celle
 * de droite vers la droite ; chaque ligne est rapportée à SON maximum, donc les
 * mesures d'unités différentes (minutes, kilos, séries) se lisent ensemble. Le
 * gagnant de chaque ligne est en couleur pleine et sa valeur en gras.
 *
 *  - `rows` : [{ key, label, left, right, leftText, rightText }]
 *  - `leftColor` / `rightColor` : couleurs des deux camps (hex opaques).
 *  - `animKey` : change = les barres repoussent (nouveau duel).
 */
export default function DuelChart({ rows, leftColor = '#FFFFFF', rightColor = '#9575FF', animKey }) {
  return (
    <View style={styles.root}>
      {rows.map((row, i) => {
        const max = Math.max(row.left || 0, row.right || 0);
        const l = max > 0 ? (row.left || 0) / max : 0;
        const rr = max > 0 ? (row.right || 0) / max : 0;
        const leftWins = (row.left || 0) > (row.right || 0);
        const rightWins = (row.right || 0) > (row.left || 0);
        return (
          <View key={row.key} style={[styles.row, i > 0 && styles.rowSpaced]}>
            <Text style={styles.label}>{row.label}</Text>
            <View style={styles.bars}>
              <View style={styles.half}>
                <Text style={[styles.value, styles.valueLeft, leftWins && styles.valueWin]} numberOfLines={1}>
                  {row.leftText}
                </Text>
                <View style={[styles.track, styles.trackLeft]}>
                  <Bar ratio={l} color={leftColor} dim={!leftWins} delay={i * 60} align="right" animKey={animKey} />
                </View>
              </View>
              <View style={styles.axis} />
              <View style={styles.half}>
                <View style={styles.track}>
                  <Bar ratio={rr} color={rightColor} dim={!rightWins} delay={i * 60} align="left" animKey={animKey} />
                </View>
                <Text style={[styles.value, styles.valueRight, rightWins && styles.valueWin]} numberOfLines={1}>
                  {row.rightText}
                </Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function Bar({ ratio, color, dim, delay, align, animKey }) {
  const grow = useSharedValue(0);
  useEffect(() => {
    grow.value = 0;
    grow.value = withDelay(delay, withTiming(1, { duration: 520, easing: easeImpact }));
  }, [animKey, ratio]);
  const style = useAnimatedStyle(() => ({ width: `${Math.max(ratio > 0 ? 3 : 0, ratio * 100) * grow.value}%` }));
  return (
    <Animated.View
      style={[
        styles.bar,
        align === 'right' ? styles.barRight : styles.barLeft,
        { backgroundColor: color, opacity: dim ? 0.38 : 1 },
        style,
      ]}
    />
  );
}

const BAR_H = 12;

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch' },
  row: {},
  rowSpaced: { marginTop: 18 },
  label: {
    textAlign: 'center',
    fontFamily: fonts.monoBold,
    fontSize: 9.5,
    letterSpacing: 1.4,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: 7,
  },
  bars: { flexDirection: 'row', alignItems: 'center' },
  half: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  axis: { width: 2, height: BAR_H + 8, marginHorizontal: 4, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.18)' },
  track: { flex: 1, height: BAR_H, flexDirection: 'row' },
  trackLeft: { justifyContent: 'flex-end' },
  bar: { height: BAR_H },
  barRight: { borderTopLeftRadius: 6, borderBottomLeftRadius: 6 },
  barLeft: { borderTopRightRadius: 6, borderBottomRightRadius: 6 },
  value: {
    width: 64,
    fontFamily: fonts.monoRegular,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.55)',
  },
  valueLeft: { textAlign: 'left', marginRight: 8 },
  valueRight: { textAlign: 'right', marginLeft: 8 },
  valueWin: { fontFamily: fonts.monoBold, color: '#FFFFFF' },
});
