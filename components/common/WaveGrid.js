import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import PressTap from './PressTap';
import useStill from '../../hooks/useStill';
import { haptic } from '../../hooks/useHaptic';
import { whenRevealed } from '../../lib/calmFrames';
import { fonts } from '../../lib/fonts';
import { MOTION, gridCellAt, waveDelay, waveTotal } from '../../lib/motionRules';

/**
 * WaveGrid — vague de cases (effet E27, idée de l'utilisateur le 09/12/2026, images de la grille de carrés).
 *
 * Les cases apparaissent EN DIAGONALE depuis le coin en haut à gauche : chacune grossit de `scaleFrom` à 1
 * en s'éclaircissant, `step` ms après sa voisine de la diagonale d'avant ; la vague entière ne dépasse jamais
 * `maxTotal` (lib/motionRules.js, `gridWave`). Une seule horloge pilote toutes les cases (une valeur partagée
 * sur le fil d'interface) : aucune case ne relance de minuterie. Rien ne boucle : jouée UNE fois au montage et
 * à chaque `replayKey` différent. Immobile : toutes les cases sont posées d'emblée.
 *
 * TOUCHER UNE CASE AFFICHE SON CHIFFRE (demande du 09/12 : « un clic sur une case affiche un chiffre ») : avec
 * `values` (une fonction (ligne, colonne) → nombre ou texte, ou null pour « rien »), toucher une case écrit son
 * chiffre DANS la case (la case s'éclaire un peu) ; toucher la même case l'éteint, toucher une autre déplace le
 * chiffre. Un seul chiffre à la fois, jamais de bulle par-dessus les voisines (règle « jamais deux éléments l'un
 * sur l'autre »). Une seule zone d'appui pour toute la grille (la case est retrouvée par sa position,
 * `gridCellAt`) : pas de 70 boutons. Une vibration légère au 1ᵉʳ toucher d'une case, silence si on la retouche.
 *
 * Props : rows, cols, size (côté d'une case, dp), gap, cellColor, highlight ({ row, col } : la case mise en
 * couleur, par exemple « aujourd'hui »), highlightColor, replayKey, values, onPick (facultatif : ({ row, col, value })
 * ou null quand on éteint).
 * Bilan de saison (10/12/2026, additif) : `colorAt(row, col)` donne une couleur PAR case (intensités d'une saison :
 * « transparent » pour une case hors saison) ; avec lui, la case touchée garde sa couleur et prend un contour blanc
 * (même sans chiffre) ; `isPickable(row, col)` écarte les cases qu'on ne peut pas choisir (hors saison).
 * Pensé pour la grille d'activité du Profil (lot Fiches) ; ≤ ~120 cases (un style animé par case).
 */
const Cell = memo(function Cell({ clock, delay, size, color, radius, label, labelColor, outline = false }) {
  const style = useAnimatedStyle(() => {
    const c = MOTION.gridWave;
    const raw = (clock.value - delay) / c.duration;
    const x = raw < 0 ? 0 : raw > 1 ? 1 : raw;
    const p = x * x * (3 - 2 * x); // départ et arrivée doux
    return { opacity: p, transform: [{ scale: c.scaleFrom + (1 - c.scaleFrom) * p }] };
  });
  return (
    <Animated.View
      style={[
        { width: size, height: size, borderRadius: radius, backgroundColor: color, alignItems: 'center', justifyContent: 'center' },
        outline ? styles.outline : null,
        style,
      ]}
    >
      {label != null ? (
        <Text allowFontScaling={false} numberOfLines={1} style={[styles.label, { color: labelColor, fontSize: Math.max(9, Math.round(size * 0.5)) }]}>
          {label}
        </Text>
      ) : null}
    </Animated.View>
  );
});

// Éclaircit d'un cran une case grise pour dire « c'est celle-ci » (la case en couleur garde sa couleur).
const PICKED_COLOR = 'rgba(255,255,255,0.3)';

