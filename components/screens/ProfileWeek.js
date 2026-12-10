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
import { easeImpact } from '../../lib/animations';
import { haptic } from '../../hooks/useHaptic';
import { computeStreak, streakRemainingDays } from '../../lib/history';
import { buildWeek, buildInsights, withAlpha } from '../../lib/profileLookShape';
import { weekIndex } from '../../lib/profileInsights';
import { extraLeft } from '../../lib/extraRemarksShape';
import useExtraRemarks from '../../hooks/useExtraRemarks';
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

const DOT_SMALL = 6;
const DOT_WIDE = 16;
const DOT_GAP = 5;

// Un point de la carte « Ce que je remarque ». Le point actif s'allonge ; un point NOUVEAU (remarque en
// plus) sort de l'ancien en grandissant et pousse doucement les autres : un seul mouvement, sans boucle.
function InsightDot({ active, color, grow, still }) {
  const target = active ? DOT_WIDE : DOT_SMALL;
  const instant = still || !grow;
  const w = useSharedValue(grow && !still ? 0 : target);
  const m = useSharedValue(grow && !still ? 0 : DOT_GAP);
  useEffect(() => {
    if (still) {
      w.value = target;
      m.value = DOT_GAP;
      return;
    }
    w.value = withTiming(target, { duration: 340, easing: easeImpact });
    m.value = withTiming(DOT_GAP, { duration: 340, easing: easeImpact });
  }, [target, still]);
  const anim = useAnimatedStyle(() => ({
    width: w.value,
    marginLeft: m.value,
    opacity: instant ? 1 : Math.min(1, w.value / DOT_SMALL),
  }));
  return <Animated.View style={[styles.dot, active && { backgroundColor: color }, anim]} />;
}

// Le « + » qui propose une remarque de plus (niveau 5 et au-delà) : il apparaît en fondu une fois
// toutes les remarques parcourues.
function MoreChip({ visible, color, still, onPress }) {
  const p = useSharedValue(still && visible ? 1 : 0);
  useEffect(() => {
    p.value = still ? (visible ? 1 : 0) : withTiming(visible ? 1 : 0, { duration: 320 });
  }, [visible, still]);
  const anim = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scale: 0.8 + 0.2 * p.value }] }));
  return (
    <Animated.View style={anim} pointerEvents={visible ? 'auto' : 'none'}>
      <PressTap
        onPress={onPress}
        onHapticIn={haptic.light}
        tapScale={0.9}
        style={[styles.moreChip, { borderColor: color }]}
        accessibilityRole="button"
        accessibilityLabel="Une remarque de plus"
      >
        <Text style={[styles.moreGlyph, { color }]}>+</Text>
      </PressTap>
    </Animated.View>
  );
}

const BAR_H = 86;
const BAR_STEP_MS = 55;
const SHINE_W = 90;

// Barre d'un jour : elle pousse depuis le bas avec un léger rebond (échelle, jamais la hauteur).
const SHARE_HALF = { flex: 1 };

// Exportée : la fiche d'un autre sportif (VisitorBlocks.js) fait pousser ses barres de la même façon.
export function GrowBar({ height, color, delay, still }) {
  const p = useSharedValue(still ? 1 : 0);
  // Une fois l'écran révélé (components/screens/profileMotion.js), pas derrière le squelette.
  useArrivalPlay(() => {
    p.value = withDelay(delay, withSpring(1, { damping: 13, stiffness: 150, mass: 0.8 }));
  }, delay + 900);
  const anim = useAnimatedStyle(() => ({ transform: [{ scaleY: Math.max(0.001, p.value) }] }));
  return <Animated.View style={[styles.bar, styles.grow, { height, backgroundColor: color }, anim]} />;
}

// Aujourd'hui sans séance : la place en pointillés apparaît en fondu, après les barres.
function FadeIn({ delay, still, style }) {
  const p = useSharedValue(still ? 1 : 0);
  useArrivalPlay(() => {
    p.value = withDelay(delay, withTiming(1, { duration: 380 }));
  }, delay + 400);
  const anim = useAnimatedStyle(() => ({ opacity: p.value }));
  return <Animated.View style={[style, anim]} />;
}

