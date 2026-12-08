import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';
import { withAlpha } from '../../lib/profileLookShape';
import { bigNumberStyle } from './profileTheme';
import { CountUpText, revealDelay, useProfileStill } from './profileMotion';

const TICKS = 30;
const FILL_MS = 900;

const tickPath = (from, to) => {
  let d = '';
  for (let i = from; i < to; i++) {
    const x = (3 + i * (194 / (TICKS - 1))).toFixed(1);
    d += `M${x} ${i % 5 === 0 ? 3 : 8}L${x} 27`;
  }
  return d;
};
const ALL_TICKS = tickPath(0, TICKS);

// Niveau du Profil, style « Ta couleur » : le grand chiffre à la couleur du profil, une
// réglette de 30 graduations (la grammaire du TickRing posée à plat) et ce qu'il reste à faire
// en SÉANCES, pas en points. Les chiffres viennent de lib/levelShape.js (displayLevel) et
// lib/profileLookShape.js (sessionsToNextLevel) : rien n'est calculé ici. Un niveau atteint
// ne se perd jamais.
// Effets (joués une fois) : le chiffre défile jusqu'au niveau, la réglette se remplit de gauche
// à droite. Le remplissage ne redessine JAMAIS le SVG : les graduations allumées sont dessinées
// une fois, puis dévoilées par une fenêtre qui s'élargit (deux échelles opposées : la fenêtre
// grandit, son contenu garde sa taille).
function ProfileLevel({ level, into, need, ratio, accent = '#FFFFFF', sessionsLeft = 0 }) {
  const still = useProfileStill();
  const lit = Math.round(TICKS * Math.max(0, Math.min(1, ratio)));
  const on = useMemo(() => tickPath(0, lit), [lit]);

  const fill = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (still) {
      fill.value = 1;
      return;
    }
    fill.value = withDelay(revealDelay(0) + 180, withTiming(1, { duration: FILL_MS, easing: easeImpact }));
    // Joué une seule fois, au montage.
  }, []);
  const windowStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.01, fill.value) }] }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 / Math.max(0.01, fill.value) }] }));

  return (
    <View style={styles.root}>
      <CountUpText
        value={level}
        delay={revealDelay(0) + 120}
        style={[styles.number, { color: accent, textShadowColor: withAlpha(accent, 0.45) }]}
        numberOfLines={1}
      />
      <View style={styles.side}>
        <Text style={styles.kicker}>NIVEAU</Text>
        <View style={styles.bar}>
          <Svg width="100%" height={30} viewBox="0 0 200 30" preserveAspectRatio="none">
            <Path d={ALL_TICKS} stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={3} strokeLinecap="round" />
          </Svg>
          {on ? (
            <Animated.View style={[StyleSheet.absoluteFill, styles.window, windowStyle]} pointerEvents="none">
              <Animated.View style={[StyleSheet.absoluteFill, styles.windowContent, contentStyle]}>
                <Svg width="100%" height={30} viewBox="0 0 200 30" preserveAspectRatio="none">
                  <Path d={on} stroke={accent} strokeWidth={3} strokeLinecap="round" />
                </Svg>
              </Animated.View>
            </Animated.View>
          ) : null}
        </View>
        {sessionsLeft > 0 ? (
          <Text style={styles.line}>
            {'Encore '}
            <Text style={styles.strong}>{`environ ${sessionsLeft} séance${sessionsLeft > 1 ? 's' : ''}`}</Text>
            {` avant le niveau ${level + 1}`}
          </Text>
        ) : (
          <Text style={styles.line}>{`Le niveau ${level + 1} est tout proche`}</Text>
        )}
        <Text style={styles.xp}>{`${into} / ${need} XP · ne se perd jamais`}</Text>
      </View>
    </View>
  );
}

export default memo(ProfileLevel);

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    marginBottom: 14,
  },
  number: {
    ...bigNumberStyle(116),
    minWidth: 56,
    textAlign: 'center',
    // Halo à la couleur du profil derrière le chiffre (couleur posée par le composant).
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 26,
  },
  side: { flex: 1, minWidth: 0 },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.6)',
  },
  bar: { marginTop: 10, height: 30 },
  window: { overflow: 'hidden', transformOrigin: 'left' },
  windowContent: { transformOrigin: 'left' },
  line: {
    fontFamily: fonts.sansMedium,
    fontSize: 15.5,
    lineHeight: 21,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 10,
  },
  strong: { fontFamily: fonts.sansExtraBold, color: '#FFFFFF' },
  xp: {
    fontFamily: fonts.monoBold,
    fontSize: 10.5,
    letterSpacing: 0.4,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 6,
  },
});
