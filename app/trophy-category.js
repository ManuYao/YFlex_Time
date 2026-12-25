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
import ModeStatsSheet from '../components/common/ModeStatsSheet';
import TrophyDetailSheet from '../components/common/TrophyDetailSheet';
import { SkeletonGroup, SkeletonBlock, SkeletonLayer } from '../components/common/Skeleton';
import ProfileTabs from '../components/screens/ProfileTabs';
import { PlatinumMedal, MedalGrid, MedalRow, ShelfTitle, MoreButton, CategorySecret, darkTint } from '../components/screens/TrophyShelf';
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
import { categorySide as categoryOf, getCategory } from '../lib/trophyCatalog';
import { computeProfileStats } from '../lib/profileStats';
import { SOFT_EDGE } from '../lib/softEdge';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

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
  // Fond teinté de la couleur de la catégorie (maquette : #1E140C en haut pour la Régularité).
  const accent = cat?.color || '#FFFFFF';
  const bg = useMemo(() => [darkTint(accent), '#0D0B0A', '#060606'], [accent]);

  return (
    <View style={styles.root}>
      <BlurTargetView ref={blurTargetRef} style={StyleSheet.absoluteFill}>
        <GradientBackground colors={bg} ambient>
          <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <View style={styles.topBar}>
              <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
              <Text style={[styles.topTitle, { color: accent }]} numberOfLines={1}>
                {(cat ? cat.title : 'Trophées').toUpperCase()}
              </Text>
              <View style={styles.topSpacer} />
            </View>

            <View style={styles.body}>
              <AnimatedSoftScrollView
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
                            <PlatinumMedal
                              size={150}
                              progress={summary.total ? summary.got / summary.total : 0}
                              got={plat.unlocked}
                              label={`${summary.got}/${summary.total}`}
                            />
                            <Text style={styles.heroKicker}>PLATINE</Text>
                            <Text style={styles.heroSub}>
                              {plat.unlocked
                                ? 'Platine gagné : toute la catégorie est à toi.'
                                : `Gagne les ${summary.total} trophées ${categoryOf(catId)} pour l’obtenir.`}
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
                                <View style={[styles.block, styles.stack16]}>
                                  <ShelfTitle
                                    title="GAGNÉS"
                                    right={`${lists.earned.length} sur ${lists.earned.length + lists.coming.length}`}
                                  />
                                  <MedalGrid medals={earnedShown} onPress={open} />
                                  {earnedMore > 0 ? (
                                    <MoreButton
                                      label={opened ? 'Voir moins' : `Voir les ${earnedMore} autres`}
                                      onPress={() => setOpenedFor(opened ? null : shownTab)}
                                    />
                                  ) : null}
                                </View>
                              </RevealBox>
                            ) : null}

                            {lists.coming.length ? (
                              <RevealBox index={3}>
                                <View style={[styles.block, styles.stack10]}>
                                  <View style={styles.comingHead}>
                                    <ShelfTitle title="À VENIR" right={`${lists.coming.length}`} />
                                  </View>
                                  {lists.coming.map((m) => (
                                    <MedalRow key={m.key} medal={m} onPress={open} />
                                  ))}
                                </View>
                              </RevealBox>
                            ) : null}

                            {!lists.earned.length && !lists.coming.length ? (
                              <Text style={styles.empty}>Aucun trophée de ce niveau dans cette catégorie.</Text>
                            ) : null}

                            {lists.secrets.map((m, i) => (
                              <RevealBox key={m.key} index={4 + i}>
                                <View style={styles.block}>
                                  <CategorySecret medal={m} onPress={open} />
                                </View>
                              </RevealBox>
                            ))}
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
              </AnimatedSoftScrollView>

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
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 4,
  },
  topSpacer: { width: 44 },
  body: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 32 },

  hero: { alignItems: 'center', gap: 10, paddingTop: 4 },
  heroKicker: {
    marginTop: 6,
    fontFamily: fonts.sansExtraBold,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 3.5,
    color: 'rgba(255,255,255,0.86)',
  },
  heroSub: {
    maxWidth: 280,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
  },
  tabs: { marginTop: 28 },
  block: { marginTop: 28 },
  stack16: { gap: 16 },
  stack10: { gap: 10 },
  comingHead: { marginBottom: 6 },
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
