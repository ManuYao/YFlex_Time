import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import AppIcon from '../components/common/AppIcon';
import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import Reveal from '../components/common/Reveal';
import WipeReveal from '../components/common/WipeReveal';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../components/common/Skeleton';
import { Key, LinesBig, Measured } from '../components/common/BigCharts';
import { BigCard, CardHead, ChapterIntro, DeltaPill, HeroNumber, Sep, ToneNote } from '../components/screens/AnalysisKit';
import { haptic } from '../hooks/useHaptic';
import { usePremiumGate } from '../hooks/usePremiumGate';
import { useScreenReady } from '../hooks/useScreenReady';
import { CARD, GOLD, INK, PAGE_GRADIENT } from '../lib/analysisLook';
import { loadBlockLoads } from '../lib/blockLoads';
import { ensureBlockLoadsBackfilled } from '../lib/blockLoadsBackfill';
import { indexSeries } from '../lib/blockCardShape';
import {
  blockColor,
  bodyNote,
  dayBlocks,
  dayWords,
  joinWords,
  listMatchBlocks,
  matchAdvice,
  matchBody,
  matchCurveGeometry,
  matchMaxima,
  matchRadarGeometry,
  matchShares,
  matchTotal,
  matchWeeks,
  maximaNote,
  ringSegments,
  sharesNote,
  totalText,
  weeksNote,
} from '../lib/blockMatchShape';
import { getCategory } from '../lib/exercises';
import { fonts } from '../lib/fonts';
import { formatLoad } from '../lib/loadSeriesShape';
import { goBackSafe } from '../lib/navigation';
import { DAYS, loadPlanning } from '../lib/planning';
import { findProgressionAdvice } from '../lib/progression';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';

// Les conseils sont réservés à Premium : la même porte que la courbe d'un bloc et celle du Profil
// (lib/premiumFeatures.js). Tout le reste de la page est gratuit.
const ADVICE_GATE = 'stats.progression';
const NO_INDEX = new Map();
const NO_ADVICE = {};
const MAXIMA_SHOWN = 5;
const GREEN = '#4FD08A';
const DIM = 'rgba(255,255,255,0.22)';

const clean = (s) => String(s ?? '').replace(/\*/g, '').trim() || 'Bloc';

/**
 * « Match des blocs » (refait le 16/12/2026) : TOUS les blocs du jour de la carte du Planning, lus ensemble et
 * automatiquement (1 bloc, 2, 3, 4…). Le total de leurs charges, leurs maximums, les muscles qu'ils travaillent, la
 * part de chacun (dès 2 blocs), les semaines notées, et des conseils (Premium). Plus de VS, de score ni de choix de
 * blocs. Calculs : lib/blockMatchShape.js (pur). Données LOCALES seulement (Planning + charges par bloc).
 */
