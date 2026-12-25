import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import Chip from '../common/Chip';
import PremiumTag from '../common/PremiumTag';
import PressTap from '../common/PressTap';
import RollText from '../common/RollText';
import { usePremiumGate } from '../../hooks/usePremiumGate';
import ChipRow from '../common/ChipRow';
import LoadChart from '../common/LoadChart';
import LoadMultiChart from '../common/LoadMultiChart';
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
import {
  KIND_TITLES,
  dedupeColors,
  formatDelta,
  pickDaily,
  pickSentence,
  todayMoves,
  todayTitle,
} from '../../lib/progressionPicks';

const MAX_EXERCISES = 12;
const GATE = 'stats.progression';
// Couleurs de secours quand deux courbes de la carte « aujourd'hui » auraient la même teinte de groupe musculaire.
const FALLBACK_COLORS = ['#4DA3FF', '#FFB84D', '#B084FF', '#4DD8A0', '#FF6B8A'];

/**
 * Section « PROGRESSION » du Profil (rubrique Stats). On ne montre pas tous les exercices d'un coup :
 *  - une carte « Aujourd'hui » EN PREMIER quand des charges ont bougé dans la journée (hausses ET
 *    baisses, plusieurs courbes sur un même graphique) ;
 *  - TROIS cartes tirées une fois par jour : le plus pratiqué, ce qui monte, ce qui stagne
 *    (lib/progressionPicks.js, pur et testé) ;
 *  - un bouton « Voir un exercice précis » qui déplie l'ancienne carte avec toutes les puces.
 * Tant qu'il n'y a pas assez de données pour les cartes du jour, on montre directement l'ancienne
 * carte (elle explique comment elle se remplit).
 * `entries` : l'historique long des charges (lib/loadHistory.js, local).
 *
 * Réservée à Premium (porte 'stats.progression') : un non-Premium voit la carte verrouillée, sans
 * ses données. Jamais un mot sur une baisse, hors de la carte « aujourd'hui » qui l'affiche en
 * neutre (voulu : « on l'affiche »).
 */
export default function ProfileStrength({ entries }) {
  const [showAll, setShowAll] = useState(false);
  const { locked, deny } = usePremiumGate();

  // Le tirage ne change que si les données changent (et il dépend de la date, pas du hasard à chaque rendu).
  const now = useMemo(() => Date.now(), [entries]); // eslint-disable-line react-hooks/exhaustive-deps
  const picks = useMemo(() => pickDaily(entries, now), [entries, now]);
  const today = useMemo(() => todayMoves(entries, now), [entries, now]);

  // Un non-Premium voit la carte avec sa couronne, SANS ses données, et un appui joue le refus commun
  // (pop-up Premium). Un Premium la voit toujours, même vide : elle dit alors comment elle se remplit.
  if (locked(GATE)) {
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

  const smart = picks.length > 0 || !!today;

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Progression</Text>
      {smart ? (
        <>
          {today ? <TodayCard today={today} /> : null}
          {picks.map((p) => (
            <PickCard key={p.kind} pick={p} />
          ))}
          <Button
            variant="ghost"
            size="sm"
            tone="light"
            icon={showAll ? undefined : 'plus'}
            label={showAll ? 'Masquer' : 'Voir un exercice précis'}
            onPress={() => setShowAll((v) => !v)}
            style={styles.moreBtn}
          />
          {showAll ? <Explorer entries={entries} /> : null}
        </>
      ) : (
        <Explorer entries={entries} />
      )}
    </View>
  );
}

/** La plus belle carte du jour : un exercice, sa courbe, une phrase. */
function PickCard({ pick }) {
  const color = getCategory(pick.category).color;
  const shown = useMemo(() => chartPoints(pick.points), [pick.points]);
  // « Ça monte » parle de la hausse récente ; les autres cartes, de la courbe entière.
  const summary = pick.kind === 'climbs' ? pick.windowSummary : pick.summary;
  const gain = summary && summary.gain > 0 ? summary.gain : 0;
  const sentence = pickSentence(pick);

  return (
    <View style={[styles.card, styles.stackCard]}>
      <SoftFill level={2} />
      <Text style={styles.eyebrow}>{KIND_TITLES[pick.kind]}</Text>
      <Text style={styles.pickTitle} numberOfLines={2}>
        {pick.label}
      </Text>

      <View style={styles.valueRow}>
        <View style={styles.valueLeft}>
          <Text style={styles.value} numberOfLines={1}>
            {formatLoad(pick.points[pick.points.length - 1].weight)}
            <Text style={styles.unit}> kg</Text>
          </Text>
        </View>
        {gain > 0 ? (
          <View style={styles.trendChip}>
            <Text style={styles.trendText}>{`↑ +${formatLoad(gain)} kg`}</Text>
          </View>
        ) : null}
      </View>

      <LoadChart points={shown} color={color} gradientId={`pick-${pick.kind}`} />
      {sentence ? <Text style={styles.sentence}>{sentence}</Text> : null}
    </View>
  );
}

