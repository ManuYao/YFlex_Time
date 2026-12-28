import { useMemo } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import Reveal from '../components/common/Reveal';
import SoftScrollView from '../components/common/SoftScroll';
import ExerciseFigure, { ZONE_VIEWS } from '../components/common/ExerciseFigure';
import { HOME_PAGE, buildHomeSession, targetLabel, variationTurn } from '../lib/homeWorkoutShape';
import { usePremium } from '../hooks/usePremium';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];

// Séance Maison, 2e écran : avant de commencer (les muscles travaillés, ce qui arrive).
export default function MaisonApercu() {
  const router = useRouter();
  const { zone, level } = useLocalSearchParams();
  const { isPremium } = usePremium();
  const turn = isPremium ? variationTurn() : undefined;
  const session = useMemo(() => buildHomeSession(zone, level, { turn }), [zone, level, turn]);
  const { color, text, muscles } = session.zone;

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router, '/maison')} accessibilityLabel="Retour" />
          <Text style={styles.topTitle}>Maison</Text>
          <View style={styles.ghost} />
        </View>

        <SoftScrollView
          fadingEdgeLength={SOFT_EDGE}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
        >
          <Reveal index={0}>
            <Text style={[styles.kicker, { color: text }]}>
              {session.zone.name.toUpperCase()} · {session.level.name.toUpperCase()}
            </Text>
            <Text style={styles.title}>AVANT DE COMMENCER</Text>
          </Reveal>

          <Reveal index={1}>
            <Text style={styles.section}>Tu travailles</Text>
            <View style={styles.views}>
              {ZONE_VIEWS[session.zone.id].map((source, i) => (
                <Image
                  key={i}
                  source={source}
                  style={styles.view}
                  resizeMode="contain"
                  fadeDuration={0}
                  accessible
                  accessibilityLabel={i === 0 ? 'De face, les muscles en couleur' : 'De dos, les muscles en couleur'}
                />
              ))}
            </View>
            <View style={styles.chips}>
              {muscles.map(([label, dot]) => (
                <View key={label} style={styles.chip}>
                  <View style={[styles.chipDot, { backgroundColor: dot }]} />
                  <Text style={styles.chipText}>{label}</Text>
                </View>
              ))}
            </View>
          </Reveal>

          <Reveal index={2}>
            <View style={styles.listHead}>
              <Text style={styles.section}>Ce qui arrive</Text>
              <Text style={styles.rest}>Repos {session.restSeconds} s entre chaque</Text>
            </View>
            {session.items.map((item, i) => (
              <View key={`${item.id}-${i}`} style={styles.row}>
                <Text style={[styles.rank, { color }]}>{i + 1}</Text>
                <ExerciseFigure id={item.id} width={80} height={52} label="" />
                <Text style={styles.name} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text style={styles.target}>{targetLabel(item)}</Text>
              </View>
            ))}
          </Reveal>
        </SoftScrollView>

        <View style={styles.actions}>
          <Button
            variant="solid"
            label="C'est parti"
            haptic={haptic.medium}
            onPress={() =>
              router.push({ pathname: '/maison-seance', params: { zone: session.zone.id, level: session.level.id } })
            }
            fullWidth
          />
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.lg,
    paddingBottom: SPACE.sm,
  },
  topTitle: { fontFamily: fonts.sansExtraBold, fontSize: 20, letterSpacing: -0.4, color: '#FFFFFF' },
  ghost: { width: ROUND_SIZE.nav, height: ROUND_SIZE.nav },
  scroll: { flex: 1 },
  content: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.xl, gap: SPACE.xl },
  kicker: { fontFamily: fonts.sansExtraBold, fontSize: 11, letterSpacing: 2.4 },
  title: {
    fontFamily: fonts.display,
    fontSize: 40,
    lineHeight: 48,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  section: { fontFamily: fonts.sansExtraBold, fontSize: 15, color: '#FFFFFF' },
  // Les deux vues du corps : même rapport que les images (380 × 680).
  views: { flexDirection: 'row', justifyContent: 'center', gap: SPACE.xl, marginTop: SPACE.sm },
  view: { width: 120, height: 215 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: SPACE.lg, rowGap: SPACE.sm, marginTop: SPACE.sm },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipDot: { width: 10, height: 10, borderRadius: 5 },
  chipText: { fontFamily: fonts.sansSemibold, fontSize: 13, color: '#E8E8EE' },
  listHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: SPACE.sm, marginBottom: SPACE.sm },
  rest: { fontFamily: fonts.sansSemibold, fontSize: 12, color: 'rgba(255,255,255,0.62)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, minHeight: 60 },
  rank: { fontFamily: fonts.display, fontSize: 22, lineHeight: 28, width: 14, includeFontPadding: false },
  name: { flex: 1, minWidth: 0, fontFamily: fonts.sansExtraBold, fontSize: 15, color: '#FFFFFF' },
  target: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.66)' },
  actions: { paddingHorizontal: SIDE_GAP, paddingBottom: BOTTOM_GAP },
});