export default function BlockMatch() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams();
  const { locked, deny, loaded: premiumLoaded } = usePremiumGate();
  const adviceLocked = locked(ADVICE_GATE);

  const [planning, setPlanning] = useState(null);
  const [index, setIndex] = useState(NO_INDEX);
  const [loadsRead, setLoadsRead] = useState(false);
  const [adviceByTag, setAdviceByTag] = useState(NO_ADVICE);
  const [adviceRead, setAdviceRead] = useState(false);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadPlanning().then((p) => {
      if (!cancelled) setPlanning(p);
    });
    ensureBlockLoadsBackfilled()
      .then(loadBlockLoads)
      .then((rows) => {
        if (cancelled) return;
        setIndex(indexSeries(rows));
        setLoadsRead(true);
      })
      .catch(() => {
        if (!cancelled) setLoadsRead(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const all = useMemo(() => (planning ? listMatchBlocks(planning, DAYS) : []), [planning]);
  // Les blocs du jour de la carte : tous, dans l'ordre du Planning.
  const blocks = useMemo(() => (planning && params.day ? dayBlocks(planning, DAYS, params.day) : []), [planning, params.day]);

  // Le conseil de charge ne se lit que pour un abonné.
  useEffect(() => {
    if (!premiumLoaded) return undefined;
    if (adviceLocked || !planning) {
      setAdviceRead(!!planning || adviceLocked);
      return undefined;
    }
    let cancelled = false;
    findProgressionAdvice({ planning }).then((res) => {
      if (cancelled) return;
      setAdviceByTag(Object.keys(res.byTagId).length ? res.byTagId : NO_ADVICE);
      setAdviceRead(true);
    });
    return () => {
      cancelled = true;
    };
  }, [premiumLoaded, adviceLocked, planning]);

  const dataLoaded = !!planning && premiumLoaded && loadsRead && adviceRead;
  const { ready, skeletonGone, wipe } = useScreenReady({ dataReady: dataLoaded });

  const n = blocks.length;
  const view = useMemo(() => {
    if (!n) return null;
    const total = matchTotal(blocks, index);
    const maxima = matchMaxima(blocks, index);
    const body = matchBody(blocks);
    return {
      total,
      totalWords: totalText(total),
      maxima,
      maximaNote: maximaNote(maxima, n),
      body,
      bodyNote: bodyNote(body, blocks),
      shares: matchShares(total, blocks),
      weeks: matchWeeks(blocks, index),
      advice: adviceLocked ? null : matchAdvice(blocks, adviceByTag, all),
    };
  }, [n, blocks, index, adviceByTag, adviceLocked, all]);

  // La grande phrase du haut : ce que les blocs ont pris ensemble, sinon leurs noms.
  const intro = useMemo(() => {
    if (!n || !view) return null;
    const dayLong = blocks[0].dayLong;
    const gain = view.total.kind === 'series' && view.total.gain > 0 ? view.total.gain : 0;
    const names = joinWords(blocks.map((b) => clean(b.name))).toLocaleUpperCase('fr-FR');
    const day = dayLong.toLocaleLowerCase('fr-FR');
    const who = n > 1 ? `Tes ${n} blocs du ${day}, ensemble.` : `Ton bloc du ${day}.`;
    const lead = view.total.kind === 'series' ? `${who} **${view.total.points.length} séances** notées depuis le ${dayWords(view.total.since)}.` : who;
    return {
      kick: `MATCH DES BLOCS · ${dayLong.toLocaleUpperCase('fr-FR')}`,
      big: gain ? `${names} ${n > 1 ? 'ONT' : 'A'} PRIS ${formatLoad(gain).toUpperCase()} KG` : names,
      lead,
    };
  }, [n, blocks, view]);

  return (
    <View style={styles.root}>
      <GradientBackground colors={PAGE_GRADIENT} ambient>
        <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.topBar}>
            <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
          </View>

          <View style={styles.body}>
            <ScrollView
              fadingEdgeLength={SOFT_EDGE}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              scrollEnabled={ready}
            >
              {ready && (
                <WipeReveal wipe={wipe}>
                  {!view || !intro ? (
                    <Text style={styles.empty}>Ajoute un bloc à ce jour de ton planning pour voir ses données ici.</Text>
                  ) : (
                    <>
                      <Reveal index={0}>
                        <ChapterIntro kick={intro.kick} big={intro.big} lead={intro.lead} />
                        {n > 1 ? <BlockLegend blocks={blocks} /> : null}
                      </Reveal>

                      <Reveal index={1} style={styles.cardGap}>
                        <TotalCard view={view} />
                      </Reveal>

                      <Reveal index={2} style={styles.cardGap}>
                        <MaximaCard view={view} blocks={blocks} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />
                      </Reveal>

                      {view.body.hasSets ? (
                        <Reveal index={3} style={styles.cardGap}>
                          <BodyCard view={view} blocks={blocks} />
                        </Reveal>
                      ) : null}

                      {view.shares ? (
                        <Reveal index={4} style={styles.cardGap}>
                          <SharesCard view={view} />
                        </Reveal>
                      ) : null}

                      {view.weeks ? (
                        <Reveal index={5} style={styles.cardGap}>
                          <WeeksCard view={view} />
                        </Reveal>
                      ) : null}

                      <Reveal index={6} style={styles.cardGap}>
                        <AdviceCard view={view} n={n} locked={adviceLocked} onLocked={() => deny(ADVICE_GATE)} />
                      </Reveal>
                    </>
                  )}
                </WipeReveal>
              )}
            </ScrollView>

            {!skeletonGone && (
              <SkeletonLayer wipe={wipe} style={styles.skeletonLayer}>
                <SkeletonGroup style={styles.skeleton}>
                  <SkeletonBlock height={190} radius={28} />
                  <SkeletonBlock height={380} radius={28} style={styles.skeletonGap} />
                  <SkeletonBlock height={300} radius={28} style={styles.skeletonGap} />
                </SkeletonGroup>
              </SkeletonLayer>
            )}
          </View>
        </View>
      </GradientBackground>
    </View>
  );
}

/* ------------------------------------------------------------------ cartes -- */

// Les blocs lus ensemble, chacun avec sa couleur (celle de son tracé et de sa part). Rien à toucher.
function BlockLegend({ blocks }) {
  return (
    <View style={styles.legend}>
      {blocks.map((b, i) => (
        <View key={b.id} style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: blockColor(i) }]} />
          <Text style={styles.legendText} numberOfLines={1}>
            {clean(b.name)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function TotalCard({ view }) {
  const t = view.total;
  const words = view.totalWords;
  return (
    <BigCard>
      <CardHead title="Le total de tes charges" subtitle="Séance après séance" />
      {words ? (
        <>
          <HeroNumber
            value={words.hero.toUpperCase()}
            unit={words.unit}
            accent={GOLD}
            right={words.gain ? <DeltaPill text={words.gain} tone="up" caption={`depuis le ${dayWords(t.since)}`} /> : null}
          />
          {t.kind === 'series' ? (
            <Measured height={196} style={styles.chart}>
              {(w) => <LinesBig geo={matchCurveGeometry(t.points, w, 196)} />}
            </Measured>
          ) : null}
          <Sep />
          <ToneNote note={words.note} />
          <Text style={styles.fine}>
            Le total additionne la dernière charge notée de chaque exercice. Le poids du corps ne compte pas.
          </Text>
        </>
      ) : (
        <Text style={styles.hint}>
          Lance ce jour en MIX depuis le Planning : chaque séance est notée, et le total de tes charges se dessine ici.
        </Text>
      )}
    </BigCard>
  );
}

function MaximaCard({ view, blocks, showAll, onToggle }) {
  const m = view.maxima;
  const many = blocks.length > 1;
  const subtitle = many ? 'Tous tes blocs confondus' : 'Les charges les plus lourdes';
  if (!m.rows.length) {
    return (
      <BigCard>
        <CardHead title="Tes maximums" subtitle={subtitle} />
        <Text style={styles.hint}>Dès la première séance notée, la charge la plus lourde de chaque exercice apparaît ici.</Text>
      </BigCard>
    );
  }
  const rows = showAll ? m.rows : m.rows.slice(0, MAXIMA_SHOWN);
  const scale = m.top.max || 1;
  const nameOf = (id) => clean(blocks.find((b) => b.id === id)?.name);
  return (
    <BigCard>
      <CardHead title="Tes maximums" subtitle={subtitle} />
      <HeroNumber value={`${formatLoad(m.top.max)} KG`} unit={m.top.label.toUpperCase()} accent={GOLD} />
      <View style={styles.keys}>
        <Key color={DIM} label="Au départ" />
        <Key color={GREEN} label="Ce que tu as pris" />
      </View>
      <View style={styles.maxRows}>
        {rows.map((r, i) => {
          const color = r.category ? getCategory(r.category).color : '#FFFFFF';
          const origin = r.origin === 'many' ? `DANS ${r.originCount} BLOCS` : many ? nameOf(r.origin).toUpperCase() : '';
          return (
            <View key={r.key}>
              <View style={styles.maxHead}>
                <View style={styles.maxName}>
                  <View style={[styles.dot, { backgroundColor: color }]} />
                  <Text style={styles.maxLabel} numberOfLines={1}>
                    {r.label}
                  </Text>
                </View>
                <Text style={[styles.maxValue, i === 0 && { color: GOLD }]}>{formatLoad(r.max)} kg</Text>
              </View>
              <View style={styles.maxSub}>
                <Text style={r.origin === 'many' ? styles.originBoth : styles.origin} numberOfLines={1}>
                  {origin}
                </Text>
                {r.gain > 0 ? <Text style={styles.maxGain}>+{formatLoad(r.gain)} kg</Text> : null}
              </View>
              <View style={styles.track}>
                <View style={[styles.trackStart, { width: `${Math.max(2, (Math.min(r.first, r.max) / scale) * 100)}%` }]} />
                {r.gain > 0 ? <View style={[styles.trackGain, { width: `${(r.gain / scale) * 100}%` }]} /> : null}
              </View>
            </View>
          );
        })}
      </View>
      {m.rows.length > MAXIMA_SHOWN ? (
        <PressTap onPress={onToggle} onHapticIn={haptic.light} tapScale={0.97} accessibilityRole="button" style={styles.more}>
          <Text style={styles.moreText}>{showAll ? 'Voir moins ›' : `Voir les ${m.rows.length} exercices ›`}</Text>
        </PressTap>
      ) : null}
      {view.maximaNote ? (
        <>
          <Sep />
          <ToneNote note={view.maximaNote} />
        </>
      ) : null}
    </BigCard>
  );
}

// L'hexagone : un tracé par bloc (le 1ᵉʳ plein, le 2ᵉ en pointillé, les suivants en contour).
function MatchRadar({ geo }) {
  return (
    <View style={{ width: geo.W, height: geo.H }}>
      <Svg width={geo.W} height={geo.H}>
        <Path d={geo.grid} stroke="#FFFFFF" strokeOpacity={0.1} strokeWidth={1} fill="none" />
        <Path d={geo.spokes} stroke="#FFFFFF" strokeOpacity={0.08} strokeWidth={1} />
        {geo.shapes.map((s, i) => [s, i]).reverse().map(([s, i]) => (
          <Path
            key={i}
            d={s.d}
            stroke={s.color}
            strokeOpacity={s.fill ? 1 : 0.85}
            strokeWidth={s.fill ? 2.4 : 1.6}
            strokeDasharray={s.dashed ? '3 5' : undefined}
            fill={s.fill ? s.color : 'none'}
            fillOpacity={s.fill ? 0.2 : 0}
            strokeLinejoin="round"
          />
        ))}
      </Svg>
      {geo.labels.map((l, i) => (
        <Text key={i} style={[styles.radarLabel, { left: Number(l.left), top: Number(l.top), width: l.width, textAlign: l.align }]} numberOfLines={1}>
          {l.text}
        </Text>
      ))}
    </View>
  );
}

function BodyCard({ view, blocks }) {
  const body = view.body;
  const n = blocks.length;
  return (
    <BigCard>
      <CardHead title={n > 1 ? `Ce que tes ${n} blocs travaillent` : 'Ce que ton bloc travaille'} subtitle="Séries prévues par groupe" />
      <HeroNumber value={`${body.worked} SUR ${body.total}`} unit="GROUPES TRAVAILLÉS" accent="#FFFFFF" />
      <Measured height={270} style={styles.chart}>
        {(w) => <MatchRadar geo={matchRadarGeometry(body.radar, w, 270)} />}
      </Measured>
      {n > 1 ? (
        <View style={styles.keys}>
          {blocks.map((b, i) => (
            <Key key={b.id} color={blockColor(i)} label={clean(b.name)} kind={i === 0 ? 'dot' : 'line'} dashed={i === 1} />
          ))}
        </View>
      ) : null}
      {view.bodyNote ? (
        <>
          <Sep />
          <ToneNote note={view.bodyNote} />
        </>
      ) : null}
    </BigCard>
  );
}

function SharesCard({ view }) {
  const s = view.shares;
  const segs = useMemo(() => ringSegments(220, s.ticks), [s.ticks]);
  const note = sharesNote(s);
  return (
    <BigCard>
      <CardHead title="Chaque bloc, de son côté" subtitle="La part de chacun dans le total" />
      <View style={styles.ringWrap}>
        <View style={styles.ring}>
          <Svg width={220} height={220}>
            <Path d={segs.map((x) => x.d).join(' ')} stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={3} strokeLinecap="round" fill="none" />
            {segs.map((x, i) => (x.d ? <Path key={i} d={x.d} stroke={x.color} strokeWidth={3} strokeLinecap="round" fill="none" /> : null))}
          </Svg>
          <View style={styles.ringCenter} pointerEvents="none">
            <Text style={styles.ringValue}>{formatLoad(s.total)}</Text>
            <Text style={styles.ringUnit}>KG AU TOTAL</Text>
          </View>
        </View>
      </View>
      <View style={styles.shareRows}>
        {s.rows.map((r) => (
          <View key={r.id} style={styles.shareRow}>
            <View style={[styles.dot, { backgroundColor: r.color }]} />
            <Text style={styles.shareName} numberOfLines={1}>
              {r.name}
            </Text>
            <Text style={styles.sharePct}>{r.pct} %</Text>
            <Text style={styles.shareKg}>{formatLoad(r.last)} kg</Text>
            {r.gain > 0 ? <Text style={styles.maxGain}>+{formatLoad(r.gain)} kg</Text> : null}
          </View>
        ))}
      </View>
      {note ? (
        <>
          <Sep />
          <ToneNote note={note} />
        </>
      ) : null}
    </BigCard>
  );
}

function WeeksCard({ view }) {
  const w = view.weeks;
  const note = weeksNote(w);
  return (
    <BigCard>
      <CardHead title="Tes semaines" subtitle={`Les ${w.weeks} dernières semaines`} />
      <HeroNumber value={`${w.done} SUR ${w.possible}`} unit="SEMAINES NOTÉES" accent="#FFFFFF" />
      <View style={styles.weekRows}>
        {w.rows.map((r) => (
          <View key={r.id}>
            <Text style={styles.weekName} numberOfLines={1}>
              {r.name.toLocaleUpperCase('fr-FR')}
            </Text>
            <View style={styles.cells}>
              {r.cells.map((c, i) => (
                <View
                  key={i}
                  style={[styles.cell, c === 'done' && styles.cellDone, c === 'miss' && styles.cellMiss, c === 'pending' && styles.cellPending]}
                />
              ))}
            </View>
          </View>
        ))}
      </View>
      {note ? (
        <>
          <Sep />
          <ToneNote note={note} />
        </>
      ) : null}
    </BigCard>
  );
}

function AdviceCard({ view, n, locked, onLocked }) {
  const subtitle = n > 1 ? `Pour tes ${n} blocs` : 'Pour ton bloc';
  if (locked) {
    return (
      <BigCard>
        <CardHead title="Conseils" subtitle={subtitle} />
        <PressTap onPress={onLocked} tapScale={0.98} accessibilityLabel="Conseils : Premium" style={styles.locked}>
          <AppIcon name="crown" size={18} color={GOLD} />
          <Text style={styles.lockedText}>Le conseil de charge et ce que tes blocs laissent de côté : réservé à Premium.</Text>
        </PressTap>
      </BigCard>
    );
  }
  const lines = view.advice ? view.advice.lines : [];
  return (
    <BigCard>
      <CardHead title="Conseils" subtitle={subtitle} />
      {lines.length ? (
        <View style={styles.adviceRows}>
          {lines.map((l, i) => (
            <ToneNote key={i} note={l} />
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>Les conseils arrivent dès que tes blocs ont quelques séances notées.</Text>
      )}
      <Text style={styles.fine}>Conseil indicatif, pas un avis médical.</Text>
    </BigCard>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0A0A' },
  safe: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 12, paddingBottom: 12 },
  body: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: SPACE.xxxl },
  skeletonLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  skeleton: { paddingHorizontal: 20 },
  skeletonGap: { marginTop: 32 },
  empty: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    paddingVertical: SPACE.xxxl,
  },
  cardGap: { marginTop: CARD.gap },
  hint: { fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 21, color: INK.soft },
  fine: { marginTop: 14, fontFamily: fonts.sansMedium, fontSize: 12, lineHeight: 17, color: INK.faint },
  chart: { marginTop: 18 },
  keys: { flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 14 },
  dot: { width: 8, height: 8, borderRadius: 4 },

  // Les blocs lus ensemble
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    maxWidth: '100%',
  },
  legendText: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 13.5, color: 'rgba(255,255,255,0.85)' },

  // Les maximums
  maxRows: { marginTop: 20, gap: 18 },
  maxHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  maxName: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  maxLabel: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  maxValue: { fontFamily: fonts.monoBold, fontSize: 14, color: 'rgba(255,255,255,0.85)' },
  maxSub: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 2, marginBottom: 8, minHeight: 16 },
  origin: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.6, color: INK.faint },
  originBoth: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.6, color: GOLD },
  maxGain: { fontFamily: fonts.monoBold, fontSize: 12, color: GREEN },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.06)', overflow: 'hidden', flexDirection: 'row' },
  trackStart: { height: 6, backgroundColor: DIM },
  trackGain: { height: 6, backgroundColor: GREEN },
  more: { alignSelf: 'flex-start', marginTop: 20, paddingVertical: 6 },
  moreText: { fontFamily: fonts.sansBold, fontSize: 14, color: INK.lead },

  // L'hexagone
  radarLabel: { position: 'absolute', fontFamily: fonts.sansSemibold, fontSize: 12, lineHeight: 16, color: 'rgba(255,255,255,0.78)' },

  // L'anneau et les parts
  ringWrap: { alignItems: 'center', marginTop: 4 },
  ring: { width: 220, height: 220 },
  ringCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  ringValue: { fontFamily: fonts.display, fontSize: 52, lineHeight: 61, color: '#FFFFFF' },
  ringUnit: { fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 14, letterSpacing: 1.8, color: INK.sub },
  shareRows: { marginTop: 22, gap: 14 },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shareName: { flex: 1, minWidth: 0, fontFamily: fonts.sansSemibold, fontSize: 15, color: '#FFFFFF' },
  sharePct: { fontFamily: fonts.monoBold, fontSize: 13, color: INK.lead },
  shareKg: { fontFamily: fonts.monoBold, fontSize: 13, color: 'rgba(255,255,255,0.85)' },

  // Les semaines
  weekRows: { marginTop: 20, gap: 16 },
  weekName: { fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.6, color: INK.faint, marginBottom: 8 },
  cells: { flexDirection: 'row', gap: 4 },
  cell: { flex: 1, maxWidth: 24, aspectRatio: 1, borderRadius: 6 },
  cellDone: { backgroundColor: GOLD },
  cellMiss: { borderWidth: 1.2, borderColor: 'rgba(255,255,255,0.28)', borderStyle: 'dashed' },
  cellPending: { borderWidth: 1.2, borderColor: 'rgba(255,255,255,0.12)' },

  // Conseils
  adviceRows: { gap: 18 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  lockedText: { flex: 1, fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20, color: INK.note },
});