function WaveGrid({
  rows = 7,
  cols = 10,
  size = 22,
  gap = 6,
  cellColor = 'rgba(255,255,255,0.13)',
  highlight = null,
  highlightColor = '#FFC933',
  replayKey = 0,
  values = null,
  onPick = null,
  colorAt = null,
  isPickable = null,
}) {
  const still = useStill();
  const total = waveTotal(rows, cols, { reduced: still });
  const clock = useSharedValue(still ? total : 0);
  const [picked, setPicked] = useState(null); // { row, col } | null

  useEffect(() => {
    if (still) {
      clock.value = 1e6;
      return undefined;
    }
    clock.value = 0;
    // Une vague au montage, puis à chaque nouvelle clé, une fois l'écran construit (lib/calmFrames.js : sinon
    // l'horloge tourne pendant le montage lourd et la vague est déjà finie quand l'écran réapparaît).
    // L'horloge va de 0 à `total` en `total` ms : 1 ms d'horloge = 1 ms réelle, chaque case lit son propre départ.
    // File des effets d'arrivée, ordre 2 (après la fonte du squelette et la cascade) : un seul effet à la fois.
    return whenRevealed(
      () => {
        clock.value = withTiming(total, { duration: total, easing: Easing.linear });
      },
      { order: 2, claim: total }
    );
  }, [replayKey, still, total]);

  // Une nouvelle vague éteint le chiffre affiché.
  useEffect(() => {
    setPicked(null);
  }, [replayKey]);

  const radius = Math.max(3, Math.round(size * 0.22));
  const hlRow = highlight ? highlight.row : -1;
  const hlCol = highlight ? highlight.col : -1;
  const pickRow = picked ? picked.row : -1;
  const pickCol = picked ? picked.col : -1;
  const cells = useMemo(() => {
    const list = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const lit = hlRow === r && hlCol === c;
        const on = pickRow === r && pickCol === c;
        const value = on && values ? values(r, c) : null;
        list.push({
          key: `${r}-${c}`,
          r,
          c,
          color: lit ? highlightColor : colorAt ? colorAt(r, c) : on ? PICKED_COLOR : cellColor,
          label: value == null ? null : String(value),
          labelColor: lit ? '#000000' : '#FFFFFF',
          outline: !!colorAt && on,
        });
      }
    }
    return list;
  }, [rows, cols, hlRow, hlCol, pickRow, pickCol, cellColor, highlightColor, values, colorAt]);

  const onPressIn = (e) => {
    if (!values) return;
    const { locationX, locationY } = e.nativeEvent;
    const hit = gridCellAt(locationX, locationY, { rows, cols, size, gap });
    if (!hit) return;
    if (isPickable && !isPickable(hit.row, hit.col)) return;
    if (picked && picked.row === hit.row && picked.col === hit.col) {
      setPicked(null); // la même case : on éteint (silence : une seule vibration de suite sur le même élément)
      if (onPick) onPick(null);
      return;
    }
    haptic.light();
    setPicked(hit);
    if (onPick) onPick({ ...hit, value: values(hit.row, hit.col) });
  };

  const grid = (
    <View pointerEvents="none" style={[styles.grid, { width: cols * size + (cols - 1) * gap, gap }]}>
      {cells.map((cell) => (
        <View key={cell.key} style={{ width: size, height: size }}>
          <Cell
            clock={clock}
            delay={waveDelay(cell.r, cell.c, rows, cols)}
            size={size}
            color={cell.color}
            radius={radius}
            label={cell.label}
            labelColor={cell.labelColor}
            outline={cell.outline}
          />
        </View>
      ))}
    </View>
  );

  if (!values) return grid;
  // Aucun enfoncement (tapScale 1) : toute la grille ne doit pas rétrécir quand on touche UNE case ; la vibration est
  // donnée ici, case par case (silence sur la même case), donc la règle automatique du PressTap est coupée.
  return (
    <PressTap
      tapScale={1}
      quietRepeat={false}
      onPressStart={onPressIn}
      accessibilityLabel="Grille d'activité : touche une case pour voir son chiffre"
    >
      {grid}
    </PressTap>
  );
}

export default memo(WaveGrid);

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  label: { fontFamily: fonts.monoBold, textAlign: 'center', includeFontPadding: false },
  outline: { borderWidth: 1.6, borderColor: '#FFFFFF' },
});
