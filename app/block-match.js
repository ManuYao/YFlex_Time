import { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppIcon from '../components/common/AppIcon';
import BottomSheet from '../components/common/BottomSheet';
import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import Reveal from '../components/common/Reveal';
import WipeReveal from '../components/common/WipeReveal';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../components/common/Skeleton';
import { Key, Measured, LinesBig, RadarBig, TickRing } from '../components/common/BigCharts';
import { BigCard, CardHead, ChapterIntro, DeltaPill, HeroNumber, Sep, ToneNote } from '../components/screens/AnalysisKit';
import { haptic } from '../hooks/useHaptic';
import { usePremiumGate } from '../hooks/usePremiumGate';
import { useScreenReady } from '../hooks/useScreenReady';
import { CARD, GOLD, INK, PAGE_GRADIENT } from '../lib/analysisLook';
import { radarGeometry, ringTicks } from '../lib/analysisBig';
import { loadBlockLoads } from '../lib/blockLoads';
import { ensureBlockLoadsBackfilled } from '../lib/blockLoadsBackfill';
import { indexSeries } from '../lib/blockCardShape';
import {
  bodyNote,
  dayWords,
  listMatchBlocks,
  matchAdvice,
  matchBody,
  matchCurveGeometry,
  matchMaxima,
  matchShares,
  matchTotal,
  matchWeeks,
  maximaNote,
  pickPair,
  sharesNote,
  swapIn,
  totalText,
  weeksNote,
} from '../lib/blockMatchShape';
import { getCategory } from '../lib/exercises';
import { fonts } from '../lib/fonts';
import { formatLoad } from '../lib/loadSeriesShape';
import { goBackSafe } from '../lib/navigation';
import { DAYS, loadPlanning } from '../lib/planning';
import { findProgressionAdvice } from '../lib/progression';
import { SOFT_EDGE, SOFT_EDGE_SHEET } from '../lib/softEdge';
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
 * « Match des blocs » (refait le 16/12/2026) : les 2 blocs choisis, lus ENSEMBLE. Le total de leurs charges, leurs
 * maximums, les muscles qu'ils travaillent, la part de chacun, les semaines notées, et des conseils (Premium).
 * Plus de VS ni de score. Ouverte par la carte sous les blocs du Planning. Calculs : lib/blockMatchShape.js (pur).
 * Données LOCALES seulement (Planning + charges par bloc) : rien n'est envoyé.
 */
export default function BlockMatch() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const params = useLocalSearchParams();
  const { locked, deny, loaded: premiumLoaded } = usePremiumGate();
  const adviceLocked = locked(ADVICE_GATE);

  const [planning, setPlanning] = useState(null);
  const [index, setIndex] = useState(NO_INDEX);
  const [loadsRead, setLoadsRead] = useState(false);
  const [adviceByTag, setAdviceByTag] = useState(NO_ADVICE);
  const [adviceRead, setAdviceRead] = useState(false);
  const [pair, setPair] = useState(null);
  const [picker, setPicker] = useState(null); // côté en cours de choix : 0, 1 ou null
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

  const list = useMemo(() => (planning ? listMatchBlocks(planning, DAYS) : []), [planning]);
  // On compare les blocs d'UN MÊME JOUR (celui de la carte du Planning) : le choix d'un bloc ne propose que ceux-là.
  const dayList = useMemo(() => {
    const ofDay = params.day ? list.filter((x) => x.dayKey === params.day) : [];
    return ofDay.length >= 2 ? ofDay : list;
  }, [list, params.day]);
  useEffect(() => {
    if (!planning) return;
    setPair((cur) => cur || pickPair(dayList, { a: params.a, b: params.b, dayKey: params.day }));
  }, [planning, dayList]);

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

  const blockA = pair ? dayList.find((x) => x.id === pair[0]) : null;
  const blockB = pair ? dayList.find((x) => x.id === pair[1]) : null;
  const both = !!blockA && !!blockB;

  const view = useMemo(() => {
    if (!both) return null;
    const blocks = [blockA, blockB];
    const total = matchTotal(blocks, index);
    const maxima = matchMaxima(blocks, index);
    const body = matchBody(blockA, blockB);
    return {
      total,
      totalWords: totalText(total),
      maxima,
      maximaNote: maximaNote(maxima),
      body,
      bodyNote: bodyNote(body, blockA.name, blockB.name),
      shares: matchShares(total, blocks),
      weeks: matchWeeks(blocks, index),
      advice: adviceLocked ? null : matchAdvice(blocks, adviceByTag, list),
    };
  }, [both, blockA, blockB, index, adviceByTag, adviceLocked, list]);

  const nameA = blockA ? clean(blockA.name) : '';
  const nameB = blockB ? clean(blockB.name) : '';
  const sameDay = both && blockA.dayKey === blockB.dayKey;

  // La grande phrase du haut : ce que les 2 blocs ont pris ensemble, sinon leurs noms.
  const intro = useMemo(() => {
    if (!both || !view) return null;
    const gain = view.total.kind === 'series' && view.total.gain > 0 ? view.total.gain : 0;
    const names = `${nameA} ET ${nameB}`.toLocaleUpperCase('fr-FR');
    const lead =
      view.total.kind === 'series'
        ? `Tes 2 blocs${sameDay ? ` du ${blockA.dayLong.toLocaleLowerCase('fr-FR')}` : ''}, ensemble. **${view.total.points.length} séances** notées depuis le ${dayWords(view.total.since)}.`
        : `Tes 2 blocs${sameDay ? ` du ${blockA.dayLong.toLocaleLowerCase('fr-FR')}` : ''}, ensemble.`;
    return {
      kick: sameDay ? `MATCH DES BLOCS · ${blockA.dayLong.toLocaleUpperCase('fr-FR')}` : 'MATCH DES BLOCS',
      big: gain ? `${names} ONT PRIS ${formatLoad(gain).toUpperCase()} KG` : names,
      lead,
    };
  }, [both, view, nameA, nameB, sameDay, blockA]);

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
                    <Text style={styles.empty}>Il faut au moins deux blocs dans ton planning pour les lire ensemble.</Text>
                  ) : (
                    <>
                      <Reveal index={0}>
                        <ChapterIntro kick={intro.kick} big={intro.big} lead={intro.lead} />
                        <PairPicker nameA={nameA} nameB={nameB} onPick={setPicker} />
                      </Reveal>

                      <Reveal index={1} style={styles.cardGap}>
                        <TotalCard view={view} />
                      </Reveal>

                      <Reveal index={2} style={styles.cardGap}>
                        <MaximaCard view={view} blocks={[blockA, blockB]} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />
                      </Reveal>

                      {view.body.hasSets ? (
                        <Reveal index={3} style={styles.cardGap}>
                          <BodyCard view={view} nameA={nameA} nameB={nameB} />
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
                        <AdviceCard view={view} locked={adviceLocked} onLocked={() => deny(ADVICE_GATE)} />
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
                  <SkeletonBlock height={52} radius={26} style={styles.skeletonGap} />
                  <SkeletonBlock height={380} radius={28} style={styles.skeletonGap} />
                  <SkeletonBlock height={300} radius={28} style={styles.skeletonGap} />
                </SkeletonGroup>
              </SkeletonLayer>
            )}
          </View>
        </View>
      </GradientBackground>

      {picker != null && both && (
        <BottomSheet screenH={screenH} onClose={() => setPicker(null)}>
          {({ close }) => (
            <PickerList
              list={dayList}
              side={picker}
              pair={pair}
              onPick={(id) => {
                if (id !== pair[picker]) setPair((cur) => swapIn(cur, picker, id));
                close();
              }}
            />
          )}
        </BottomSheet>
      )}
    </View>
  );
}

