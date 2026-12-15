import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import RevealBox from '../common/RevealBox';
import { ScrollRevealGroup } from '../common/ScrollReveal';
import { BarsChart, CumulBig, DonutBig, HBars, Key, LinesBig, Measured, RadarBig, ScatterBig } from '../common/BigCharts';
import { BigCard, CardHead, ChapterIntro, DeltaPill, FilterChips, HeroNumber, Sep, SourceTag, StatTrio, ToneNote } from './AnalysisKit';
import GameBigCard from './GameBigCard';
import { CARD, GOLD, INK, TONES } from '../../lib/analysisLook';
import {
  buildBody,
  buildCumulativeView,
  buildFormats,
  buildGamesView,
  buildRhythm,
  buildTime,
  formatTrendNote,
  lineChartGeometry,
  radarGeometry,
  scatterGeometry,
  scatterNote,
} from '../../lib/analysisBig';
import { buildCumulative, buildEffortScatter, buildFormatWeeks, buildMuscleRadar } from '../../lib/analysisCurves';
import { getAllCategories } from '../../lib/exercises';
import { fonts } from '../../lib/fonts';

// Les cinq chapitres de l'Analyse avancée « en grand » (maquette validée le 15/12/2026). Chaque chapitre commence par sa
// GRANDE PHRASE, puis des cartes de même forme (gros chiffre → graphique → trait fin → phrase calme), 32 px entre elles.
// Chaque boîte arrive à son tour et se révèle au fil du doigt (RevealBox). Les calculs ne tournent que quand le chapitre
// est ouvert (monté), une seule fois par donnée (useMemo).

const useNow = () => useMemo(() => new Date(), []);

// ───────────────────────── Temps ─────────────────────────

export const TimeChapter = memo(function TimeChapter({ stats, sessions, timers }) {
  const now = useNow();
  const t = useMemo(() => buildTime(stats, now), [stats, now]);
  const sc = useMemo(() => buildEffortScatter(sessions, timers, { now: now.getTime() }), [sessions, timers, now]);
  const sNote = useMemo(() => scatterNote(sc), [sc]);
  const colors = useMemo(() => Object.fromEntries((sc.modes || []).map((m) => [m.id, m.color])), [sc]);

  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...t.intro} />
      </RevealBox>

      <RevealBox index={1}>
        <BigCard>
          <CardHead title="Temps sous tension" subtitle="Ton effort réel, repos exclus" />
          <HeroNumber
            value={t.tension.hero}
            unit="CE MOIS-CI"
            right={t.tension.delta ? <DeltaPill {...t.tension.delta} /> : null}
          />
          <View style={styles.chartGap}>
            <BarsChart bars={t.tension.bars} max={t.tension.max} height={156} />
          </View>
          <Sep />
          <ToneNote note={t.tension.note} />
        </BigCard>
      </RevealBox>

      {t.perFormat.rows.length ? (
        <RevealBox index={2}>
          <BigCard>
            <CardHead title="Temps par format" subtitle="Où passe ton temps" />
            <HeroNumber value={t.perFormat.hero} unit="AU TOTAL" />
            <View style={styles.chartGap}>
              <HBars rows={t.perFormat.rows} />
            </View>
            {t.perFormat.note ? (
              <>
                <Sep />
                <ToneNote note={t.perFormat.note} />
              </>
            ) : null}
          </BigCard>
        </RevealBox>
      ) : null}

      {sc.enough ? (
        <RevealBox index={3}>
          <BigCard>
            <CardHead title="Durée et effort" subtitle="Un point = un chrono" />
            <HeroNumber value={`${sc.effortPct} %`} unit="D'EFFORT RÉEL" />
            <View style={styles.chartGap}>
              <Measured height={240}>{(w) => <ScatterBig geo={scatterGeometry(sc, w, 240)} colors={colors} />}</Measured>
              <View style={styles.legend}>
                <Key kind="line" dashed color="#FFFFFF" label="Effort = durée" />
                <Key kind="line" color="#FFFFFF" label="Ta tendance" />
              </View>
            </View>
            {sNote ? (
              <>
                <Sep />
                <ToneNote note={sNote} />
              </>
            ) : null}
          </BigCard>
        </RevealBox>
      ) : null}
    </View>
  );
});