/** « Aujourd'hui » : les charges qui ont bougé dans la journée, en plusieurs courbes sur un même graphique. */
function TodayCard({ today }) {
  const colors = useMemo(
    () => dedupeColors(today.moves.map((m) => getCategory(m.category).color), FALLBACK_COLORS),
    [today]
  );
  const curves = useMemo(
    () => today.moves.map((m, i) => ({ key: m.key, color: colors[i], points: m.points })),
    [today, colors]
  );

  return (
    <View style={[styles.card, styles.stackCard]}>
      <SoftFill level={2} />
      <Text style={styles.eyebrow}>Aujourd’hui</Text>
      <Text style={styles.pickTitle}>{todayTitle(today.moves)}</Text>

      <View style={styles.todayChart}>
        <LoadMultiChart curves={curves} />
      </View>

      {today.moves.map((m, i) => (
        <View key={m.key} style={styles.moveRow}>
          <View style={[styles.dot, { backgroundColor: colors[i] }]} />
          <View style={styles.moveText}>
            <Text style={styles.moveLabel} numberOfLines={1}>
              {m.label}
            </Text>
            <Text style={styles.moveRange}>{`${formatLoad(m.from)} → ${formatLoad(m.to)} kg`}</Text>
          </View>
          <View style={styles.trendChip}>
            <Text style={styles.trendText}>{formatDelta(m.delta)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** L'ancienne carte : toutes les puces d'exercices, bascule Charge / Force estimée. */
function Explorer({ entries }) {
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

  const color = getCategory(current?.category).color;
  const label = current?.label ?? '';
  const sentence = view === 'force' ? strengthSentence(label, summary) : progressSentence(label, summary);
  const gain = summary && summary.gain > 0 ? summary.gain : 0;

  return (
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
              {/* Changer d'exercice ou passer Charge / Force fait ROULER la charge (compteur à rouleau E26). */}
              <View style={styles.valueLine}>
                <RollText text={summary ? formatLoad(summary.last.weight) : '—'} style={styles.value} />
                <Text style={styles.unit}> kg</Text>
              </View>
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
  stackCard: { marginBottom: 12 },
  cardTitle: { fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  lockedHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  lockedTitle: { flexShrink: 1 },
  cardSubtitle: {
    marginTop: 2,
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.50)',
  },
  eyebrow: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.50)',
  },
  pickTitle: { marginTop: 2, fontFamily: fonts.sansBold, fontSize: 16, lineHeight: 21, color: '#FFFFFF' },
  moreBtn: { alignSelf: 'center', marginTop: 4, marginBottom: 12 },
  // Les puces défilent jusqu'au bord de la carte (marges négatives = celles du padding).
  chipsRow: { flexGrow: 0, marginTop: 14, marginHorizontal: -20 },
  chipsContent: { paddingHorizontal: 20, gap: 8 },
  modeRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 14, marginBottom: 6 },
  valueLeft: { flexGrow: 1, flexShrink: 1 },
  valueLine: { flexDirection: 'row', alignItems: 'baseline' },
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
  // Carte « aujourd'hui » : le graphique, puis une ligne par exercice (pastille de sa couleur, nom, de → à, écart).
  todayChart: { marginTop: 14 },
  moveRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  moveText: { flexGrow: 1, flexShrink: 1 },
  moveLabel: { fontFamily: fonts.sansSemibold, fontSize: 13, color: '#FFFFFF' },
  moveRange: { marginTop: 1, fontFamily: fonts.monoRegular, fontSize: 11, color: 'rgba(255,255,255,0.55)' },
});
