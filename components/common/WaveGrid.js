import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import useStill from '../../hooks/useStill';
import { MOTION, waveDelay, waveTotal } from '../../lib/motionRules';

/**
 * WaveGrid — vague de cases (effet E27, idée de l'utilisateur le 09/12/2026, images de la grille de carrés).
 *
 * Les cases apparaissent EN DIAGONALE depuis le coin en haut à gauche : chacune grossit de `scaleFrom` à 1
 * en s'éclaircissant, `step` ms après sa voisine de la diagonale d'avant ; la vague entière ne dépasse jamais
 * `maxTotal` (lib/motionRules.js, `gridWave`). Une seule horloge pilote toutes les cases (une valeur partagée
 * sur le fil d'interface) : aucune case ne relance de minuterie. Rien ne boucle : jouée UNE fois au montage et
 * à chaque `replayKey` différent. Immobile : toutes les cases sont posées d'emblée.
 *
 * Props : rows, cols, size (côté d'une case, dp), gap, cellColor, highlight ({ row, col } : la case mise en
 * couleur, par exemple « aujourd'hui »), highlightColor, replayKey.
 * Pensé pour la grille d'activité du Profil (lot Fiches) ; ≤ ~120 cases (un style animé par case).
 */
const Cell = memo(function Cell({ clock, delay, size, color, radius }) {
  const style = useAnimatedStyle(() => {
    const c = MOTION.gridWave;
    const raw = (clock.value - delay) / c.duration;
    const x = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    const p = x * x * (3 - 2 * x); // départ et arrivée doux
    return { opacity: p, transform: [{ scale: c.scaleFrom + (1 - c.scaleFrom) * p }] };
  });
  return <Animated.View style={[{ width: size, height: size, borderRadius: radius, backgroundColor: color }, style]} />;
});

function WaveGrid({
  rows = 7,
  cols = 10,
  size = 22,
  gap = 6,
  cellColor = 'rgba(255,255,255,0.13)',
  highlight = null,
  highlightColor = '#FFC933',
  replayKey = 0,
}) {
  const still = useStill();
  const total = waveTotal(rows, cols, { reduced: still });
  const clock = useSharedValue(still ? total : 0);

  useEffect(() => {
    if (still) {
      clock.value = 1e6;
      return;
    }
    clock.value = 0;
    // L'horloge va de 0 à `total` en `total` ms : 1 ms d'horloge = 1 ms réelle, chaque case lit son propre départ.
    clock.value = withTiming(total, { duration: total, easing: Easing.linear });
    // Une vague au montage, puis à chaque nouvelle clé.
  }, [replayKey, still, total]);

  const radius = Math.max(3, Math.round(size * 0.22));
  const cells = useMemo(() => {
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = highlight && highlight.row === r && highlight.col === c;
        list.push({ key: `${r}-${c}`, r, c, color: lit ? highlightColor : cellColor });
      }
    }
    return list;
  }, [rows, cols, highlight && highlight.row, highlight && highlight.col, cellColor, highlightColor]);

  return (
    <View style={[styles.grid, { width: cols * size + (cols - 1) * gap, gap }]}>
      {cells.map((cell) => (
        <View key={cell.key} style={{ width: size, height: size }}>
          <Cell clock={clock} delay={waveDelay(cell.r, cell.c, rows, cols)} size={size} color={cell.color} radius={radius} />
        </View>
      ))}
    </View>
  );
}

export default memo(WaveGrid);

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
});
