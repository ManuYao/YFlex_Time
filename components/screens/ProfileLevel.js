import { memo, useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';
import { arrivalGroup, whenCalm } from '../../lib/calmFrames';
import { bigNumberStyle, STACK_GAP } from './profileTheme';
import { CountUpText, revealDelay, useProfileStill } from './profileMotion';

const TICKS = 30;
// Le chiffre et la réglette montent ENSEMBLE, en 0,9 s (vitesse d'origine ; retour du 09/12/2026 : « la barre est déjà à
// 100 % à 0 seconde »). Avant, la réglette partait au montage, derrière le squelette : elle avait fini quand on la voyait.
// L'étincelle de fin dure 1 s.
const FILL_MS = 900;
const POP_MS = 1000;
// Étincelle de fin : quelques grains qui jaillissent du bout de la réglette (jouée une fois, transform/opacité seulement).
const GRAINS = [
  { dx: -14, dy: -16, size: 3 },
  { dx: 6, dy: -22, size: 4 },
  { dx: 18, dy: -12, size: 3 },
  { dx: 22, dy: 6, size: 3 },
  { dx: 10, dy: 18, size: 4 },
  { dx: -12, dy: 14, size: 3 },
];

// Le niveau a SA couleur : UN seul dégradé doux, du blanc au violet du MIX (demande du 09/12/2026 : le
// spectre des cinq modes faisait « cirque »). Il ne dépend pas de la couleur du profil (souvent grise).
const SPECTRUM = [
  { at: 0, color: '#FFFFFF' },
  { at: 1, color: '#9575FF' },
];
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function spectrumAt(t) {
  const x = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  let k = 1;
  while (k < SPECTRUM.length - 1 && x > SPECTRUM[k].at) k++;
  const a = SPECTRUM[k - 1];
  const b = SPECTRUM[k];
  const f = (x - a.at) / (b.at - a.at);
  const ca = hexToRgb(a.color);
  const cb = hexToRgb(b.color);
  const to2 = (n) => Math.round(n).toString(16).padStart(2, '0');
  return `#${ca.map((c, i) => to2(c + (cb[i] - c) * f)).join('')}`;
}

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
function ProfileLevel({ level, into, need, ratio, sessionsLeft = 0 }) {
  const still = useProfileStill();
  const lit = Math.round(TICKS * Math.max(0, Math.min(1, ratio)));
  // Le chiffre prend la couleur du spectre à l'endroit où la réglette s'arrête.
  const numberColor = useMemo(() => spectrumAt(ratio), [ratio]);
  const on = useMemo(() => tickPath(0, lit), [lit]);

  const fill = useSharedValue(still ? 1 : 0);
  // `pop` : 0 → 1 une fois le remplissage fini ; il pilote le rebond du chiffre et l'étincelle du bout.
  const pop = useSharedValue(0);
  const play = (wait) => {
    fill.value = 0;
    pop.value = 0;
    fill.value = withDelay(wait, withTiming(1, { duration: FILL_MS, easing: easeImpact }));
    pop.value = withDelay(wait + FILL_MS - 120, withTiming(1, { duration: POP_MS, easing: easeImpact }));
  };
  useEffect(() => {
    if (still) {
      fill.value = 1;
      return undefined;
    }
    // Une fois l'écran révélé (file des effets d'arrivée, ordre 1 : juste après la fonte du squelette, AVEC la cascade
    // des blocs, dont le niveau est le premier) et en même temps que le chiffre (même groupe) : la réglette ne tourne
    // plus derrière le squelette, et le chiffre n'attend plus la fin de toute la page (retour du 09/12 : « il prend du temps à commencer »).
    const stop = whenCalm(() => play(revealDelay(0) + 120), {
      order: 1,
      claim: revealDelay(0) + 120 + FILL_MS + POP_MS,
      group: arrivalGroup(1),
    });
    return stop;
    // Joué une fois au montage (puis à chaque appui, voir `replay`).
  }, []);
  // Un appui rejoue le remplissage (le chiffre garde sa valeur) : la carte répond au doigt.
  const replay = () => {
    if (still) return;
    haptic.light();
    play(0);
  };
  const windowStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.01, fill.value) }] }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ scaleX: 1 / Math.max(0.01, fill.value) }] }));
  // Transform / opacity seulement, sur l'interface native.
  const numberStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.1 * Math.sin(Math.PI * pop.value) }] }));
  const sparkStyle = useAnimatedStyle(() => ({
    opacity: Math.sin(Math.PI * pop.value),
    transform: [{ scale: 0.6 + 1.6 * pop.value }],
  }));
  // Les grains partent du bout de la réglette (même abscisse que l'étincelle) et s'éteignent en route.
  const grainsStyle = useAnimatedStyle(() => ({
    opacity: pop.value > 0 && pop.value < 1 ? Math.sin(Math.PI * Math.min(1, pop.value * 1.15)) : 0,
    transform: [{ scale: 0.4 + 0.9 * pop.value }],
  }));
  // Le bout de la réglette (même abscisse que la dernière graduation allumée).
  const sparkLeft = `${(((3 + Math.max(0, lit - 1) * (194 / (TICKS - 1))) / 200) * 100).toFixed(2)}%`;

  return (
    <PressTap
      onPress={replay}
      tapScale={0.985}
      style={styles.root}
      accessibilityRole="button"
      accessibilityLabel={`Niveau ${level}. Toucher pour rejouer l'animation`}
    >
      <Animated.View style={numberStyle}>
        <CountUpText
          value={level}
          delay={revealDelay(0) + 120}
          duration={FILL_MS}
          order={1}
          style={[styles.number, { color: numberColor }]}
          numberOfLines={1}
        />
      </Animated.View>
      <View style={styles.side}>
        <Text style={styles.kicker}>NIVEAU</Text>
        <View style={styles.bar}>
          <Svg width="100%" height={30} viewBox="0 0 200 30" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="levelSpectrum" x1="3" y1="0" x2="197" y2="0" gradientUnits="userSpaceOnUse">
                {SPECTRUM.map((s) => (
                  <Stop key={s.at} offset={s.at} stopColor={s.color} />
                ))}
              </LinearGradient>
            </Defs>
            {/* Les graduations pas encore atteintes gardent la teinte, très douce : la couleur se devine déjà. */}
            <Path d={ALL_TICKS} stroke="url(#levelSpectrum)" strokeOpacity={0.24} strokeWidth={3} strokeLinecap="round" />
          </Svg>
          {on ? (
            <Animated.View style={[StyleSheet.absoluteFill, styles.window, windowStyle]} pointerEvents="none">
              <Animated.View style={[StyleSheet.absoluteFill, styles.windowContent, contentStyle]}>
                <Svg width="100%" height={30} viewBox="0 0 200 30" preserveAspectRatio="none">
                  <Defs>
                    <LinearGradient id="levelSpectrumOn" x1="3" y1="0" x2="197" y2="0" gradientUnits="userSpaceOnUse">
                      {SPECTRUM.map((s) => (
                        <Stop key={s.at} offset={s.at} stopColor={s.color} />
                      ))}
                    </LinearGradient>
                  </Defs>
                  <Path d={on} stroke="url(#levelSpectrumOn)" strokeWidth={3} strokeLinecap="round" />
                </Svg>
              </Animated.View>
            </Animated.View>
          ) : null}
          {lit > 0 && !still ? (
            <Animated.View
              pointerEvents="none"
              style={[styles.spark, { left: sparkLeft, backgroundColor: numberColor, boxShadow: `0 0 10px ${numberColor}` }, sparkStyle]}
            />
          ) : null}
          {lit > 0 && !still ? (
            <Animated.View pointerEvents="none" style={[styles.grains, { left: sparkLeft }, grainsStyle]}>
              {GRAINS.map((g, i) => (
                <View
                  key={i}
                  style={{
                    position: 'absolute',
                    left: g.dx - g.size / 2,
                    top: g.dy - g.size / 2,
                    width: g.size,
                    height: g.size,
                    borderRadius: g.size / 2,
                    backgroundColor: i % 2 ? '#FFFFFF' : numberColor,
                  }}
                />
              ))}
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
        <Text style={styles.xp}>{`${into} / ${need} XP`}</Text>
      </View>
    </PressTap>
  );
}

export default memo(ProfileLevel);

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    marginBottom: STACK_GAP,
  },
  number: {
    ...bigNumberStyle(116),
    minWidth: 56,
    textAlign: 'center',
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
  // Étincelle du bout de la réglette : un point qui s'allume une fois, grossit et s'éteint.
  spark: { position: 'absolute', top: 11, width: 8, height: 8, marginLeft: -4, borderRadius: 4, opacity: 0 },
  // Point de départ des grains (centre de la réglette, au bout) : une boîte vide, les grains s'y posent en décalage.
  grains: { position: 'absolute', top: 15, width: 0, height: 0, opacity: 0 },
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
