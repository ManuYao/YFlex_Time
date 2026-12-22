import { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { BlurTargetView } from 'expo-blur';
import WipeReveal from '../components/common/WipeReveal';
import RevealBox from '../components/common/RevealBox';
import { ScrollRevealGroup, ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import TrophyBadge from '../components/common/TrophyBadge';
import ModeStatsSheet from '../components/common/ModeStatsSheet';
import TrophyDetailSheet from '../components/common/TrophyDetailSheet';
import { SkeletonGroup, SkeletonBlock, SkeletonLayer } from '../components/common/Skeleton';
import ProfileTabs from '../components/screens/ProfileTabs';
import { MetalRing, MedalTile, MedalRow, metalColor } from '../components/screens/TrophyShelf';
import { BigCard, SectionTitle } from '../components/screens/AnalysisKit';
import { useTimers } from '../contexts/TimersContext';
import { usePremium } from '../hooks/usePremium';
import { useScreenReady } from '../hooks/useScreenReady';
import useTabSwap from '../hooks/useTabSwap';
import { haptic } from '../hooks/useHaptic';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { loadHistory } from '../lib/history';
import { loadTrophyEvaluation } from '../lib/trophyLoader';
import { platinumMedal } from '../lib/trophies';
import { getCategory, getTrophy } from '../lib/trophyCatalog';
import { computeProfileStats } from '../lib/profileStats';
import { SOFT_EDGE } from '../lib/softEdge';

/**
 * Écran d'une catégorie de trophées (refonte du 22/12/2026, maquette validée) : le platine de la
 * catégorie dans le grand anneau (le seul de l'écran), puis les rubriques Tout / Bronze / Argent / Or
 * (le même geste que le Profil : ProfileTabs + useTabSwap), les trophées GAGNÉS en grille (3, puis
 * « Voir les autres »), ceux À VENIR avec leur avancée, et le secret de la catégorie avec son indice.
 */
const TABS = [
  { id: 'all', label: 'Tout' },
  { id: 'bronze', label: 'Bronze' },
  { id: 'argent', label: 'Argent' },
  { id: 'or', label: 'Or' },
];
const FIRST_EARNED = 3;
const PER_ROW = 3;

function TrophyCategory() {
  const router = useRouter();
  const { id } = useLocalSearchParams();
  const catId = Array.isArray(id) ? id[0] : id;
  const cat = getCategory(catId);
  const revealScroll = useScrollReveal();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const { timers } = useTimers();
  const { isPremium, loaded: premiumLoaded } = usePremium();
  const blurTargetRef = useRef(null);

  const [data, setData] = useState(null);
  const [detail, setDetail] = useState(null);
  const [modeId, setModeId] = useState(null);
  const [tab, setTab] = useState('all');
  const swap = useTabSwap(tab);
  // « Voir les autres » : un seul niveau de dépliage, refermé quand on change de rubrique.
  const [openedFor, setOpenedFor] = useState(null);

  const { ready, skeletonGone, wipe } = useScreenReady({ dataReady: !!data, softReady: premiumLoaded });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const sessions = await loadHistory();
        const evaluation = await loadTrophyEvaluation({ sessions });
        if (!cancelled) setData({ evaluation, sessions });
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const summary = useMemo(() => data?.evaluation.categories.find((c) => c.id === catId) || null, [data, catId]);
  const mine = useMemo(() => (data ? data.evaluation.medals.filter((m) => m.category === catId) : []), [data, catId]);
  const plat = useMemo(() => (summary ? platinumMedal(summary) : null), [summary]);

  const shownTab = swap.shown;
  const lists = useMemo(() => {
    const main = mine.filter((m) => !m.secret && (shownTab === 'all' || m.metal === shownTab));
    const earned = main.filter((m) => m.unlocked).sort((a, b) => (Number(b.at) || 0) - (Number(a.at) || 0));
    // À venir : le plus avancé d'abord.
    const coming = main.filter((m) => !m.unlocked).sort((a, b) => (b.progress || 0) - (a.progress || 0));
    return { earned, coming, secrets: shownTab === 'all' ? mine.filter((m) => m.secret) : [] };
  }, [mine, shownTab]);

  const modeStats = useMemo(() => (modeId && data ? computeProfileStats(data.sessions, timers) : null), [modeId, data, timers]);
  const modeTimer = modeId ? timers.find((t) => t.id === modeId) : null;

  const open = useCallback((medal) => {
    const state = medal.state;
    if (state.def?.mode) {
      setModeId(state.def.mode);
      return;
    }
    setDetail({ state, tierIndex: state.kind === 'tier' ? medal.tierIndex : null });
  }, []);

  const opened = openedFor === shownTab;
  const earnedShown = opened ? lists.earned : lists.earned.slice(0, FIRST_EARNED);
  const earnedMore = lists.earned.length - FIRST_EARNED;
  const rows = [];
  for (let i = 0; i < earnedShown.length; i += PER_ROW) rows.push(earnedShown.slice(i, i + PER_ROW));

  const platDef = plat ? getTrophy(plat.id) : null;
  const ringValues = useMemo(
    () => (summary ? [summary.byMetal.bronze, summary.byMetal.argent, summary.byMetal.or, 0] : [0, 0, 0, 0]),
    [summary]
  );

  return (
    <View style={styles.root}>
      <BlurTargetView ref={blurTargetRef} style={StyleSheet.absoluteFill}>
        <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
          <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <View style={styles.topBar}>
              <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
              <Text style={styles.topTitle} numberOfLines={1}>
                {cat ? cat.title : 'Trophées'}
              </Text>
              <View style={styles.topSpacer} />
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
                  {ready && summary && plat ? (
                    <WipeReveal wipe={wipe}>
                      <ScrollRevealGroup>
                        <RevealBox index={0}>
                          <View style={styles.hero}>
                            <MetalRing size={210} values={ringValues} total={summary.total}>
                              <TrophyBadge
                                art={platDef?.art}
                                metal="platine"
                                locked={!plat.unlocked}
                                size={124}
                                glow={plat.unlocked}
                              />
                            </MetalRing>
                            <Text style={styles.heroCount}>
                              {summary.got} / {summary.total}
                            </Text>
                            <Text style={styles.heroSub}>
                              {plat.unlocked
                                ? 'Platine gagné : toute la catégorie est à toi.'
                                : summary.total - summary.got === 1
                                  ? 'Plus qu’un trophée pour le platine.'
                                  : `Plus que ${summary.total - summary.got} trophées pour le platine.`}
                            </Text>
                          </View>
                        </RevealBox>

                        <RevealBox index={1}>
                          <View style={styles.tabs}>
                            <ProfileTabs tabs={TABS} value={tab} onChange={setTab} />
                          </View>
                        </RevealBox>

                        <View>
                          <WipeReveal wipe={swap.wipe} armed={swap.armed} fade={swap.fade}>
                            {lists.earned.length ? (
                              <RevealBox index={2}>
                                <View style={styles.block}>
                                  <SectionTitle title="Gagnés" right={`${lists.earned.length}`} />
                                  <BigCard style={styles.gridCard}>
                                    {rows.map((row, r) => (
                                      <View key={r} style={styles.gridRow}>
                                        {row.map((m) => (
                                          <MedalTile key={m.key} medal={m} onPress={open} />
                                        ))}
                                        {row.length < PER_ROW
                                          ? Array.from({ length: PER_ROW - row.length }).map((_, i) => (
                                              <View key={`gap${i}`} style={styles.gridGap} />
                                            ))
                                          : null}
                                      </View>
                                    ))}
                                  </BigCard>
                                  {earnedMore > 0 ? (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      label={opened ? 'Voir moins' : `Voir les ${earnedMore} autres`}
                                      haptic={haptic.light}
                                      onPress={() => setOpenedFor(opened ? null : shownTab)}
                                      style={styles.moreBtn}
                                    />
                                  ) : null}
                                </View>
                              </RevealBox>
                            ) : null}

                            {lists.coming.length ? (
                              <RevealBox index={3}>
                                <View style={styles.block}>
                                  <SectionTitle title="À venir" right={`${lists.coming.length}`} />
                                  <BigCard style={styles.rowsCard}>
                                    {lists.coming.map((m, i) => (
                                      <MedalRow key={m.key} medal={m} onPress={open} divider={i > 0} />
                                    ))}
                                  </BigCard>
                                </View>
                              </RevealBox>
                            ) : null}

                            {!lists.earned.length && !lists.coming.length ? (
                              <Text style={styles.empty}>Aucun trophée de ce niveau dans cette catégorie.</Text>
                            ) : null}

                            {lists.secrets.length ? (
                              <RevealBox index={4}>
                                <View style={styles.block}>
                                  <SectionTitle title="Secret" sub="Il ne compte pas pour le platine." />
                                  <BigCard style={styles.rowsCard}>
                                    {lists.secrets.map((m, i) => (
                                      <MedalRow key={m.key} medal={m} onPress={open} divider={i > 0} />
                                    ))}
                                  </BigCard>
                                </View>
                              </RevealBox>
                            ) : null}
                          </WipeReveal>
                          {swap.swapping && (
                            <SkeletonLayer wipe={swap.wipe} show={swap.show} style={styles.tabSkeleton}>
                              <SkeletonGroup>
                                <SkeletonBlock height={28} width={140} radius={8} style={styles.skeletonGap} />
                                <SkeletonBlock height={150} radius={28} style={styles.skeletonGapSmall} />
                              </SkeletonGroup>
                            </SkeletonLayer>
                          )}
                        </View>
                      </ScrollRevealGroup>
                    </WipeReveal>
                  ) : null}
                  {ready && !summary ? <Text style={styles.empty}>Cette catégorie n’existe pas.</Text> : null}
                </ScrollRevealScope>
              </Animated.ScrollView>

              {!skeletonGone && (
                <SkeletonLayer wipe={wipe} style={styles.skeletonLayer}>
                  <SkeletonGroup style={styles.skeleton}>
                    <View style={styles.skeletonHero}>
                      <SkeletonBlock width={210} height={210} radius={105} />
                    </View>
                    <SkeletonBlock height={44} radius={22} style={styles.skeletonGap} />
                    <SkeletonBlock height={200} radius={28} style={styles.skeletonGap} />
                  </SkeletonGroup>
                </SkeletonLayer>
              )}
            </View>
          </View>
        </GradientBackground>
      </BlurTargetView>

      {detail && (
        <TrophyDetailSheet
          screenH={screenH}
          state={detail.state}
          tierIndex={detail.tierIndex}
          isPremium={isPremium}
          onClose={() => setDetail(null)}
        />
      )}
      {modeTimer && modeStats && (
        <ModeStatsSheet
          timer={modeTimer}
          stats={{
            count: modeStats.badgeCounts?.[modeTimer.id] ?? 0,
            totalSeconds: modeStats.modeSeconds?.[modeTimer.id] ?? 0,
            timeLabel: modeStats.modeTimeLabels?.[modeTimer.id] ?? '0min',
          }}
          screenH={screenH}
          blurTargetRef={blurTargetRef}
          onClose={() => setModeId(null)}
        />
      )}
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
    paddingTop: 12,
    paddingBottom: 16,
  },
  topTitle: {
    flexShrink: 1,
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  topSpacer: { width: 44 },
  body: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 32 },

  hero: { alignItems: 'center', paddingTop: 4 },
  heroCount: { marginTop: 14, fontFamily: fonts.display, fontSize: 34, lineHeight: 40, color: metalColor('platine') },
  heroSub: {
    marginTop: 2,
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.6)',
    textAlign: 'center',
  },
  tabs: { marginTop: 24 },
  block: { marginTop: 32 },
  gridCard: { paddingVertical: 10, gap: 10 },
  gridRow: { flexDirection: 'row', gap: 8 },
  gridGap: { flex: 1 },
  rowsCard: { paddingVertical: 4 },
  moreBtn: { alignSelf: 'center', marginTop: 12 },
  empty: {
    marginTop: 32,
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.5)',
    textAlign: 'center',
  },
  tabSkeleton: { position: 'absolute', top: 0, left: 0, right: 0 },

  skeletonLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  skeleton: { paddingHorizontal: 20 },
  skeletonHero: { alignItems: 'center', paddingTop: 4 },
  skeletonGap: { marginTop: 24 },
  skeletonGapSmall: { marginTop: 12 },
});

export default TrophyCategory;
