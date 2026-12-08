import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import { AMBIANCES } from '../../lib/ambiance';
import { fonts } from '../../lib/fonts';
import { latestRecapRange } from '../../lib/seasonRecap';
import { haptic } from '../../hooks/useHaptic';
import { withAlpha } from '../../lib/profileLookShape';
import { easeImpact } from '../../lib/animations';
import { TILE_RADIUS, TILE_GAP } from './profileTheme';
import { revealDelay, useProfileStill } from './profileMotion';

// Le nom de la saison, en fond, glisse doucement à sa place quand la tuile arrive (une fois).
function GhostWord({ text, delay }) {
  const still = useProfileStill();
  const p = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) p.value = withDelay(delay, withTiming(1, { duration: 1100, easing: easeImpact }));
  }, []);
  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [{ translateX: (1 - p.value) * 46 }],
  }));
  return (
    <Animated.Text
      style={[styles.ghost, anim]}
      numberOfLines={1}
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      {text}
    </Animated.Text>
  );
}

// Tuile du Profil qui rouvre le bilan de saison (app/season-recap.js) : la dernière saison finie
// qui en a un, sinon la saison en cours. Style « Ta couleur » : dégradé à la couleur de la SAISON
// (pas celle du profil : le bilan appartient à la saison), nom de la saison en grand en fond.
// Rien tant que la personne n'a pas assez de séances (MIN_SEASON_SESSIONS).
export default function ProfileSeasonRow({ sessions, onOpen, revealIndex = 0 }) {
  const range = useMemo(() => latestRecapRange(sessions), [sessions]);
  if (!range) return null;
  const accent = AMBIANCES[range.id].accent;
  const inProgress = Date.now() < range.to.getTime();
  return (
    <PressTap
      onPress={() => onOpen(range.key)}
      onHapticIn={haptic.light}
      tapScale={0.98}
      containerStyle={styles.wrap}
      accessibilityRole="button"
      accessibilityLabel={`Bilan ${range.label} ${range.yearLabel}`}
    >
      <LinearGradient
        colors={[withAlpha(accent, 0.38), 'rgba(255,255,255,0.04)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={styles.card}
      >
        <GhostWord text={String(range.label).toUpperCase()} delay={revealDelay(revealIndex) + 120} />
        <Text style={styles.kicker}>Bilan de saison</Text>
        <Text style={styles.title}>
          {inProgress
            ? `${range.label} ${range.yearLabel} : ta saison en cours`
            : `${range.label} ${range.yearLabel} : ton bilan est prêt`}
        </Text>
        <View style={styles.button}>
          <Text style={styles.buttonText}>{inProgress ? 'Voir l’aperçu' : 'Voir mon bilan'}</Text>
        </View>
      </LinearGradient>
    </PressTap>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: TILE_GAP },
  card: {
    borderRadius: TILE_RADIUS,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
  },
  ghost: {
    position: 'absolute',
    right: -8,
    bottom: -30,
    fontFamily: fonts.display,
    fontSize: 104,
    lineHeight: 123,
    color: 'rgba(255,255,255,0.07)',
  },
  kicker: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.72)' },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 21,
    lineHeight: 27,
    color: '#FFFFFF',
    marginTop: 6,
    maxWidth: 260,
  },
  button: {
    alignSelf: 'flex-start',
    marginTop: 18,
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.sansBold, fontSize: 15, color: '#0B0B0E' },
});
