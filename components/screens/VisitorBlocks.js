import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { bigNumberStyle, tileLabelStyle, tileStyle, tileTitleStyle, STACK_GAP, TILE_GAP } from './profileTheme';
import { CountUpText, useProfileStill } from './profileMotion';
import { GrowBar } from './ProfileWeek';
import BarChart from '../common/BarChart';
import HeatmapGrid from '../common/HeatmapGrid';
import { fonts } from '../../lib/fonts';
import { SoftFill } from '../common/SoftSurface';
import { durationWords } from '../../lib/profileInsights';
import { ACTIVITY_SHARE_META } from '../../lib/activityShareShape';
import { TIMERS } from '../../lib/timers-config';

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
      {/* Le chiffre défile jusqu'au niveau, comme sur le Profil. Un chiffre invisible réserve la largeur finale : la
          réglette à côté ne bouge pas quand on passe de 9 à 10 pendant le défilement. */}
      <View>
        <Text style={[styles.levelNumber, styles.levelSizer]} numberOfLines={1}>{level}</Text>
        <View style={StyleSheet.absoluteFill}>
          <CountUpText value={level} order={1} duration={900} style={[styles.levelNumber, { color: ACCENT }]} numberOfLines={1} />
        </View>
      </View>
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
  const still = useProfileStill();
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
              // Les barres poussent l'une après l'autre quand l'écran est révélé (même geste que « Ta semaine »).
              <GrowBar
                height={Math.max(14, Math.round((BAR_H * d) / 100))}
                color={ACCENT}
                delay={160 + i * 55}
                still={still}
              />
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

const MODE_BY_ID = Object.fromEntries(TIMERS.map((t) => [t.id, t]));

// Une carte d'« Activité » que la personne a choisi de montrer (lib/activityShareShape.js : seuls des
// chiffres arrivent, les titres viennent de l'app, jamais du serveur).
export const VisitorActivity = memo(function VisitorActivity({ activity }) {
  const meta = ACTIVITY_SHARE_META[activity.id];
  if (!meta) return null;
  let body = null;
  if (activity.data) {
    body = (
      <BarChart
        data={activity.data}
        labels={activity.labels}
        height={150}
        color={ACCENT}
        dimOpacity={0.5}
        initialIndex={activity.hi}
        formatValue={
          meta.fmt === 'duration'
            ? (v) => durationWords(v * 60)
            : meta.fmt === 'kg'
              ? (v) => `${String(v).replace('.', ',')} kg`
              : (v) => String(v)
        }
        interactive
      />
    );
  } else if (activity.weeks) {
    body = <HeatmapGrid weeks={activity.weeks} dayLabels={LETTERS} />;
  } else if (activity.rows) {
    const total = activity.rows.reduce((s, r) => s + r.count, 0) || 1;
    const max = Math.max(1, ...activity.rows.map((r) => r.count));
    body = (
      <View style={styles.rows}>
        {[...activity.rows]
          .sort((a, b) => b.count - a.count)
          .map((r) => {
            const mode = MODE_BY_ID[r.id];
            const color = mode?.color || ACCENT;
            return (
              <View key={r.id}>
                <View style={styles.rowHead}>
                  <View style={[styles.rowDot, { backgroundColor: color }]} />
                  <Text style={styles.rowLabel} numberOfLines={1}>{mode?.name || r.id}</Text>
                  <Text style={styles.rowCount}>{r.count}</Text>
                  <Text style={styles.rowPct}>{`${Math.round((r.count / total) * 100)} %`}</Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.max(3, (r.count / max) * 100)}%`, backgroundColor: color }]} />
                </View>
              </View>
            );
          })}
      </View>
    );
  }
  if (!body) return null;
  return (
    <View style={[tileStyle, styles.tileGap]}>
      <Text style={tileTitleStyle}>{meta.title}</Text>
      <Text style={styles.activityNote}>{meta.subtitle}</Text>
      <View style={styles.activityBody}>{body}</View>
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
  levelRow: { flexDirection: 'row', alignItems: 'center', gap: 18, marginBottom: STACK_GAP },
  levelNumber: { ...bigNumberStyle(116), minWidth: 56, textAlign: 'center' },
  levelSizer: { opacity: 0 },
  levelSide: { flex: 1, minWidth: 0 },
  kicker: { fontFamily: fonts.sansBold, fontSize: 11, letterSpacing: 3, color: 'rgba(255,255,255,0.6)' },
  ticks: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 30, marginTop: 10 },
  tick: { width: 3, height: 22, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.16)' },
  tickLong: { height: 30 },
  tickOn: { backgroundColor: ACCENT },
  levelNote: { fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.65)', marginTop: 10 },
  // Blocs empilés : 24 (lib/spacing.js, lot 1) ; côte à côte : 12.
  tileGap: { marginBottom: STACK_GAP },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  headNote: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.6)' },
  bars: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: BAR_H, marginTop: 16 },
  barCol: { width: 28, alignItems: 'center', justifyContent: 'flex-end' },
  stub: { width: 28, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.14)' },
  letters: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  letter: { width: 28, textAlign: 'center', fontFamily: fonts.sansBold, fontSize: 12, color: 'rgba(255,255,255,0.5)' },
  activityNote: { fontFamily: fonts.sansMedium, fontSize: 12.5, color: 'rgba(255,255,255,0.55)', marginTop: 4 },
  activityBody: { marginTop: 18 },
  rows: { gap: 10 },
  rowHead: { flexDirection: 'row', alignItems: 'center' },
  rowDot: { width: 8, height: 8, borderRadius: 4, marginRight: 8 },
  rowLabel: { flexGrow: 1, flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 12, color: '#FFFFFF' },
  rowCount: { marginLeft: 8, fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF' },
  rowPct: { width: 40, textAlign: 'right', fontFamily: fonts.monoRegular, fontSize: 11, color: 'rgba(255,255,255,0.55)' },
  track: { height: 6, borderRadius: 3, marginTop: 6, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.08)' },
  fill: { height: '100%', borderRadius: 3 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', columnGap: TILE_GAP, rowGap: STACK_GAP, marginBottom: STACK_GAP },
  tile: { flexGrow: 1, flexBasis: '45%', minWidth: 0 },
  tileValue: { marginTop: 6 },
});
