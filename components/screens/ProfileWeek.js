import { memo, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import { fonts } from '../../lib/fonts';
import { easeCalm, easeImpact } from '../../lib/animations';
import { haptic } from '../../hooks/useHaptic';
import { computeStreak, streakRemainingDays } from '../../lib/history';
import { buildWeek, buildInsights, withAlpha } from '../../lib/profileLookShape';
import { SURFACE_HIGHLIGHT, tint } from '../../lib/softSurface';
import { SoftFill } from '../common/SoftSurface';
import { tileStyle, tileTitleStyle, tileLabelStyle, bigNumberStyle, TILE_GAP, STACK_GAP } from './profileTheme';
import { CountUpText, ProfileReveal, revealDelay, useArrivalPlay, useProfileStill } from './profileMotion';

// Petit repère à côté de « Ce que je remarque » : « + » (un plus), « − » (un point à améliorer, doux :
// orange, jamais rouge) ou « → » (une invitation). Jamais de « − » pour qui s'entraîne peu.
const TONE_MARK = {
  plus: { glyph: '+', color: '#4FD08A' },
  minus: { glyph: '−', color: '#FFB347' },
  nudge: { glyph: '→', color: '#8EC5FF' },
};

const BAR_H = 86;
// Une barre toutes les 100 ms (était 55) et un ressort plus mou : la semaine se dessine tranquillement.
const BAR_STEP_MS = 100;
const SHINE_W = 90;

// Barre d'un jour : elle pousse depuis le bas avec un léger rebond (échelle, jamais la hauteur).
const SHARE_HALF = { flex: 1 };

function GrowBar({ height, color, delay, still }) {
  const p = useSharedValue(still ? 1 : 0);
  // Une fois l'écran révélé (components/screens/profileMotion.js), pas derrière le squelette.
  useArrivalPlay(() => {
    p.value = withDelay(delay, withSpring(1, { damping: 15, stiffness: 80, mass: 0.9 }));
  }, delay + 1300);
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0.001, p.value) }] }));
  return <Animated.View style={[styles.bar, styles.grow, { height, backgroundColor: color }, anim]} />;
}

// Aujourd'hui sans séance : la place en pointillés apparaît en fondu, après les barres.
function FadeIn({ delay, still, style }) {
  const p = useSharedValue(still ? 1 : 0);
  useArrivalPlay(() => {
    p.value = withDelay(delay, withTiming(1, { duration: 650 }));
  }, delay + 700);
  const anim = useAnimatedStyle(() => ({ opacity: p.value }));
  return <Animated.View style={[style, anim]} />;
}

// Un reflet traverse UNE fois la tuile de la série quand elle arrive (pas de boucle).
function ShineOnce({ delay, still }) {
  const width = useSharedValue(0);
  const p = useSharedValue(0);
  useArrivalPlay(() => {
    p.value = withDelay(delay, withTiming(1, { duration: 1400, easing: easeCalm }));
  }, delay + 1420);
  const anim = useAnimatedStyle(() => ({
    opacity: p.value > 0 && p.value < 1 ? 1 : 0,
    transform: [{ translateX: -SHINE_W + p.value * (width.value + SHINE_W * 2) }, { skewX: '-18deg' }],
  }));
  if (still) return null;
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width;
      }}
    >
      <Animated.View style={[styles.shine, anim]}>
        <LinearGradient
          colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.42)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

/**
 * Rubrique « Moi » du Profil, style « Ta couleur » : la semaine en barres, la série (tuile
 * pleine à la couleur du profil), les séances, puis « Ce que je remarque » (constats tirés des
 * vraies statistiques, un appui passe au suivant). Règles : lib/profileLookShape.js.
 * `revealFrom` : rang de la première tuile dans l'arrivée en cascade de la rubrique.
 */