// Un reflet traverse UNE fois la tuile de la série quand elle arrive (pas de boucle).
function ShineOnce({ delay, still }) {
  const width = useSharedValue(0);
  const p = useSharedValue(0);
  useArrivalPlay(() => {
    p.value = withDelay(delay, withTiming(1, { duration: 900, easing: easeImpact }));
  }, delay + 920);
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
function ProfileWeek({ sessions, stats, level = 1, accent = '#FFFFFF', revealFrom = 1, shareWrap = null }) {
  const wrap = shareWrap || ((key, node) => node);
  const still = useProfileStill();
  const week = useMemo(() => buildWeek(sessions), [sessions]);
  // Série = règle de l'Historique (tolère des jours de repos selon le rythme, lib/history.js).
  const streak = useMemo(() => computeStreak(sessions || []), [sessions]);
  const margin = useMemo(() => streakRemainingDays(sessions || []), [sessions]);
  // Les constats changent chaque semaine et s'adaptent à la personne (lib/profileInsights.js).
  const allInsights = useMemo(
    () => buildInsights(stats, new Date(), { streak, margin, week, withExtras: true }),
    [stats, streak, margin, week]
  );
  // Remarques EN PLUS : le niveau en donne le droit (lib/extraRemarksShape.js), on les demande une fois les
  // autres parcourues ; le compteur repart à zéro chaque semaine.
  const { used, request } = useExtraRemarks(weekIndex(new Date()));
  const reserve = useMemo(() => allInsights.filter((i) => i.extra).length, [allInsights]);
  const usedShown = Math.min(used, reserve);
  const insights = useMemo(() => {
    const base = allInsights.filter((i) => !i.extra);
    return [...base, ...allInsights.filter((i) => i.extra).slice(0, usedShown)];
  }, [allInsights, usedShown]);
  const left = extraLeft({ level, used: usedShown, reserve });
  const [insightIndex, setInsightIndex] = useState(0);
  const [visited, setVisited] = useState(() => new Set([0]));
  const [addedIdx, setAddedIdx] = useState(-1);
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
    setVisited((v) => (v.has(current) ? v : new Set(v).add(current)));
  }, [current]);
  const allSeen = count > 0 && insights.every((_, i) => visited.has(i));
  // Une remarque de plus : le point nouveau grandit pendant que le texte s'efface, puis la remarque arrive.
  const askMore = () => {
    if (left < 1 || !allSeen) return;
    const target = count;
    setAddedIdx(target);
    request();
    if (still) {
      setInsightIndex(target);
      return;
    }
    textFade.value = withTiming(0, { duration: 130 }, (finished) => {
      if (finished) runOnJS(setInsightIndex)(target);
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
                <Text style={[styles.insightNote, insight.note && styles.insightNoteSmall]} numberOfLines={1}>
                  {insight.note || 'Ce que je remarque'}
                </Text>
                {TONE_MARK[insight.tone] && (
                  <View style={[styles.toneChip, { backgroundColor: withAlpha(TONE_MARK[insight.tone].color, 0.18) }]}>
                    <Text style={[styles.toneGlyph, { color: TONE_MARK[insight.tone].color }]}>
                      {TONE_MARK[insight.tone].glyph}
                    </Text>
                  </View>
                )}
              </View>
              {(count > 1 || left > 0) && (
                <View style={styles.dotsWrap}>
                  {left > 0 && <MoreChip visible={allSeen} color={accent} still={still} onPress={askMore} />}
                  <View style={styles.dots}>
                    {insights.map((_, i) => (
                      <InsightDot key={i} active={i === current} color={accent} grow={i === addedIdx} still={still} />
                    ))}
                  </View>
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
  noteRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 },
  toneChip: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  toneGlyph: { fontFamily: fonts.sansExtraBold, fontSize: 13, lineHeight: 16, includeFontPadding: false },
  insightNoteSmall: { fontSize: 11, color: 'rgba(255,255,255,0.38)', flexShrink: 1 },
  insightNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.5)',
  },
  dotsWrap: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dots: { flexDirection: 'row', alignItems: 'center' },
  dot: { height: DOT_SMALL, borderRadius: DOT_SMALL / 2, backgroundColor: 'rgba(255,255,255,0.25)' },
  moreChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreGlyph: { fontFamily: fonts.sansExtraBold, fontSize: 16, lineHeight: 20, includeFontPadding: false },
});
