import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect, useLocalSearchParams } from 'expo-router';
import WipeReveal from '../components/common/WipeReveal';
import { ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import { SkeletonGroup, SkeletonBlock, SkeletonLayer } from '../components/common/Skeleton';
import AnalysisBody from '../components/screens/AnalysisBody';
import { useTimers } from '../contexts/TimersContext';
import { usePremium } from '../hooks/usePremium';
import { useScreenReady } from '../hooks/useScreenReady';
import { haptic } from '../hooks/useHaptic';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { computeProfileStats } from '../lib/profileStats';
import { loadHistory } from '../lib/history';
import { computeGameStats } from '../lib/gameStats';
import { loadScores } from '../lib/gameScores';
import { loadPyramidScores } from '../lib/gamePyramidScores';
import { loadComboScores } from '../lib/gameComboStore';
import { SOFT_EDGE } from '../lib/softEdge';
import { PAGE_GRADIENT } from '../lib/analysisLook';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

/**
 * Page « Analyse avancée » : un haut (le grand titre et l'anneau de 60 graduations), des puces (Temps, Formats,
 * Rythme, Corps, Jeux) et un seul chapitre à la fois, ses cartes ouvertes à la suite
 * (components/screens/AnalysisBody.js ; refonte « en grand » validée le 15/12/2026). Ouverte
 * par « Voir plus » dans le Profil. Réservée à Premium, comme l'aperçu du
 * Profil : sans Premium la page n'affiche que l'invitation (le Profil n'y mène pas
 * non plus). Les jeux gardent leurs propres scores, visibles par tout le monde
 * dans leur écran : seule l'analyse d'ensemble est ici.
 */
function Analysis() {
  const router = useRouter();
  // Chapitre demandé à l'ouverture (ex. « Voir mes stats » d'une séance Maison → Corps).
  const { chapter } = useLocalSearchParams();
  const revealScroll = useScrollReveal();
  const insets = useSafeAreaInsets();
  const { timers } = useTimers();
  const { isPremium, loaded: premiumLoaded } = usePremium();

  const [sessions, setSessions] = useState([]);
  const [gameLists, setGameLists] = useState(null);
  const [dataLoaded, setDataLoaded] = useState(false);
  const { ready, skeletonGone, wipe } = useScreenReady({
    dataReady: dataLoaded,
    softReady: premiumLoaded,
  });

  useFocusEffect(
    React.useCallback(() => {
      let cancelled = false;
      (async () => {
        const [hist, count, pyramid, combo] = await Promise.all([
          loadHistory(),
          loadScores(),
          loadPyramidScores(),
          loadComboScores(),
        ]);
        if (cancelled) return;
        setSessions(hist);
        setGameLists({ count, pyramid, combo });
        setDataLoaded(true);
      })();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  // Ce calcul parcourt tout l'historique : seulement une fois l'écran prêt.
  const stats = useMemo(
    () => computeProfileStats(ready && isPremium ? sessions : [], timers),
    [ready, isPremium, sessions, timers]
  );
  const gameStats = useMemo(
    () => computeGameStats(ready && isPremium && gameLists ? gameLists : {}),
    [ready, isPremium, gameLists]
  );
  return (
    <View style={styles.root}>
      <GradientBackground colors={PAGE_GRADIENT} ambient>
        <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          {/* Le kick « ANALYSE AVANCÉE » et le grand titre sont dans la page (AnalysisTop) : ici, seulement le retour. */}
          <View style={styles.topBar}>
            <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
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
              {/* Cartes qui se révèlent au fil du doigt (components/common/ScrollReveal.js, effet E24, 15/12/2026). */}
              <ScrollRevealScope scroll={revealScroll}>
              {ready && (
                <WipeReveal wipe={wipe} style={styles.fill}>
                  {isPremium ? (
                    <>
                      {stats.hasData || gameStats.hasData ? (
                        <AnalysisBody
                          stats={stats}
                          gameStats={gameStats}
                          sessions={sessions}
                          timers={timers}
                          initialChapter={chapter}
                        />
                      ) : (
                        <Text style={styles.empty}>
                          Dès ton premier chrono ou ta première partie, ces analyses se remplissent toutes seules.
                        </Text>
                      )}
                    </>
                  ) : (
                    <View style={styles.locked}>
                      <Text style={styles.lockedText}>
                        L’analyse avancée fait partie de Premium : temps sous tension, formats, comparatif mensuel, stats de tes jeux…
                      </Text>
                      <Button
                        variant="premium"
                        icon="crown"
                        label="Voir Premium"
                        haptic={haptic.medium}
                        onPress={() => router.replace('/premium')}
                      />
                    </View>
                  )}
                </WipeReveal>
              )}
              </ScrollRevealScope>
            </AnimatedSoftScrollView>

            {/* Squelette par-dessus, il fond d'un bord à l'autre puis se retire. */}
            {!skeletonGone && (
              <SkeletonLayer wipe={wipe} style={styles.skeletonLayer}>
                <SkeletonGroup style={styles.skeleton}>
                  {/* La forme de la page : le haut (titre + anneau), la rangée de puces, puis la grande phrase et la 1re carte. */}
                  <SkeletonBlock height={460} radius={28} />
                  <SkeletonBlock height={36} radius={18} style={styles.skeletonTabs} />
                  <SkeletonBlock height={170} radius={28} style={styles.skeletonCards} />
                  <SkeletonBlock height={380} radius={28} style={styles.skeletonGap} />
                </SkeletonGroup>
              </SkeletonLayer>
            )}
          </View>
        </View>
      </GradientBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0A0A' },
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 12,
  },
  body: { flex: 1 },
  list: { flex: 1 },
  // flexGrow : le contenu s'étire sur toute la page, pour que les grandes cartes
  // pliées se la partagent au lieu de laisser un grand vide sous elles.
  listContent: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 24 },
  fill: { flexGrow: 1 },
  skeletonLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  skeleton: { paddingHorizontal: 20 },
  skeletonTabs: { marginTop: 24 },
  skeletonCards: { marginTop: 16 },
  skeletonGap: { marginTop: 32 },
  empty: {
    fontFamily: fonts.sansSemibold,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    paddingVertical: 40,
  },
  locked: { alignItems: 'center', gap: 18, paddingVertical: 40 },
  lockedText: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.75)',
    textAlign: 'center',
  },
});

export default Analysis;