function ProfileWeek({ sessions, stats, accent = '#FFFFFF', revealFrom = 1, shareWrap = null }) {
  const wrap = shareWrap || ((key, node) => node);
  const still = useProfileStill();
  const week = useMemo(() => buildWeek(sessions), [sessions]);
  // Série = règle de l'Historique (tolère des jours de repos selon le rythme, lib/history.js).
  const streak = useMemo(() => computeStreak(sessions || []), [sessions]);
  const margin = useMemo(() => streakRemainingDays(sessions || []), [sessions]);
  // Les constats changent chaque semaine et s'adaptent à la personne (lib/profileInsights.js).
  const insights = useMemo(
    () => buildInsights(stats, new Date(), { streak, margin, week }),
    [stats, streak, margin, week]
  );
  const [insightIndex, setInsightIndex] = useState(0);
  const count = insights.length;
  const current = count ? insightIndex % count : 0;
  const insight = count ? insights[current] : null;

  // Constat suivant : l'ancien s'efface, le texte change, le nouveau monte en fondu.
  const textFade = useSharedValue(1);
  const advance = () => setInsightIndex((i) => i + 1);
  const nextInsight = () => {
    if (count < 2) return;
    if (still) {
      advance();
      return;
    }
    textFade.value = withTiming(0, { duration: 130 }, (finished) => {
      if (finished) runOnJS(advance)();
    });
  };
  useEffect(() => {
    if (insightIndex > 0 && !still) textFade.value = withTiming(1, { duration: 320, easing: easeImpact });
  }, [insightIndex]);
  const textStyle = useAnimatedStyle(() => ({
    opacity: textFade.value,
    transform: [{ translateY: (1 - textFade.value) * 10 }],
  }));

  const barsStart = revealDelay(revealFrom) + 160;
  const pairDelay = revealDelay(revealFrom + 1) + 140;

  return (
    <View style={styles.root}>
      {wrap('week', <ProfileReveal index={revealFrom} style={tileStyle}>
        <SoftFill color={accent} level={1} />
        <View style={styles.headRow}>
          <Text style={tileTitleStyle}>Ta semaine</Text>
          <Text style={styles.headNote}>{`${week.done} sur ${week.target}`}</Text>
        </View>
        <View style={styles.bars}>
          {week.days.map((d, i) => (
            <View key={i} style={styles.barCol}>
              {d.state === 'done' ? (
                <GrowBar
                  height={Math.round(BAR_H * d.ratio)}
                  color={accent}
                  delay={barsStart + i * BAR_STEP_MS}
                  still={still}
                />
              ) : d.state === 'today' ? (
                <FadeIn
                  delay={barsStart + 7 * BAR_STEP_MS}
                  still={still}
                  style={[styles.bar, styles.barToday, { borderColor: accent }]}
                />
              ) : (
                <View style={[styles.stub, d.state === 'future' && styles.stubFuture]} />
              )}
            </View>
          ))}
        </View>
        <View style={styles.letters}>
          {week.days.map((d, i) => (
            <Text key={i} style={[styles.letter, d.isToday && styles.letterToday]}>
              {d.letter}
            </Text>
          ))}
        </View>
      </ProfileReveal>)}

      <ProfileReveal index={revealFrom + 1} style={styles.pair}>
        {wrap('streak', <View style={[tileStyle, styles.half, { boxShadow: `${SURFACE_HIGHLIGHT}, 0 10px 28px -14px ${tint(accent, 0.32)}` }]}>
          <SoftFill color={accent} level={3} />
          <Text style={tileLabelStyle}>Série</Text>
          <CountUpText
            value={streak}
            delay={pairDelay}
            format={(n) => `${n} J`}
            style={[bigNumberStyle(44), { color: accent }]}
          />
          <Text style={styles.halfNote} numberOfLines={2}>
            {streak > 0
              ? margin > 0
                ? `encore ${margin} j de marge`
                : 'à garder aujourd’hui'
              : 'une séance la lance'}
          </Text>
          <ShineOnce delay={pairDelay + 420} still={still} />
        </View>, SHARE_HALF)}
        {wrap('sessions', <View style={[tileStyle, styles.half]}>
          <SoftFill color={accent} level={2} />
          <Text style={tileLabelStyle}>Séances</Text>
          <CountUpText value={stats.sessionCount} delay={pairDelay + 80} style={bigNumberStyle(44)} />
          <Text style={styles.halfNote} numberOfLines={2}>{`${stats.timeLabel} d’effort`}</Text>
        </View>, SHARE_HALF)}
      </ProfileReveal>

      {insight && (
        <ProfileReveal index={revealFrom + 2}>
          <PressTap
            onPress={nextInsight}
            onHapticIn={count > 1 ? haptic.light : undefined}
            tapScale={0.98}
            style={tileStyle}
            accessibilityRole="button"
            accessibilityLabel={count > 1 ? 'Constat suivant' : 'Ce que je remarque'}
          >
            <SoftFill color={accent} level={2} />
            <Text style={[styles.quote, { color: accent }]} accessibilityElementsHidden importantForAccessibility="no">
              “
            </Text>
            <Animated.View style={textStyle}>
              <Text style={styles.insight}>
                {insight.parts.map((part, i) => (
                  <Text key={i} style={part.strong ? styles.insightStrong : null}>
                    {part.text}
                  </Text>
                ))}
              </Text>
            </Animated.View>
            <View style={styles.insightFoot}>
              <View style={styles.noteRow}>
                <Text style={styles.insightNote}>Ce que je remarque</Text>
                {TONE_MARK[insight.tone] && (
                  <View style={[styles.toneChip, { backgroundColor: withAlpha(TONE_MARK[insight.tone].color, 0.18) }]}>
                    <Text style={[styles.toneGlyph, { color: TONE_MARK[insight.tone].color }]}>
                      {TONE_MARK[insight.tone].glyph}
                    </Text>
                  </View>
                )}
              </View>
              {count > 1 && (
                <View style={styles.dots}>
                  {insights.map((_, i) => (
                    <View
                      key={i}
                      style={[styles.dot, i === current && [styles.dotActive, { backgroundColor: accent }]]}
                    />
                  ))}
                </View>
              )}
            </View>
          </PressTap>
        </ProfileReveal>
      )}
    </View>
  );
}