/* ------------------------------------------------------------------ cartes -- */

// Les 2 blocs lus ensemble : le premier plein (or), le second en pointillé. Un toucher change le bloc.
function PairPicker({ nameA, nameB, onPick }) {
  return (
    <View style={styles.pairRow}>
      <PressTap
        onPress={() => onPick(0)}
        onHapticIn={haptic.light}
        tapScale={0.97}
        accessibilityLabel={`${nameA}. Changer de bloc`}
        containerStyle={styles.pairWrap}
        style={[styles.pair, styles.pairA]}
      >
        <Text style={styles.pairTextA} numberOfLines={1}>
          {nameA}
        </Text>
      </PressTap>
      <Text style={styles.plus}>+</Text>
      <PressTap
        onPress={() => onPick(1)}
        onHapticIn={haptic.light}
        tapScale={0.97}
        accessibilityLabel={`${nameB}. Changer de bloc`}
        containerStyle={styles.pairWrap}
        style={[styles.pair, styles.pairB]}
      >
        <Text style={styles.pairTextB} numberOfLines={1}>
          {nameB}
        </Text>
      </PressTap>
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
          Lance ces blocs en MIX depuis le Planning : chaque séance est notée, et le total de tes charges se dessine ici.
        </Text>
      )}
    </BigCard>
  );
}

