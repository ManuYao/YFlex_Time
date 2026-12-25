import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import useScreenActive from '../../hooks/useScreenActive';
import { AMBIANCES } from '../../lib/ambiance';
import { fonts } from '../../lib/fonts';
import { latestRecapRange } from '../../lib/seasonRecap';
import { haptic } from '../../hooks/useHaptic';
import { withAlpha } from '../../lib/profileLookShape';
import { easeImpact } from '../../lib/animations';
import { TILE_RADIUS, STACK_GAP } from './profileTheme';
import { revealDelay, useArrivalPlay, useProfileStill } from './profileMotion';

// Le nom de la saison, en fond, glisse doucement à sa place quand la tuile arrive, puis « respire » :
// un zoom / dézoom très lent et très léger (+6 % sur 7 s, aller-retour) pour que la page ne soit pas
// figée. Une seule vue animée en transform (rien d'autre ne bouge) ; coupé avec « Réduire les
// animations » et en mode allégé ; la boucle s'arrête quand l'écran est quitté.
const BREATH_SCALE = 1.06;
const BREATH_DRIFT = -7;
const BREATH_MS = 7000;

const breathLoop = () =>
  withRepeat(withTiming(1, { duration: BREATH_MS, easing: Easing.inOut(Easing.sin) }), -1, true);

function GhostWord({ text, delay }) {
  const still = useProfileStill();
  const p = useSharedValue(still ? 1 : 0);
  const breath = useSharedValue(0);
  // Le Profil reste monté sous les pages qu'il ouvre (trophées, sportifs, analyse…) : la respiration s'y arrête et reprend
  // au retour (lot 11, fluidité, 25/12/2026).
  const screenOn = useScreenActive();
  const screenOnRef = useRef(screenOn);
  screenOnRef.current = screenOn;
  const started = useRef(false);
  const paused = useRef(false);
  // L'arrivée du mot ne part qu'une fois l'écran révélé (components/screens/profileMotion.js), pas derrière le squelette.
  useArrivalPlay(() => {
    started.current = true;
    p.value = withDelay(delay, withTiming(1, { duration: 1100, easing: easeImpact }));
    if (!screenOnRef.current) {
      paused.current = true;
      return;
    }
    breath.value = withDelay(delay + 1100, breathLoop());
  }, delay + 1200);
  useEffect(() => {
    if (still || !started.current) return;
    if (!screenOn) {
      // Écran caché : la respiration se fige (rien ne se voit).
      paused.current = true;
      cancelAnimation(breath);
      return;
    }
    if (paused.current) {
      // Retour : le mot revient lentement au repos, puis respire de nouveau (pas de saut de taille).
      paused.current = false;
      breath.value = withSequence(withTiming(0, { duration: 1200, easing: Easing.inOut(Easing.sin) }), breathLoop());
    }
  }, [screenOn, still]);
  // La boucle de respiration s'arrête quand l'écran est quitté.
  useEffect(
    () => () => {
      cancelAnimation(p);
      cancelAnimation(breath);
    },
    []
  );
  const anim = useAnimatedStyle(() => ({
    opacity: p.value,
    transform: [
      { translateX: (1 - p.value) * 46 + breath.value * BREATH_DRIFT },
      { scale: 1 + breath.value * (BREATH_SCALE - 1) },
    ],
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
        colors={[withAlpha(accent, 0.24), withAlpha(accent, 0.03)]}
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
  wrap: { marginBottom: STACK_GAP },
  card: {
    borderRadius: TILE_RADIUS,
    overflow: 'hidden',
    boxShadow: `inset 0 1px 0 rgba(255,255,255,0.07)`,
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
    // Bouton translucide (08/12/2026) : plus un aplat blanc à texte noir.
    backgroundColor: 'rgba(255,255,255,0.16)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
});
