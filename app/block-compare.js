import { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import Animated from 'react-native-reanimated';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import AppIcon from '../components/common/AppIcon';
import { SkeletonGroup, SkeletonBlock } from '../components/common/Skeleton';
import {
  DayHero,
  InsightsSection,
  DuelSection,
  RankingSection,
  ProfileSection,
  EffortSection,
  MusclesSection,
  MuscleSplitSection,
  BlockCardsSection,
} from '../components/screens/BlockCompareSections';
import { usePremium } from '../hooks/usePremium';
import { useScreenReady } from '../hooks/useScreenReady';
import { haptic } from '../hooks/useHaptic';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { GOLD } from '../lib/buttonTokens';
import { getDay, loadPlanning } from '../lib/planning';
import { canCompareDay, compareDay } from '../lib/blockCompare';
import { getCategory } from '../lib/exercises';
import { groupDisplayName } from '../lib/bodyMap';
import { isLocked } from '../lib/premiumFeatures';

const labelOf = (id) => (id === '_none' ? 'Sans groupe' : groupDisplayName(id, (x) => getCategory(x).label));

/**
 * Comparatif des blocs d'un jour du planning (Premium, porte 'planning.compare').
 * Ouvert depuis l'encadré « Comparatif des blocs » en bas d'un jour qui a au
 * moins deux blocs (components/screens/BlockCompareTeaser.js).
 *
 * Une page longue qu'on fait défiler : le jour en un coup d'œil, puis une
 * section par question (lequel est le plus long, le plus chargé, quels
 * muscles…). Filet de la règle 5 (lib/premiumFeatures.js) : la page revérifie
 * la porte elle-même, un non-Premium n'y voit que l'invitation.
 */
export default function BlockCompare() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { day } = useLocalSearchParams();
  const dayInfo = getDay(day);
  const { isPremium, loaded: premiumLoaded } = usePremium();
  const locked = isLocked('planning.compare', isPremium);

  const [dayState, setDayState] = useState(null);
  const { ready, skeletonGone, contentStyle, skeletonStyle } = useScreenReady({
    dataReady: dayState !== null,
    softReady: premiumLoaded,
  });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      loadPlanning().then((p) => {
        if (!cancelled) setDayState(p[dayInfo.key] ?? { blocks: [] });
      });
      return () => {
        cancelled = true;
      };
    }, [dayInfo.key])
  );

  const data = useMemo(
    () => (dayState && canCompareDay(dayState) ? compareDay(dayState, { labelOf }) : null),
    [dayState]
  );

  return (
    <View style={styles.root}>
      <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']} ambient>
        <View style={[styles.safe, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.topBar}>
            <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
            <View style={styles.titleWrap}>
              <Text style={styles.topTitle}>Comparatif</Text>
              <Text style={styles.topSub}>{`${dayInfo.long.toUpperCase()}${data ? ` · ${data.totals.blocks} BLOCS` : ''}`}</Text>
            </View>
            <View style={styles.topSpacer} />
          </View>

          <View style={styles.body}>
            <ScrollView
              style={styles.list}
              contentContainerStyle={styles.listContent}
              showsVerticalScrollIndicator={false}
              scrollEnabled={ready}
            >
              {ready && (
                <Animated.View style={contentStyle}>
                  {locked ? (
                    <View style={styles.locked}>
                      <View style={styles.lockedIcon}>
                        <AppIcon name="crown" size={22} color={GOLD} />
                      </View>
                      <Text style={styles.lockedText}>
                        Le comparatif des blocs fait partie de Premium : durées, séries, charges et muscles de tes blocs, côte à côte.
                      </Text>
                      <Button
                        variant="premium"
                        icon="crown"
                        label="Voir Premium"
                        haptic={haptic.medium}
                        onPress={() => router.replace('/premium')}
                      />
                    </View>
                  ) : !data ? (
                    <Text style={styles.empty}>
                      Il faut au moins deux blocs dans ce jour pour les comparer. Ajoute un bloc depuis ton planning.
                    </Text>
                  ) : (
                    <>
                      <DayHero data={data} dayLabel={dayInfo.long} />
                      <InsightsSection data={data} />
                      <DuelSection data={data} />
                      <RankingSection data={data} />
                      <ProfileSection data={data} />
                      <EffortSection data={data} />
                      <MusclesSection data={data} />
                      <MuscleSplitSection data={data} />
                      <BlockCardsSection data={data} />
                      <Text style={styles.method}>
                        Les durées sont celles d'un lancement en MIX : ton chrono quand il est réglé, sinon 30 s de travail par
                        série avec ton repos, et 2 min pour changer d'exercice. « ≈ » signale une estimation.
                      </Text>
                    </>
                  )}
                </Animated.View>
              )}
            </ScrollView>

            {!skeletonGone && (
              <Animated.View style={[styles.skeletonLayer, skeletonStyle]} pointerEvents="none">
                <SkeletonGroup style={styles.skeleton}>
                  <SkeletonBlock height={340} radius={22} />
                  <SkeletonBlock height={24} radius={8} style={styles.skeletonTitle} />
                  <SkeletonBlock height={220} radius={22} style={styles.skeletonGap} />
                  <SkeletonBlock height={24} radius={8} style={styles.skeletonTitle} />
                  <SkeletonBlock height={260} radius={22} style={styles.skeletonGap} />
                </SkeletonGroup>
              </Animated.View>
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
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 16,
  },
  titleWrap: { alignItems: 'center' },
  topTitle: { fontFamily: fonts.sansExtraBold, fontSize: 20, color: '#FFFFFF', letterSpacing: -0.4 },
  topSub: { marginTop: 2, fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.6, color: 'rgba(255,255,255,0.45)' },
  // Même largeur que le bouton retour : le titre reste centré.
  topSpacer: { width: 44 },
  body: { flex: 1 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },
  skeletonLayer: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  skeleton: { paddingHorizontal: 20, paddingTop: 8 },
  skeletonTitle: { marginTop: 40, width: 160 },
  skeletonGap: { marginTop: 16 },
  method: {
    marginTop: -16,
    paddingHorizontal: 4,
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.38)',
  },
  empty: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.65)',
    textAlign: 'center',
    paddingVertical: 48,
  },
  locked: { alignItems: 'center', gap: 20, paddingVertical: 48, paddingHorizontal: 8 },
  lockedIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(240,201,84,0.14)',
  },
  lockedText: {
    fontFamily: fonts.sansSemibold,
    fontSize: 14.5,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.78)',
    textAlign: 'center',
  },
});
