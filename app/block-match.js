import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import AppIcon from '../components/common/AppIcon';
import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import RevealBox from '../components/common/RevealBox';
import { ScrollRevealGroup, ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';
import WipeReveal from '../components/common/WipeReveal';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../components/common/Skeleton';
import { Key, LinesBig, Measured } from '../components/common/BigCharts';
import {
  BigCard,
  CardHead,
  ChapterIntro,
  ColorCard,
  ColorTitle,
  DeltaPill,
  HeroNumber,
  QuoteCard,
  SectionTitle,
  Sep,
  ShortNote,
  Tile,
  TilePair,
  ToneNote,
} from '../components/screens/AnalysisKit';
import { haptic } from '../hooks/useHaptic';
import { usePremiumGate } from '../hooks/usePremiumGate';
import { useScreenReady } from '../hooks/useScreenReady';
import { CARD, GOLD, INK, PAGE_GRADIENT, TONES } from '../lib/analysisLook';
import { loadBlockLoads, onBlockLoadsChanged } from '../lib/blockLoads';
import { ensureBlockLoadsBackfilled } from '../lib/blockLoadsBackfill';
import { indexSeries } from '../lib/blockCardShape';
import {
  blockColor,
  bodyNote,
  dayBlocks,
  dayWords,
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
import { DAYS, loadPlanning, onPlanningPersisted } from '../lib/planning';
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
// Une baisse : orange, le ton « − » commun de l'Analyse avancée (jamais rouge, qui est la couleur du mode AMRAP).
const DOWN = TONES.down.fg;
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
  // Les cartes qui entrent par le bas se révèlent au fil du doigt (components/common/ScrollReveal.js, effet E24).
  const revealScroll = useScrollReveal();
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
    const readPlanning = () =>
      loadPlanning().then((p) => {
        if (!cancelled) setPlanning(p);
      });
    const readLoads = () =>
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
    readPlanning();
    readLoads();
    // La page reste ouverte pendant qu'on règle une charge (pastille du bloc emporté) ou qu'un exercice
    // disparaît : elle relit le Planning et les charges à chaque changement, jamais figée sur l'ouverture.
    const offLoads = onBlockLoadsChanged(readLoads);
    const offPlanning = onPlanningPersisted(readPlanning);
    return () => {
      cancelled = true;
      offLoads();
      offPlanning();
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

  // La grande phrase du haut : courte, sans les noms des blocs (ils sont dans la légende juste dessous).
  const intro = useMemo(() => {
    if (!n || !view) return null;
    const dayLong = blocks[0].dayLong;
    const gain = view.total.kind === 'series' && view.total.gain > 0 ? view.total.gain : 0;
    const day = dayLong.toLocaleLowerCase('fr-FR');
    const who = n > 1 ? `Tes ${n} blocs du ${day}, lus ensemble.` : `Ton bloc du ${day}.`;
    const lead = view.total.kind === 'series' ? `${who} **${view.total.points.length} séances** notées depuis le ${dayWords(view.total.since)}.` : who;
    const subject = n > 1 ? `TES ${n} BLOCS` : 'TON BLOC';
    return {
      kick: `MATCH DES BLOCS · ${dayLong.toLocaleUpperCase('fr-FR')}`,
      big: gain ? `${subject} ${n > 1 ? 'ONT' : 'A'} PRIS ${formatLoad(gain).toUpperCase()} KG` : `${subject}, ENSEMBLE`,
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
            <Animated.ScrollView
              {...revealScroll.scrollProps}
              fadingEdgeLength={SOFT_EDGE}
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              scrollEnabled={ready}
            >
              <ScrollRevealScope scroll={revealScroll}>
                {ready && (
                  <WipeReveal wipe={wipe}>
                    {!view || !intro ? (
                      <Text style={styles.empty}>Ajoute un bloc à ce jour de ton planning pour voir ses données ici.</Text>
                    ) : (
                      <ScrollRevealGroup>
                        <RevealBox index={0}>
                          <ChapterIntro kick={intro.kick} big={intro.big} lead={intro.lead} />
                          {n > 1 ? <BlockLegend blocks={blocks} /> : null}
                        </RevealBox>

                        {/* Des blocs de formes variées, comme le Profil (16/12/2026) : jamais deux formes pareilles à la suite. */}
                        <RevealBox index={1} style={styles.cardGap}>
                          <TotalCard view={view} />
                        </RevealBox>

                        {view.maxima.rows.length ? (
                          <RevealBox index={2} style={styles.tileGap}>
                            <KeyTiles view={view} n={n} />
                          </RevealBox>
                        ) : null}

                        <RevealBox index={3} style={styles.cardGap}>
                          <MaximaCard view={view} blocks={blocks} showAll={showAll} onToggle={() => setShowAll((v) => !v)} />
                        </RevealBox>

                        {view.body.hasSets ? (
                          <RevealBox index={4} style={styles.cardGap}>
                            <BodyCard view={view} blocks={blocks} />
                          </RevealBox>
                        ) : null}

                        {view.shares ? (
                          <RevealBox index={5} style={styles.cardGap}>
                            <SharesCard view={view} />
                          </RevealBox>
                        ) : null}

                        {view.weeks ? (
                          <RevealBox index={6} style={styles.cardGap}>
                            <WeeksCard view={view} n={n} dayLong={blocks[0].dayLong} />
                          </RevealBox>
                        ) : null}

                        <RevealBox index={7} style={styles.cardGap}>
                          <AdviceCard view={view} n={n} locked={adviceLocked} onLocked={() => deny(ADVICE_GATE)} />
                        </RevealBox>
                      </ScrollRevealGroup>
                    )}
                  </WipeReveal>
                )}
              </ScrollRevealScope>
            </Animated.ScrollView>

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

// Forme « Progression » du Profil : petit libellé, titre, gros chiffre + pastille, la courbe, une phrase courte.
function TotalCard({ view }) {
  const t = view.total;
  const words = view.totalWords;
  return (
    <BigCard>
      <CardHead label="Séance après séance" title="Le total de tes charges" />
      {words ? (
        <>
          <HeroNumber
            value={words.hero.toUpperCase()}
            accent={GOLD}
            right={
              words.gain ? (
                <DeltaPill text={words.gain} tone="up" caption={`depuis le ${dayWords(t.since)}`} />
              ) : words.loss ? (
                <DeltaPill text={words.loss} tone="down" caption={`depuis le ${dayWords(t.since)}`} />
              ) : t.kind === 'single' ? (
                <DeltaPill text="1ʳᵉ séance" tone="flat" />
              ) : null
            }
          />
          {t.kind === 'series' ? (
            <Measured height={196} style={styles.chart}>
              {(w) => <LinesBig geo={matchCurveGeometry(t.points, w, 196)} />}
            </Measured>
          ) : null}
          <ShortNote text={words.note.text} />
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

// Deux tuiles côte à côte (comme Série / Chronos du Profil) : la charge la plus lourde, les exercices suivis.
function KeyTiles({ view, n }) {
  const m = view.maxima;
  const count = view.total && view.total.kind !== 'empty' ? view.total.count : m.rows.length;
  return (
    <TilePair>
      <Tile label="Ton plus lourd" value={`${formatLoad(m.top.max)} kg`} sub={m.top.label} accent={GOLD} />
      <Tile label="Exercices suivis" value={String(count)} sub={n > 1 ? `dans tes ${n} blocs` : 'dans ton bloc'} dim />
    </TilePair>
  );
}

// Un titre HORS de la carte (comme « Progression » du Profil), puis la liste classée, sans gros chiffre répété
// (la charge la plus lourde est déjà dans la tuile au-dessus).
function MaximaCard({ view, blocks, showAll, onToggle }) {
  const m = view.maxima;
  const many = blocks.length > 1;
  const sub = many ? 'Tous tes blocs confondus' : null;
  if (!m.rows.length) {
    return (
      <View>
        <SectionTitle title="Tes maximums" sub={sub} />
        <BigCard>
          <Text style={styles.hint}>Dès la première séance notée, la charge la plus lourde de chaque exercice apparaît ici.</Text>
        </BigCard>
      </View>
    );
  }
  const rows = showAll ? m.rows : m.rows.slice(0, MAXIMA_SHOWN);
  const scale = m.top.max || 1;
  const nameOf = (id) => clean(blocks.find((b) => b.id === id)?.name);
  return (
    <View>
      <SectionTitle title="Tes maximums" right={`${m.rows.length} ${m.rows.length > 1 ? 'EXERCICES' : 'EXERCICE'}`} sub={sub} />
      <BigCard>
        <View style={styles.keysTop}>
          <Key color={DIM} label="Au départ" />
          <Key kind="sign" glyph="+" color={GREEN} label="Pris" hint="Ce que tu as pris" />
          <Key kind="sign" glyph="−" color={DOWN} label="Perdu" hint="Ce que tu as perdu" />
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
                  <View style={styles.maxDeltas}>
                    {r.bar.gain > 0 ? <Text style={styles.maxGain}>+{formatLoad(r.bar.gain)} kg</Text> : null}
                    {r.bar.drop > 0 ? <Text style={styles.maxDrop}>−{formatLoad(r.bar.drop)} kg</Text> : null}
                  </View>
                </View>
                <View style={styles.track}>
                  <View style={[styles.trackStart, { width: `${Math.max(2, (r.bar.base / scale) * 100)}%` }]} />
                  {r.bar.gain > 0 ? <View style={[styles.trackGain, { width: `${(r.bar.gain / scale) * 100}%` }]} /> : null}
                  {r.bar.drop > 0 ? <View style={[styles.trackDrop, { width: `${(r.bar.drop / scale) * 100}%` }]} /> : null}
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
    </View>
  );
}

// L'hexagone : un tracé par bloc (le 1ᵉʳ plein, le 2ᵉ en pointillé, les suivants en contour).
function MatchRadar({ geo, small = false }) {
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
        <Text
          key={i}
          style={[styles.radarLabel, small && styles.radarLabelSmall, { left: Number(l.left), top: Number(l.top), width: l.width, textAlign: l.align }]}
          numberOfLines={1}
        >
          {l.text}
        </Text>
      ))}
    </View>
  );
}

// Carte coupée en deux : le chiffre à gauche, l'hexagone à droite.
const SPLIT_H = 172;
const SPLIT_RADAR = { cy: 86, r: 50, labelW: 56 };
function BodyCard({ view, blocks }) {
  const body = view.body;
  const n = blocks.length;
  return (
    <BigCard>
      <View style={styles.split}>
        <View style={styles.splitLeft}>
          <Text style={styles.splitLabel}>{n > 1 ? `Ce que tes ${n} blocs travaillent` : 'Ce que ton bloc travaille'}</Text>
          <Text style={styles.splitValue} numberOfLines={1}>{`${body.worked}/${body.total}`}</Text>
          <Text style={styles.splitUnit}>GROUPES</Text>
        </View>
        <Measured height={SPLIT_H} style={styles.splitRight}>
          {(w) => <MatchRadar small geo={matchRadarGeometry(body.radar, w, SPLIT_H, SPLIT_RADAR)} />}
        </Measured>
      </View>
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

// La carte colorée (comme le bilan de saison du Profil) : la phrase en grand, puis l'anneau et les parts.
function SharesCard({ view }) {
  const s = view.shares;
  const segs = useMemo(() => ringSegments(220, s.ticks), [s.ticks]);
  const note = sharesNote(s);
  return (
    <ColorCard>
      <ColorTitle label="Chaque bloc, de son côté" text={note ? note.text : 'La part de chacun dans le total.'} />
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
    </ColorCard>
  );
}

// Forme « Ta semaine » du Profil : une pastille par semaine. Pleine = séance notée (plus haute quand plusieurs blocs
// l'ont été) ; pointillés = la semaine en cours, pas encore notée ; trait court = rien de noté.
const PILL_H = 72;
const pad2 = (x) => String(x).padStart(2, '0');
const weekPills = (w, n) => {
  const now = new Date();
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
  return Array.from({ length: w.weeks }, (_, k) => {
    const cells = w.rows.map((r) => r.cells[k]);
    const done = cells.filter((c) => c === 'done').length;
    const d = new Date(monday);
    d.setDate(d.getDate() - 7 * (w.weeks - 1 - k));
    const state = done > 0 ? 'done' : cells.includes('pending') ? 'pending' : cells.includes('miss') ? 'miss' : 'none';
    return { key: k, state, h: done > 0 ? Math.max(22, Math.round((PILL_H * done) / Math.max(1, n))) : 0, label: `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}`, last: k === w.weeks - 1 };
  });
};

function WeeksCard({ view, n, dayLong }) {
  const w = view.weeks;
  const note = weeksNote(w);
  const pills = useMemo(() => weekPills(w, n), [w, n]);
  const day = String(dayLong || '').toLocaleLowerCase('fr-FR');
  const showLabel = (p) => pills.length <= 6 || p.key === 0 || p.last;
  return (
    <BigCard>
      <View style={styles.weekHead}>
        <Text style={styles.weekTitle} numberOfLines={1}>
          {day ? `Tes ${day}s` : 'Tes semaines'}
        </Text>
        <Text style={styles.weekCount}>{`${w.done} sur ${w.possible}`}</Text>
      </View>
      <View style={styles.pills}>
        {pills.map((p) => (
          <View key={p.key} style={styles.pillCol}>
            {p.state === 'done' ? (
              <View style={[styles.pill, { height: p.h, backgroundColor: GOLD }]} />
            ) : p.state === 'pending' ? (
              <View style={[styles.pill, styles.pillPending]} />
            ) : (
              <View style={[styles.stub, p.state === 'none' && styles.stubNone]} />
            )}
          </View>
        ))}
      </View>
      <View style={styles.pillLabels}>
        {pills.map((p) => (
          <Text key={p.key} style={[styles.pillLabel, p.last && styles.pillLabelNow]} numberOfLines={1}>
            {showLabel(p) ? p.label : ''}
          </Text>
        ))}
      </View>
      <ShortNote text={note ? note.text : null} />
    </BigCard>
  );
}

// La citation (comme « Ce que je remarque » du Profil) : le premier conseil en grand, les autres dessous.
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
  if (!lines.length) {
    return (
      <BigCard>
        <CardHead title="Conseils" subtitle={subtitle} />
        <Text style={styles.hint}>Les conseils arrivent dès que tes blocs ont quelques séances notées.</Text>
        <Text style={styles.fine}>Conseil indicatif, pas un avis médical.</Text>
      </BigCard>
    );
  }
  return (
    <QuoteCard note={lines[0]} foot={`Conseil · ${subtitle.toLocaleLowerCase('fr-FR')}`}>
      {lines.length > 1 ? (
        <View style={styles.adviceRows}>
          {lines.slice(1).map((l, i) => (
            <ToneNote key={i} note={l} />
          ))}
        </View>
      ) : null}
      <Text style={styles.fine}>Conseil indicatif, pas un avis médical.</Text>
    </QuoteCard>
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
  maxDrop: { fontFamily: fonts.monoBold, fontSize: 12, color: DOWN },
  maxDeltas: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.06)', overflow: 'hidden', flexDirection: 'row' },
  trackStart: { height: 6, backgroundColor: DIM },
  trackGain: { height: 6, backgroundColor: GREEN },
  trackDrop: { height: 6, backgroundColor: DOWN },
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

  // Les semaines, en pastilles (forme « Ta semaine » du Profil)
  weekHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  weekTitle: { flexShrink: 1, fontFamily: fonts.sansSemibold, fontSize: 20, lineHeight: 26, color: '#FFFFFF', letterSpacing: -0.3 },
  weekCount: { fontFamily: fonts.sansSemibold, fontSize: 14, color: 'rgba(255,255,255,0.65)' },
  pills: { flexDirection: 'row', alignItems: 'flex-end', height: PILL_H, marginTop: 22, gap: 4 },
  pillCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  pill: { width: '100%', maxWidth: 28, borderRadius: 14 },
  pillPending: { height: 40, borderWidth: 1.5, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.45)' },
  stub: { width: '100%', maxWidth: 28, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.14)' },
  stubNone: { backgroundColor: 'rgba(255,255,255,0.06)' },
  pillLabels: { flexDirection: 'row', gap: 4, marginTop: 8 },
  pillLabel: { flex: 1, textAlign: 'center', fontFamily: fonts.monoRegular, fontSize: 9.5, color: 'rgba(255,255,255,0.45)' },
  pillLabelNow: { color: '#FFFFFF', fontFamily: fonts.monoBold },

  // Tuiles, liste classée, carte coupée en deux
  tileGap: { marginTop: 14 },
  keysTop: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  split: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  splitLeft: { width: 116 },
  splitLabel: { fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 19, color: INK.sub },
  splitValue: { marginTop: 10, fontFamily: fonts.display, fontSize: 54, lineHeight: 64, color: '#FFFFFF' },
  splitUnit: { marginTop: 2, fontFamily: fonts.monoBold, fontSize: 10, lineHeight: 13, letterSpacing: 2, color: INK.sub },
  splitRight: { flex: 1, minWidth: 0 },
  radarLabelSmall: { fontSize: 11, lineHeight: 14 },

  // Conseils
  adviceRows: { gap: 18, marginTop: 18 },
  locked: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md },
  lockedText: { flex: 1, fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 20, color: INK.note },
});
