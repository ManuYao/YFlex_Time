import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Chip from '../common/Chip';
import PremiumTag from '../common/PremiumTag';
import PressTap from '../common/PressTap';
import { usePremiumGate } from '../../hooks/usePremiumGate';
import ChipRow from '../common/ChipRow';
import LoadChart from '../common/LoadChart';
import { SoftFill } from '../common/SoftSurface';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { fonts } from '../../lib/fonts';
import { getCategory } from '../../lib/exercises';
import {
  chartPoints,
  exercisesIn,
  formatLoad,
  progressSentence,
  seriesFor,
  spanWords,
  strengthPoints,
  strengthSentence,
  summarizeSeries,
} from '../../lib/loadSeriesShape';

const MAX_EXERCISES = 12;
const GATE = 'stats.progression';

/**
 * Section « PROGRESSION » du Profil (rubrique Stats) : la courbe de la charge d'un exercice du
 * Planning au fil des séances, ou de sa FORCE ESTIMÉE quand les répétitions sont renseignées.
 * `entries` : l'historique long des charges (lib/loadHistory.js, local). Tous les calculs sont
 * purs (lib/loadSeriesShape.js).
 *
 * Règles : rien quand il n'y a encore aucune ligne ; jamais un mot sur une baisse (reprise,
 * pause : c'est normal) ; la couleur est celle du groupe musculaire de l'exercice.
 */
