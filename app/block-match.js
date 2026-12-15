import { memo, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppIcon from '../components/common/AppIcon';
import BodyMap from '../components/common/BodyMap';
import BottomSheet from '../components/common/BottomSheet';
import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PressTap from '../components/common/PressTap';
import Reveal from '../components/common/Reveal';
import WipeReveal from '../components/common/WipeReveal';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../components/common/Skeleton';
import { SoftFill } from '../components/common/SoftSurface';
import { haptic } from '../hooks/useHaptic';
import { usePremiumGate } from '../hooks/usePremiumGate';
import { useScreenReady } from '../hooks/useScreenReady';
import { loadBlockLoads } from '../lib/blockLoads';
import { ensureBlockLoadsBackfilled } from '../lib/blockLoadsBackfill';
import { indexSeries } from '../lib/blockCardShape';
import {
  bodyRows,
  coverage,
  joinWords,
  listMatchBlocks,
  litGroups,
  pickPair,
  progressRounds,
  progressStats,
  scoreOf,
  shortGroupName,
  swapIn,
  verdictText,
  volumeRounds,
  volumeStats,
} from '../lib/blockMatchShape';
import { GOLD } from '../lib/buttonTokens';
import { getCategory } from '../lib/exercises';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { DAYS, loadPlanning } from '../lib/planning';
import { SOFT_EDGE, SOFT_EDGE_SHEET } from '../lib/softEdge';
import { SURFACE_HIGHLIGHT } from '../lib/softSurface';
import { SPACE } from '../lib/spacing';

// Porte Premium de la progression : la même que la courbe d'un bloc et celle du Profil (lib/premiumFeatures.js).
const PROGRESS_GATE = 'stats.progression';
const NO_INDEX = new Map();
// Hauteur d'une silhouette (face ou dos) : deux par bloc, côte à côte.
const BODY_H = 118;

// Couleur d'un côté : celle du groupe le plus présent dans le bloc (texte clair du groupe), blanc sinon. Deux blocs
// du même groupe : le second passe en blanc pour qu'on distingue toujours les deux côtés.
const sideColors = (a, b) => {
  const ca = a?.accent ? getCategory(a.accent).text : '#FFFFFF';
  let cb = b?.accent ? getCategory(b.accent).text : '#FFFFFF';
  if (cb === ca) cb = ca === '#FFFFFF' ? '#BDBDC6' : '#FFFFFF';
  return [ca, cb];
};

/**
 * « Match des blocs » (demande du 15/12/2026) : deux blocs du Planning face à face, comme une affiche de match.
 * Ouverte par la carte « Match » sous les blocs du Planning (à partir de 2 blocs). Un toucher sur un nom change
 * le bloc. Trois chapitres empilés, sans cases dans des cases : le corps, la progression (Premium), le volume.
 * Chaque ligne comparée est une manche ; le score en haut les additionne. Calculs : lib/blockMatchShape.js (pur).
 *
 * Données LOCALES seulement (Planning + charges par bloc) : rien n'est envoyé. Un non-Premium ne lit même pas
 * les charges (comme la fiche d'un bloc).
 */
export default function BlockMatch() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const params = useLocalSearchParams();
  const { locked, deny, loaded: premiumLoaded } = usePremiumGate();
  const progressLocked = locked(PROGRESS_GATE);

  const [planning, setPlanning] = useState(null);
  const [index, setIndex] = useState(NO_INDEX);
  const [loadsRead, setLoadsRead] = useState(false);
  const [pair, setPair] = useState(null);
  const [picker, setPicker] = useState(null); // côté en cours de choix : 0, 1 ou null

  useEffect(() => {
    let cancelled = false;
    loadPlanning().then((p) => {
      if (!cancelled) setPlanning(p);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!premiumLoaded || progressLocked) return undefined;
    let cancelled = false;
    ensureBlockLoadsBackfilled()
      .then(loadBlockLoads)
      .then((rows) => {
        if (cancelled) return;
        setIndex(indexSeries(rows));
        setLoadsRead(true);
      });
    return () => {
      cancelled = true;
    };
  }, [premiumLoaded, progressLocked]);

  const list = useMemo(() => (planning ? listMatchBlocks(planning, DAYS) : []), [planning]);
  useEffect(() => {
    if (!planning) return;
    setPair((cur) => cur || pickPair(list, { a: params.a, b: params.b, dayKey: params.day }));
  }, [planning, list]);

  const dataLoaded = !!planning && premiumLoaded && (progressLocked || loadsRead);
  const { ready, skeletonGone, wipe } = useScreenReady({ dataReady: dataLoaded });

  const blockA = pair ? list.find((x) => x.id === pair[0]) : null;
  const blockB = pair ? list.find((x) => x.id === pair[1]) : null;
  const both = !!blockA && !!blockB;

  const match = useMemo(() => {
    if (!both) return null;
    const vRounds = volumeRounds(volumeStats(blockA.tags), volumeStats(blockB.tags));
    const pa = progressLocked ? null : progressStats(blockA.tags, index, blockA.id);
    const pb = progressLocked ? null : progressStats(blockB.tags, index, blockB.id);
    const pRounds = pa && pb ? progressRounds(pa, pb) : [];
    return {
      body: bodyRows(blockA.tags, blockB.tags),
      litA: litGroups(blockA.tags),
      litB: litGroups(blockB.tags),
      cover: coverage(blockA.tags, blockB.tags),
      vRounds,
      pRounds,
      hasProgress: !!(pa && pb && (pa.sessions > 0 || pb.sessions > 0)),
      score: scoreOf([...vRounds, ...pRounds]),
    };
  }, [both, blockA, blockB, index, progressLocked]);

  const [colorA, colorB] = sideColors(blockA, blockB);

  const openPicker = (side) => setPicker(side);

  return (
    <View style={styles.root}>
      <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
        <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.topBar}>
            <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
            <Text style={styles.topTitle}>Match des blocs</Text>
            <View style={styles.topSpacer} />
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
                  {!match ? (
                    <Text style={styles.empty}>
                      Il faut au moins deux blocs dans ton planning pour lancer un match.
                    </Text>
                  ) : (
                    <>
                      <Reveal index={0}>
                        <Hero
                          a={blockA}
                          b={blockB}
                          colorA={colorA}
                          colorB={colorB}
                          score={match.score}
                          onPick={openPicker}
                        />
                      </Reveal>

                      <Reveal index={1} style={styles.section}>
                        <SectionTitle icon="dumbbell" text="LE CORPS" />
                        <BodySection match={match} colorA={colorA} colorB={colorB} />
                      </Reveal>

                      <Reveal index={2} style={styles.section}>
                        <SectionTitle icon="trend" text="LA PROGRESSION" premium={progressLocked} />
                        {progressLocked ? (
                          <PressTap
                            onPress={() => deny(PROGRESS_GATE)}
                            tapScale={0.98}
                            accessibilityLabel="Progression des charges : Premium"
                            style={styles.locked}
                          >
                            <SoftFill level={1} />
                            <AppIcon name="crown" size={18} color={GOLD} />
                            <Text style={styles.lockedText}>
                              Séances, charges qui montent, plus belle hausse : la progression de tes deux blocs face à face.
                            </Text>
                          </PressTap>
                        ) : match.hasProgress ? (
                          <Rounds rounds={match.pRounds} colorA={colorA} colorB={colorB} />
                        ) : (
                          <Text style={styles.hint}>
                            Lance ces blocs en MIX depuis le Planning : chaque séance est notée, et le match commence.
                          </Text>
                        )}
                      </Reveal>

                      <Reveal index={3} style={styles.section}>
                        <SectionTitle icon="chart" text="LE VOLUME PRÉVU" />
                        <Rounds rounds={match.vRounds} colorA={colorA} colorB={colorB} />
                        <Text style={styles.footnote}>Chaque ligne gagnée compte pour une manche.</Text>
                      </Reveal>
                    </>
                  )}
                </WipeReveal>
              )}
            </ScrollView>

            {!skeletonGone && (
              <SkeletonLayer wipe={wipe} style={styles.skeletonLayer}>
                <SkeletonGroup style={styles.skeleton}>
                  <SkeletonBlock height={232} radius={26} />
                  <SkeletonBlock height={16} width={120} radius={8} style={styles.skeletonTitle} />
                  <SkeletonBlock height={BODY_H} radius={20} style={styles.skeletonGap} />
                  <SkeletonBlock height={120} radius={20} style={styles.skeletonGap} />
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
              list={list}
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

/* ------------------------------------------------------------------ morceaux -- */

function SectionTitle({ icon, text, premium = false }) {
  return (
    <View style={styles.sectionTitleRow}>
      <AppIcon name={icon} size={14} color="rgba(255,255,255,0.55)" />
      <Text style={styles.sectionTitle}>{text}</Text>
      {premium ? <AppIcon name="crown" size={12} color={GOLD} /> : null}
    </View>
  );
}

// L'affiche : les deux noms face à face, « VS » au milieu, puis le score en très grand.
function Hero({ a, b, colorA, colorB, score, onPick }) {
  const leadA = score.a > score.b;
  const leadB = score.b > score.a;
  return (
    <View style={styles.hero}>
      <SoftFill level={2} />
      <Text style={styles.heroKicker}>MATCH</Text>
      <View style={styles.versus}>
        <SidePick block={a} color={colorA} onPress={() => onPick(0)} />
        <Text style={styles.vs}>VS</Text>
        <SidePick block={b} color={colorB} align="right" onPress={() => onPick(1)} />
      </View>
      <View style={styles.scoreRow}>
        <Text style={[styles.scoreDigit, { color: colorA }, leadB && styles.dim]}>{score.a}</Text>
        <Text style={styles.scoreDash}>–</Text>
        <Text style={[styles.scoreDigit, { color: colorB }, leadA && styles.dim]}>{score.b}</Text>
      </View>
      <Text style={styles.verdict}>{verdictText(score, a.name, b.name)}</Text>
    </View>
  );
}

function SidePick({ block, color, align = 'left', onPress }) {
  const right = align === 'right';
  return (
    <PressTap
      onPress={onPress}
      onHapticIn={haptic.light}
      tapScale={0.97}
      accessibilityLabel={`${block.name}, ${block.dayLong}. Changer de bloc`}
      containerStyle={styles.sideWrap}
      style={[styles.side, right && styles.sideRight]}
    >
      <View style={[styles.sideDayRow, right && styles.rowReverse]}>
        <View style={[styles.sideDot, { backgroundColor: color }]} />
        <Text style={styles.sideDay} numberOfLines={1}>
          {block.dayLong.toUpperCase()}
        </Text>
      </View>
      <Text style={[styles.sideName, right && styles.textRight]} numberOfLines={2}>
        {block.name}
      </Text>
      <Text style={[styles.sideChange, right && styles.textRight]}>Changer ›</Text>
    </PressTap>
  );
}

// Deux silhouettes (face, dos) d'un bloc, ses groupes allumés. Rien ne se touche ici.
const BodyPair = memo(function BodyPair({ groups }) {
  return (
    <View style={styles.bodyPair} pointerEvents="none">
      <BodyMap side="front" height={BODY_H} selected={groups} />
      <BodyMap side="back" height={BODY_H} selected={groups} />
    </View>
  );
});

function BodySection({ match }) {
  if (!match.body.length) {
    return <Text style={styles.hint}>Ajoute des exercices à ces blocs pour voir les muscles travaillés.</Text>;
  }
  const { together, missing } = match.cover;
  const name = (id) => shortGroupName(id, getCategory(id).label);
  let sentence = '';
  if (together.length && !missing.length) sentence = 'À eux deux, ils couvrent tout le corps.';
  else if (together.length) sentence = `À eux deux : ${joinWords(together.map(name))}. Pas encore : ${joinWords(missing.map(name))}.`;
  return (
    <View>
      <View style={styles.bodies}>
        <BodyPair groups={match.litA} />
        <BodyPair groups={match.litB} />
      </View>

      <View style={styles.bars}>
        {match.body.map((r) => {
          const color = getCategory(r.id).color;
          return (
            <View key={r.id} style={styles.barRow}>
              <Text style={[styles.barValue, styles.textLeft, !r.a && styles.barValueOff]}>{r.a || '·'}</Text>
              <View style={styles.barHalf}>
                {r.a > 0 && <View style={[styles.barFill, styles.barFillLeft, { width: `${r.shareA * 100}%`, backgroundColor: color }]} />}
              </View>
              <Text style={styles.barLabel} numberOfLines={1}>
                {name(r.id)}
              </Text>
              <View style={styles.barHalf}>
                {r.b > 0 && <View style={[styles.barFill, { width: `${r.shareB * 100}%`, backgroundColor: color }]} />}
              </View>
              <Text style={[styles.barValue, styles.textRight, !r.b && styles.barValueOff]}>{r.b || '·'}</Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.barCaption}>séries par groupe</Text>

      {sentence ? <Text style={styles.sentence}>{sentence}</Text> : null}
    </View>
  );
}

// Les manches : la valeur de gauche, le nom de la ligne au milieu, la valeur de droite. Le côté qui gagne reste
// plein, avec un petit trait de sa couleur dessous ; l'autre est seulement plus discret.
function Rounds({ rounds, colorA, colorB }) {
  return (
    <View style={styles.rounds}>
      {rounds.map((r) => (
        <View key={r.id} style={styles.round}>
          <RoundSide text={r.aText} sub={r.aSub} win={r.winner === 'a'} lose={r.winner === 'b'} color={colorA} />
          <Text style={styles.roundLabel} numberOfLines={2}>
            {r.label}
          </Text>
          <RoundSide text={r.bText} sub={r.bSub} win={r.winner === 'b'} lose={r.winner === 'a'} color={colorB} right />
        </View>
      ))}
    </View>
  );
}

function RoundSide({ text, sub, win, lose, color, right = false }) {
  return (
    <View style={[styles.roundSide, right && styles.roundSideRight]}>
      {/* Texte en flux normal dans une colonne de taille fixe : la réduction automatique y est sûre (piège n° 11). */}
      <Text style={[styles.roundValue, lose && styles.dim]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {text}
      </Text>
      {sub ? (
        <Text style={[styles.roundSub, right && styles.textRight, lose && styles.dim]} numberOfLines={1}>
          {sub}
        </Text>
      ) : null}
      <View style={[styles.winMark, { backgroundColor: color }, !win && styles.winMarkOff]} />
    </View>
  );
}

// La feuille pour changer un des deux blocs : tous les blocs vivants, dans l'ordre de la semaine.
function PickerList({ list, side, pair, onPick }) {
  const other = pair[side === 0 ? 1 : 0];
  return (
    <View>
      <Text style={styles.sheetKicker}>{side === 0 ? 'BLOC DE GAUCHE' : 'BLOC DE DROITE'}</Text>
      <Text style={styles.sheetTitle}>Choisir un bloc</Text>
      <ScrollView
        style={styles.sheetList}
        showsVerticalScrollIndicator={false}
        fadingEdgeLength={SOFT_EDGE_SHEET}
        nestedScrollEnabled
      >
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
              <View style={[styles.sideDot, { backgroundColor: color }]} />
              <View style={styles.pickText}>
                <Text style={[styles.pickName, active && styles.pickNameActive]} numberOfLines={1}>
                  {b.name}
                </Text>
                <Text style={styles.pickDay}>
                  {b.dayLong}
                  {b.id === other ? ' · en face' : ''}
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.lg,
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  // Même largeur que le bouton retour : le titre reste centré.
  topSpacer: { width: 44 },
  body: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 24, paddingBottom: SPACE.xxxl },
  skeletonLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  skeleton: { paddingHorizontal: 24 },
  skeletonTitle: { marginTop: SPACE.xxl },
  skeletonGap: { marginTop: SPACE.lg },
  empty: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    paddingVertical: SPACE.xxxl,
  },

  // Entre deux chapitres : beaucoup d'air (la page respire comme le Profil).
  section: { marginTop: SPACE.xxxl },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm, marginBottom: SPACE.xl },
  sectionTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.60)',
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.60)',
  },
  dim: { opacity: 0.4 },
  textLeft: { textAlign: 'left' },
  textRight: { textAlign: 'right' },
  rowReverse: { flexDirection: 'row-reverse' },

  // L'affiche
  hero: {
    borderRadius: 26,
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.xl,
    paddingBottom: SPACE.xxl,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  heroKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 4,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
  },
  versus: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACE.lg,
    gap: SPACE.md,
  },
  sideWrap: { flex: 1, minWidth: 0 },
  side: { paddingVertical: SPACE.xs },
  sideRight: { alignItems: 'flex-end' },
  sideDayRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  sideDot: { width: 8, height: 8, borderRadius: 4 },
  sideDay: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.5,
    color: 'rgba(255,255,255,0.55)',
  },
  sideName: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.4,
    color: '#FFFFFF',
    marginTop: SPACE.sm,
  },
  sideChange: {
    fontFamily: fonts.sansBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
    marginTop: SPACE.sm,
  },
  vs: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 31,
    color: 'rgba(255,255,255,0.35)',
  },
  scoreRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACE.lg,
    marginTop: SPACE.xl,
  },
  // Police des chiffres : lineHeight × 1,18 (piège n° 15).
  scoreDigit: {
    fontFamily: fonts.display,
    fontSize: 72,
    lineHeight: 85,
    minWidth: 48,
    textAlign: 'center',
  },
  scoreDash: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 48,
    color: 'rgba(255,255,255,0.30)',
  },
  verdict: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
    marginTop: SPACE.xs,
  },

  // Le corps
  bodies: { flexDirection: 'row', justifyContent: 'space-between' },
  bodyPair: { flexDirection: 'row', gap: SPACE.xs },
  bars: { marginTop: SPACE.xxl, gap: SPACE.lg },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.sm },
  barValue: {
    width: 24,
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  barValueOff: { color: 'rgba(255,255,255,0.25)' },
  barHalf: {
    flex: 1,
    height: 10,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.06)',
    overflow: 'hidden',
  },
  barFill: { height: 10, borderRadius: 5 },
  barFillLeft: { alignSelf: 'flex-end' },
  barLabel: {
    width: 72,
    fontFamily: fonts.sansSemibold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
  },
  barCaption: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.40)',
    textAlign: 'center',
    marginTop: SPACE.md,
  },
  sentence: {
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.70)',
    marginTop: SPACE.xl,
  },

  // Les manches
  rounds: { gap: SPACE.xl },
  round: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.md },
  roundSide: { flex: 1, minWidth: 0 },
  roundSideRight: { alignItems: 'flex-end' },
  roundValue: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    color: '#FFFFFF',
  },
  roundSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.50)',
    marginTop: 2,
  },
  winMark: { width: 18, height: 3, borderRadius: 2, marginTop: SPACE.sm },
  winMarkOff: { opacity: 0 },
  roundLabel: {
    width: 104,
    fontFamily: fonts.sansSemibold,
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.55)',
    textAlign: 'center',
    paddingTop: 10,
  },
  footnote: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.40)',
    textAlign: 'center',
    marginTop: SPACE.xxl,
  },

  // Progression verrouillée
  locked: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    padding: SPACE.xl,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  lockedText: {
    flex: 1,
    fontFamily: fonts.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.75)',
  },

  // Feuille de choix
  sheetKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: 6,
  },
  sheetTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
    marginBottom: SPACE.lg,
  },
  sheetList: { maxHeight: 420 },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingVertical: SPACE.md,
    minHeight: 56,
  },
  pickText: { flex: 1, minWidth: 0 },
  pickName: {
    fontFamily: fonts.sansSemibold,
    fontSize: 16,
    color: 'rgba(255,255,255,0.85)',
  },
  pickNameActive: { color: '#FFFFFF', fontFamily: fonts.sansBold },
  pickDay: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
    marginTop: 2,
  },
});
