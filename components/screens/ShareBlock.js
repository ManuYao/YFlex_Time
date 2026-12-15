import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import PressTap from '../common/PressTap';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
import { easeCalm } from '../../lib/animations';
import { useProfileStill } from './profileMotion';

// Violet du mode partage : « ce bloc est vu par les autres » (08/12/2026).
export const SHARE_VIOLET = '#9575FF';
const VIOLET_SOFT = '#B7A3FF';
const TICKS = 31;
const FADE = { duration: 260 };
// Le fond de projecteur arrive très lentement : jamais un « flash ».
const GLOW_FADE = { duration: 1100 };
// Combien le projecteur dépasse du bloc (en dp) : la lueur déborde autour. Garder ce débord PLUS PETIT que
// l'espace entre deux blocs, sinon la lueur passe par-dessus le bloc voisin (elle est dessinée après lui).
const GLOW_REACH = 12;
const NO_TRIM = { top: 0, bottom: 0 };
// Place RÉSERVÉE au décor du mode partage (règle du 09/12/2026 : jamais deux éléments l'un sur l'autre).
// En mode partage, les graduations violettes occupent le bas du bloc (de 8 à 17 dp du bord) et l'étiquette
// PRIVÉ / VISIBLE déborde de 8 dp sous le liseré du haut. Un bloc « nu » (sans tuile : le niveau, la vitrine)
// colle son contenu au bord : il demande donc cette place avec `reserve`. Les tuiles (padding 20) n'en ont pas besoin.
export const SHARE_RESERVE_BARE = Object.freeze({ top: 22, bottom: 28, side: 18 });
const RESERVE_NONE = null;
const RESERVE_MS = 480;

// Fond de projecteur : une lueur violette DERRIÈRE le bloc. Ne touche pas au contenu (le bloc est
// translucide : la lueur se devine à travers et déborde doucement autour).
// RÈGLE : l'ellipse est INSCRITE dans le rectangle (centre au milieu, rayons 0,5) et finit à 0 : elle
// n'a donc aucun bord visible. Un dégradé qui n'est pas à 0 sur les côtés du rectangle laisse un
// « rectangle » violet net qui dépasse du bloc (vu le 08/12).
function Spotlight({ id }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
      <Defs>
        <RadialGradient id={id} cx="0.5" cy="0.5" rx="0.5" ry="0.5" gradientUnits="objectBoundingBox">
          <Stop offset="0" stopColor="#9575FF" stopOpacity="0.30" />
          <Stop offset="0.35" stopColor="#9575FF" stopOpacity="0.18" />
          <Stop offset="0.7" stopColor="#9575FF" stopOpacity="0.06" />
          <Stop offset="1" stopColor="#9575FF" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill={`url(#${id})`} />
    </Svg>
  );
}

/**
 * Enveloppe d'un bloc du Profil. L'arbre est TOUJOURS le même (un bloc qui change de forme à
 * l'ouverture du mode partage se remonterait et sauterait). Hors mode partage : le bloc, plus, s'il
 * est EN LIGNE, un fond de projecteur violet très doux derrière lui (on voit ce que les autres
 * voient sans rouvrir le mode partage). En mode partage : un appui montre le bloc aux autres ou le
 * cache.
 *
 * Même grammaire que le reste de l'app (liseré fin, graduations de l'anneau, capitales espacées) :
 * caché = assombri ; visible = lueur violette + graduations qui s'allument. L'étiquette PRIVÉ /
 * VISIBLE se pose À CHEVAL sur le liseré du haut, jamais sur le contenu.
 *
 * `trim` = marges du bloc (haut / bas) à exclure de la surface touchable et colorée : sans ça le
 * voile couvrirait l'espace entre deux blocs et ils sembleraient collés.
 * `reserve` = place à RÉSERVER au décor (graduations en bas, étiquette en haut) pour un bloc nu dont le
 * contenu colle au bord : sans elle, les graduations passent sur la dernière ligne de texte.
 */