export default function ProfileStrength({ entries }) {
  const [picked, setPicked] = useState(null);
  const [mode, setMode] = useState('load'); // 'load' | 'force'

  const exercises = useMemo(() => exercisesIn(entries).slice(0, MAX_EXERCISES), [entries]);
  const current = exercises.find((e) => e.key === picked) || exercises[0] || null;
  const key = current?.key ?? null;

  const loadPts = useMemo(() => (key ? seriesFor(entries, key) : []), [entries, key]);
  const forcePts = useMemo(() => (key ? strengthPoints(entries, key) : []), [entries, key]);
  const canForce = forcePts.length >= 2;
  const view = mode === 'force' && canForce ? 'force' : 'load';
  const pts = view === 'force' ? forcePts : loadPts;

  const summary = useMemo(() => summarizeSeries(pts), [pts]);
  const shown = useMemo(() => chartPoints(pts), [pts]);

  // Réservée à Premium (porte 'stats.progression'). Un non-Premium voit la carte avec sa couronne, SANS ses données,
  // et un appui joue le refus commun (pop-up Premium). Un Premium la voit toujours, même vide : elle dit alors
  // comment elle se remplit (sinon la section « n'existe pas » tant qu'aucune séance n'a été lancée du Planning).
  const { locked, deny } = usePremiumGate();
  const closed = locked(GATE);
  if (closed) {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Progression</Text>
        <PressTap
          onPress={() => deny(GATE)}
          tapScale={0.99}
          quietRepeat={false}
          accessibilityLabel="Courbe de progression, réservée à Premium"
          style={styles.card}
        >
          <SoftFill level={2} />
          <View style={styles.lockedHead}>
            <Text style={[styles.cardTitle, styles.lockedTitle]}>Ta charge, séance après séance</Text>
            <PremiumTag />
          </View>
          <Text style={styles.cardSubtitle}>Vois ta force monter, exercice par exercice.</Text>
        </PressTap>
      </View>
    );
  }

  const color = getCategory(current?.category).color;
  const label = current?.label ?? '';
  const sentence = view === 'force' ? strengthSentence(label, summary) : progressSentence(label, summary);
  const gain = summary && summary.gain > 0 ? summary.gain : 0;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Progression</Text>
      <View style={styles.card}>
        <SoftFill level={2} />
        <Text style={styles.cardTitle}>Ta charge, séance après séance</Text>
        <Text style={styles.cardSubtitle}>D’après tes séances lancées depuis le Planning</Text>

        {current ? (
          <>
            <ChipRow
              style={styles.chipsRow}
              contentContainerStyle={styles.chipsContent}
              activeIndex={exercises.findIndex((e) => e.key === key)}
            >
              {exercises.map((e) => (
                <Chip
                  key={e.key}
                  size="sm"
                  label={e.label}
                  color={getCategory(e.category).color}
                  selected={e.key === key}
                  onPress={() => setPicked(e.key)}
                />
              ))}
            </ChipRow>

            {canForce ? (
              <View style={styles.modeRow}>
                <Chip size="sm" label="Charge" selected={view === 'load'} onPress={() => setMode('load')} />
                <Chip size="sm" label="Force estimée" selected={view === 'force'} onPress={() => setMode('force')} />
              </View>
            ) : null}

            <View style={styles.valueRow}>
              <View style={styles.valueLeft}>
                <Text style={styles.value} numberOfLines={1}>
                  {summary ? formatLoad(summary.last.weight) : '—'}
                  <Text style={styles.unit}> kg</Text>
                </Text>
              </View>
              {gain > 0 ? (
                <View style={styles.trendChip}>
                  <Text style={styles.trendText}>{`↑ +${formatLoad(gain)} kg`}</Text>
                </View>
              ) : null}
            </View>

            <LoadChart points={shown} color={color} gradientId={`loadArea-${view}`} />

            {sentence ? <Text style={styles.sentence}>{sentence}</Text> : null}
            {!sentence && summary && summary.trend === 'flat' && summary.spanDays > 0 ? (
              <Text style={styles.hint}>{`Même charge depuis ${spanWords(summary.spanDays)}.`}</Text>
            ) : null}
            {summary && summary.steps.length > 0 ? (
              <Text style={styles.hint}>
                {`Record : ${formatLoad(summary.best.weight)} kg · ${summary.steps.length} ${summary.steps.length > 1 ? 'paliers' : 'palier'}`}
              </Text>
            ) : null}
            {view === 'force' ? (
              <Text style={styles.hint}>Estimation à partir de la charge et des répétitions du Planning : ce n’est pas une charge soulevée.</Text>
            ) : null}
            {view === 'load' && loadPts.length >= 2 && forcePts.length === 0 ? (
              <Text style={styles.hint}>Note les répétitions de cet exercice dans le Planning pour voir aussi ta force estimée.</Text>
            ) : null}
          </>
        ) : (
          <Text style={styles.hint}>
            {entries && entries.length > 0
              ? 'Une séance de plus avec une charge notée dans le Planning, et ta courbe apparaît ici.'
              : 'Note une charge sur un exercice du Planning, puis lance ce bloc en MIX : ta courbe se dessine séance après séance.'}
          </Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Même style que la section « Poids » (« Ta couleur » du Profil) : titre en casse normale, tuile sans bordure.
  section: { marginBottom: 24 },
  sectionTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 17,
    color: '#FFFFFF',
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  card: {
    borderRadius: 24,
    padding: 20,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  cardTitle: { fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  lockedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  lockedTitle: { flexShrink: 1 },
  cardSubtitle: {
    marginTop: 2,
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.50)',
  },
  // Les puces défilent jusqu'au bord de la carte (marges négatives = celles du padding).
  chipsRow: { flexGrow: 0, marginTop: 14, marginHorizontal: -20 },
  chipsContent: { paddingHorizontal: 20, gap: 8 },
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 14, marginBottom: 6 },
  valueLeft: { flexGrow: 1, flexShrink: 1 },
  value: { fontFamily: fonts.display, fontSize: 38, color: '#FFFFFF', includeFontPadding: false },
  unit: { fontFamily: fonts.sansSemibold, fontSize: 16, color: 'rgba(255,255,255,0.5)' },
  trendChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  trendText: { fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF' },
  sentence: {
    marginTop: 12,
    fontFamily: fonts.sansSemibold,
    fontSize: 13,
    lineHeight: 18,
    color: '#FFFFFF',
  },
  hint: {
    marginTop: 8,
    fontFamily: fonts.sansMedium,
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.55)',
  },
});