export default memo(ProfileWeek);

const styles = StyleSheet.create({
  // Les trois étages (semaine, série/séances, constat) sont EMPILÉS : 24. Série et Séances, côte à côte : 12.
  root: { gap: STACK_GAP, marginBottom: STACK_GAP },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  headNote: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.6)' },
  bars: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: BAR_H,
    marginTop: 16,
  },
  barCol: { width: 28, alignItems: 'center', justifyContent: 'flex-end' },
  bar: { width: 28, borderRadius: 14 },
  grow: { transformOrigin: 'bottom' },
  barToday: { height: 38, borderWidth: 1.5, borderStyle: 'dashed' },
  stub: { width: 28, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.14)' },
  stubFuture: { backgroundColor: 'rgba(255,255,255,0.07)' },
  letters: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  letter: {
    width: 28,
    textAlign: 'center',
    fontFamily: fonts.sansSemibold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
  },
  letterToday: { color: '#FFFFFF', fontFamily: fonts.sansExtraBold },
  pair: { flexDirection: 'row', gap: TILE_GAP },
  half: { flex: 1, padding: 18, overflow: 'hidden' },
  halfNote: { fontFamily: fonts.sansSemibold, fontSize: 13, color: 'rgba(255,255,255,0.65)' },
  shine: { position: 'absolute', top: -20, bottom: -20, left: 0, width: SHINE_W },
  quote: {
    fontFamily: fonts.display,
    fontSize: 48,
    lineHeight: 57,
    marginBottom: -20,
    includeFontPadding: false,
  },
  insight: {
    fontFamily: fonts.sansSemibold,
    fontSize: 21,
    lineHeight: 28,
    color: 'rgba(255,255,255,0.88)',
  },
  insightStrong: { fontFamily: fonts.sansExtraBold, color: '#FFFFFF' },
  insightFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  toneChip: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  toneGlyph: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 16, includeFontPadding: false },
  insightNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)' },
  dotActive: { width: 16 },
});
