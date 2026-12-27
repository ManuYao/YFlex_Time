import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import PressTap from '../components/common/PressTap';
import Reveal from '../components/common/Reveal';
import TickRing from '../components/common/TickRing';
import SoftScrollView from '../components/common/SoftScroll';
import { SoftFill } from '../components/common/SoftSurface';
import ProfileTabs from '../components/screens/ProfileTabs';
import { HOME_PAGE, LEVELS, ZONES, getLevel, getZone, zoneExerciseCount } from '../lib/homeWorkoutShape';
import { SURFACE_HIGHLIGHT } from '../lib/softSurface';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';
import { BOTTOM_GAP, ROUND_SIZE, SIDE_GAP } from '../lib/buttonTokens';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { haptic } from '../hooks/useHaptic';

const FLAT = [HOME_PAGE, HOME_PAGE, HOME_PAGE];
const LEVEL_TABS = LEVELS.map((l) => ({ id: l.id, label: l.name }));

// Séance Maison, 1er écran : la zone et le niveau (maquette M5 validée le 28/12/2026).
export default function Maison() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const [zone, setZone] = useState(() => getZone(params.zone).id);
  const [level, setLevel] = useState(() => getLevel(params.level).id);

  return (
    <GradientBackground colors={FLAT} inherit={false}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="back" haptic={haptic.light} onPress={() => goBackSafe(router, '/hub')} accessibilityLabel="Retour" />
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
            <Text style={styles.question}>QU'EST-CE QU'ON{'\n'}TRAVAILLE ?</Text>
          </Reveal>

          {ZONES.map((z, i) => {
            const on = z.id === zone;
            return (
              <Reveal key={z.id} index={i + 1}>
                <PressTap
                  onPress={() => setZone(z.id)}
                  onHapticIn={haptic.light}
                  selected={on}
                  tapScale={0.98}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={z.name}
                  // Couleur #RRGGBB + 2 chiffres d'opacité.
                  style={[styles.zone, { borderColor: on ? `${z.color}B3` : 'transparent' }]}
                >
                  <SoftFill color={on ? z.color : undefined} level={on ? 1 : 2} />
                  <TickRing progress={0.75} size={60} colorActive={z.color} colorInactive="rgba(255,255,255,0.16)" />
                  <View style={styles.zoneText}>
                    <Text style={styles.zoneName}>{z.name}</Text>
                    <Text style={styles.zoneSub}>{zoneExerciseCount(z.id)} exercices</Text>
                  </View>
                </PressTap>
              </Reveal>
            );
          })}

          <Reveal index={4} style={styles.levelBlock}>
            <Text style={styles.levelTitle}>Ton niveau</Text>
            <ProfileTabs big value={level} onChange={setLevel} tabs={LEVEL_TABS} rowStyle={styles.levelRow} />
          </Reveal>
        </SoftScrollView>

        <View style={styles.actions}>
          <Button
            variant="solid"
            label="Voir la séance"
            haptic={haptic.medium}
            onPress={() => router.push({ pathname: '/maison-apercu', params: { zone, level } })}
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
  content: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.xl, gap: SPACE.md },
  // Police des titres : lineHeight à ×1,18 au moins (piège n°15).
  question: {
    fontFamily: fonts.display,
    fontSize: 44,
    lineHeight: 52,
    color: '#FFFFFF',
    includeFontPadding: false,
    marginBottom: SPACE.sm,
  },
  zone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    minHeight: 96,
    paddingHorizontal: SPACE.lg,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  zoneText: { flexShrink: 1 },
  zoneName: { fontFamily: fonts.sansExtraBold, fontSize: 19, letterSpacing: -0.3, color: '#FFFFFF' },
  zoneSub: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.66)', marginTop: 2 },
  levelBlock: { marginTop: SPACE.lg, gap: SPACE.md },
  levelTitle: { fontFamily: fonts.sansExtraBold, fontSize: 15, color: '#FFFFFF' },
  levelRow: { flexWrap: 'wrap' },
  actions: { paddingHorizontal: SIDE_GAP, paddingBottom: BOTTOM_GAP },
});
