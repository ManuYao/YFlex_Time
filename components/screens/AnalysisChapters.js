import { memo, useCallback, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import RevealBox from '../common/RevealBox';
import BodyMap from '../common/BodyMap';
import { ScrollRevealGroup } from '../common/ScrollReveal';
import { BarsChart, CumulBig, DonutBig, Key, LinesBig, Measured, RadarBig, ScatterBig } from '../common/BigCharts';
import {
  BigCard,
  CardHead,
  ChapterIntro,
  ColorCard,
  ColorTitle,
  Counter,
  DeltaPill,
  FilterChips,
  HeroNumber,
  QuoteCard,
  SectionTitle,
  SegmentBar,
  Sep,
  ShortNote,
  SourceTag,
  Tile,
  TilePair,
  ToneNote,
} from './AnalysisKit';
import GameBigCard from './GameBigCard';
import { CARD, GOLD, INK, TONES } from '../../lib/analysisLook';
import {
  buildBody,
  buildWorkedBody,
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
import { buildCumulative, buildEffortScatter, buildFormatWeeks, buildMuscleRadar, buildWorkedGroups } from '../../lib/analysisCurves';
import { getAllCategories } from '../../lib/exercises';
import { fonts } from '../../lib/fonts';

// Les cinq chapitres de l'Analyse avancée « en grand ». Chaque chapitre commence par sa GRANDE PHRASE, puis des blocs de
// FORMES VARIÉES, comme dans le Profil (demande du 16/12/2026, maquette « Blocs variés » validée) : la carte
// « Progression » (petit libellé, gros chiffre et pastille, graphique, phrase courte), deux tuiles côte à côte, la carte
// colorée, un titre de section hors carte, le compteur à droite, la citation. Jamais deux blocs de la même forme à la
// suite. Les chiffres, phrases et graphiques ne changent pas. Chaque boîte arrive à son tour et se révèle au fil du doigt
// (RevealBox). Les calculs ne tournent que quand le chapitre est ouvert (monté), une seule fois par donnée (useMemo).

const useNow = () => useMemo(() => new Date(), []);

/** Un titre de section hors carte, suivi de sa carte : une seule boîte qui arrive d'un coup. */
function Section({ title, right, sub, children }) {
  return (
    <View>
      <SectionTitle title={title} right={right} sub={sub} />
      {children}
    </View>
  );
}

// ───────────────────────── Temps ─────────────────────────

export const TimeChapter = memo(function TimeChapter({ stats, sessions, timers }) {
  const now = useNow();
  const t = useMemo(() => buildTime(stats, now), [stats, now]);
  const sc = useMemo(() => buildEffortScatter(sessions, timers, { now: now.getTime() }), [sessions, timers, now]);
  const sNote = useMemo(() => scatterNote(sc), [sc]);
  const colors = useMemo(() => Object.fromEntries((sc.modes || []).map((m) => [m.id, m.color])), [sc]);
  const months = t.tension.months;
  const pf = t.perFormat;

  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...t.intro} />
      </RevealBox>

      {/* Forme « Progression » */}
      <RevealBox index={1}>
        <BigCard>
          <CardHead label="Ce mois-ci" title="Temps sous tension" />
          <HeroNumber value={t.tension.hero} right={t.tension.delta ? <DeltaPill {...t.tension.delta} /> : null} />
          <View style={styles.chartGap}>
            <BarsChart bars={t.tension.bars} max={t.tension.max} height={150} />
          </View>
          {months ? (
            <ShortNote text="Ton effort réel, **repos exclus**." />
          ) : (
            <>
              <Sep />
              <ToneNote note={t.tension.note} />
            </>
          )}
        </BigCard>
      </RevealBox>

      {/* Deux tuiles : le mois en cours projeté, le mois d'avant entier */}
      {months ? (
        <RevealBox index={2}>
          <TilePair>
            <Tile label={months.now.label} value={months.now.value} sub={months.now.sub} accent={GOLD} />
            <Tile label={months.prev.label} value={months.prev.value} sub={months.prev.sub} dim />
          </TilePair>
        </RevealBox>
      ) : null}

      {/* Carte colorée : où passe le temps */}
      {pf.rows.length ? (
        <RevealBox index={3}>
          <ColorCard>
            <ColorTitle label="Où passe ton temps" text={pf.note ? pf.note.text : `**${pf.hero}** de chrono.`} />
            <View style={styles.segGap}>
              <SegmentBar rows={pf.rows} />
            </View>
            <View style={styles.grid2}>
              {pf.rows.map((r) => (
                <View key={r.id} style={styles.gridCell}>
                  <View style={[styles.fmtDot, { backgroundColor: r.color }]} />
                  <Text style={styles.gridName} numberOfLines={1}>
                    {r.label}
                  </Text>
                  <Text style={styles.gridValue} numberOfLines={1}>
                    {r.text}
                  </Text>
                </View>
              ))}
            </View>
            <Text style={styles.monoFoot}>{`${pf.hero.toUpperCase()} AU TOTAL`}</Text>
          </ColorCard>
        </RevealBox>
      ) : null}

      {/* Titre hors carte + compteur à droite */}
      {sc.enough ? (
        <RevealBox index={4}>
          <Section title="Durée et effort">
            <BigCard>
              <CardHead title="Un point = un chrono" right={<Counter label="EFFORT RÉEL" value={`${sc.effortPct} %`} />} />
              <Measured height={240}>{(w) => <ScatterBig geo={scatterGeometry(sc, w, 240)} colors={colors} />}</Measured>
              <View style={styles.legend}>
                <Key kind="line" dashed color="#FFFFFF" label="Effort = durée" />
                <Key kind="line" color="#FFFFFF" label="Ta tendance" />
              </View>
            </BigCard>
          </Section>
        </RevealBox>
      ) : null}

      {/* Citation */}
      {sc.enough && sNote ? (
        <RevealBox index={5}>
          <QuoteCard note={sNote} />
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

      {/* Carte coupée en deux : l'anneau à gauche, les parts à droite */}
      {f.rows.length ? (
        <RevealBox index={1}>
          <BigCard>
            <CardHead title="Répartition" subtitle="La part de chaque format" />
            <View style={styles.split}>
              <DonutBig arcs={f.arcs} size={136}>
                <Text style={styles.splitTotal}>{f.total}</Text>
                <Text style={styles.splitUnit}>{f.total > 1 ? 'CHRONOS' : 'CHRONO'}</Text>
              </DonutBig>
              <View style={styles.splitRows}>
                {f.rows.map((r) => (
                  <View key={r.id} style={styles.fmtRow}>
                    <View style={[styles.fmtDot, { backgroundColor: r.color }]} />
                    <Text style={styles.fmtName} numberOfLines={1}>
                      {r.label}
                    </Text>
                    <Text style={styles.splitPct}>{`${r.pct} %`}</Text>
                  </View>
                ))}
              </View>
            </View>
          </BigCard>
        </RevealBox>
      ) : null}

      {/* Titre hors carte, puis la courbe */}
      {active ? (
        <RevealBox index={2}>
          <Section title="Semaine après semaine" right={`${fw.labels.length} SEMAINES`}>
            <BigCard>
              <FilterChips items={chips} value={activeId} onChange={setPicked} />
              <HeroNumber value={String(active.total)} unit={`${active.label} · ${fw.labels.length} SEMAINES`} />
              <View style={styles.chartGap}>
                <Measured height={230}>{(w) => <LinesBig geo={lineChartGeometry(fw, activeId, w, 230)} />}</Measured>
              </View>
            </BigCard>
          </Section>
        </RevealBox>
      ) : null}

      {/* Citation */}
      {active && note ? (
        <RevealBox index={3}>
          <QuoteCard note={note} />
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
  const [avgTrio, longTrio, streakTrio] = r.weekday.trio;

  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...r.intro} />
      </RevealBox>

      {/* Forme « Progression » */}
      <RevealBox index={1}>
        <BigCard>
          <CardHead label="Tes 6 derniers mois" title="Comparatif mensuel" />
          <HeroNumber value={r.monthly.hero} unit={r.monthly.unit} />
          <View style={styles.chartGap}>
            <BarsChart bars={r.monthly.bars} max={r.monthly.scaleMax} height={150} avg={r.monthly.avg} />
            <View style={styles.legend}>
              <Key kind="line" dashed color="#FFFFFF" label={`Moyenne : ${r.monthly.avg} par mois`} />
            </View>
          </View>
        </BigCard>
      </RevealBox>

      {/* Carte colorée : ce que dit le mois */}
      <RevealBox index={2}>
        <ColorCard>
          <ColorTitle label="Ce mois-ci" text={r.monthly.note.text} />
        </ColorCard>
      </RevealBox>

      {/* Deux tuiles */}
      <RevealBox index={3}>
        <TilePair>
          <Tile label="Chrono moyen" value={avgTrio.value} sub="par chrono" />
          <Tile label="Plus long" value={longTrio.value} sub="ton record de durée" dim />
        </TilePair>
      </RevealBox>

      {/* Compteur à droite */}
      <RevealBox index={4}>
        <BigCard>
          <CardHead title="Rythme par jour" subtitle="Quand tu t'entraînes" right={<Counter label="RECORD STREAK" value={streakTrio.value} />} />
          <HeroNumber value={r.weekday.heroText} unit={r.weekday.unit} size={60} />
          <View style={styles.chartGap}>
            <BarsChart bars={r.weekday.bars} max={r.weekday.max} height={110} />
          </View>
          {r.weekday.note ? (
            <>
              <Sep />
              <ToneNote note={r.weekday.note} />
            </>
          ) : null}
        </BigCard>
      </RevealBox>

      {/* Titre hors carte */}
      {cumView ? (
        <RevealBox index={5}>
          <Section title="Cumul de l'année" sub={cumView.sub}>
            <BigCard>
              <FilterChips items={METRICS} value={metric} onChange={setMetric} />
              <HeroNumber value={cumView.hero} unit={cumView.unit} />
              <View style={styles.chartGap}>
                <Measured height={cumView.H}>{(w) => <CumulBig view={w === cumView.W ? cumView : buildCumulativeView(cum, stats, now, w, cumView.H)} />}</Measured>
              </View>
              <Sep />
              <ToneNote note={cumView.note} />
            </BigCard>
          </Section>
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

// Le corps coloré et les barres « MIX + Maison » (maquette M16, 29/12/2026).
function WorkedBody({ worked, days }) {
  const first = worked.rows[0];
  return (
    <BigCard>
      <CardHead
        title="Corps travaillé"
        subtitle={`Temps de travail · ${days} jours`}
        right={<SourceTag label="MIX + MAISON" hint="MIX et séances Maison réunis" />}
      />
      <View style={styles.workedBodies}>
        <BodyMap side="front" height={200} fills={worked.fills} idle="#3A3A48" stroke="#141416" />
        <BodyMap side="back" height={200} fills={worked.fills} idle="#3A3A48" stroke="#141416" />
      </View>
      <View style={styles.workedKeys}>
        <View style={styles.workedKey}>
          <View style={[styles.workedChip, { backgroundColor: first.color }]} />
          <Text style={styles.workedKeyText}>MIX</Text>
        </View>
        <View style={styles.workedKey}>
          <View style={[styles.workedChip, { backgroundColor: first.light }]} />
          <Text style={styles.workedKeyText}>Maison, en clair</Text>
        </View>
      </View>
      <View style={styles.workedRows}>
        {worked.rows.map((row) => (
          <View key={row.id}>
            <View style={styles.workedHead}>
              <Text style={styles.fmtName} numberOfLines={1}>
                {row.name}
              </Text>
              <Text style={styles.workedValue}>{row.value}</Text>
            </View>
            <View style={styles.workedBar}>
              {row.mixSec > 0 ? <View style={[styles.workedSeg, { flex: row.mixSec, backgroundColor: row.color }]} /> : null}
              {row.homeSec > 0 ? <View style={[styles.workedSeg, { flex: row.homeSec, backgroundColor: row.light }]} /> : null}
              {row.restSec > 0 ? <View style={{ flex: row.restSec }} /> : null}
            </View>
          </View>
        ))}
      </View>
    </BigCard>
  );
}

export const BodyChapter = memo(function BodyChapter({ sessions }) {
  const now = useNow();
  const groups = useMemo(
    () => getAllCategories().map((c) => ({ id: c.id, label: c.label, color: c.color })),
    [sessions]
  );
  const radar = useMemo(() => buildMuscleRadar(sessions, groups, { now: now.getTime() }), [sessions, groups, now]);
  const b = useMemo(() => buildBody(radar, sessions, { now: now.getTime() }), [radar, sessions, now]);
  // Seulement quand des séances Maison ont compté : sinon le chapitre reste celui des MIX.
  const maison = useMemo(
    () => buildWorkedBody(buildWorkedGroups(sessions, groups, { now: now.getTime() })),
    [sessions, groups, now]
  );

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
  const worked = b.rows.filter((row) => row.now > 0).length;
  const intro = maison ? { ...b.intro, lead: `${b.intro.lead} Tes MIX et tes séances Maison, comptés ensemble.` } : b.intro;
  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...intro} />
      </RevealBox>

      {/* Deux tuiles : le gros chiffre du chapitre, le nombre de groupes */}
      <RevealBox index={1}>
        <TilePair>
          <Tile
            label={b.hero.text.startsWith('+') ? 'En hausse' : 'En tête'}
            value={b.hero.text}
            sub={b.hero.unit.toLocaleLowerCase('fr-FR')}
            accent={GOLD}
          />
          <Tile label="Groupes travaillés" value={String(worked)} sub={`sur ${radar.days} jours`} dim />
        </TilePair>
      </RevealBox>

      {maison ? (
        <RevealBox index={2}>
          <WorkedBody worked={maison} days={radar.days} />
        </RevealBox>
      ) : null}

      <RevealBox index={maison ? 3 : 2}>
        <BigCard>
          {/* Ces données ne viennent que des MIX lancés et des séances Maison : un petit repère sombre le dit. */}
          <CardHead
            title="Équilibre musculaire"
            subtitle={`Part de ton temps de travail · ${radar.days} jours`}
            right={
              maison ? (
                <SourceTag label="MIX + MAISON" hint="Données issues de tes MIX et de tes séances Maison" />
              ) : (
                <SourceTag label="MIX" hint="Données issues de tes séances MIX" />
              )
            }
          />
          <View style={styles.legendTop}>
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
          {!b.note ? <Text style={styles.disclaimer}>{DISCLAIMER}</Text> : null}
          {b.unknownPct >= 20 ? (
            <Text style={styles.footnote}>
              {`${b.unknownPct} % de tes exercices n'ont pas de groupe : choisis une étiquette dans le Planning pour qu'ils comptent.`}
            </Text>
          ) : null}
        </BigCard>
      </RevealBox>

      {/* Citation */}
      {b.note ? (
        <RevealBox index={maison ? 4 : 3}>
          <QuoteCard note={b.note}>
            <Text style={styles.disclaimer}>{DISCLAIMER}</Text>
          </QuoteCard>
        </RevealBox>
      ) : null}
    </View>
  );
});

// ───────────────────────── Jeux ─────────────────────────

export const GamesChapter = memo(function GamesChapter({ gameStats, rest = false }) {
  const g = useMemo(() => buildGamesView(gameStats, { rest }), [gameStats, rest]);
  // Un seul jeu ouvert à la fois (règle du 15/12/2026) : en ouvrir un referme l'autre ; retoucher le jeu ouvert le referme.
  const [openId, setOpenId] = useState(g.defaultOpen);
  const toggle = useCallback((id) => setOpenId((cur) => (cur === id ? null : id)), []);
  const [repsTrio, recTrio, daysTrio] = g.overview.trio;

  return (
    <View style={styles.chapter}>
      <RevealBox index={0}>
        <ChapterIntro {...g.intro} />
      </RevealBox>

      {/* Deux tuiles */}
      <RevealBox index={1}>
        <TilePair>
          <Tile label={g.overview.unit === 'PARTIE' ? 'Partie' : 'Parties'} value={g.overview.hero} sub="tous tes jeux réunis" accent={GOLD} />
          <Tile
            label="Répétitions"
            value={repsTrio.value}
            sub={`${recTrio.value} ${recTrio.label.toLowerCase()} · ${daysTrio.value} de jeu`}
            dim
          />
        </TilePair>
      </RevealBox>

      {/* Forme « Progression » */}
      {g.overview.showBars ? (
        <RevealBox index={2}>
          <BigCard>
            <CardHead label={`${g.overview.bars.length} dernières semaines`} title="Parties par semaine" />
            <BarsChart bars={g.overview.bars} max={g.overview.max} height={96} radius={10} />
          </BigCard>
        </RevealBox>
      ) : null}

      {/* Citation */}
      <RevealBox index={3}>
        <QuoteCard note={g.overview.note} />
      </RevealBox>

      {/* Un groupe (pas une simple vue) : il est posé sous la citation, ses cartes ajoutent sa place à la leur pour
          se révéler au bon moment au fil du doigt. */}
      <ScrollRevealGroup style={styles.perGame}>
        <SectionTitle title="Par jeu" right={`${g.cards.length} ${g.cards.length > 1 ? 'JEUX' : 'JEU'}`} />
        {g.cards.map((card, i) => (
          <RevealBox key={card.id} index={4 + i}>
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
  legendTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  // Carte colorée
  segGap: { marginTop: 22 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, marginTop: 20 },
  gridCell: { width: '50%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 14 },
  gridName: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 20, color: '#FFFFFF' },
  gridValue: { marginLeft: 'auto', fontFamily: fonts.monoBold, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.75)' },
  monoFoot: { marginTop: 20, fontFamily: fonts.monoBold, fontSize: 10.5, lineHeight: 14, letterSpacing: 2, color: 'rgba(255,255,255,0.55)' },
  // Répartition coupée en deux
  split: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  splitTotal: { fontFamily: fonts.display, fontSize: 38, lineHeight: 45, color: '#FFFFFF' },
  splitUnit: { marginTop: -2, fontFamily: fonts.monoBold, fontSize: 9, lineHeight: 12, letterSpacing: 1.6, color: INK.sub },
  splitRows: { flex: 1, minWidth: 0, gap: 12 },
  splitPct: { fontFamily: fonts.monoBold, fontSize: 13, color: '#FFFFFF', textAlign: 'right' },
  fmtRows: { marginTop: 24, gap: 14 },
  fmtRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  fmtDot: { width: 10, height: 10, borderRadius: 5 },
  fmtName: { flex: 1, minWidth: 0, fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  fmtPct: { fontFamily: fonts.monoBold, fontSize: 14, color: '#FFFFFF', minWidth: 52, textAlign: 'right' },
  // Corps
  workedBodies: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 20 },
  workedKeys: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 16 },
  workedKey: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  workedChip: { width: 18, height: 8, borderRadius: 4 },
  workedKeyText: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.8)' },
  workedRows: { marginTop: 16, gap: 12 },
  workedHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  workedValue: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 20, color: 'rgba(255,255,255,0.8)' },
  workedBar: { flexDirection: 'row', gap: 2, marginTop: 4, height: 8 },
  workedSeg: { height: 8, borderRadius: 4 },
  bodyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowChip: { height: 22, borderRadius: 11, paddingHorizontal: 8, justifyContent: 'center' },
  rowChipText: { fontFamily: fonts.monoBold, fontSize: 11, lineHeight: 15 },
  disclaimer: { marginTop: 16, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17, color: INK.faint },
  footnote: { marginTop: 8, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17, color: INK.faint },
  // Jeux
  perGame: { gap: 16 },
});