export default function ShareBlock({ edit, on, onPress, radius = 28, style, trim = NO_TRIM, reserve = RESERVE_NONE, blockKey, children }) {
  const still = useProfileStill();
  const lit = useSharedValue(on ? 1 : 0);
  const glow = useSharedValue(on ? 1 : 0);
  // `open` : 0 → 1 à l'ouverture du mode partage ; la place du décor se libère en douceur (jamais d'à-coup).
  const open = useSharedValue(edit ? 1 : 0);
  useEffect(() => {
    lit.value = still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, FADE);
    glow.value = still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, GLOW_FADE);
  }, [on, still]);
  useEffect(() => {
    open.value = still ? (edit ? 1 : 0) : withTiming(edit ? 1 : 0, { duration: RESERVE_MS, easing: easeCalm });
  }, [edit, still]);

  const onStyle = useAnimatedStyle(() => ({ opacity: lit.value }));
  const offStyle = useAnimatedStyle(() => ({ opacity: 1 - lit.value }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  const reserveStyle = useAnimatedStyle(() => {
    if (!reserve) return {};
    return {
      paddingTop: reserve.top * open.value,
      paddingBottom: reserve.bottom * open.value,
      paddingHorizontal: reserve.side * open.value,
    };
  });

  const top = trim.top || 0;
  const bottom = trim.bottom || 0;
  const inset = Math.max(14, radius * 0.7);
  return (
    <View style={style}>
      <Animated.View
        style={[
          styles.glow,
          { top: top - GLOW_REACH, bottom: bottom - GLOW_REACH, left: -GLOW_REACH, right: -GLOW_REACH },
          glowStyle,
        ]}
        pointerEvents="none"
      >
        <Spotlight id={`spot-${blockKey || 'x'}`} />
      </Animated.View>
      {reserve ? <Animated.View style={reserveStyle}>{children}</Animated.View> : children}
      {edit && (
        <>
          <PressTap
            onHapticIn={haptic.medium}
            onPress={() => {
              onPress?.();
            }}
            tapScale={0.985}
            containerStyle={[styles.fill, { top, bottom }]}
            style={[styles.layer, { borderRadius: radius }]}
            accessibilityRole="switch"
            accessibilityState={{ checked: !!on }}
            accessibilityLabel={on ? 'Visible par les autres, toucher pour cacher' : 'Caché, toucher pour montrer'}
          >
            <Animated.View style={[StyleSheet.absoluteFill, styles.off, { borderRadius: radius }, offStyle]} pointerEvents="none" />
            <Animated.View style={[StyleSheet.absoluteFill, styles.on, { borderRadius: radius }, onStyle]} pointerEvents="none">
              <LinearGradient
                colors={['rgba(149,117,255,0.34)', 'rgba(104,64,226,0.10)', 'rgba(149,117,255,0.22)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0, y: 1 }}
                style={StyleSheet.absoluteFill}
              />
              <View style={[styles.ticks, { paddingHorizontal: inset }]}>
                {Array.from({ length: TICKS }, (_, i) => (
                  <View key={i} style={[styles.tick, i % 5 === 0 && styles.tickLong]} />
                ))}
              </View>
            </Animated.View>
          </PressTap>
          <View style={[styles.legendRow, { top: top - 8 }]} pointerEvents="none">
            <Animated.View style={[styles.legend, styles.legendOff, offStyle]}>
              <Text style={styles.legendOffText}>PRIVÉ</Text>
            </Animated.View>
            <Animated.View style={[styles.legend, styles.legendOn, onStyle]}>
              <View style={styles.dot} />
              <Text style={styles.legendOnText}>VISIBLE</Text>
            </Animated.View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
  fill: { position: 'absolute', left: 0, right: 0 },
  layer: { flex: 1, overflow: 'hidden' },
  off: { backgroundColor: 'rgba(0,0,0,0.34)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)' },
  on: { overflow: 'hidden', borderWidth: 1.5, borderColor: 'rgba(183,163,255,0.75)' },
  ticks: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
  },
  tick: { width: 1.5, height: 5, borderRadius: 1, backgroundColor: 'rgba(183,163,255,0.55)' },
  tickLong: { height: 9, backgroundColor: VIOLET_SOFT },
  // Étiquette à cheval sur le liseré du haut, calée à droite.
  legendRow: { position: 'absolute', right: 16, height: 16, width: 90, alignItems: 'flex-end' },
  legend: {
    position: 'absolute',
    top: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 16,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  legendOff: { backgroundColor: '#17171A', borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' },
  legendOn: { backgroundColor: SHARE_VIOLET },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF' },
  legendOnText: { fontFamily: fonts.monoBold, fontSize: 8.5, letterSpacing: 2.5, color: '#FFFFFF' },
  legendOffText: { fontFamily: fonts.monoBold, fontSize: 8.5, letterSpacing: 2.5, color: 'rgba(255,255,255,0.6)' },
});
