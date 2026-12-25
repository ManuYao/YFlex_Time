import { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { BlurTargetView } from 'expo-blur';
import WipeReveal from '../components/common/WipeReveal';
import RevealBox from '../components/common/RevealBox';
import { ScrollRevealGroup, ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import ModeStatsSheet from '../components/common/ModeStatsSheet';
import TrophyDetailSheet from '../components/common/TrophyDetailSheet';
import { SkeletonGroup, SkeletonBlock, SkeletonLayer } from '../components/common/Skeleton';
import {
  MetalRing,
  RingCount,
  MetalCounts,
  ClosestCard,
  RecentRow,
  CategoryRow,
  SecretsCard,
  ShelfTitle,
  MoreButton,
} from '../components/screens/TrophyShelf';
import { useTimers } from '../contexts/TimersContext';
import { usePremium } from '../hooks/usePremium';
import { useScreenReady } from '../hooks/useScreenReady';
import { haptic } from '../hooks/useHaptic';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { loadHistory } from '../lib/history';
import { loadTrophyEvaluation } from '../lib/trophyLoader';
import { closestMedal, recentMedals } from '../lib/trophies';
import { computeProfileStats } from '../lib/profileStats';
import { SOFT_EDGE } from '../lib/softEdge';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

/**
 * Page « Trophées » (refonte du 22/12/2026, maquette validée par l'utilisateur) : le grand anneau
 * (le seul de l'écran), combien de chaque métal, le trophée le plus proche, les derniers gagnés, puis
 * les catégories (4, puis « Voir les autres ») et la carte des secrets. Toucher une catégorie ouvre
 * son écran (app/trophy-category.js). Tout est calculé par lib/trophies.js à partir de l'historique.
 *
 * Quatre niveaux : chaque trophée a SON niveau (Bronze facile, Argent intermédiaire, Or difficile),
 * le Platine d'une catégorie demande tous ses trophées. Les cinq modes ouvrent leur panneau de stats.
 */
const FIRST_CATEGORIES = 4;

function Trophies() {
  const router = useRouter();
  const revealScroll = useScrollReveal();
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  const { timers } = useTimers();
  const { isPremium, loaded: premiumLoaded } = usePremium();
  const blurTargetRef = useRef(null);

  const [data, setData] = useState(null); // { evaluation, sessions, now }
  const [detail, setDetail] = useState(null); // { state, tierIndex }
  const [modeId, setModeId] = useState(null);
  // Les catégories : 4 d'abord, puis « Voir les autres » (réponse de l'utilisateur, 22/12/2026).
  const [allCats, setAllCats] = useState(false);

  const { ready, skeletonGone, wipe } = useScreenReady({
    dataReady: !!data,
    softReady: premiumLoaded,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const sessions = await loadHistory();
        const evaluation = await loadTrophyEvaluation({ sessions });
        if (!cancelled) setData({ evaluation, sessions, now: Date.now() });
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  const evaluation = data?.evaluation;
  const closest = useMemo(() => (evaluation ? closestMedal(evaluation.medals) : null), [evaluation]);
  const recent = useMemo(() => (evaluation ? recentMedals(evaluation, 3) : []), [evaluation]);
  const secrets = useMemo(() => (evaluation ? evaluation.medals.filter((m) => m.secret) : []), [evaluation]);
  const ringValues = useMemo(
    () =>
      evaluation
        ? [evaluation.metalCounts.bronze, evaluation.metalCounts.argent, evaluation.metalCounts.or, evaluation.metalCounts.platine]
        : [0, 0, 0, 0],
    [evaluation]
  );

  // Les cinq modes gardent leur panneau de stats (séances, temps, « Comment ça marche ? »).
  const modeStats = useMemo(
    () => (modeId && data ? computeProfileStats(data.sessions, timers) : null),
    [modeId, data, timers]
  );
  const modeTimer = modeId ? timers.find((t) => t.id === modeId) : null;

  const open = useCallback((medal) => {
    const state = medal.state;
    if (state.def.mode) {
      setModeId(state.def.mode);
      return;
    }
    setDetail({ state, tierIndex: state.kind === 'tier' ? medal.tierIndex : null });
  }, []);
  const openCategory = useCallback(
    (summary) => router.push({ pathname: '/trophy-category', params: { id: summary.id } }),
    [router]
  );

  const complete = !!evaluation && evaluation.grandUnlocked >= evaluation.grandTotal;
  const cats = evaluation ? evaluation.categories : [];
  const shownCats = allCats ? cats : cats.slice(0, FIRST_CATEGORIES);
  const moreCats = cats.length - FIRST_CATEGORIES;

  return (
    <View style={styles.root}>
      <BlurTargetView ref={blurTargetRef} style={StyleSheet.absoluteFill}>
        <GradientBackground colors={['#181818', '#0B0B0B', '#060606']} ambient>
          <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
            <View style={styles.topBar}>
              <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
              <Text style={styles.topTitle}>TROPHÉES</Text>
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
                {ready && evaluation && (
                  <WipeReveal wipe={wipe}>
                    {/* Chaque bloc arrive en cascade à l'ouverture, puis se révèle au fil du doigt
                        (components/common/ScrollReveal.js). */}
                    <ScrollRevealGroup>
                      <RevealBox index={0}>
                        <View style={styles.hero}>
                          <Text style={styles.heroKicker}>— TA COLLECTION —</Text>
                          <MetalRing size={232} values={ringValues} total={evaluation.grandTotal}>
                            <RingCount value={evaluation.grandUnlocked} caption={`SUR ${evaluation.grandTotal}`} />
                          </MetalRing>
                          <MetalCounts counts={evaluation.metalCounts} />
                        </View>
                      </RevealBox>

                      {complete ? (
                        <RevealBox index={1}>
                          <View style={[styles.block, styles.completeCard]}>
                            <Text style={styles.kicker}>COLLECTION COMPLÈTE</Text>
                            <Text style={styles.completeTitle}>Tous les trophées sont à toi.</Text>
                            <Text style={styles.completeSub}>Les platines et les secrets aussi.</Text>
                          </View>
                        </RevealBox>
                      ) : closest ? (
                        <RevealBox index={1}>
                          <View style={styles.block}>
                            <ClosestCard medal={closest} onPress={open} />
                          </View>
                        </RevealBox>
                      ) : null}

                      {recent.length ? (
                        <RevealBox index={2}>
                          <View style={[styles.block, styles.stack16]}>
                            <ShelfTitle title="DERNIERS GAGNÉS" />
                            <RecentRow items={recent} onPress={open} />
                          </View>
                        </RevealBox>
                      ) : null}

                      <RevealBox index={3}>
                        <View style={[styles.block, styles.stack12]}>
                          <View style={styles.catHead}>
                            <ShelfTitle
                              title="CATÉGORIES"
                              right={`${cats.filter((c) => c.platine.unlocked).length} platine sur ${cats.length}`}
                            />
                          </View>
                          {shownCats.map((summary) => (
                            <CategoryRow key={summary.id} summary={summary} onPress={openCategory} />
                          ))}
                          {moreCats > 0 ? (
                            <View style={styles.moreWrap}>
                              <MoreButton
                                label={allCats ? 'Voir moins' : `Voir les ${moreCats} autres`}
                                onPress={() => setAllCats((v) => !v)}
                              />
                            </View>
                          ) : null}
                        </View>
                      </RevealBox>

                      {secrets.length ? (
                        <RevealBox index={4}>
                          <View style={styles.block}>
                            <SecretsCard secrets={secrets} onPress={open} />
                          </View>
                        </RevealBox>
                      ) : null}
                    </ScrollRevealGroup>
                  </WipeReveal>
                )}
                </ScrollRevealScope>
              </AnimatedSoftScrollView>

              {/* Squelette par-dessus, il fond d'un bord à l'autre puis se retire. */}
              {!skeletonGone && (
                <SkeletonLayer wipe={wipe} style={styles.skeletonLayer}>
                  <SkeletonGroup style={styles.skeleton}>
                    <View style={styles.skeletonHero}>
                      <SkeletonBlock width={232} height={232} radius={116} />
                    </View>
                    <SkeletonBlock height={110} radius={28} style={styles.skeletonGap} />
                    <SkeletonBlock height={260} radius={28} style={styles.skeletonGap} />
                  </SkeletonGroup>
                </SkeletonLayer>
              )}
            </View>
          </View>
        </GradientBackground>
      </BlurTargetView>

      {/* Feuilles hors SafeAreaView : elles ajoutent elles-mêmes la zone sûre du bas. */}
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
    fontFamily: fonts.sansExtraBold,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 4,
    color: 'rgba(255,255,255,0.72)',
  },
  // Même largeur que le bouton retour : le titre reste centré.
  topSpacer: { width: 44 },
  body: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingBottom: 24 },

  hero: { alignItems: 'center', gap: 16, paddingTop: 4 },
  heroKicker: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 10,
    lineHeight: 13,
    letterSpacing: 3.5,
    color: 'rgba(255,255,255,0.6)',
  },
  block: { marginTop: 32 },
  stack16: { gap: 16 },
  stack12: { gap: 12 },
  catHead: { marginBottom: 4 },
  moreWrap: { marginTop: 4 },
  completeCard: {
    borderRadius: 28,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    padding: 20,
  },
  kicker: { fontFamily: fonts.sansExtraBold, fontSize: 10, lineHeight: 13, letterSpacing: 3, color: '#F7D778' },
  completeTitle: { fontFamily: fonts.sansExtraBold, fontSize: 18, lineHeight: 24, color: '#FFFFFF', marginTop: 6 },
  completeSub: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.55)', marginTop: 2 },

  skeletonLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  skeleton: { paddingHorizontal: 20 },
  skeletonHero: { alignItems: 'center', paddingTop: 4 },
  skeletonGap: { marginTop: 16 },
});

export default Trophies;