// ───────────────────────── Formats ─────────────────────────

export const FormatsChapter = memo(function FormatsChapter({ stats, sessions, timers }) {
  const now = useNow();
  const f = useMemo(() => buildFormats(stats), [stats]);
  const fw = useMemo(() => buildFormatWeeks(sessions, timers, { now: now.getTime() }), [sessions, timers, now]);
  const [picked, setPicked] = useState(null);

  const activeId = useMemo(() => {
    if (!fw.enough) return null;
    if (picked && fw.series.some((s) => s.id === picked)) return picked;
    return fw.series.reduce((best, s) => (s.total > best.total ? s : best), fw.series[0]).id;
  }, [fw, picked]);
  const active = fw.enough ? fw.series.find((s) => s.id === activeId) : null;
  const chips = useMemo(() => (fw.enough ? fw.series.map((s) => ({ id: s.id, label: s.label, color: s.color })) : []), [fw]);
  const note = useMemo(() => formatTrendNote(active), [active]);

  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...f.intro} />
      </RevealBox>

      {f.rows.length ? (
        <RevealBox index={1}>
          <BigCard>
            <CardHead title="Répartition" subtitle="La part de chaque format" />
            <View style={styles.donutWrap}>
              <DonutBig arcs={f.arcs}>
                <Text style={styles.donutTotal}>{f.total}</Text>
                <Text style={styles.donutUnit}>{f.total > 1 ? 'CHRONOS' : 'CHRONO'}</Text>
              </DonutBig>
            </View>
            <View style={styles.fmtRows}>
              {f.rows.map((r) => (
                <View key={r.id} style={styles.fmtRow}>
                  <View style={[styles.fmtDot, { backgroundColor: r.color }]} />
                  <Text style={styles.fmtName} numberOfLines={1}>
                    {r.label}
                  </Text>
                  <Text style={styles.fmtCount}>{r.count}</Text>
                  <Text style={styles.fmtPct}>{`${r.pct} %`}</Text>
                </View>
              ))}
            </View>
          </BigCard>
        </RevealBox>
      ) : null}

      {active ? (
        <RevealBox index={2}>
          <BigCard>
            <CardHead title="Semaine après semaine" subtitle={`${fw.labels.length} dernières semaines`} />
            <FilterChips items={chips} value={activeId} onChange={setPicked} />
            <HeroNumber value={String(active.total)} unit={`${active.label} · ${fw.labels.length} SEMAINES`} />
            <View style={styles.chartGap}>
              <Measured height={230}>{(w) => <LinesBig geo={lineChartGeometry(fw, activeId, w, 230)} />}</Measured>
            </View>
            {note ? (
              <>
                <Sep />
                <ToneNote note={note} />
              </>
            ) : null}
          </BigCard>
        </RevealBox>
      ) : null}
    </View>
  );
});

// ───────────────────────── Rythme ─────────────────────────

const METRICS = [
  { id: 'sessions', label: 'Chronos' },
  { id: 'time', label: 'Temps' },
];

