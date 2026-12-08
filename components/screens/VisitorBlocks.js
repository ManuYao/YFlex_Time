import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { bigNumberStyle, tileLabelStyle, tileStyle, tileTitleStyle, TILE_GAP } from './profileTheme';
import { fonts } from '../../lib/fonts';
import { SoftFill } from '../common/SoftSurface';

// Blocs vus par un AUTRE sportif (fiche d'un profil public) : mêmes tuiles que le Profil de la
// personne, mais figées et seulement avec ce qu'elle a choisi de montrer.
const ACCENT = '#E6E6E6';
const TICKS = 30;
const BAR_H = 86;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];

export const VisitorLevel = memo(function VisitorLevel({ level, pct }) {
  const lit = Math.round((TICKS * Math.max(0, Math.min(100, pct ?? 0))) / 100);
  return (
    <View style={styles.levelRow}>
      <Text style={[styles.levelNumber, { color: ACCENT }]} numberOfLines={1}>{level}</Text>
      <View style={styles.levelSide}>
        <Text style={styles.kicker}>NIVEAU</Text>
        <View style={styles.ticks}>
          {Array.from({ length: TICKS }, (_, i) => (
            <View key={i} style={[styles.tick, i < lit && styles.tickOn, i % 5 === 0 && styles.tickLong]} />
          ))}
        </View>
        {pct != null && <Text style={styles.levelNote}>{`${pct} % vers le niveau ${level + 1}`}</Text>}
      </View>
    </View>
  );
});

export const VisitorWeek = memo(function VisitorWeek({ days, target }) {
  const done = days.filter((d) => d > 0).length;
  return (
    <View style={[tileStyle, styles.tileGap]}>
      <SoftFill color={ACCENT} level={1} />
      <View style={styles.headRow}>
        <Text style={tileTitleStyle}>Sa semaine</Text>
        <Text style={styles.headNote}>{`${done} sur ${target}`}</Text>
      </View>
      <View style={styles.bars}>
        {days.map((d, i) => (
          <View key={i} style={styles.barCol}>
            {d > 0 ? (
              <View style={[styles.bar, { height: Math.max(14, Math.round((BAR_H * d) / 100)), backgroundColor: ACCENT }]} />
            ) : (
              <View style={styles.stub} />
            )}
          </View>
        ))}
      </View>
      <View style={styles.letters}>
        {LETTERS.map((l, i) => (
          <Text key={i} style={styles.letter}>{l}</Text>
        ))}
      </View>
    </View>
  );
});

// Tuiles de chiffres (Série, Séances, Temps…) : [{ key, label, value }].
export const VisitorTiles = memo(function VisitorTiles({ stats }) {
  if (!stats.length) return null;
  return (
    <View style={styles.tiles}>
      {stats.map((s) => (
        <View key={s.key} style={[tileStyle, styles.tile]}>
          <SoftFill color={ACCENT} level={2} />
          <Text style={tileLabelStyle}>{s.label}</Text>
          <Text style={[bigNumberStyle(40), styles.tileValue]} numberOfLines={1}>{s.value}</Text>
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: 14 },
  levelNumber: { ...bigNumberStyle(116), minWidth: 56, textAlign: 'center' },
  levelSide: { flex: 1, minWidth: 0 },
  kicker: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 3, color: 'rgba(255,255,255,0.6)' },
  ticks: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 30, marginTop: 10 },
  tick: { width: 3, height: 22, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  tickLong: { height: 30 },
  tickOn: { backgroundColor: ACCENT },
  levelNote: { fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.65)', marginTop: 10 },
  tileGap: { marginBottom: TILE_GAP },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  headNote: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.6)' },
  bars: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: BAR_H, marginTop: 16 },
  barCol: { width: 28, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 28, borderRadius: 14 },
  stub: { width: 28, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.14)' },
  letters: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  letter: { width: 28, textAlign: 'center', fontFamily: fonts.sansBold, fontSize: 12, color: 'rgba(255,255,255,0.5)' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: TILE_GAP, marginBottom: TILE_GAP },
  tile: { flexGrow: 1, flexBasis: '45%', minWidth: 0 },
  tileValue: { marginTop: 6 },
});