function MaximaCard({ view, blocks, showAll, onToggle }) {
  const m = view.maxima;
  if (!m.rows.length) {
    return (
      <BigCard>
        <CardHead title="Tes maximums" subtitle="Les 2 blocs confondus" />
        <Text style={styles.hint}>Dès la première séance notée, la charge la plus lourde de chaque exercice apparaît ici.</Text>
      </BigCard>
    );
  }
  const rows = showAll ? m.rows : m.rows.slice(0, MAXIMA_SHOWN);
  const scale = m.top.max || 1;
  const nameOf = (id) => (id === 'both' ? null : clean(blocks.find((b) => b.id === id)?.name));
  return (
    <BigCard>
      <CardHead title="Tes maximums" subtitle="Les 2 blocs confondus" />
      <HeroNumber value={`${formatLoad(m.top.max)} KG`} unit={m.top.label.toUpperCase()} accent={GOLD} />
      <View style={styles.keys}>
        <Key color={DIM} label="Au départ" />
        <Key color={GREEN} label="Ce que tu as pris" />
      </View>
      <View style={styles.maxRows}>
        {rows.map((r, i) => {
          const color = r.category ? getCategory(r.category).color : '#FFFFFF';
          const origin = nameOf(r.origin);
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
                <Text style={r.origin === 'both' ? styles.originBoth : styles.origin} numberOfLines={1}>
                  {r.origin === 'both' ? 'DANS TES 2 BLOCS' : origin.toUpperCase()}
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

function BodyCard({ view, nameA, nameB }) {
  const body = view.body;
  return (
    <BigCard>
      <CardHead title="Ce que tes 2 blocs travaillent" subtitle="Séries prévues par groupe" />
      <HeroNumber value={`${body.worked} SUR ${body.total}`} unit="GROUPES TRAVAILLÉS" accent="#FFFFFF" />
      <Measured height={270} style={styles.chart}>{(w) => <RadarBig geo={radarGeometry(body.radar, w, 270)} />}</Measured>
      <View style={styles.keys}>
        <Key color={GOLD} label={nameA} />
        <Key color="#FFFFFF" label={nameB} kind="line" dashed />
      </View>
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
  const ticks = useMemo(() => ringTicks(220, s.lit), [s.lit]);
  const note = sharesNote(s);
  return (
    <BigCard>
      <CardHead title="Chaque bloc, de son côté" subtitle="La part de chacun dans le total" />
      <View style={styles.ringWrap}>
        <TickRing size={220} ticks={ticks}>
          <Text style={styles.ringValue}>{formatLoad(s.total)}</Text>
          <Text style={styles.ringUnit}>KG AU TOTAL</Text>
        </TickRing>
      </View>
      <View style={styles.shareRows}>
        {s.rows.map((r, i) => (
          <View key={r.id} style={styles.shareRow}>
            <View style={[styles.dot, { backgroundColor: i === 0 ? GOLD : '#FFFFFF' }]} />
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

function AdviceCard({ view, locked, onLocked }) {
  if (locked) {
    return (
      <BigCard>
        <CardHead title="Conseils" subtitle="Pour tes 2 blocs" />
        <PressTap onPress={onLocked} tapScale={0.98} accessibilityLabel="Conseils : Premium" style={styles.locked}>
          <AppIcon name="crown" size={18} color={GOLD} />
          <Text style={styles.lockedText}>Le conseil de charge et ce que tes 2 blocs laissent de côté : réservé à Premium.</Text>
        </PressTap>
      </BigCard>
    );
  }
  const lines = view.advice ? view.advice.lines : [];
  return (
    <BigCard>
      <CardHead title="Conseils" subtitle="Pour tes 2 blocs" />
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

// La feuille pour changer un des deux blocs : tous les blocs vivants, dans l'ordre de la semaine.
function PickerList({ list, side, pair, onPick }) {
  const other = pair[side === 0 ? 1 : 0];
  return (
    <View>
      <Text style={styles.sheetKicker}>{side === 0 ? 'PREMIER BLOC' : 'SECOND BLOC'}</Text>
      <Text style={styles.sheetTitle}>Choisir un bloc</Text>
      <ScrollView style={styles.sheetList} showsVerticalScrollIndicator={false} fadingEdgeLength={SOFT_EDGE_SHEET} nestedScrollEnabled>
        {list.map((b) => {
          const active = b.id === pair[side];
          const color = b.accent ? getCategory(b.accent).text : '#FFFFFF';
          return (
            <PressTap
              key={b.id}
              selected={active}
              onPress={() => onPick(b.id)}
              onHapticIn={active ? undefined : haptic.selection}
              tapScale={0.98}
              accessibilityLabel={`${b.name}, ${b.dayLong}`}
              style={styles.pickRow}
            >
              <View style={[styles.dot, { backgroundColor: color }]} />
              <View style={styles.pickText}>
                <Text style={[styles.pickName, active && styles.pickNameActive]} numberOfLines={1}>
                  {b.name}
                </Text>
                <Text style={styles.pickDay}>
                  {b.dayLong}
                  {b.id === other ? ' · avec lui' : ''}
                </Text>
              </View>
              {active ? <AppIcon name="check" size={16} color="#FFFFFF" /> : null}
            </PressTap>
          );
        })}
      </ScrollView>
    </View>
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

  // Les 2 blocs
  pairRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 22 },
  pairWrap: { flex: 1, minWidth: 0 },
  pair: { height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  pairA: { borderWidth: 1.5, borderColor: GOLD, backgroundColor: 'rgba(240,201,84,0.12)' },
  pairB: { borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.45)', borderStyle: 'dashed' },
  pairTextA: { fontFamily: fonts.sansBold, fontSize: 15, color: GOLD },
  pairTextB: { fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  plus: { fontFamily: fonts.sansBold, fontSize: 18, color: INK.sub },

  // Les maximums
  maxRows: { marginTop: 20, gap: 18 },
  maxHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  maxName: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  maxLabel: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 15, lineHeight: 20, color: '#FFFFFF' },
  maxValue: { fontFamily: fonts.monoBold, fontSize: 14, color: 'rgba(255,255,255,0.85)' },
  maxSub: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 2, marginBottom: 8 },
  origin: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.6, color: INK.faint },
  originBoth: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.6, color: GOLD },
  maxGain: { fontFamily: fonts.monoBold, fontSize: 12, color: GREEN },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.06)', overflow: 'hidden', flexDirection: 'row' },
  trackStart: { height: 6, backgroundColor: DIM },
  trackGain: { height: 6, backgroundColor: GREEN },
  more: { alignSelf: 'flex-start', marginTop: 20, paddingVertical: 6 },
  moreText: { fontFamily: fonts.sansBold, fontSize: 14, color: INK.lead },

  // L'anneau et les parts
  ringWrap: { alignItems: 'center', marginTop: 4 },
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

  // Feuille de choix
  sheetKicker: { fontFamily: fonts.sansBold, fontSize: 10, letterSpacing: 3, color: 'rgba(255,255,255,0.50)', marginBottom: 6 },
  sheetTitle: { fontFamily: fonts.sansExtraBold, fontSize: 22, color: '#FFFFFF', letterSpacing: -0.5, marginBottom: SPACE.lg },
  sheetList: { maxHeight: 420 },
  pickRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, minHeight: 56 },
  pickText: { flex: 1, minWidth: 0 },
  pickName: { fontFamily: fonts.sansSemibold, fontSize: 16, color: 'rgba(255,255,255,0.85)' },
  pickNameActive: { color: '#FFFFFF', fontFamily: fonts.sansBold },
  pickDay: { fontFamily: fonts.sansMedium, fontSize: 12, color: 'rgba(255,255,255,0.45)', marginTop: 2 },
});
