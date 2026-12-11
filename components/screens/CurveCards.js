import { memo, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Chip from '../common/Chip';
import CumulativeChart from '../common/CumulativeChart';
import FoldPanel from '../common/FoldPanel';
import MultiLineChart from '../common/MultiLineChart';
import RadarChart from '../common/RadarChart';
import ScatterChart from '../common/ScatterChart';
import { SoftFill } from '../common/SoftSurface';
import { GOLD } from '../../lib/buttonTokens';
import { fonts } from '../../lib/fonts';
import { getAllCategories } from '../../lib/exercises';
import {
  buildCumulative,
  buildEffortScatter,
  buildFormatWeeks,
  buildMuscleRadar,
  cumulativeSentence,
  formatCumValue,
  formatWeeksSentence,
  radarSentence,
  scatterSentence,
} from '../../lib/analysisCurves';

// Les graphiques en courbes de l'Analyse avancée (liste d'idées du 10-11/12/2026 : radar, nuages de points,
// courbes comparées, cumul par année façon Strava). Chaque carte ne calcule que quand son chapitre est ouvert,
// et ne s'affiche que s'il y a assez de séances pour que le dessin dise quelque chose. Couleurs : l'or de
// l'Analyse pour la vedette, des nuances de blanc pour le reste, la couleur du format pour un format.

const WHITE = '#FFFFFF';

// Petite phrase sous un graphique : un constat en mots simples, jamais un reproche.
function CurveNote({ children }) {
  if (!children) return null;
  return (
    <View style={styles.note}>
      <SoftFill level={3} />
      <Text style={styles.noteText}>{children}</Text>
    </View>
  );
}

function Legend({ children }) {
  return <View style={styles.legend}>{children}</View>;
}

// Un repère de légende qui ne se touche pas : un point de couleur et un mot.
function KeyDot({ color, label, dashed = false }) {
  return (
    <View style={styles.key}>
      <View style={[styles.keyDot, dashed ? { borderColor: color, borderWidth: 1.5 } : { backgroundColor: color }]} />
      <Text style={styles.keyLabel} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const useNow = () => useMemo(() => Date.now(), []);

const toggle = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

// ───────────────────────── Radar ─────────────────────────

function RadarCard({ sessions }) {
  const now = useNow();
  const radar = useMemo(() => {
    const groups = getAllCategories().map((c) => ({ id: c.id, label: c.label, color: c.color }));
    return buildMuscleRadar(sessions, groups, { now });
  }, [sessions, now]);

  if (!radar.enough) {
    return (
      <FoldPanel title="Équilibre musculaire" subtitle="Ce que tu travailles, groupe par groupe">
        <CurveNote>
          {radar.sessions > 0
            ? `Il faut au moins 2 séances MIX avec des exercices rangés par groupe : tu en as ${radar.sessions} sur les ${radar.days} derniers jours.`
            : 'Le radar se remplit avec tes séances MIX : chaque exercice ajouté depuis le Planning (ou reconnu par son nom) compte pour son groupe. Il apparaît après 2 séances.'}
        </CurveNote>
      </FoldPanel>
    );
  }

  const [now30, before] = radar.series;
  const series = [
    { id: now30.id, color: GOLD, values: now30.values },
    ...(before ? [{ id: before.id, color: WHITE, values: before.values, dashed: true }] : []),
  ];

  return (
    <FoldPanel
      title="Équilibre musculaire"
      subtitle={`Part de ton temps de travail par groupe · ${radar.days} derniers jours`}
      rightLabel="SÉANCES"
      rightValue={String(radar.sessions)}
    >
      <Legend>
        <KeyDot color={GOLD} label={now30.label} />
        {before ? <KeyDot color={WHITE} label={before.label} dashed /> : null}
      </Legend>
      <RadarChart axes={radar.axes} series={series} scaleMax={radar.scaleMax} />
      <Text style={styles.caption}>{`Le cercle extérieur = ${Math.round(radar.scaleMax * 100)} % de ton temps de travail.`}</Text>

      <View style={styles.rows}>
        {radar.rows.map((r) => (
          <View key={r.id} style={styles.row}>
            <View style={[styles.rowDot, { backgroundColor: r.color }]} />
            <Text style={styles.rowLabel} numberOfLines={1}>
              {r.label}
            </Text>
            {r.prev !== null ? <Text style={styles.rowPrev}>{`${r.prev} %`}</Text> : null}
            <Text style={styles.rowNow}>{`${r.now} %`}</Text>
          </View>
        ))}
      </View>

      <CurveNote>{radarSentence(radar)}</CurveNote>
      {radar.unknownPct >= 20 ? (
        <Text style={styles.footnote}>
          {`${radar.unknownPct} % de tes exercices n'ont pas de groupe : choisis une étiquette dans le Planning pour qu'ils comptent.`}
        </Text>
      ) : null}
    </FoldPanel>
  );
}

// ───────────────────────── Cumul de l'année ─────────────────────────

const METRICS = [
  { id: 'sessions', label: 'Séances' },
  { id: 'time', label: 'Temps' },
];

function CumulativeCard({ sessions }) {
  const now = useNow();
  const [metric, setMetric] = useState('sessions');
  const [hidden, setHidden] = useState([]);
  const cum = useMemo(() => buildCumulative(sessions, { now, metric }), [sessions, now, metric]);
  if (!cum.enough) return null;

  const cur = cum.years[cum.years.length - 1];
  const total = cur.values.length ? cur.values[cur.values.length - 1] : 0;

  return (
    <FoldPanel
      title="Ton année en cumul"
      subtitle="Semaine après semaine, une courbe par année"
      rightLabel={String(cur.year)}
      rightValue={formatCumValue(metric, total)}
    >
      <Legend>
        {METRICS.map((m) => (
          <Chip key={m.id} size="sm" label={m.label} selected={metric === m.id} onPress={() => setMetric(m.id)} />
        ))}
      </Legend>
      {cum.years.length > 1 ? (
        <Legend>
          {cum.years.map((y) => (
            <Chip
              key={y.year}
              size="sm"
              label={String(y.year)}
              color={y.current ? GOLD : WHITE}
              selected={!hidden.includes(y.year)}
              onPress={() => setHidden((h) => toggle(h, y.year))}
            />
          ))}
        </Legend>
      ) : null}
      <CumulativeChart
        years={cum.years}
        projection={cum.projection}
        nowWeek={cum.nowWeek}
        maxValue={cum.maxValue}
        hidden={hidden}
        color={GOLD}
        unit={metric === 'time' ? 'minutes' : 'count'}
      />
      {cum.projection ? <Text style={styles.caption}>Le pointillé prolonge ta courbe au rythme des 8 dernières semaines.</Text> : null}
      <CurveNote>{cumulativeSentence(cum)}</CurveNote>
    </FoldPanel>
  );
}

// ───────────────────────── Formats, semaine après semaine ─────────────────────────

function FormatWeeksCard({ sessions, timers }) {
  const now = useNow();
  const [hidden, setHidden] = useState([]);
  const f = useMemo(() => buildFormatWeeks(sessions, timers, { now }), [sessions, timers, now]);
  if (!f.enough) return null;

  return (
    <FoldPanel title="Tes formats, semaine après semaine" subtitle={`${f.weeks} dernières semaines`}>
      <Legend>
        {f.series.map((s) => (
          <Chip
            key={s.id}
            size="sm"
            label={s.label}
            color={s.color}
            selected={!hidden.includes(s.id)}
            onPress={() => setHidden((h) => toggle(h, s.id))}
          />
        ))}
      </Legend>
      <MultiLineChart labels={f.labels} series={f.series} hidden={hidden} maxValue={f.maxValue} />
      <CurveNote>{formatWeeksSentence(f)}</CurveNote>
    </FoldPanel>
  );
}

// ───────────────────────── Nuage de points : durée × effort ─────────────────────────

function ScatterCard({ sessions, timers }) {
  const now = useNow();
  const sc = useMemo(() => buildEffortScatter(sessions, timers, { now }), [sessions, timers, now]);
  const colors = useMemo(() => Object.fromEntries(sc.modes.map((m) => [m.id, m.color])), [sc.modes]);
  if (!sc.enough) return null;

  return (
    <FoldPanel
      title="Durée et effort"
      subtitle={`Une séance = un point · ${sc.days} derniers jours`}
      rightLabel="EFFORT"
      rightValue={`${sc.effortPct} %`}
    >
      <Legend>
        {sc.modes.map((m) => (
          <KeyDot key={m.id} color={m.color} label={m.label} />
        ))}
      </Legend>
      <ScatterChart points={sc.points} colors={colors} axisMax={sc.axisMax} axisStep={sc.axisStep} trend={sc.trend} />
      <Text style={styles.caption}>La ligne pointillée est le maximum possible (effort = durée) ; la ligne pleine, ta tendance.</Text>
      <CurveNote>{scatterSentence(sc)}</CurveNote>
    </FoldPanel>
  );
}

// ───────────────────────── Les chapitres ─────────────────────────

export const TimeCurves = memo(function TimeCurves({ sessions, timers }) {
  return <ScatterCard sessions={sessions} timers={timers} />;
});

export const FormatCurves = memo(function FormatCurves({ sessions, timers }) {
  return <FormatWeeksCard sessions={sessions} timers={timers} />;
});

export const RhythmCurves = memo(function RhythmCurves({ sessions }) {
  return <CumulativeCard sessions={sessions} />;
});

export const BodyChapter = memo(function BodyChapter({ sessions }) {
  return (
    <View style={styles.chapter}>
      <RadarCard sessions={sessions} />
    </View>
  );
});

const styles = StyleSheet.create({
  chapter: { gap: 12 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  keyDot: { width: 9, height: 9, borderRadius: 5 },
  keyLabel: { fontFamily: fonts.sansSemibold, fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  caption: {
    marginTop: 10,
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.5)',
  },
  rows: { marginTop: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowDot: { width: 8, height: 8, borderRadius: 4 },
  rowLabel: { flexGrow: 1, flexShrink: 1, fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  rowPrev: { fontFamily: fonts.monoRegular, fontSize: 11, color: 'rgba(255,255,255,0.4)', minWidth: 40, textAlign: 'right' },
  rowNow: { fontFamily: fonts.monoBold, fontSize: 12, color: '#FFFFFF', minWidth: 44, textAlign: 'right' },
  note: { marginTop: 16, borderRadius: 18, overflow: 'hidden', paddingHorizontal: 16, paddingVertical: 14 },
  noteText: { fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.88)' },
  footnote: { marginTop: 10, fontFamily: fonts.sansMedium, fontSize: 11.5, lineHeight: 16, color: 'rgba(255,255,255,0.5)' },
});