export const RhythmChapter = memo(function RhythmChapter({ stats, sessions }) {
  const now = useNow();
  const r = useMemo(() => buildRhythm(stats, now), [stats, now]);
  const [metric, setMetric] = useState('sessions');
  const cum = useMemo(() => buildCumulative(sessions, { now: now.getTime(), metric }), [sessions, now, metric]);
  const cumView = useMemo(() => buildCumulativeView(cum, stats, now), [cum, stats, now]);

  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...r.intro} />
      </RevealBox>

      <RevealBox index={1}>
        <BigCard>
          <CardHead title="Comparatif mensuel" subtitle="Tes 6 derniers mois" />
          <HeroNumber value={r.monthly.hero} unit={r.monthly.unit} />
          <View style={styles.chartGap}>
            <BarsChart bars={r.monthly.bars} max={r.monthly.scaleMax} height={150} avg={r.monthly.avg} />
            <View style={styles.legend}>
              <Key kind="line" dashed color="#FFFFFF" label={`Moyenne : ${r.monthly.avg} par mois`} />
            </View>
          </View>
          <Sep />
          <ToneNote note={r.monthly.note} />
        </BigCard>
      </RevealBox>

      <RevealBox index={2}>
        <BigCard>
          <CardHead title="Rythme par jour" subtitle="Quand tu t'entraînes" />
          <HeroNumber value={r.weekday.heroText} unit={r.weekday.unit} size={60} />
          <View style={styles.chartGap}>
            <BarsChart bars={r.weekday.bars} max={r.weekday.max} height={110} />
          </View>
          <Sep />
          <StatTrio items={r.weekday.trio} />
          {r.weekday.note ? (
            <>
              <Sep />
              <ToneNote note={r.weekday.note} />
            </>
          ) : null}
        </BigCard>
      </RevealBox>

      {cumView ? (
        <RevealBox index={3}>
          <BigCard>
            <CardHead title="Cumul de l'année" subtitle={cumView.sub} />
            <FilterChips items={METRICS} value={metric} onChange={setMetric} />
            <HeroNumber value={cumView.hero} unit={cumView.unit} />
            <View style={styles.chartGap}>
              <Measured height={cumView.H}>{(w) => <CumulBig view={w === cumView.W ? cumView : buildCumulativeView(cum, stats, now, w, cumView.H)} />}</Measured>
            </View>
            <Sep />
            <ToneNote note={cumView.note} />
          </BigCard>
        </RevealBox>
      ) : null}
    </View>
  );
});

// ───────────────────────── Corps ─────────────────────────

const DISCLAIMER = 'Conseil indicatif, pas un avis médical.';

function RadarRow({ row, hasPrev }) {
  const tone = row.delta === null || row.delta === 0 ? null : row.delta > 0 ? 'up' : 'down';
  return (
    <View style={styles.bodyRow}>
      <View style={[styles.fmtDot, { backgroundColor: row.color }]} />
      <Text style={styles.fmtName} numberOfLines={1}>
        {row.name}
      </Text>
      {hasPrev && tone ? (
        <View style={[styles.rowChip, { backgroundColor: TONES[tone].chipBg }]}>
          <Text style={[styles.rowChipText, { color: TONES[tone].fg }]}>{`${row.delta > 0 ? '+' : '−'}${Math.abs(row.delta)}`}</Text>
        </View>
      ) : null}
      <Text style={styles.fmtPct}>{`${row.now} %`}</Text>
    </View>
  );
}

export const BodyChapter = memo(function BodyChapter({ sessions }) {
  const now = useNow();
  const radar = useMemo(() => {
    const groups = getAllCategories().map((c) => ({ id: c.id, label: c.label, color: c.color }));
    return buildMuscleRadar(sessions, groups, { now: now.getTime() });
  }, [sessions, now]);
  const b = useMemo(() => buildBody(radar, sessions, { now: now.getTime() }), [radar, sessions, now]);

  if (!b.enough) {
    return (
      <View style={styles.chapter}>
        <RevealBox index={0}>
          <ChapterIntro {...b.intro} />
        </RevealBox>
      </View>
    );
  }
  const before = radar.series[1];
  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...b.intro} />
      </RevealBox>

      <RevealBox index={1}>
        <BigCard>
          {/* Ces données ne viennent que des séances MIX lancées : un petit repère sombre le dit, ici seulement. */}
          <CardHead
            title="Équilibre musculaire"
            subtitle={`Part de ton temps de travail · ${radar.days} jours`}
            right={<SourceTag label="MIX" hint="Données issues de tes séances MIX" />}
          />
          <HeroNumber value={b.hero.text} unit={b.hero.unit} size={64} />
          <View style={styles.legend}>
            <Key kind="line" color={GOLD} label={radar.series[0].label} />
            {before ? <Key kind="line" dashed color="#FFFFFF" label={before.label} /> : null}
          </View>
          <View style={styles.chartGap}>
            <Measured height={270}>{(w) => <RadarBig geo={radarGeometry(radar, w, 270)} />}</Measured>
          </View>
          <View style={styles.fmtRows}>
            {b.rows.map((row) => (
              <RadarRow key={row.id} row={row} hasPrev={b.hasPrev} />
            ))}
          </View>
          {b.note ? (
            <>
              <Sep />
              <ToneNote note={b.note} />
            </>
          ) : null}
          <Text style={styles.disclaimer}>{DISCLAIMER}</Text>
          {b.unknownPct >= 20 ? (
            <Text style={styles.footnote}>
              {`${b.unknownPct} % de tes exercices n'ont pas de groupe : choisis une étiquette dans le Planning pour qu'ils comptent.`}
            </Text>
          ) : null}
        </BigCard>
      </RevealBox>
    </View>
  );
});

// ───────────────────────── Jeux ─────────────────────────

export const GamesChapter = memo(function GamesChapter({ gameStats, rest = false }) {
  const g = useMemo(() => buildGamesView(gameStats, { rest }), [gameStats, rest]);
  // Un seul jeu ouvert à la fois (règle du 15/12/2026) : en ouvrir un referme l'autre ; retoucher le jeu ouvert le referme.
  const [openId, setOpenId] = useState(g.defaultOpen);
  const toggle = useCallback((id) => setOpenId((cur) => (cur === id ? null : id)), []);

  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...g.intro} />
      </RevealBox>

      <RevealBox index={1}>
        <BigCard>
          <CardHead title="Vue d'ensemble" subtitle="Tous tes jeux réunis" />
          <HeroNumber value={g.overview.hero} unit={g.overview.unit} />
          {g.overview.showBars ? (
            <View style={styles.chartGap}>
              <Text style={styles.seriesTitle}>{`PARTIES PAR SEMAINE · ${g.overview.bars.length} DERNIÈRES`}</Text>
              <BarsChart bars={g.overview.bars} max={g.overview.max} height={96} radius={10} />
            </View>
          ) : null}
          <Sep />
          <StatTrio items={g.overview.trio} />
          <Sep />
          <ToneNote note={g.overview.note} />
        </BigCard>
      </RevealBox>

      {/* Un groupe (pas une simple vue) : il est posé sous la vue d'ensemble, ses cartes ajoutent sa place à la leur pour
          se révéler au bon moment au fil du doigt. */}
      <ScrollRevealGroup style={styles.perGame}>
        <Text style={styles.perGameLabel}>PAR JEU</Text>
        {g.cards.map((card, i) => (
          <RevealBox key={card.id} index={2 + i}>
            <GameBigCard card={card} open={openId === card.id} onToggle={() => toggle(card.id)} />
          </RevealBox>
        ))}
      </ScrollRevealGroup>
    </View>
  );
});

const styles = StyleSheet.create({
  chapter: { gap: CARD.gap },
  chartGap: { marginTop: 22 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 12 },
  seriesTitle: { marginBottom: 14, fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2, color: INK.faint },
  // Répartition
  donutWrap: { alignItems: 'center', marginTop: 4 },
  donutTotal: { fontFamily: fonts.display, fontSize: 64, lineHeight: 76, color: '#FFFFFF' },
  donutUnit: { marginTop: -2, fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2, color: INK.sub },
  fmtRows: { marginTop: 24, gap: 14 },
  fmtRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fmtDot: { width: 10, height: 10, borderRadius: 5 },
  fmtName: { flex: 1, minWidth: 0, fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  fmtCount: { fontFamily: fonts.monoRegular, fontSize: 13, color: INK.faint, minWidth: 36, textAlign: 'right' },
  fmtPct: { fontFamily: fonts.monoBold, fontSize: 14, color: '#FFFFFF', minWidth: 52, textAlign: 'right' },
  // Corps
  bodyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowChip: { height: 22, borderRadius: 11, paddingHorizontal: 8, justifyContent: 'center' },
  rowChipText: { fontFamily: fonts.monoBold, fontSize: 11, lineHeight: 15 },
  disclaimer: { marginTop: 16, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17, color: INK.faint },
  footnote: { marginTop: 8, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17, color: INK.faint },
  // Jeux
  perGame: { gap: 16 },
  perGameLabel: { paddingHorizontal: 4, fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2.5, color: INK.faint },
});
